import json
import os
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from wongoji_pipeline import model_loaded, process_wongoji_image

app = FastAPI(title="K-Tutor OCR Service")


@app.get("/health")
def health():
    return {"status": "ok", "modelLoaded": model_loaded}


@app.post("/ocr/wongoji")
async def ocr_wongoji(
    image: UploadFile = File(...),
    corners: str = Form(...),
    rows: int = Form(...),
    cols: int = Form(25),
    rotationDeg: int = Form(0),
    tiltDeg: float = Form(0.0),
):
    try:
        points = json.loads(corners)
        if len(points) != 4 or rows < 1 or rows > 40 or cols < 10 or cols > 30:
            raise ValueError()
        return process_wongoji_image(await image.read(), points, rows, cols, rotationDeg, tiltDeg)
    except Exception as error:
        if str(error) == "OCR_MODEL_UNAVAILABLE":
            raise HTTPException(status_code=503, detail="OCR_MODEL_UNAVAILABLE") from error
        raise HTTPException(status_code=400, detail="INVALID_OCR_REQUEST") from error


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("OCR_PORT", "8001")))
