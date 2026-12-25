from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ai_service_api_key: str = ""
    ai_service_env: str = "development"
    host: str = "0.0.0.0"
    port: int = 8000

    # Face model settings
    face_model_name: str = "buffalo_l"
    face_model_root: str = "./models"
    det_size: int = 640
    prefer_gpu: bool = True

    # Preprocessing & quality filtering thresholds
    max_image_dim: int = 2048
    max_image_bytes: int = 15 * 1024 * 1024  # 15 MB
    min_face_size: int = 48  # minimum bbox width & height in pixels
    min_det_score: float = 0.55
    min_blur_variance: float = 25.0  # Laplacian variance threshold for sharpness

    # Remote image URL fetch safety
    image_fetch_timeout_sec: float = 15.0
    allow_private_image_urls: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
