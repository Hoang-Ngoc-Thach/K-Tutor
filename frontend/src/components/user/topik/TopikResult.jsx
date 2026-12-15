import React, { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, Volume2 } from "lucide-react";
import { OPTION_MARKS, formatDuration, sectionLabel } from "./topikUtils";

const SKILLS = [
  { id: "listening", label: "Nghe" },
  { id: "reading", label: "Đọc" },
  { id: "writing", label: "Viết" },
];
const EMPTY_QUESTIONS = [];
const questionNumber = (question, index) => question.section === "writing"
  ? ([51, 52, 53, 54].includes(Number(question.writingType)) ? Number(question.writingType) : 51 + index)
  : index + 1;

export default function TopikResult({ exam, answers, writingAnswers = {}, result, elapsedSec, onRetry }) {
  const audioRef = useRef(null);
  const playRequestIdRef = useRef(0);
  const [selectedId, setSelectedId] = useState(exam.questions[0]?.id ?? null);
  const [scriptOpen, setScriptOpen] = useState({});
  const [explanationOpen, setExplanationOpen] = useState({});
  const [playingId, setPlayingId] = useState(null);
  const questions = Array.isArray(exam.questions) ? exam.questions : EMPTY_QUESTIONS;
  const groups = useMemo(() => SKILLS.map((skill) => ({ ...skill, questions: questions.filter((q) => q.section === skill.id) })), [questions]);
  const selected = questions.find((question) => question.id === selectedId) ?? questions[0];
  const selectedGroupIndex = selected ? questions.filter((question) => question.section === selected.section).findIndex((question) => question.id === selected.id) : 0;
  const number = selected ? questionNumber(selected, selectedGroupIndex) : 0;
  const writingEvaluations = questions.map((question) => question.writingEvaluation).filter((evaluation) => evaluation && evaluation.maxScore > 0);
  const displayScore = result.total === 0 && writingEvaluations.length
    ? Math.round(writingEvaluations.reduce((sum, evaluation) => sum + (evaluation.score / evaluation.maxScore) * 100, 0) / writingEvaluations.length)
    : result.score;
  const isWriting = selected?.section === "writing";
  const status = selected ? (isWriting ? (writingAnswers[selected.id]?.trim() ? "answered" : "unanswered") : answers[selected.id] === undefined ? "unanswered" : answers[selected.id] === selected.answerIndex ? "correct" : "wrong") : "unanswered";
  const correctCount = questions.filter((q) => q.section !== "writing" && answers[q.id] === q.answerIndex).length;
  const unansweredCount = questions.filter((q) => q.section === "writing" ? !writingAnswers[q.id]?.trim() : answers[q.id] === undefined).length;
  const wrongCount = questions.filter((q) => q.section !== "writing" && answers[q.id] !== undefined && answers[q.id] !== q.answerIndex).length;
  const statusLabel = { correct: "Đúng", wrong: "Sai", unanswered: "Bỏ qua", answered: "Đã nộp" };
  const statusStyle = { correct: "border-emerald-200 bg-emerald-50 text-emerald-800", wrong: "border-red-200 bg-red-50 text-red-800", unanswered: "border-amber-200 bg-amber-50 text-amber-800", answered: "border-blue-200 bg-blue-50 text-blue-800" };
  const playRange = async () => {
    const audio = audioRef.current;
    if (!audio || !selected || selected.audioStartSec == null || selected.audioEndSec == null) return;
    if (playingId === selected.id) { playRequestIdRef.current += 1; audio.pause(); setPlayingId(null); return; }
    const requestId = ++playRequestIdRef.current;
    audio.pause(); audio.currentTime = Number(selected.audioStartSec); setPlayingId(selected.id);
    audio.ontimeupdate = () => { if (audio.currentTime >= Number(selected.audioEndSec)) { audio.pause(); setPlayingId(null); } };
    try { await audio.play(); } catch { if (playRequestIdRef.current === requestId) setPlayingId(null); }
  };

  return <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6">
    {exam.audioUrl && <audio ref={audioRef} src={exam.audioUrl} preload="metadata" onEnded={() => setPlayingId(null)} className="hidden" />}
    <section className="rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <p className="text-sm font-semibold text-emerald-700">{exam.title}</p>
      <p className="mt-3 text-5xl font-bold text-gray-900">{displayScore}<span className="text-xl font-semibold text-gray-400">/100</span></p>
      <p className="mt-2 text-sm text-gray-500">Số câu đúng {correctCount} · Sai {wrongCount} · Bỏ qua {unansweredCount} · Thời gian {formatDuration(elapsedSec)}</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row"><button type="button" onClick={onRetry} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"><RotateCcw className="h-4 w-4" />Làm lại đề này</button><Link to="/topik" className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700">Chọn đề khác</Link></div>
    </section>
    <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="text-base font-bold text-gray-900">Phiếu trả lời</h2>
      <div className="mt-4 space-y-5">{groups.filter((group) => group.questions.length).map((group) => <div key={group.id}><h3 className="mb-2 text-sm font-bold text-gray-700">{group.label}</h3><div className="flex flex-wrap gap-2">{group.questions.map((question, index) => {
        const n = questionNumber(question, index);
        const answerStatus = question.section === "writing" ? writingAnswers[question.id]?.trim() ? "answered" : "unanswered" : answers[question.id] === undefined ? "unanswered" : answers[question.id] === question.answerIndex ? "correct" : "wrong";
        return <button key={question.id} type="button" onClick={() => setSelectedId(question.id)} title={`Câu ${n}: ${statusLabel[answerStatus]}`} className={`h-9 min-w-9 rounded-lg border px-2 text-xs font-bold ${statusStyle[answerStatus]} ${selectedId === question.id ? "ring-2 ring-emerald-500" : ""}`}>{n}</button>;
      })}</div></div>)}</div>
    </section>
    {selected && <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold"><span className="text-gray-900">Câu {number}</span><span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-600">{sectionLabel(selected.section)}</span><span className={`rounded-md border px-2 py-0.5 ${statusStyle[status]}`}>{statusLabel[status]}</span></div>
      {selected.passage && <p className="mt-3 whitespace-pre-line rounded-xl bg-gray-50 p-3 text-sm leading-loose text-gray-800">{selected.passage}</p>}
      {isWriting && selected.writingInfo && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-sm leading-relaxed text-gray-800">{selected.writingInfo}</p>}
      {selected.imageUrl && <img src={selected.imageUrl} alt={`Hình minh họa câu ${number}`} className="mt-3 max-h-72 rounded-xl border border-gray-200 object-contain" />}
      <p className="mt-3 whitespace-pre-wrap text-sm font-semibold leading-relaxed text-gray-900">{selected.text}</p>
      {exam.audioUrl && selected.audioStartSec != null && selected.audioEndSec != null && <button type="button" onClick={playRange} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700"><Volume2 className="h-4 w-4" />{playingId === selected.id ? "Dừng nghe" : "Nghe lại đoạn này"}</button>}
      {selected.script && <div className="mt-3"><button type="button" onClick={() => setScriptOpen((current) => ({ ...current, [selected.id]: !current[selected.id] }))} className="rounded-lg border px-3 py-2 text-xs font-semibold text-gray-700">{scriptOpen[selected.id] ? "Thu gọn kịch bản" : "Xem kịch bản bài nghe"}</button>{scriptOpen[selected.id] && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-sm leading-relaxed text-gray-800">{selected.script}</p>}</div>}
      {isWriting ? <div className="mt-4 space-y-4"><p className="whitespace-pre-wrap rounded-xl bg-gray-50 p-4 text-sm leading-7">{writingAnswers[selected.id]?.trim() || "Chưa làm"}</p>{selected.writingEvaluation && <><p className="font-semibold text-emerald-700">Điểm AI: {selected.writingEvaluation.score}/{selected.writingEvaluation.maxScore}</p><button type="button" onClick={() => setExplanationOpen((current) => ({ ...current, [selected.id]: !current[selected.id] }))} className="rounded-lg border px-3 py-2 text-xs font-semibold text-gray-700">{explanationOpen[selected.id] ? "Thu gọn giải thích" : "Xem giải thích"}</button>{explanationOpen[selected.id] && <><p className="text-sm text-gray-700">{selected.writingEvaluation.overallFeedbackVi}</p>{(selected.writingEvaluation.criteria ?? []).map((item, index) => <p key={index} className="rounded-lg border p-3 text-sm"><b>{item.name}: {item.score}/{item.maxScore}</b><br />{item.commentVi}</p>)}</>}</>}</div> : <ul className="mt-3 space-y-1.5">{(selected.options ?? []).map((option, index) => { const correct = index === selected.answerIndex; const picked = index === answers[selected.id] && !correct; return <li key={index} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${correct ? "border-emerald-300 bg-emerald-50 text-emerald-900" : picked ? "border-red-200 bg-red-50 text-red-800" : "border-gray-100 text-gray-600"}`}><span className="font-semibold text-gray-400">{OPTION_MARKS[index]}</span><span className="flex-1">{option}</span>{correct && <b className="text-[11px]">Đáp án đúng</b>}{picked && <b className="text-[11px]">Bạn chọn</b>}</li>; })}</ul>}
      {!isWriting && selected.explanation && <div className="mt-4"><button type="button" onClick={() => setExplanationOpen((current) => ({ ...current, [selected.id]: !current[selected.id] }))} className="rounded-lg border px-3 py-2 text-xs font-semibold text-gray-700">{explanationOpen[selected.id] ? "Thu gọn giải thích" : "Xem giải thích"}</button>{explanationOpen[selected.id] && <p className="mt-2 rounded-xl bg-emerald-50/60 p-3 text-sm leading-relaxed text-gray-700">{selected.explanation}</p>}</div>}
    </section>}
  </div>;
}
