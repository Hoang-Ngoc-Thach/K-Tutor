import React, { useRef, useState } from "react";
import WonGoJiImageUploader from "../../components/user/topik/WonGoJiImageUploader";
import WonGoJiMatrix from "../../components/user/topik/WonGoJiMatrix";
import { gradeWritingRequest } from "../../api/ai";
import { gradeTopikWritingAnswerRequest } from "../../api/topikExams";

const PROMPTS = { 51: "빈칸 (ㄱ), (ㄴ)에 들어갈 말을 쓰십시오.", 52: "빈칸 (ㄱ), (ㄴ)에 들어갈 말을 쓰십시오.", 53: "다음 그래프를 보고 200~300자로 글을 쓰십시오. (단, 제목은 쓰지 마십시오.)", 54: "현대 사회에서 개인의 행복을 위해 필요한 조건은 무엇인지 자신의 생각을 쓰십시오." };
const blankRows = (count, cols = 25) => Array.from({ length: count }, () => Array(cols).fill(""));
const toAnswerText = (matrix) => matrix.map((row) => {
  const indented = row[0]?.startsWith(" ");
  const line = row.join("").replace(/\s+/g, " ").trim();
  return line ? `${indented ? "  " : ""}${line}` : "";
}).filter(Boolean).join("\n");

export default function TopikWritingPage({ examId, question, onBack }) {
  const initialQuestionNumber = question?.writingType ?? 53;
  const [questionNumber, setQuestionNumber] = useState(initialQuestionNumber);
  const [promptText, setPromptText] = useState(question?.text ?? PROMPTS[initialQuestionNumber]);
  const [blankAnswers, setBlankAnswers] = useState({ first: "", second: "" });
  const [mode, setMode] = useState("direct");
  const [ocrRowCount, setOcrRowCount] = useState(12);
  const [ocrColCount, setOcrColCount] = useState(25);
  const [rows, setRows] = useState(blankRows(12));
  const [flags, setFlags] = useState([]);
  const [alignWarning, setAlignWarning] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [error, setError] = useState("");
  const gradeRequestIdRef = useRef(0);

  const invalidateGrade = () => { gradeRequestIdRef.current += 1; setBusy(false); setResult(null); setError(""); };
  const editQuestion = (value) => { invalidateGrade(); setQuestionNumber(value); setPromptText(PROMPTS[value]); };
  const editPrompt = (value) => { invalidateGrade(); setPromptText(value); };
  const editRows = (value) => { invalidateGrade(); setRows(value); setFlags([]); };
  const resizeDraft = (nextCount) => {
    if (nextCount === rows.length) return;
    if (nextCount < rows.length && rows.slice(nextCount).some((row) => row.some((cell) => cell.trim()))) {
      if (!window.confirm("Các dòng cuối có nội dung. Bạn có chắc muốn xóa chúng không?")) return;
    }
    invalidateGrade();
    setOcrRowCount(nextCount);
    setRows((current) => nextCount > current.length
      ? [...current, ...blankRows(nextCount - current.length, ocrColCount)]
      : current.slice(0, nextCount));
    setFlags((current) => current.filter((flag) => flag.row < nextCount));
  };
  const resizeCols = (nextCols) => {
    if (nextCols === ocrColCount) return;
    if (nextCols < ocrColCount && rows.some((row) => row.slice(nextCols).some((cell) => cell.trim()))) {
      if (!window.confirm("Các cột cuối có nội dung. Bạn có chắc muốn xóa chúng không?")) return;
    }
    invalidateGrade();
    setOcrColCount(nextCols);
    setRows((current) => current.map((row) => nextCols > row.length
      ? [...row, ...Array(nextCols - row.length).fill("")]
      : row.slice(0, nextCols)));
    setFlags((current) => current.filter((flag) => flag.column < nextCols));
  };
  const receiveOcr = (ocr) => {
    if (rows.some((row) => row.some((cell) => cell.trim())) && !window.confirm("Ma trận hiện đang có nội dung. Bạn có muốn thay thế bằng kết quả nhận diện OCR không?")) return;
    invalidateGrade();
    setRows(ocr.rows); setOcrRowCount(ocr.rows.length);
    if (ocr.rows[0]?.length) setOcrColCount(ocr.rows[0].length);
    setFlags((ocr.flags || []).flatMap((item, row) => Array.isArray(item) ? item.map((flag) => ({ ...flag, row })) : [item]));
    setAlignWarning(ocr.alignWarning);
  };
  const answerLength = Array.from([51, 52].includes(questionNumber)
    ? [blankAnswers.first, blankAnswers.second].join("\n")
    : rows.map((row) => row.join("")).join("\n").trim()).length;
  const submit = async () => {
    const answerText = [51, 52].includes(questionNumber)
      ? `(ㄱ) ${blankAnswers.first.trim()}\n(ㄴ) ${blankAnswers.second.trim()}`
      : toAnswerText(rows);
    const hasText = [51, 52].includes(questionNumber)
      ? Boolean(blankAnswers.first.trim() || blankAnswers.second.trim())
      : Boolean(answerText.trim());
    if (!hasText) {
      setResult({
        score: 0,
        maxScore: ({ 51: 10, 52: 10, 53: 30, 54: 50 })[questionNumber],
        criteria: [],
        overallFeedbackVi: "Bạn chưa làm câu này. Điểm câu hỏi là 0.",
        corrections: [],
        modelEssay: question?.modelEssay ?? "",
      });
      setError("");
      return;
    }
    if (answerText.length > 5000) {
      setError("Bài viết không được vượt quá 5000 ký tự.");
      return;
    }
    const requestId = ++gradeRequestIdRef.current;
    const snapshot = { questionNumber, promptText, answerText };
    setBusy(true); setError("");
    try {
      const response = examId && question
        ? await gradeTopikWritingAnswerRequest(examId, question.id, answerText)
        : await gradeWritingRequest(snapshot);
      if (requestId === gradeRequestIdRef.current) setResult(response);
    } catch {
      if (requestId === gradeRequestIdRef.current) setError("Không thể chấm bài lúc này. Vui lòng thử lại sau.");
    } finally {
      if (requestId === gradeRequestIdRef.current) setBusy(false);
    }
  };

  return <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
    <header><p className="text-sm font-semibold text-emerald-700">TOPIK II · 쓰기</p><h1 className="mt-1 text-3xl font-bold text-gray-900">Luyện viết câu {questionNumber}</h1><p className="mt-2 text-sm text-gray-600">Viết trực tiếp trên ô vuông hoặc tải ảnh bài viết tay để nhận diện và chỉnh sửa.</p>{onBack && <button type="button" onClick={onBack} className="mt-3 rounded-xl border px-4 py-2 text-sm font-semibold text-gray-700">Quay lại đề thi</button>}</header>
    <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm md:grid-cols-[180px_1fr]">
      <label className="text-sm font-medium">C&#226;u h&#7887;i<select value={questionNumber} disabled={Boolean(question)} onChange={(event) => editQuestion(Number(event.target.value))} className="mt-2 block w-full rounded-xl border p-3 disabled:bg-gray-50"><option value={51}>C&#226;u 51 &#183; &#272;i&#7873;n ch&#7895; tr&#7889;ng</option><option value={52}>C&#226;u 52 &#183; &#272;i&#7873;n ch&#7895; tr&#7889;ng</option><option value={53}>C&#226;u 53 &#183; 30 &#273;i&#7875;m</option><option value={54}>C&#226;u 54 &#183; 50 &#273;i&#7875;m</option></select></label>
      {(!question?.imageUrl || promptText.trim() || question?.writingInfo?.trim()) && <label className="text-sm font-medium">&#272;&#7873; b&#224;i{!question && ""}<textarea value={promptText} readOnly={Boolean(question)} onChange={(event) => editPrompt(event.target.value)} maxLength={3000} rows={3} className="mt-2 block w-full rounded-xl border p-3 font-normal read-only:bg-gray-50" />{question?.writingInfo && <span className="mt-2 block whitespace-pre-wrap text-sm text-gray-600">{question.writingInfo}</span>}</label>}
    </section>
    {question?.imageUrl && <img src={question.imageUrl} alt="Biểu đồ hoặc hình minh họa câu viết" className="max-h-96 w-full rounded-xl border border-gray-200 bg-white object-contain p-3" />}
    {[51, 52].includes(questionNumber) ? <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm sm:grid-cols-2"><label className="text-sm font-semibold text-gray-700">(ㄱ)<input value={blankAnswers.first} onChange={(event) => { invalidateGrade(); setBlankAnswers((current) => ({ ...current, first: event.target.value })); }} maxLength={1000} className="mt-2 w-full rounded-xl border p-3 font-normal" /></label><label className="text-sm font-semibold text-gray-700">(ㄴ)<input value={blankAnswers.second} onChange={(event) => { invalidateGrade(); setBlankAnswers((current) => ({ ...current, second: event.target.value })); }} maxLength={1000} className="mt-2 w-full rounded-xl border p-3 font-normal" /></label></section> : <>
    <div className="flex gap-2"><button onClick={() => { setOcrBusy(false); setMode("direct"); }} className={`rounded-xl px-4 py-2 text-sm ${mode === "direct" ? "bg-emerald-600 text-white" : "bg-white text-gray-700"}`}>Nhập ô vuông 원고지</button><button onClick={() => setMode("photo")} className={`rounded-xl px-4 py-2 text-sm ${mode === "photo" ? "bg-emerald-600 text-white" : "bg-white text-gray-700"}`}>Tải ảnh viết tay</button></div>
    {mode === "photo" && <WonGoJiImageUploader rows={ocrRowCount} onRowsCountChange={resizeDraft} cols={ocrColCount} onColsCountChange={resizeCols} onBusyChange={setOcrBusy} onRecognized={receiveOcr} />}
    {alignWarning && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Khung ô vuông chưa được căn chỉnh rõ. Vui lòng kiểm tra và sửa nội dung nhận diện.</p>}
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
      <label htmlFor="draft-row-count" className="text-sm font-medium text-gray-700">Số dòng bài viết: {rows.length}</label>
      <select id="draft-row-count" value={rows.length} onChange={(event) => resizeDraft(Number(event.target.value))} disabled={ocrBusy || busy} className="rounded-lg border px-3 py-2 text-sm">
        {Array.from({ length: 40 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count} dòng</option>)}
      </select>
      <button type="button" onClick={() => resizeDraft(Math.min(40, rows.length + 4))} disabled={rows.length >= 40 || ocrBusy || busy} className="rounded-lg border px-3 py-2 text-sm text-emerald-700 disabled:opacity-50">+4 dòng</button>
      <label htmlFor="draft-col-count" className="ml-2 text-sm font-medium text-gray-700">Số cột:</label>
      <select id="draft-col-count" value={ocrColCount} onChange={(event) => resizeCols(Number(event.target.value))} disabled={ocrBusy || busy} className="rounded-lg border px-3 py-2 text-sm">
        {[20, 25].map((count) => <option key={count} value={count}>{count} cột</option>)}
      </select>
    </div>
    <WonGoJiMatrix rows={rows} onChange={editRows} flags={flags} disabled={ocrBusy || busy} />
    {question && <p className="text-sm text-gray-600">Số ký tự: {answerLength}</p>}
    </>}
    {error && <p className="text-sm text-red-600">{error}</p>}<button onClick={submit} disabled={busy || ocrBusy} className="rounded-xl bg-emerald-700 px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Đang chấm bài..." : "Nộp bài chấm điểm AI"}</button>
    {result && <section className="space-y-5 rounded-2xl bg-white p-6 shadow-sm"><div><p className="text-sm text-gray-500">Điểm AI</p><p className="text-4xl font-bold text-emerald-700">{result.score}<span className="text-lg text-gray-400"> / {result.maxScore}</span></p></div><div className="grid gap-3 md:grid-cols-2">{result.criteria.map((item, index) => <article key={`${item.name}-${index}`} className="rounded-xl border p-4"><div className="flex justify-between font-semibold"><span>{item.name}</span><span>{item.score}/{item.maxScore}</span></div><p className="mt-2 text-sm text-gray-600">{item.commentVi}</p></article>)}</div><div><h2 className="font-semibold">Nhận xét chung</h2><p className="mt-1 text-sm text-gray-700">{result.overallFeedbackVi}</p></div><div><h2 className="font-semibold">Gợi ý sửa câu</h2>{result.corrections.map((item, index) => <p key={index} className="mt-2 rounded-lg bg-gray-50 p-3 text-sm"><span className="text-red-700">{item.original}</span> → <span className="font-semibold text-emerald-700">{item.corrected}</span><br />{item.explanationVi}</p>)}</div><div><h2 className="font-semibold">Bài tham khảo</h2><p className="mt-2 whitespace-pre-wrap rounded-xl bg-gray-50 p-4 text-sm leading-7">{result.modelEssay}</p></div></section>}
  </div>;
}
