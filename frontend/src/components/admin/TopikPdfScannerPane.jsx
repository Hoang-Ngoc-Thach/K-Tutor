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
  onApplySingleQuestion,
  onApplyQuestionImage,
  onImportPageQuestions,
  onApplyAnswers,
  onApplyScripts,
}) {
  const canvasRef = useRef(null);
  const mountedRef = useRef(true);
  const requestRef = useRef(0);
  const renderRef = useRef(0);
  const renderingTaskRef = useRef(null);
  const pdfRef = useRef(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1.25);
  const [selection, setSelection] = useState(null);
  const [dragStart, setDragStart] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestRef.current += 1;
      renderingTaskRef.current?.cancel();
      pdfRef.current?.destroy();
    };
  }, []);

  async function renderPage(pdf, number, scale = zoom) {
    const renderId = ++renderRef.current;
    renderingTaskRef.current?.cancel();
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale });
    if (!mountedRef.current || renderRef.current !== renderId) return;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    renderingTaskRef.current = page.render({ canvasContext: context, viewport });
    try {
      await renderingTaskRef.current.promise;
      if (mountedRef.current && renderRef.current === renderId) setSelection(null);
    } catch (cause) {
      if (cause?.name !== "RenderingCancelledException") throw cause;
    }
  }

  async function loadPdf(file) {
    setError("");
    setMessage("");
    if (!file) return;
    const loadId = ++requestRef.current;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (!mountedRef.current || requestRef.current !== loadId) return;
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      if (!mountedRef.current || requestRef.current !== loadId) {
        await pdf.destroy();
        return;
      }
      pdfRef.current?.destroy();
      pdfRef.current = pdf;
      setPageNumber(1);
      setPageCount(pdf.numPages);
      await renderPage(pdf, 1);
    } catch {
      if (mountedRef.current && requestRef.current === loadId) setError("Không thể mở tệp PDF này.");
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
    setDragStart(point);
    setSelection({ left: point.x, top: point.y, width: 0, height: 0 });
  }

  function onPointerMove(event) {
    if (!dragStart) return;
    const point = pointerPosition(event);
    setSelection({
      left: Math.min(dragStart.x, point.x), top: Math.min(dragStart.y, point.y),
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
    const requestId = ++requestRef.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await action();
      if (mountedRef.current && requestRef.current === requestId && result) setMessage(result);
    } catch (cause) {
      if (mountedRef.current && requestRef.current === requestId) {
        if (cause instanceof ApiError) {
          setError(cause.status === 403 ? "Bạn không có quyền sử dụng công cụ quét PDF." : getAiErrorMessage(cause));
        } else {
          setError(cause.message || "Không thể xử lý PDF.");
        }
      }
    } finally {
      if (mountedRef.current && requestRef.current === requestId) setBusy(false);
    }
  }

  async function scanRegion() {
    return runAction(async () => {
      const imageBase64 = cropCanvas().toDataURL("image/png").split(",")[1];
      const data = await ocrTopikQuestionRequest({ imageBase64, mimeType: "image/png", mode: "single", defaultSection });
      onApplySingleQuestion(data.questions?.[0]);
      return "Đã điền dữ liệu vào câu hỏi hiện tại.";
    });
  }

  async function saveRegionImage() {
    return runAction(async () => {
      const blob = await new Promise((resolve) => cropCanvas().toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Không thể tạo ảnh từ vùng đã chọn.");
      const uploaded = await uploadImage(new File([blob], `topik-question-${Date.now()}.png`, { type: "image/png" }));
      onApplyQuestionImage(uploaded);
      return "Đã lưu ảnh và gắn vào câu hỏi hiện tại.";
    });
  }

  async function scanPage() {
    return runAction(async () => {
      if (!canvasRef.current) throw new Error("Vui lòng mở tệp đề thi PDF trước.");
      const imageBase64 = canvasRef.current.toDataURL("image/png").split(",")[1];
      const data = await ocrTopikQuestionRequest({ imageBase64, mimeType: "image/png", mode: "page", defaultSection });
      onImportPageQuestions(data.questions ?? []);
      return `Đã nhập ${data.questions?.length ?? 0} câu từ trang hiện tại.`;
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

  async function importTextPdf(file, type) {
    if (!file) return;
    return runAction(async () => {
      const text = await extractText(file);
      if (!text) throw new Error("PDF không có lớp văn bản để trích xuất.");
      if (type === "answers") {
        const data = await parseTopikAnswersRequest(text);
        onApplyAnswers(data.answers ?? []);
        return `Đã ghép ${data.answers?.length ?? 0} đáp án theo số câu.`;
      }
      const data = await parseTopikScriptsRequest(text);
      onApplyScripts(data.scripts ?? []);
      return `Đã ghép ${data.scripts?.length ?? 0} lời thoại theo số câu.`;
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
      <label className="block text-xs font-semibold text-gray-700">Tệp đề thi PDF
        <input type="file" accept="application/pdf" onChange={(event) => loadPdf(event.target.files?.[0])} className="mt-2 block w-full text-xs" />
      </label>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={pageNumber <= 1} onClick={() => changePage(pageNumber - 1)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Trang trước</button>
        <span className="text-xs text-gray-600">{pageCount ? `${pageNumber} / ${pageCount}` : "Chưa mở PDF"}</span>
        <button type="button" disabled={pageNumber >= pageCount} onClick={() => changePage(pageNumber + 1)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Trang sau</button>
        <button type="button" disabled={!pageCount} onClick={() => { const next = Math.max(0.5, zoom - 0.2); setZoom(next); void renderPage(pdfRef.current, pageNumber, next).catch(() => { if (mountedRef.current) setError("Không thể hiển thị trang PDF."); }); }} className="rounded-lg border px-3 py-2 text-xs">−</button>
        <button type="button" disabled={!pageCount} onClick={() => { const next = Math.min(3, zoom + 0.2); setZoom(next); void renderPage(pdfRef.current, pageNumber, next).catch(() => { if (mountedRef.current) setError("Không thể hiển thị trang PDF."); }); }} className="rounded-lg border px-3 py-2 text-xs">+</button>
      </div>
      <div className="relative max-h-[65vh] overflow-auto rounded-xl border bg-gray-100">
        <div className="relative inline-block min-w-full">
          <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} className="block h-auto max-w-full touch-none cursor-crosshair" />
          {selection && <div className="pointer-events-none absolute border-2 border-emerald-500 bg-emerald-300/20" style={regionStyle} />}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={busy || !pageCount} onClick={scanRegion} className="rounded-xl bg-emerald-800 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Quét vùng vào câu hiện tại</button>
        <button type="button" disabled={busy || !pageCount} onClick={saveRegionImage} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Lưu vùng thành ảnh câu hỏi</button>
        <button type="button" disabled={busy || !pageCount} onClick={scanPage} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Quét cả trang</button>
        <label className="cursor-pointer rounded-xl border px-3 py-2.5 text-center text-xs font-semibold">Nhập PDF đáp án
          <input type="file" accept="application/pdf,.pdf" className="hidden" disabled={busy} onChange={(event) => importTextPdf(event.target.files?.[0], "answers")} />
        </label>
        <label className="cursor-pointer rounded-xl border px-3 py-2.5 text-center text-xs font-semibold sm:col-span-2">Nhập PDF lời thoại
          <input type="file" accept="application/pdf,.pdf" className="hidden" disabled={busy} onChange={(event) => importTextPdf(event.target.files?.[0], "scripts")} />
        </label>
      </div>
      {busy && <p role="status" className="text-xs text-emerald-800">Đang quét...</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {message && <p role="status" className="text-xs text-emerald-800">{message}</p>}
      {currentQuestion && <p className="text-[11px] text-gray-500">Đang chọn câu hỏi hiện tại trong trình biên tập.</p>}
    </aside>
  );
}
