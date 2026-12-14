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
  onImportPageQuestions,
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
  const transcriptPdfRef = useRef(null);
  const examPdfRef = useRef(null);
  const transcriptPageRef = useRef(1);
  const examPageRef = useRef(1);
  const [documentMode, setDocumentMode] = useState("exam");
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
      examPdfRef.current?.destroy();
      transcriptPdfRef.current?.destroy();
    };
  }, []);

  async function renderPage(pdf, number, scale = zoom, loadSession = pdfLoadSessionRef.current) {
    const renderId = ++renderRef.current;
    renderingTaskRef.current?.cancel();
    setRendering(true);
    try {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale });
      if (!mountedRef.current || pdfLoadSessionRef.current !== loadSession || renderRef.current !== renderId) return;
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      renderingTaskRef.current = page.render({ canvasContext: context, viewport });
      await renderingTaskRef.current.promise;
      if (mountedRef.current && pdfLoadSessionRef.current === loadSession && renderRef.current === renderId) setSelection(null);
    } catch (cause) {
      if (cause?.name !== "RenderingCancelledException") throw cause;
    } finally {
      if (mountedRef.current && pdfLoadSessionRef.current === loadSession && renderRef.current === renderId) setRendering(false);
    }
  }

  async function loadPdf(file, mode = "exam") {
    setError("");
    setMessage("");
    if (!file) return;
    setRendering(true);
    const loadId = ++pdfLoadSessionRef.current;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (!mountedRef.current || pdfLoadSessionRef.current !== loadId) return;
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      if (!mountedRef.current || pdfLoadSessionRef.current !== loadId) {
        await pdf.destroy();
        return;
      }
      if (mode === "transcript") {
        transcriptPdfRef.current?.destroy();
        transcriptPdfRef.current = pdf;
        transcriptPageRef.current = 1;
      } else {
        examPdfRef.current?.destroy();
        examPdfRef.current = pdf;
        examPageRef.current = 1;
      }
      pdfRef.current = pdf;
      setDocumentMode(mode);
      setPageNumber(1);
      setPageCount(pdf.numPages);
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
    if (documentMode === "transcript") transcriptPageRef.current = next;
    else examPageRef.current = next;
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
    return runAction(async (isCurrent) => {
      const blob = await new Promise((resolve) => cropCanvas().toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Không thể tạo ảnh từ vùng đã chọn.");
      const uploaded = await uploadImage(new File([blob], `topik-question-${Date.now()}.png`, { type: "image/png" }));
      if (isCurrent()) onApplyQuestionImage(uploaded);
      return "Đã lưu ảnh và gắn vào câu hỏi hiện tại.";
    });
  }

  async function scanPage() {
    return runAction(async (isCurrent) => {
      if (!canvasRef.current) throw new Error("Vui lòng mở tệp đề thi PDF trước.");
      const imageBase64 = canvasRef.current.toDataURL("image/png").split(",")[1];
      const data = await ocrTopikQuestionRequest({ imageBase64, mimeType: "image/png", mode: "page", defaultSection, strictSection });
      if (isCurrent()) onImportPageQuestions(data.questions ?? []);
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

  async function switchDocumentMode(mode) {
    const pdf = mode === "transcript" ? transcriptPdfRef.current : examPdfRef.current;
    setDocumentMode(mode);
    if (!pdf) {
      setPageNumber(1);
      setPageCount(0);
      setSelection(null);
      return;
    }
    pdfRef.current = pdf;
    const page = mode === "transcript" ? transcriptPageRef.current : examPageRef.current;
    setPageNumber(page);
    setPageCount(pdf.numPages);
    try { await renderPage(pdf, page); } catch {
      if (mountedRef.current) setError("Không thể hiển thị trang PDF.");
    }
  }

  async function scanTranscript(region) {
    return runAction(async (isCurrent) => {
      const sourceCanvas = region ? cropCanvas() : canvasRef.current;
      if (!sourceCanvas) throw new Error("Vui lòng mở PDF lời thoại trước.");
      const imageBase64 = sourceCanvas.toDataURL("image/png").split(",")[1];
      const data = await parseTopikScriptsRequest({ pages: [{ imageBase64, mimeType: "image/png" }] });
      const applied = isCurrent() ? onApplyScripts(data.scripts ?? []) : 0;
      return applied > 0 ? `Đã ghép lời thoại vào ${applied} câu nghe.` : "";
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
      {defaultSection === "listening" && <div className="flex gap-2">
        <button type="button" onClick={() => switchDocumentMode(documentMode === "transcript" ? "exam" : "transcript")} className="rounded-lg border px-3 py-2 text-xs font-semibold">{documentMode === "transcript" ? "Quay lại PDF đề" : "Mở PDF lời thoại"}</button>
      </div>}
      <label className="block text-xs font-semibold text-gray-700">{documentMode === "transcript" ? "PDF lời thoại (Transcript)" : "PDF đề thi"}
        <input type="file" accept="application/pdf,.pdf" onChange={(event) => loadPdf(event.target.files?.[0], documentMode)} className="mt-2 block w-full text-xs" />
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
        {documentMode === "transcript" ? <>
          <button type="button" disabled={busy || rendering || !pageCount} onClick={() => scanTranscript(true)} className="rounded-xl bg-emerald-800 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Quét vùng lời thoại</button>
          <button type="button" disabled={busy || rendering || !pageCount} onClick={() => scanTranscript(false)} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Quét lời thoại trang này</button>
        </> : <>
          <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={scanRegion} className="rounded-xl bg-emerald-800 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Quét vùng vào câu hiện tại</button>
          <button type="button" disabled={busy || rendering || !pageCount || !currentQuestion} onClick={saveRegionImage} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Lưu vùng thành ảnh câu hỏi</button>
          <button type="button" disabled={busy || rendering || !pageCount} onClick={scanPage} className="rounded-xl border px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Quét cả trang</button>
        </>}
        {documentMode === "exam" && <label className="cursor-pointer rounded-xl border px-3 py-2.5 text-center text-xs font-semibold">PDF đáp án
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
