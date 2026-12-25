import logging
import os
import time
from typing import Any

import cv2
import numpy as np

from app.config import Settings
from app.preprocessing import estimate_face_sharpness, l2_normalize

logger = logging.getLogger(__name__)


class FaceEngine:
    """
    Singleton face detection & embedding engine.
    1. Primary: InsightFace FaceAnalysis (`buffalo_l` or configured model) with CUDA -> CPU fallback.
    2. Automatic Fallback (no C++ compiler required on Windows): Official OpenCV Zoo YuNet + SFace ONNX
       models (produces L2-normalized 128-d SFace vectors zero-padded to 512-d, preserving exact
       cosine similarity & unit norm for Qdrant).
    """

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.backend: str = "uninitialized"  # "insightface" | "opencv_sface"
        self.app: Any | None = None
        self.detector: Any | None = None
        self.recognizer: Any | None = None
        self.active_model_name: str = settings.face_model_name
        self.active_provider: str = "uninitialized"
        self.loaded: bool = False
        self.load_time_sec: float = 0.0

    def _load_insightface(self) -> bool:
        try:
            import onnxruntime as ort
            from insightface.app import FaceAnalysis
        except ImportError as exc:
            logger.info("insightface package not installed (%s); checking OpenCV YuNet+SFace fallback.", exc)
            return False

        available_providers = ort.get_available_providers()
        has_cuda = "CUDAExecutionProvider" in available_providers

        if self.settings.prefer_gpu and has_cuda:
            providers = ["CUDAExecutionProvider", "CPUExecutionProvider"]
            ctx_id = 0
            selected_provider = "CUDAExecutionProvider"
        else:
            providers = ["CPUExecutionProvider"]
            ctx_id = -1
            selected_provider = "CPUExecutionProvider"

        logger.info(
            "Loading InsightFace model '%s' (providers=%s, det_size=%d)...",
            self.settings.face_model_name,
            providers,
            self.settings.det_size,
        )

        try:
            app = FaceAnalysis(
                name=self.settings.face_model_name,
                root=self.settings.face_model_root,
                providers=providers,
            )
            app.prepare(
                ctx_id=ctx_id,
                det_size=(self.settings.det_size, self.settings.det_size),
            )
        except Exception as exc:
            if selected_provider != "CPUExecutionProvider":
                logger.warning("GPU init failed (%s); falling back to CPU.", exc)
                app = FaceAnalysis(
                    name=self.settings.face_model_name,
                    root=self.settings.face_model_root,
                    providers=["CPUExecutionProvider"],
                )
                app.prepare(
                    ctx_id=-1,
                    det_size=(self.settings.det_size, self.settings.det_size),
                )
                selected_provider = "CPUExecutionProvider"
            else:
                raise

        self.app = app
        self.backend = "insightface"
        self.active_model_name = self.settings.face_model_name
        self.active_provider = selected_provider
        return True

    def _load_opencv_sface(self) -> bool:
        zoo_dir = os.path.join(self.settings.face_model_root, "opencv_zoo")
        yunet_path = os.path.join(zoo_dir, "yunet.onnx")
        sface_path = os.path.join(zoo_dir, "sface.onnx")

        if not (os.path.exists(yunet_path) and os.path.exists(sface_path)):
            return False

        logger.info("Loading OpenCV Zoo YuNet + SFace ONNX models from %s...", zoo_dir)
        self.detector = cv2.FaceDetectorYN.create(
            yunet_path,
            "",
            (320, 320),
            score_threshold=float(self.settings.min_det_score),
            nms_threshold=0.3,
            top_k=5000,
        )
        self.recognizer = cv2.FaceRecognizerSF.create(sface_path, "")
        self.backend = "opencv_sface"
        self.active_model_name = "opencv-yunet-sface (512d-padded)"
        self.active_provider = "OpenCV-ONNX-CPU"
        return True

    def load(self) -> None:
        if self.loaded:
            return

        start = time.perf_counter()

        loaded_ok = self._load_insightface() or self._load_opencv_sface()
        if not loaded_ok:
            raise RuntimeError(
                "No face model available. Either install insightface OR place "
                "yunet.onnx and sface.onnx under ./models/opencv_zoo/."
            )

        self.loaded = True
        self.load_time_sec = round(time.perf_counter() - start, 2)
        logger.info(
            "FaceEngine ready (backend=%s, model=%s, provider=%s, load_time=%.2fs)",
            self.backend,
            self.active_model_name,
            self.active_provider,
            self.load_time_sec,
        )

    def _detect_with_insightface(self, image_bgr: np.ndarray) -> tuple[list[dict[str, Any]], int]:
        raw_faces = self.app.get(image_bgr)
        accepted: list[dict[str, Any]] = []
        skipped = 0

        min_size = self.settings.min_face_size
        min_score = self.settings.min_det_score
        min_blur = self.settings.min_blur_variance

        for face in raw_faces:
            bbox = [float(c) for c in face.bbox.tolist()]
            x1, y1, x2, y2 = bbox
            box_w, box_h = max(0.0, x2 - x1), max(0.0, y2 - y1)
            score = float(getattr(face, "det_score", 0.0))

            if box_w < min_size or box_h < min_size or score < min_score:
                skipped += 1
                continue

            sharpness = estimate_face_sharpness(image_bgr, bbox)
            if sharpness < min_blur:
                skipped += 1
                continue

            raw_emb = getattr(face, "normed_embedding", None)
            if raw_emb is None:
                raw_emb = getattr(face, "embedding", None)
            if raw_emb is None:
                skipped += 1
                continue

            emb = l2_normalize(raw_emb)
            if len(emb) != 512:
                skipped += 1
                continue

            accepted.append(
                {
                    "bbox": {
                        "x1": round(x1, 2),
                        "y1": round(y1, 2),
                        "x2": round(x2, 2),
                        "y2": round(y2, 2),
                        "width": round(box_w, 2),
                        "height": round(box_h, 2),
                    },
                    "det_score": round(score, 4),
                    "quality_score": round(sharpness, 2),
                    "embedding": emb,
                }
            )

        accepted.sort(key=lambda f: f["bbox"]["x1"])
        return accepted, skipped

    def _detect_with_opencv_sface(self, image_bgr: np.ndarray) -> tuple[list[dict[str, Any]], int]:
        h, w = image_bgr.shape[:2]
        self.detector.setInputSize((w, h))
        _, raw_faces = self.detector.detect(image_bgr)

        if raw_faces is None or len(raw_faces) == 0:
            return [], 0

        accepted: list[dict[str, Any]] = []
        skipped = 0
        min_size = self.settings.min_face_size
        min_score = self.settings.min_det_score
        min_blur = self.settings.min_blur_variance

        for row in raw_faces:
            x, y, box_w, box_h = [float(v) for v in row[:4]]
            score = float(row[14])
            x1, y1, x2, y2 = x, y, x + box_w, y + box_h

            if box_w < min_size or box_h < min_size or score < min_score:
                skipped += 1
                continue

            sharpness = estimate_face_sharpness(image_bgr, [x1, y1, x2, y2])
            if sharpness < min_blur:
                skipped += 1
                continue

            aligned = self.recognizer.alignCrop(image_bgr, row)
            feat128 = self.recognizer.feature(aligned).flatten().astype(np.float32)

            # L2-normalize 128-d vector and zero-pad to 512-d (exact cosine similarity preserved)
            norm = float(np.linalg.norm(feat128))
            if norm > 0.0:
                feat128 = feat128 / norm
            padded512 = np.pad(feat128, (0, 512 - len(feat128)), mode="constant")

            accepted.append(
                {
                    "bbox": {
                        "x1": round(x1, 2),
                        "y1": round(y1, 2),
                        "x2": round(x2, 2),
                        "y2": round(y2, 2),
                        "width": round(box_w, 2),
                        "height": round(box_h, 2),
                    },
                    "det_score": round(score, 4),
                    "quality_score": round(sharpness, 2),
                    "embedding": [float(v) for v in padded512],
                }
            )

        accepted.sort(key=lambda f: f["bbox"]["x1"])
        return accepted, skipped

    def detect_and_embed(self, image_bgr: np.ndarray) -> tuple[list[dict[str, Any]], int]:
        if not self.loaded:
            raise RuntimeError("FaceEngine is not loaded yet.")
        if self.backend == "insightface":
            return self._detect_with_insightface(image_bgr)
        return self._detect_with_opencv_sface(image_bgr)
