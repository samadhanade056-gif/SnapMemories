from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float
    width: float
    height: float


class FaceResult(BaseModel):
    bbox: BoundingBox
    det_score: float = Field(..., ge=0.0, le=1.0)
    quality_score: float = Field(..., description="Laplacian variance sharpness score")
    embedding: list[float] = Field(..., min_length=512, max_length=512)


class DetectEmbedResponse(BaseModel):
    success: bool = True
    model: str
    provider: str
    image_width: int
    image_height: int
    face_count: int
    skipped_faces: int
    processing_ms: float
    faces: list[FaceResult]


class HealthResponse(BaseModel):
    status: str
    service: str
    model: str
    model_loaded: bool
    provider: str
    load_time_sec: float
    min_face_size: int
    min_det_score: float
