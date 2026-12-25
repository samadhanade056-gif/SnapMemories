"""
Integration test script for the SnapMemories FastAPI service.

Usage:
    set AI_SERVICE_URL=http://localhost:8000
    set AI_SERVICE_API_KEY=your_api_key
    python test_ai_service.py [optional_path_to_portrait.jpg]
"""

import math
import os
import sys

import httpx

BASE_URL = os.getenv("AI_SERVICE_URL", "http://localhost:8000").rstrip("/")
API_KEY = os.getenv("AI_SERVICE_API_KEY", "")
SAMPLE_URL = (
    "https://images.unsplash.com/photo-1511285560929-80b456fea0bc"
    "?auto=format&fit=crop&w=1000&q=80"
)


def assert_embedding_normalized(embedding: list[float]) -> None:
    assert len(embedding) == 512, f"Expected 512-d embedding, got {len(embedding)}"
    norm = math.sqrt(sum(v * v for v in embedding))
    assert abs(norm - 1.0) < 1e-2, f"Embedding is not L2-normalized (norm={norm:.5f})"


def main() -> None:
    if not API_KEY:
        print("ERROR: Set AI_SERVICE_API_KEY before running this test script.")
        sys.exit(1)

    headers = {"X-API-Key": API_KEY}

    with httpx.Client(timeout=60.0) as client:
        # 1. Health check
        print(f"[1/4] GET {BASE_URL}/health")
        res = client.get(f"{BASE_URL}/health")
        assert res.status_code == 200, res.text
        health = res.json()
        print(f"      -> status={health['status']} model={health['model']} provider={health['provider']}")

        # 2. Missing API key should return 401
        print(f"[2/4] POST {BASE_URL}/detect-embed (without X-API-Key -> expect 401)")
        res = client.post(f"{BASE_URL}/detect-embed", json={"image_url": SAMPLE_URL})
        assert res.status_code == 401, f"Expected 401, got {res.status_code}: {res.text}"
        print("      -> Correctly rejected with 401")

        # 3. URL detection
        print(f"[3/4] POST {BASE_URL}/detect-embed (JSON image_url)")
        res = client.post(
            f"{BASE_URL}/detect-embed",
            headers=headers,
            json={"image_url": SAMPLE_URL},
        )
        assert res.status_code == 200, res.text
        payload = res.json()
        print(
            f"      -> faces={payload['face_count']} skipped={payload['skipped_faces']} "
            f"size={payload['image_width']}x{payload['image_height']} "
            f"time={payload['processing_ms']}ms"
        )
        for idx, face in enumerate(payload["faces"]):
            assert_embedding_normalized(face["embedding"])
            print(
                f"         face[{idx}]: score={face['det_score']} "
                f"sharpness={face['quality_score']} bbox={face['bbox']}"
            )

        # 4. Optional local file upload test
        if len(sys.argv) > 1:
            img_path = sys.argv[1]
            print(f"[4/4] POST {BASE_URL}/detect-embed (file upload: {img_path})")
            with open(img_path, "rb") as f:
                res = client.post(
                    f"{BASE_URL}/detect-embed",
                    headers=headers,
                    files={"file": (os.path.basename(img_path), f, "image/jpeg")},
                )
            assert res.status_code == 200, res.text
            data = res.json()
            for face in data["faces"]:
                assert_embedding_normalized(face["embedding"])
            print(f"      -> faces={data['face_count']} skipped={data['skipped_faces']}")
        else:
            print("[4/4] Skipped local file upload (pass an image path as arg 1 to test).")

    print("\nAll AI service tests passed.")


if __name__ == "__main__":
    main()
