import React, { useEffect, useRef, useState } from "react";
import { ocrWritingRequest } from "../../../api/ai";

export default function WonGoJiImageUploader({ onRecognized, onRowsCountChange, rows, cols = 25, onColsCountChange, onBusyChange }) {
  const canvasRef = useRef(null);
  const requestIdRef = useRef(0);
  const [imageUrl, setImageUrl] = useState("");
  const [file, setFile] = useState(null);
  const [corners, setCorners] = useState([]);
  const [rotation, setRotation] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => { requestIdRef.current += 1; }, []);
  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl); }, [imageUrl]);
  useEffect(() => {
    if (!imageUrl) return;
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const swapped = rotation % 180 !== 0;
      canvas.width = swapped ? image.height : image.width;
      canvas.height = swapped ? image.width : image.height;
      const ctx = canvas.getContext("2d");
      ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate((rotation + tilt) * Math.PI / 180); ctx.drawImage(image, -image.width / 2, -image.height / 2); ctx.restore();
      corners.forEach((point, index) => { ctx.fillStyle = "#059669"; ctx.beginPath(); ctx.arc(point.x * canvas.width, point.y * canvas.height, 14, 0, 2 * Math.PI); ctx.fill(); ctx.fillStyle = "white"; ctx.fillText(String(index + 1), point.x * canvas.width - 3, point.y * canvas.height + 4); });
    };
    image.src = imageUrl;
    return () => { image.onload = null; };
  }, [imageUrl, rotation, tilt, corners]);

  const chooseImage = (next) => {
    if (!next) return;
    requestIdRef.current += 1;
    onBusyChange?.(false);
    setBusy(false);
    setFile(next); setCorners([]); setImageUrl(URL.createObjectURL(next)); setError("");
  };
  const markCorner = (event) => {
    if (corners.length >= 4) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const cssWidth = rect.width - canvas.clientLeft * 2;
    const cssHeight = rect.height - canvas.clientTop * 2;
    const scale = Math.min(cssWidth / canvas.width, cssHeight / canvas.height);
    const renderedWidth = canvas.width * scale;
    const renderedHeight = canvas.height * scale;
    const offsetX = (cssWidth - renderedWidth) / 2;
    const offsetY = (cssHeight - renderedHeight) / 2;
    const originX = rect.left + canvas.clientLeft;
    const originY = rect.top + canvas.clientTop;
    const x = (event.clientX - originX - offsetX) / renderedWidth;
    const y = (event.clientY - originY - offsetY) / renderedHeight;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    setCorners((current) => current.length < 4 ? [...current, { x, y }] : current);
  };
  const recognize = async () => {
    if (!file || corners.length !== 4) { setError("Vui lòng chọn ảnh và đánh dấu đủ 4 góc của giấy viết."); return; }
    const requestId = ++requestIdRef.current;
    setBusy(true); onBusyChange?.(true); setError("");
    try {
      const canvas = canvasRef.current;
      const form = new FormData();
      form.append("image", file);
      form.append("corners", JSON.stringify(corners.map((point) => [Math.round(point.x * canvas.width), Math.round(point.y * canvas.height)])));
      form.append("rows", String(rows)); form.append("cols", String(cols)); form.append("rotationDeg", String(rotation)); form.append("tiltDeg", String(tilt));
      const result = await ocrWritingRequest(form);
      if (requestId === requestIdRef.current) onRecognized(result);
    } catch {
      if (requestId === requestIdRef.current) setError("Không thể nhận diện ảnh lúc này. Vui lòng kiểm tra dịch vụ OCR và thử lại.");
    } finally {
      if (requestId === requestIdRef.current) { setBusy(false); onBusyChange?.(false); }
    }
  };

  return <div className="space-y-4 rounded-2xl border bg-white p-5"><label className="block text-sm font-medium">Ảnh bài viết tay<input className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseImage(event.target.files?.[0])} /></label>{imageUrl && <canvas ref={canvasRef} onClick={markCorner} className="max-h-[520px] w-full cursor-crosshair rounded-lg border bg-gray-50 object-contain" />}<div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy} onClick={() => { setCorners([]); setRotation((value) => (value + 90) % 360); }} className="rounded-lg border px-3 py-2 text-sm">Xoay 90°</button><label className="text-sm">Nghiêng {tilt}°<input type="range" min="-10" max="10" value={tilt} onChange={(event) => { setCorners([]); setTilt(Number(event.target.value)); }} className="ml-2 align-middle" /></label><label className="text-sm">Số dòng<select disabled={busy} value={rows} onChange={(event) => onRowsCountChange(Number(event.target.value))} className="ml-2 rounded border p-2">{Array.from({ length: 40 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label><label className="text-sm">Số cột<select disabled={busy} value={cols} onChange={(event) => onColsCountChange?.(Number(event.target.value))} className="ml-2 rounded border p-2">{[20, 25].map((n) => <option key={n} value={n}>{n}</option>)}</select></label><button type="button" disabled={busy || corners.length === 0} onClick={() => setCorners([])} aria-label="Xóa các điểm đã đánh dấu" className="rounded-lg border px-3 py-2 text-sm">Xóa điểm</button><span className="text-xs text-gray-500">Đã chọn {corners.length}/4 góc theo thứ tự TL, TR, BR, BL</span></div>{error && <p className="text-sm text-red-600">{error}</p>}<button type="button" disabled={busy} onClick={recognize} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Đang nhận diện..." : "Nhận diện chữ viết tay"}</button></div>;
}
