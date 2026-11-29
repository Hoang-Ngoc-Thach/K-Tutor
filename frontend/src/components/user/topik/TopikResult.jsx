import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, CircleHelp, RotateCcw, Volume2, XCircle } from "lucide-react";
import useSpeak from "../../../hooks/useSpeak";
import { OPTION_MARKS, formatDuration, sectionLabel } from "./topikUtils";

const statusFor = (question, answers) => {
  if (answers[question.id] === undefined) return "unanswered";
  return answers[question.id] === question.answerIndex ? "correct" : "wrong";
};
const EMPTY_QUESTIONS = [];

const statusStyles = {
  correct: "border-emerald-200 bg-emerald-50 text-emerald-800",
  wrong: "border-red-200 bg-red-50 text-red-800",
  unanswered: "border-amber-200 bg-amber-50 text-amber-800",
};

const statusLabels = { correct: "Đúng", wrong: "Sai", unanswered: "Bỏ qua" };

export default function TopikResult({ exam, answers, result, elapsedSec, onRetry }) {
  const { speak } = useSpeak();
  const audioRef = useRef(null);
  const playRequestIdRef = useRef(0);
  const playingQuestionRef = useRef(null);
  const audioEndRef = useRef(null);
  const questionCardRefs = useRef(new Map());
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [playingQuestionId, setPlayingQuestionId] = useState(null);
  const [pendingScrollId, setPendingScrollId] = useState(null);
  const questions = Array.isArray(exam.questions) ? exam.questions : EMPTY_QUESTIONS;

  const counts = useMemo(() => {
    const correctCount = questions.filter((q) => answers[q.id] === q.answerIndex).length;
    const unansweredCount = questions.filter((q) => answers[q.id] === undefined).length;
    return {
      correctCount,
      unansweredCount,
      wrongCount: questions.length - correctCount - unansweredCount,
      accuracyPercent: questions.length ? Math.round((correctCount / questions.length) * 100) : 0,
    };
  }, [answers, questions]);

  const sections = useMemo(() => {
    const groups = new Map();
    questions.forEach((question) => {
      const group = groups.get(question.section) ?? { total: 0, correct: 0 };
      group.total += 1;
      if (answers[question.id] === question.answerIndex) group.correct += 1;
      groups.set(question.section, group);
    });
    return [...groups.entries()];
  }, [answers, questions]);

  const categoryGroups = useMemo(() => {
    const groups = new Map();
    questions.forEach((question) => {
      const category = String(question.category ?? "").trim() || "Khác";
      const group = groups.get(category) ?? { total: 0, correct: 0, wrong: 0, unanswered: 0 };
      group.total += 1;
      group[statusFor(question, answers)] += 1;
      groups.set(category, group);
    });
    return [...groups.entries()];
  }, [answers, questions]);
  const hasCategories = questions.some((question) => String(question.category ?? "").trim());

  const filteredRows = useMemo(() => questions
    .map((question, index) => ({ question, index, status: statusFor(question, answers) }))
    .filter(({ status }) => statusFilter === "all" || status === statusFilter)
    .filter(({ question }) => categoryFilter === null || (String(question.category ?? "").trim() || "Khác") === categoryFilter),
  [answers, categoryFilter, questions, statusFilter]);

  const stopAudio = () => {
    playRequestIdRef.current += 1;
    if (audioRef.current) audioRef.current.pause();
    playingQuestionRef.current = null;
    audioEndRef.current = null;
    setPlayingQuestionId(null);
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const onTimeUpdate = () => {
      if (audioEndRef.current !== null && audio.currentTime >= audioEndRef.current) stopAudio();
    };
    const onEnded = () => setPlayingQuestionId(null);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.pause();
    };
  }, []);

  useEffect(() => {
    if (pendingScrollId === null) return;
    const card = questionCardRefs.current.get(pendingScrollId);
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "start" });
    setPendingScrollId(null);
  }, [pendingScrollId, filteredRows]);

  const playRange = async (question) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingQuestionId === question.id) {
      stopAudio();
      return;
    }
    const requestId = ++playRequestIdRef.current;
    audio.pause();
    audio.currentTime = Number(question.audioStartSec);
    playingQuestionRef.current = question.id;
    audioEndRef.current = Number(question.audioEndSec);
    setPlayingQuestionId(question.id);
    try {
      await audio.play();
    } catch {
      if (playRequestIdRef.current === requestId) {
        playingQuestionRef.current = null;
        audioEndRef.current = null;
        setPlayingQuestionId(null);
      }
    }
  };

  const goToQuestion = (question) => {
    const visible = filteredRows.some((row) => row.question.id === question.id);
    if (!visible) {
      setStatusFilter("all");
      setCategoryFilter(null);
    }
    setPendingScrollId(question.id);
  };

  const statCards = [
    { label: "Đúng", value: counts.correctCount, style: "border-emerald-200 bg-emerald-50 text-emerald-700" },
    { label: "Sai", value: counts.wrongCount, style: "border-red-200 bg-red-50 text-red-700" },
    { label: "Bỏ qua", value: counts.unansweredCount, style: "border-amber-200 bg-amber-50 text-amber-700" },
    { label: "Tổng câu", value: questions.length, style: "border-gray-200 bg-gray-50 text-gray-700" },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6">
      {exam.audioUrl && <audio ref={audioRef} src={exam.audioUrl} preload="metadata" className="hidden" />}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-emerald-700">{exam.title}</p>
        <p className="mt-3 text-5xl font-bold text-gray-900">{result.score}<span className="text-xl font-semibold text-gray-400">/100</span></p>
        <p className="mt-2 text-sm text-gray-500">Độ chính xác {counts.accuracyPercent}% · Thời gian làm bài {formatDuration(elapsedSec)}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={onRetry} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"><RotateCcw className="h-4 w-4" />Làm lại đề này</button>
          <Link to="/topik" className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50">Chọn đề khác</Link>
        </div>
      </section>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statCards.map((card) => <div key={card.label} className={`rounded-xl border p-4 ${card.style}`}><p className="text-xs font-semibold">{card.label}</p><p className="mt-1 text-2xl font-bold">{card.value}</p></div>)}
      </div>

      <section className="mt-7 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-bold text-gray-900">Phân tích kết quả</h2>
        <h3 className="mt-5 text-sm font-semibold text-gray-700">Theo phần thi</h3>
        <div className="mt-3 space-y-4">
          {sections.map(([section, group]) => {
            const percent = group.total ? Math.round((group.correct / group.total) * 100) : 0;
            return <div key={section}><div className="mb-1.5 flex justify-between gap-3 text-xs"><span className="font-semibold text-gray-700">{sectionLabel(section)}</span><span className="text-gray-500">{group.correct}/{group.total} · {percent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} /></div></div>;
          })}
        </div>
        {hasCategories && <>
          <h3 className="mt-6 text-sm font-semibold text-gray-700">Theo dạng câu hỏi (category)</h3>
          <div className="mt-3 overflow-x-auto rounded-xl border border-gray-100">
            <div className="min-w-[620px]">
              <div className="grid grid-cols-[1.5fr_repeat(4,0.7fr)_auto] gap-3 bg-gray-50 px-3 py-2 text-[11px] font-semibold text-gray-500"><span>Dạng câu hỏi</span><span>Đúng/Tổng</span><span>Sai</span><span>Bỏ qua</span><span>Chính xác</span><span /></div>
              {categoryGroups.map(([category, group]) => <div key={category} className="grid grid-cols-[1.5fr_repeat(4,0.7fr)_auto] items-center gap-3 border-t border-gray-100 px-3 py-2.5 text-xs text-gray-700"><span className="font-medium">{category}</span><span>{group.correct}/{group.total}</span><span>{group.wrong}</span><span>{group.unanswered}</span><span>{Math.round(group.correct / group.total * 100)}%</span><button type="button" onClick={() => { setCategoryFilter(category); setStatusFilter("all"); }} className="rounded-lg border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-50">Lọc câu</button></div>)}
            </div>
          </div>
        </>}
      </section>

      <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-bold text-gray-900">Phiếu trả lời</h2>
        <div className="mt-4 flex flex-wrap gap-2">{questions.map((question, index) => { const status = statusFor(question, answers); return <button key={question.id} type="button" onClick={() => goToQuestion(question)} title={`Câu ${index + 1}: ${statusLabels[status]}`} className={`h-9 w-9 rounded-lg border text-xs font-bold transition hover:scale-105 ${statusStyles[status]}`}>{index + 1}</button>; })}</div>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-gray-500"><span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />Đúng</span><span className="flex items-center gap-1"><XCircle className="h-3.5 w-3.5 text-red-500" />Sai</span><span className="flex items-center gap-1"><CircleHelp className="h-3.5 w-3.5 text-amber-600" />Bỏ qua</span></div>
      </section>

      <div className="mb-3 mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold text-gray-900">Xem lại bài làm</h2>
        <div className="flex flex-wrap gap-2">
          {[{ id: "all", label: "Tất cả", count: questions.length }, { id: "correct", label: "Câu đúng", count: counts.correctCount }, { id: "wrong", label: "Câu sai", count: counts.wrongCount }, { id: "unanswered", label: "Bỏ qua", count: counts.unansweredCount }].map((filter) => <button key={filter.id} type="button" onClick={() => setStatusFilter(filter.id)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${statusFilter === filter.id ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}>{filter.label} ({filter.count})</button>)}
          {categoryFilter !== null && <button type="button" onClick={() => setCategoryFilter(null)} className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">{categoryFilter} × Xóa lọc</button>}
        </div>
      </div>

      {filteredRows.length === 0 ? <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-600">Không có câu hỏi phù hợp với bộ lọc.</p> : <ol className="space-y-4">{filteredRows.map(({ question, index, status }) => {
        const picked = answers[question.id];
        return <li id={`review-q-${question.id}`} key={question.id} ref={(el) => { if (el) questionCardRefs.current.set(question.id, el); else questionCardRefs.current.delete(question.id); }} className="scroll-mt-5 rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold"><span className="text-gray-900">Câu {index + 1}</span><span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-600">{sectionLabel(question.section)}</span>{question.category && <span className="rounded-md bg-violet-50 px-2 py-0.5 text-violet-700">{question.category}</span>}<span className={`rounded-md border px-2 py-0.5 ${statusStyles[status]}`}>{statusLabels[status]}</span></div>
          {question.passage && <p className="mt-3 whitespace-pre-line rounded-xl bg-gray-50 p-3 text-sm leading-loose text-gray-800">{question.passage}</p>}
          {question.imageUrl && <img src={question.imageUrl} alt={`Hình minh họa câu ${index + 1}`} className="mt-3 max-h-72 rounded-xl border border-gray-200 object-contain" />}
          <p className="mt-3 text-sm font-semibold leading-relaxed text-gray-900">{question.text}</p>
          {exam.audioUrl && question.audioStartSec != null && question.audioEndSec != null && <button type="button" onClick={() => playRange(question)} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"><Volume2 className="h-4 w-4" />{playingQuestionId === question.id ? "Dừng nghe" : `Nghe lại đoạn này (${Number(question.audioStartSec).toFixed(1)}s – ${Number(question.audioEndSec).toFixed(1)}s)`}</button>}
          {question.script && <div className="mt-3 flex items-start justify-between gap-2 rounded-xl bg-gray-50 p-3 text-sm leading-relaxed text-gray-800"><span><span className="mb-1 block text-[11px] font-semibold text-gray-500">Kịch bản bài nghe</span>{question.script}</span><button type="button" onClick={() => speak(question.script)} aria-label="Nghe lại kịch bản" className="shrink-0 rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"><Volume2 className="h-4 w-4" /></button></div>}
          <ul className="mt-3 space-y-1.5">{(question.options ?? []).map((option, optionIndex) => { const isAnswer = optionIndex === question.answerIndex; const isWrongPick = optionIndex === picked && !isAnswer; return <li key={optionIndex} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${isAnswer ? "border-emerald-300 bg-emerald-50 text-emerald-900" : isWrongPick ? "border-red-200 bg-red-50 text-red-800" : "border-gray-100 text-gray-600"}`}><span className="font-semibold text-gray-400">{OPTION_MARKS[optionIndex]}</span><span className="flex-1">{option}</span>{isAnswer && <span className="text-[11px] font-bold">Đáp án đúng</span>}{isWrongPick && <span className="text-[11px] font-bold">Bạn chọn</span>}</li>; })}</ul>
          {status === "unanswered" && <p className="mt-2 text-xs font-semibold text-amber-600">Bạn chưa trả lời câu này.</p>}
          {question.explanation && <p className="mt-3 rounded-xl bg-emerald-50/60 p-3 text-xs leading-relaxed text-gray-700"><span className="font-bold text-emerald-700">Giải thích: </span>{question.explanation}</p>}
        </li>;
      })}</ol>}
    </div>
  );
}
