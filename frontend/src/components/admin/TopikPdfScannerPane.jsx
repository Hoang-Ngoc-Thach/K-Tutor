import React, { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  getAiErrorMessage,
  ocrTopikQuestionRequest,
  parseTopikAnswersRequest,
  parseTopikScriptsRequest,
} from "../../api/ai";
import { ApiError } from "../../api/client";
import { uploadImage } from "../../api/uploads";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export default function TopikPdfScannerPane({
  currentQuestion,
  defaultSection,
  strictSection = false,
  onApplySingleQuestion,
  onApplyQuestionImage,
  onApplyQuestionField,
  onApplyAnswers,
  onApplyScripts,
}) {
  const canvasRef = useRef(null);
  const mountedRef = useRef(true);
  const pdfLoadSessionRef = useRef(0);
  const actionSessionRef = useRef(0);
  const renderRef = useRef(0);
  const renderingTaskRef = useRef(null);
  const pdfRef = useRef(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1.25);
  const [selection, setSelection] = useState(null);
  const [dragStart, setDragStart] = useState(null);
  const [busy, setBusy] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pdfLoadSessionRef.current += 1;
      actionSessionRef.current += 1;
      renderingTaskRef.current?.cancel();
      pdfRef.current?.destroy();
    };
  }, []);
  //vẽ nội dung từng trang PDF lên Canvas bằng thư viện PDF.js.
  async function renderPage(pdf, number, scale = zoom, loadSession = pdfLoadSessionRef.current) {
    const renderId = ++renderRef.current;
    renderingTaskRef.current?.cancel();
    setRendering(true);
    try {
      const page = await pdf.getPage(number);
      //lấy viewport để set kích thước
      const viewport = page.getViewport({ scale });
      if (!mountedRef.current || pdfLoadSessionRef.current !== loadSession || renderRef.current !== renderId) return;
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      //vẽ trang PDF lên canvas
      renderingTaskRef.current = page.render({ canvasContext: context, viewport });
      await renderingTaskRef.current.promise;
      if (mountedRef.current && pdfLoadSessionRef.current === loadSession && renderRef.current === renderId) setSelection(null);
    } catch (cause) {
      if (cause?.name !== "RenderingCancelledException") throw cause;
    } finally {
      if (mountedRef.current && pdfLoadSessionRef.current === loadSession && renderRef.current === renderId) setRendering(false);
    }
  }

  //đọc tệp PDF và hiển thị trang đầu tiên trên canvas
  async function loadPdf(file) {
    setError("");
    setMessage("");
    if (!file) return;
    setRendering(true);
    const loadId = ++pdfLoadSessionRef.current;
    try {
      //chuyển dữ liệu thành mảng byte để PDF.js có thể đọc được
      const data = new Uint8Array(await file.arrayBuffer());
      if (!mountedRef.current || pdfLoadSessionRef.current !== loadId) return;
      //Tải PDF bằng PDF.js
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      if (!mountedRef.current || pdfLoadSessionRef.current !== loadId) {
        await pdf.destroy();
        return;
      }
      pdfRef.current?.destroy();
      pdfRef.current = pdf;
      setPageNumber(1);
      setPageCount(pdf.numPages);
      //vẽ pdf lên canvas
      await renderPage(pdf, 1, zoom, loadId);
    } catch {
      if (mountedRef.current && pdfLoadSessionRef.current === loadId) {
        setRendering(false);
        setError("Không thể mở tệp PDF này.");
      }
    }
  }

  async function changePage(next) {
    if (!pdfRef.current || next < 1 || next > pageCount) return;
    setPageNumber(next);
    try { await renderPage(pdfRef.current, next); } catch {
      if (mountedRef.current) setError("Không thể hiển thị trang PDF.");
    }
  }

  function pointerPosition(event) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  }

  function onPointerDown(event) {
    if (!canvasRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointerPosition(event);
    setDragStart(point); //lưu vị trí kéo
    //tạo vùng chọn bắt đầu
    setSelection({ left: point.x, top: point.y, width: 0, height: 0 });
  }

  function onPointerMove(event) {
    if (!dragStart) return;
    const point = pointerPosition(event);
    setSelection({
      //Lấy tọa độ nhỏ hơn làm cạnh trái.
      left: Math.min(dragStart.x, point.x), top: Math.min(dragStart.y, point.y),
      //Lấy độ dài tuyệt đối làm chiều rộng và chiều cao.
      width: Math.abs(point.x - dragStart.x), height: Math.abs(point.y - dragStart.y),
    });
  }

  function onPointerUp() { setDragStart(null); }

  function cropCanvas() {
    const canvas = canvasRef.current;
    if (!canvas || !selection || selection.width < 0.005 || selection.height < 0.005) {
      throw new Error("Vui lòng kéo chọn một vùng trên trang PDF.");
    }
    const x = Math.round(selection.left * canvas.width);
    const y = Math.round(selection.top * canvas.height);
    const width = Math.max(1, Math.round(selection.width * canvas.width));
    const height = Math.max(1, Math.round(selection.height * canvas.height));
    const cropped = document.createElement("canvas");
    cropped.width = width;
    cropped.height = height;
    cropped.getContext("2d").drawImage(canvas, x, y, width, height, 0, 0, width, height);
    return cropped;
  }

  async function runAction(action) {
    const requestId = ++actionSessionRef.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await action(() => mountedRef.current && actionSessionRef.current === requestId);
      if (mountedRef.current && actionSessionRef.current === requestId && result) setMessage(result);
    } catch (cause) {
      if (mountedRef.current && actionSessionRef.current === requestId) {
        if (cause instanceof ApiError) {
          setError(cause.status === 403 ? "Bạn không có quyền sử dụng công cụ quét PDF." : getAiErrorMessage(cause));
        } else {
          setError(cause.message || "Không thể xử lý PDF.");
        }
      }
    } finally {
      if (mountedRef.current && actionSessionRef.current === requestId) setBusy(false);
    }
  }

  async function scanRegion() {
    const targetQuestionId = currentQuestion?.id;
    return runAction(async (isCurrent) => {
      const imageBase64 = cropCanvas().toDataURL("image/png").split(",")[1];
      const data = await ocrTopikQuestionRequest({ imageBase64, mimeType: "image/png", mode: "single", defaultSection, strictSection });
      if (isCurrent()) onApplySingleQuestion(targetQuestionId, data.questions?.[0]);
      return "Đã điền dữ liệu vào câu hỏi hiện tại.";
    });
  }

  async function saveRegionImage() {
    const targetQuestionId = currentQuestion?.id;
    return runAction(async (isCurrent) => {
      const blob = await new Promise((resolve) => cropCanvas().toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Không thể tạo ảnh từ vùng đã chọn.");
      const uploaded = await uploadImage(new File([blob], `topik-question-${Date.now()}.png`, { type: "image/png" }));
      if (isCurrent()) onApplyQuestionImage(targetQuestionId, uploaded);
      return "Đã lưu ảnh và gắn vào câu hỏi hiện tại.";
    });
  }

  async function scanQuestionField(field) {
    const targetQuestionId = currentQuestion?.id;
    if (!targetQuestionId) return;
    return runAction(async (isCurrent) => {
      const imageBase64 = cropCanvas().toDataURL("image/png").split(",")[1];
      const data = await ocrTopikQuestionRequest({ imageBase64, mimeType: "image/png", mode: "single", defaultSection, strictSection });
      const value = data.questions?.[0]?.[field];
      if (!String(value ?? "").trim()) throw new Error(field === "text" ? "Không đọc được đề bài trong vùng đã chọn." : "Không đọc được nội dung câu hỏi trong vùng đã chọn.");
      if (isCurrent()) onApplyQuestionField(targetQuestionId, field, value);
      return field === "text" ? "Đã điền đề bài vào câu hỏi hiện tại." : "Đã điền nội dung câu hỏi vào câu hiện tại.";
    });
  }

  async function extractText(file) {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      const pages = [];
      for (let index = 1; index <= pdf.numPages; index += 1) {
        const page = await pdf.getPage(index);
        const content = await page.getTextContent();
        pages.push(content.items.map((item) => item.str).join(" "));
      }
      return pages.join("\n").trim();
    } finally { await pdf.destroy(); }
  }

  async function renderPdfPagesAsImages(file, maxPages = 10) {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      const count = Math.min(pdf.numPages, maxPages);
      const images = [];
      for (let index = 1; index <= count; index += 1) {
        const page = await pdf.getPage(index);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
        const imageBase64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
        images.push({ imageBase64, mimeType: "image/jpeg" });
      }
      return images;
    } finally {
      await pdf.destroy();
    }
  }

  async function importTextPdf(file) {
    if (!file) return;
    return runAction(async (isCurrent) => {
      const text = await extractText(file);
      const payload = text ? { text } : { pages: await renderPdfPagesAsImages(file) };
      if (!payload.text && (!payload.pages || payload.pages.length === 0)) {
        throw new Error("Không đọc được nội dung từ tệp PDF.");
      }
      const data = await parseTopikAnswersRequest(payload);
      const applied = isCurrent()
        ? onApplyAnswers(data.answers ?? [], defaultSection)
        : 0;
      return applied > 0 ? `Đã ghép ${applied} đáp án vào câu hỏi.` : "";
    });
  }

  async function scanTranscript() {
    const targetQuestionId = currentQuestion?.id;
    if (!targetQuestionId) return;
    return runAction(async (isCurrent) => {
      const sourceCanvas = cropCanvas();
      const imageBase64 = sourceCanvas.toDataURL("image/png").split(",")[1];
      const data = await parseTopikScriptsRequest({ pages: [{ imageBase64, mimeType: "image/png" }] });
      const scriptText = (data.scripts ?? []).map((item) => item.script).filter(Boolean).join("\n\n").trim();
      if (!scriptText) throw new Error("Không đọc được lời thoại từ vùng đã chọn.");
      if (isCurrent()) onApplyScripts(targetQuestionId, scriptText);
      return "Đã điền lời thoại vào câu hỏi hiện tại.";
    });
  }

  const regionStyle = selection ? {
    left: `${selection.left * 100}%`, top: `${selection.top * 100}%`,
    width: `${selection.width * 100}%`, height: `${selection.height * 100}%`,
  } : undefined;

  return (
    <aside className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm lg:sticky lg:top-4">
      <div>
        <h2 className="text-sm font-bold text-gray-900">Công cụ quét PDF TOPIK</h2>
        <p className="mt-1 text-xs text-gray-500">Kéo chuột trên trang để chọn câu hỏi hoặc hình minh họa.</p>
      </div>
      <label className="block text-xs font-semibold text-gray-700">Tệp PDF
        <input type="file" accept="application/pdf,.pdf" onChange={(event) => loadPdf(event.target.files?.[0])} className="mt-2 block w-full text-xs" />
      </label>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={pageNumber <= 1} onClick={() => changePage(pageNumber - 1)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Trang trước</button>
        <span className="text-xs text-gray-600">{pageCount ? `${pageNumber} / ${pageCount}` : "Chưa mở PDF"}</span>
        <button type="button" disabled={pageNumber >= pageCount} onClick={() => changePage(pageNumber + 1)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Trang sau</button>
        <button type="button" disabled={!pageCount} onClick={() => { const next = Math.max(0.5, zoom - 0.2); setZoom(next); void renderPage(pdfRef.current, pageNumber, next).catch(() => { if (mountedRef.current) setError("Không thể hiển thị trang PDF."); }); }} className="rounded-lg border px-3 py-2 text-xs">−</button>
        <button type="button" disabled={!pageCount} onClick={() => { const next = Math.min(3, zoom + 0.2); setZoom(next); void renderPage(pdfRef.current, pageNumber, next).catch(() => { if (mountedRef.current) setError("Không thể hiển thị trang PDF."); }); }} className="rounded-lg border px-3 py-2 text-xs">+</button>
      </div>
      <div className="relative min-h-[420px] max-h-[82vh] overflow-auto rounded-xl border bg-gray-100">
        <div className="relative inline-block min-w-full">
         
          <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} className="block h-auto max-w-full touch-none cursor-crosshair" />
          {selection && <div className="pointer-events-none absolute border-2 border-emerald-500 bg-emerald-300/20" style={regionStyle} />}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={scanRegion} className="rounded-xl bg-emerald-800 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Quét vùng vào câu hiện tại</button>
        <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={saveRegionImage} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Lưu vùng thành ảnh câu hỏi</button>
        {defaultSection === "listening" && (
          <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={scanTranscript} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-900 disabled:opacity-50">Quét vùng lời thoại</button>
        )}
        {(defaultSection === "reading" || defaultSection === "writing") && <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={() => scanQuestionField("text")} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Quét vùng đề bài</button>}
        {defaultSection === "writing" && <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={() => scanQuestionField("passage")} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Quét vùng nội dung</button>}
        {defaultSection !== "writing" && <label className="cursor-pointer rounded-xl border px-3 py-2.5 text-center text-xs font-semibold">PDF đáp án
          <input type="file" accept="application/pdf,.pdf" className="hidden" disabled={busy} onChange={(event) => importTextPdf(event.target.files?.[0])} />
        </label>}
      </div>
      {busy && <p role="status" className="text-xs text-emerald-800">Đang quét...</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {message && <p role="status" className="text-xs text-emerald-800">{message}</p>}
      {currentQuestion && <p className="text-[11px] text-gray-500">Đang chọn câu hỏi hiện tại trong trình biên tập.</p>}
    </aside>
  );
}
