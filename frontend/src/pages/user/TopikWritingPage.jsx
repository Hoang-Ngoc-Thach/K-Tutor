import React, { useState } from "react";
import WonGoJiImageUploader from "../../components/user/topik/WonGoJiImageUploader";
import WonGoJiMatrix from "../../components/user/topik/WonGoJiMatrix";
import { gradeWritingRequest } from "../../api/ai";

const PROMPTS = { 53: "다음 그래프를 보고 200~300자로 글을 쓰십시오. (단, 제목은 쓰지 마십시오.)", 54: "현대 사회에서 개인의 행복을 위해 필요한 조건은 무엇인지 자신의 생각을 쓰십시오." };
const blankRows = (count) => Array.from({ length: count }, () => Array(25).fill(""));

export default function TopikWritingPage() {
  const [questionNumber, setQuestionNumber] = useState(53);
  const [promptText, setPromptText] = useState(PROMPTS[53]);
  const [mode, setMode] = useState("direct");
  const [rowCount, setRowCount] = useState(12);
  const [rows, setRows] = useState(blankRows(12));
  const [flags, setFlags] = useState([]);
  const [alignWarning, setAlignWarning] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const receiveOcr = (ocr) => { setRows(ocr.rows); setRowCount(ocr.rows.length); setFlags((ocr.flags || []).flatMap((list, row) => list.map((item) => ({ ...item, row })))); setAlignWarning(ocr.alignWarning); setResult(null); };
  const submit = async () => {
    const answerText = rows.map((row) => { const indented = row[0] === "　"; const line = row.join("").replace(/　/g, " ").replace(/\s+/g, " ").trim(); return line ? `${indented ? "  " : ""}${line}` : ""; }).filter(Boolean).join("\n");
    if (!answerText) { setError("Vui lòng nhập nội dung bài viết trước khi nộp."); return; }
    setBusy(true); setError("");
    try { setResult(await gradeWritingRequest({ questionNumber, promptText, answerText })); }
    catch { setError("Không thể chấm bài lúc này. Vui lòng thử lại sau."); }
    finally { setBusy(false); }
  };
  return <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
    <header><p className="text-sm font-semibold text-emerald-700">TOPIK II · 쓰기</p><h1 className="mt-1 text-3xl font-bold text-gray-900">Luyện viết câu 53/54</h1><p className="mt-2 text-sm text-gray-600">Viết trực tiếp trên ô vuông hoặc tải ảnh bài viết tay để nhận diện và chỉnh sửa.</p></header>
    <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm md:grid-cols-[180px_1fr]"><label className="text-sm font-medium">Câu hỏi<select value={questionNumber} onChange={(event) => { const n = Number(event.target.value); setQuestionNumber(n); setPromptText(PROMPTS[n]); setResult(null); }} className="mt-2 block w-full rounded-xl border p-3"><option value={53}>Câu 53 · 30 điểm</option><option value={54}>Câu 54 · 50 điểm</option></select></label><label className="text-sm font-medium">Đề bài (có thể chỉnh sửa)<textarea value={promptText} onChange={(event) => setPromptText(event.target.value)} maxLength={3000} rows={3} className="mt-2 block w-full rounded-xl border p-3 font-normal" /></label></section>
    <div className="flex gap-2"><button onClick={() => setMode("direct")} className={`rounded-xl px-4 py-2 text-sm ${mode === "direct" ? "bg-emerald-600 text-white" : "bg-white text-gray-700"}`}>Nhập ô vuông 원고지</button><button onClick={() => setMode("photo")} className={`rounded-xl px-4 py-2 text-sm ${mode === "photo" ? "bg-emerald-600 text-white" : "bg-white text-gray-700"}`}>Tải ảnh viết tay</button></div>
    {mode === "photo" && <WonGoJiImageUploader rows={rowCount} setRows={(value) => { setRowCount(value); setRows(blankRows(value)); setFlags([]); }} onRecognized={receiveOcr} />}
    {alignWarning && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Khung ô vuông chưa được căn chỉnh rõ. Vui lòng kiểm tra và sửa nội dung nhận diện.</p>}
    <WonGoJiMatrix rows={rows} onChange={(value) => { setRows(value); setRowCount(value.length); setFlags([]); }} flags={flags} />
    {error && <p className="text-sm text-red-600">{error}</p>}<button onClick={submit} disabled={busy} className="rounded-xl bg-emerald-700 px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Đang chấm bài..." : "Nộp bài chấm điểm AI"}</button>
    {result && <section className="space-y-5 rounded-2xl bg-white p-6 shadow-sm"><div><p className="text-sm text-gray-500">Điểm AI</p><p className="text-4xl font-bold text-emerald-700">{result.score}<span className="text-lg text-gray-400"> / {result.maxScore}</span></p></div><div className="grid gap-3 md:grid-cols-2">{result.criteria.map((item, index) => <article key={`${item.name}-${index}`} className="rounded-xl border p-4"><div className="flex justify-between font-semibold"><span>{item.name}</span><span>{item.score}/{item.maxScore}</span></div><p className="mt-2 text-sm text-gray-600">{item.commentVi}</p></article>)}</div><div><h2 className="font-semibold">Nhận xét chung</h2><p className="mt-1 text-sm text-gray-700">{result.overallFeedbackVi}</p></div><div><h2 className="font-semibold">Gợi ý sửa câu</h2>{result.corrections.map((item, index) => <p key={index} className="mt-2 rounded-lg bg-gray-50 p-3 text-sm"><span className="text-red-700">{item.original}</span> → <span className="font-semibold text-emerald-700">{item.corrected}</span><br />{item.explanationVi}</p>)}</div><div><h2 className="font-semibold">Bài tham khảo</h2><p className="mt-2 whitespace-pre-wrap rounded-xl bg-gray-50 p-4 text-sm leading-7">{result.modelEssay}</p></div></section>}
  </div>;
}
