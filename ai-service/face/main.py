import os
from fastapi import FastAPI, File, HTTPException, UploadFile
from face_pipeline import ensure_models_loaded, extract_face_embedding, models_ready

app = FastAPI(title="K-Tutor Face Recognition Service")


@app.on_event("startup")
def warmup_models():
    try:
        ensure_models_loaded()
    except Exception:
        # Lazy-load on first request if startup download fails temporarily.
        pass


@app.get("/health")
def health():
    return {"status": "ok", "modelsReady": models_ready()}


@app.post("/face/embedding")
async def face_embedding(image: UploadFile = File(...)):
    try:
        payload = await image.read()
        return extract_face_embedding(payload)
    except ValueError as error:
        code = str(error)
        raise HTTPException(status_code=400, detail=code) from error
    except Exception as error:
        raise HTTPException(status_code=503, detail="FACE_MODEL_UNAVAILABLE") from error


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("FACE_PORT", "8002")))
