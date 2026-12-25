import logging
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, status

from app.config import get_settings
from app.face_engine import FaceEngine
from app.preprocessing import (
    ImagePreprocessingError,
    decode_and_preprocess_image,
    fetch_image_bytes,
)
from app.schemas import DetectEmbedResponse, HealthResponse
from app.security import verify_api_key

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("snapmemories-ai-service")

settings = get_settings()
engine = FaceEngine(settings)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Load the face recognition model exactly once at application startup."""
    engine.load()
    yield
    logger.info("Shutting down SnapMemories service.")


app = FastAPI(
    title="SnapMemories — Face Detection & Embedding Service",
    description="Detects wedding faces, filters low-quality crops, and returns 512-d L2-normalized embeddings.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health() -> HealthResponse:
    """Public liveness & readiness probe."""
    return HealthResponse(
        status="ok" if engine.loaded else "loading",
        service="snapmemories-ai-service",
        model=engine.active_model_name,
        model_loaded=engine.loaded,
        provider=engine.active_provider,
        load_time_sec=engine.load_time_sec,
        min_face_size=settings.min_face_size,
        min_det_score=settings.min_det_score,
    )


async def _extract_image_bytes(request: Request) -> bytes:
    """
    Accepts either:
    - multipart/form-data with a `file` upload (or `image_url` field)
    - application/json with `{ "image_url": "https://..." }`
    """
    content_type = request.headers.get("content-type", "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file")
        image_url = form.get("image_url")

        if upload is not None and hasattr(upload, "read"):
            raw = await upload.read()
            if len(raw) > settings.max_image_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=f"Uploaded file exceeds max allowed size ({settings.max_image_bytes} bytes).",
                )
            return raw

        if isinstance(image_url, str) and image_url.strip():
            return await fetch_image_bytes(
                image_url.strip(),
                max_bytes=settings.max_image_bytes,
                timeout_sec=settings.image_fetch_timeout_sec,
                allow_private=settings.allow_private_image_urls,
            )

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Multipart request must include either 'file' or 'image_url'.",
        )

    if "application/json" in content_type:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid JSON payload.",
            ) from exc

        image_url = body.get("image_url") if isinstance(body, dict) else None
        if not isinstance(image_url, str) or not image_url.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="JSON payload must include a non-empty 'image_url' field.",
            )

        return await fetch_image_bytes(
            image_url.strip(),
            max_bytes=settings.max_image_bytes,
            timeout_sec=settings.image_fetch_timeout_sec,
            allow_private=settings.allow_private_image_urls,
        )

    raise HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail="Use multipart/form-data (file upload) or application/json ({ image_url }).",
    )


@app.post(
    "/detect-embed",
    response_model=DetectEmbedResponse,
    dependencies=[Depends(verify_api_key)],
    tags=["Faces"],
)
async def detect_embed(request: Request) -> DetectEmbedResponse:
    """
    Detect faces from an uploaded image file OR remote `image_url`.
    Applies EXIF orientation correction, safe resizing, min-size & blur quality filters,
    and returns each face's bounding box, detection score, and 512-d normalized embedding.
    """
    start = time.perf_counter()

    if not engine.loaded:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Face recognition model is still loading.",
        )

    try:
        raw_bytes = await _extract_image_bytes(request)
        image_bgr, width, height = decode_and_preprocess_image(
            raw_bytes,
            max_dim=settings.max_image_dim,
        )
    except ImagePreprocessingError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    faces, skipped = engine.detect_and_embed(image_bgr)
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)

    return DetectEmbedResponse(
        success=True,
        model=engine.active_model_name,
        provider=engine.active_provider,
        image_width=width,
        image_height=height,
        face_count=len(faces),
        skipped_faces=skipped,
        processing_ms=elapsed_ms,
        faces=faces,
    )
