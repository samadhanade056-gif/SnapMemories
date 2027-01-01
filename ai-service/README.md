---
title: SnapMemories AI Service
emoji: 📸
colorFrom: yellow
colorTo: gray
sdk: docker
app_port: 8000
pinned: false
---

# SnapMemories — Face Detection & Embedding Service

FastAPI microservice powering face detection, quality filtering, and 512-d L2-normalized embeddings for wedding photo indexing and selfie search.

## Endpoints

- `GET /health` — Readiness & model/provider status (public)
- `POST /detect-embed` — Protected by `X-API-Key` header. Accepts either:
  - `application/json`: `{ "image_url": "https://..." }`
  - `multipart/form-data`: `file` upload (JPG/PNG/WebP) or `image_url` form field

Returns for each accepted face: `bbox`, `det_score`, `quality_score` (Laplacian variance sharpness), and `embedding` (512-d L2-normalized float array).

## Run with Docker (Recommended — Python 3.11)

```powershell
cd d:\SnapMemories\ai-service
Copy-Item .env.example .env
# Set a strong AI_SERVICE_API_KEY in .env

docker build -t snapmemories-ai-service .
docker run -p 8000:8000 --env-file .env -v ${PWD}/models:/app/models snapmemories-ai-service
```

## Run Locally (Python 3.10–3.12 recommended)

> InsightFace `0.7.3` + `onnxruntime` wheels are most reliable on Python 3.10–3.12 (use Docker if your host only has Python 3.13).

```powershell
cd d:\SnapMemories\ai-service
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Test Script

```powershell
$env:AI_SERVICE_API_KEY="your_api_key"
python test_ai_service.py
# Or include a local portrait file:
python test_ai_service.py path\to\wedding_photo.jpg
```

## Commercial Licensing Considerations

> **Important:** While the **InsightFace Python library code** is MIT-licensed, the **pretrained model packs (`buffalo_l`, `buffalo_s`, `antelopev2`, etc.) are licensed for NON-COMMERCIAL RESEARCH PURPOSES ONLY** because they were trained on academic datasets (e.g., WebFace / Glint360K / MS1M derivatives).

Before launching SnapMemories commercially (paid SaaS), choose one of:

1. **Purchase a commercial license** directly from InsightFace / DeepInsight or an enterprise vendor (e.g., Paravision, Luxand, Innovatrics, Neurotechnology).
2. **Use a managed cloud API** with clear commercial terms (e.g., AWS Rekognition, Azure AI Face, Google/vendor face-embedding offerings — verify regional biometric laws like BIPA/GDPR/DPDP Act).
3. **Train your own commercially licensed weights** using the MIT-licensed InsightFace/ArcFace training code on a dataset with explicit commercial rights and consent.
4. Also implement **biometric privacy compliance** (explicit guest consent before selfie search, automatic deletion of temporary selfie embeddings, and event-level isolation in Qdrant).
