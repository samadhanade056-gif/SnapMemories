import io
import ipaddress
import socket
from urllib.parse import urlparse

import cv2
import httpx
import numpy as np
from PIL import Image, ImageOps


class ImagePreprocessingError(ValueError):
    """Raised when an image cannot be decoded, fetched, or validated."""


def _assert_safe_url(url: str, allow_private: bool) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ImagePreprocessingError("image_url must be a valid http(s) URL.")

    if allow_private:
        return

    hostname = parsed.hostname
    try:
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise ImagePreprocessingError(f"Could not resolve hostname: {hostname}") from exc

    for info in infos:
        ip_str = info[4][0]
        ip = ipaddress.ip_address(ip_str)
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
        ):
            raise ImagePreprocessingError(
                "Fetching images from private or loopback IP addresses is blocked."
            )


async def fetch_image_bytes(
    url: str,
    *,
    max_bytes: int,
    timeout_sec: float,
    allow_private: bool,
) -> bytes:
    """Download remote image safely with size and timeout limits."""
    _assert_safe_url(url, allow_private)

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(timeout_sec),
        follow_redirects=True,
    ) as client:
        async with client.stream("GET", url) as response:
            if response.status_code >= 400:
                raise ImagePreprocessingError(
                    f"Failed to download image URL (HTTP {response.status_code})."
                )

            content_type = response.headers.get("content-type", "")
            if content_type and not content_type.startswith("image/"):
                raise ImagePreprocessingError(
                    f"URL did not return an image (content-type: {content_type})."
                )

            chunks: list[bytes] = []
            total = 0
            async for chunk in response.aiter_bytes(chunk_size=65536):
                total += len(chunk)
                if total > max_bytes:
                    raise ImagePreprocessingError(
                        f"Remote image exceeds maximum allowed size ({max_bytes} bytes)."
                    )
                chunks.append(chunk)

    if total == 0:
        raise ImagePreprocessingError("Downloaded image is empty.")

    return b"".join(chunks)


def decode_and_preprocess_image(raw_bytes: bytes, max_dim: int) -> tuple[np.ndarray, int, int]:
    """
    Decode image bytes, correct EXIF orientation, convert to BGR for OpenCV/InsightFace,
    and downscale if larger than `max_dim` while preserving aspect ratio.
    """
    if not raw_bytes:
        raise ImagePreprocessingError("Empty image payload.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as pil_img:
            # Apply EXIF orientation tag (common on iPhone/DSLR wedding photos)
            oriented = ImageOps.exif_transpose(pil_img)
            rgb_img = oriented.convert("RGB")
            orig_w, orig_h = rgb_img.size

            if max(orig_w, orig_h) > max_dim:
                rgb_img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            np_rgb = np.array(rgb_img, dtype=np.uint8)
    except Exception as exc:
        raise ImagePreprocessingError("Could not decode image. Provide a valid JPG, PNG, or WebP.") from exc

    bgr_img = cv2.cvtColor(np_rgb, cv2.COLOR_RGB2BGR)
    height, width = bgr_img.shape[:2]
    return bgr_img, width, height


def estimate_face_sharpness(image_bgr: np.ndarray, bbox: list[float]) -> float:
    """Compute Laplacian variance inside the detected face crop as a blur/quality heuristic."""
    h, w = image_bgr.shape[:2]
    x1, y1, x2, y2 = [int(round(v)) for v in bbox]
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)

    if x2 <= x1 or y2 <= y1:
        return 0.0

    crop = image_bgr[y1:y2, x1:x2]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def l2_normalize(vector: np.ndarray) -> list[float]:
    """Return a unit-length L2-normalized 512-d float list."""
    vec = np.asarray(vector, dtype=np.float32)
    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec = vec / norm
    return [float(x) for x in vec]
