import React, { useEffect, useRef, useState } from "react";
import { ocrWritingRequest } from "../../../api/ai";

export default function WonGoJiImageUploader({ onRecognized, rows, setRows }) {
  const canvasRef = useRef(null);
  const [imageUrl, setImageUrl] = useState("");
  const [file, setFile] = useState(null);
  const [corners, setCorners] = useState([]);
  const [rotation, setRotation] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => imageUrl && URL.revokeObjectURL(imageUrl), [imageUrl]);
  useEffect(() => {
    if (!imageUrl) return;
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      const swapped = rotation % 180 !== 0;
      canvas.width = swapped ? image.height : image.width;
      canvas.height = swapped ? image.width : image.height;
      const ctx = canvas.getContext("2d"); ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate(rotation * Math.PI / 180); ctx.drawImage(image, -image.width / 2, -image.height / 2); ctx.restore();
      corners.forEach((point, index) => { ctx.fillStyle = "#059669"; ctx.beginPath(); ctx.arc(point.x * canvas.width, point.y * canvas.height, 14, 0, 2 * Math.PI); ctx.fill(); ctx.fillStyle = "white"; ctx.fillText(String(index + 1), point.x * canvas.width - 3, point.y * canvas.height + 4); });
    };
    image.src = imageUrl;
  }, [imageUrl, rotation, corners]);
  const recognize = async () => {
    if (!file || corners.length !== 4) { setError("Vui lòng chọn ảnh và đánh dấu đủ 4 góc của giấy viết."); return; }
    setBusy(true); setError("");
    try { const canvas = canvasRef.current; const form = new FormData(); form.append("image", file); form.append("corners", JSON.stringify(corners.map((point) => [Math.round(point.x * canvas.width), Math.round(point.y * canvas.height)]))); form.append("rows", String(rows)); form.append("rotationDeg", String(rotation)); form.append("tiltDeg", String(tilt)); onRecognized(await ocrWritingRequest(form)); }
    catch { setError("Không thể nhận diện ảnh lúc này. Vui lòng kiểm tra dịch vụ OCR và thử lại."); }
    finally { setBusy(false); }
  };
  return <div className="space-y-4 rounded-2xl border bg-white p-5"><label className="block text-sm font-medium">Ảnh bài viết tay<input className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const next = event.target.files?.[0]; if (next) { setFile(next); setCorners([]); setImageUrl(URL.createObjectURL(next)); setError(""); } }} /></label>{imageUrl && <canvas ref={canvasRef} onClick={(event) => { if (corners.length === 4) return; const rect = event.currentTarget.getBoundingClientRect(); setCorners([...corners, { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }]); }} className="max-h-[520px] w-full cursor-crosshair rounded-lg border bg-gray-50 object-contain" />}<div className="flex flex-wrap items-center gap-3"><button type="button" onClick={() => setRotation((rotation + 90) % 360)} className="rounded-lg border px-3 py-2 text-sm">Xoay 90°</button><label className="text-sm">Nghiêng {tilt}°<input type="range" min="-10" max="10" value={tilt} onChange={(event) => setTilt(Number(event.target.value))} className="ml-2 align-middle" /></label><label className="text-sm">Số dòng<select value={rows} onChange={(event) => setRows(Number(event.target.value))} className="ml-2 rounded border p-2">{Array.from({ length: 40 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label><button type="button" onClick={() => setCorners([])} className="rounded-lg border px-3 py-2 text-sm">Đặt lại góc</button><span className="text-xs text-gray-500">Đã chọn {corners.length}/4 góc theo thứ tự TL, TR, BR, BL</span></div>{error && <p className="text-sm text-red-600">{error}</p>}<button type="button" disabled={busy} onClick={recognize} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Đang nhận diện..." : "Nhận diện chữ viết tay"}</button></div>;
}
