import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, Volume2 } from "lucide-react";
import { explainTopikQuestionRequest, getAiErrorMessage } from "../../../api/ai";
import { getTopikErrorMessage, gradeTopikWritingAnswerRequest } from "../../../api/topikExams";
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
const formatWritingAnswer = (answer, writingType) => {
  if (!answer?.trim()) return "Chưa làm";
  if (![51, 52].includes(Number(writingType))) return answer;
  const lines = answer.split(/\r?\n/);
  const first = (lines[0] ?? "").replace(/^\s*\(ㄱ\)\s*/, "").trim();
  const second = (lines[1] ?? "").replace(/^\s*\(ㄴ\)\s*/, "").trim();
  return `(ㄱ) ${first}\n(ㄴ) ${second}`;
};

export default function TopikResult({ exam, answers, writingAnswers = {}, result, elapsedSec, onRetry }) {
  const audioRef = useRef(null);
  const playRequestIdRef = useRef(0);
  const explanationRequestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const [selectedId, setSelectedId] = useState(exam.questions[0]?.id ?? null);
  const [detailOpen, setDetailOpen] = useState({});
  const [explanations, setExplanations] = useState({});
  const [explanationOpen, setExplanationOpen] = useState({});
  const [explanationErrors, setExplanationErrors] = useState({});
  const [explanationLoadingId, setExplanationLoadingId] = useState(null);
  const [writingGrades, setWritingGrades] = useState(() => Object.fromEntries(exam.questions.filter((question) => question.writingEvaluation).map((question) => [question.id, question.writingEvaluation])));
  const [writingGradeLoadingId, setWritingGradeLoadingId] = useState(null);
  const [writingGradeErrors, setWritingGradeErrors] = useState({});
  const [playingId, setPlayingId] = useState(null);
  const questions = Array.isArray(exam.questions) ? exam.questions : EMPTY_QUESTIONS;
  const groups = useMemo(() => SKILLS.map((skill) => ({ ...skill, questions: questions.filter((question) => question.section === skill.id) })), [questions]);
  const selected = questions.find((question) => question.id === selectedId) ?? questions[0];
  const selectedGroupIndex = selected ? questions.filter((question) => question.section === selected.section).findIndex((question) => question.id === selected.id) : 0;
  const number = selected ? questionNumber(selected, selectedGroupIndex) : 0;
  const selectedWritingGrade = selected ? writingGrades[selected.id] ?? selected.writingEvaluation : null;
  const writingMaxScore = questions.filter((question) => question.section === "writing").reduce((sum, question) => {
    const evaluation = writingGrades[question.id] ?? question.writingEvaluation;
    const number = Number(question.writingType ?? question.sourceNumber);
    return sum + (evaluation?.maxScore || (number === 51 || number === 52 ? 20 : number === 53 ? 30 : number === 54 ? 50 : 0));
  }, 0);
  const writingScore = questions.reduce((sum, question) => sum + (question.section === "writing" ? (writingGrades[question.id] ?? question.writingEvaluation)?.score ?? 0 : 0), 0);
  const writingPercent = writingMaxScore ? (writingScore / writingMaxScore) * 100 : null;
  const submittedWriting = questions.filter((question) => question.section === "writing" && (writingAnswers[question.id] ?? question.writingAnswer ?? "").trim());
  const allWritingGraded = submittedWriting.every((question) => writingGrades[question.id] || question.writingEvaluation);
  const hasWriting = questions.some((question) => question.section === "writing");
  const displayScore = hasWriting && submittedWriting.length > 0 && !allWritingGraded
    ? result.total > 0 ? result.score : null
    : hasWriting && allWritingGraded && writingPercent !== null
      ? result.total > 0 ? Math.round((result.score + writingPercent) / 2) : Math.round(writingPercent)
      : result.score;
  const isWriting = selected?.section === "writing";
  const status = selected ? (isWriting ? (writingAnswers[selected.id]?.trim() ? "answered" : "unanswered") : answers[selected.id] === undefined ? "unanswered" : answers[selected.id] === selected.answerIndex ? "correct" : "wrong") : "unanswered";
  const correctCount = questions.filter((question) => question.section !== "writing" && answers[question.id] === question.answerIndex).length;
  const unansweredCount = questions.filter((question) => question.section === "writing" ? !writingAnswers[question.id]?.trim() : answers[question.id] === undefined).length;
  const wrongCount = questions.filter((question) => question.section !== "writing" && answers[question.id] !== undefined && answers[question.id] !== question.answerIndex).length;
  const statusLabel = { correct: "Đúng", wrong: "Sai", unanswered: "Bỏ qua", answered: "Đã nộp" };
  const statusStyle = {
    correct: "border-emerald-200 bg-emerald-50 text-emerald-800",
    wrong: "border-red-200 bg-red-50 text-red-800",
    unanswered: "border-amber-200 bg-amber-50 text-amber-800",
    answered: "border-blue-200 bg-blue-50 text-blue-800",
  };

  useEffect(() => {
    mountedRef.current = true;
    const audioElement = audioRef.current;
    return () => {
      mountedRef.current = false;
      explanationRequestIdRef.current += 1;
      audioElement?.pause();
    };
  }, []);

  function selectQuestion(question) {
    explanationRequestIdRef.current += 1;
    setExplanationLoadingId(null);
    setSelectedId(question.id);
  }

  async function requestExplanation(question) {
    if (explanations[question.id]) {
      setExplanationOpen((current) => ({ ...current, [question.id]: true }));
      return;
    }
    if (explanationLoadingId === question.id) return;
    const requestId = ++explanationRequestIdRef.current;
    setExplanationLoadingId(question.id);
    setExplanationErrors((current) => ({ ...current, [question.id]: "" }));
    try {
      const response = await explainTopikQuestionRequest({
        section: question.section,
        text: question.text ?? "",
        passage: question.passage ?? "",
        script: question.script ?? "",
        options: question.options ?? [],
        studentAnswer: question.section === "writing" ? writingAnswers[question.id] ?? "" : undefined,
        referenceAnswer: question.section === "writing" ? writingGrades[question.id]?.modelEssay || question.writingEvaluation?.modelEssay || question.modelEssay || "" : undefined,
        correctAnswerIndex: question.section === "writing" ? undefined : question.answerIndex,
        selectedAnswerIndex: answers[question.id],
        imageUrl: question.imageUrl ?? undefined,
      });
      if (!mountedRef.current || explanationRequestIdRef.current !== requestId) return;
      setExplanations((current) => ({ ...current, [question.id]: response.explanationVi }));
      setExplanationOpen((current) => ({ ...current, [question.id]: true }));
    } catch (error) {
      if (!mountedRef.current || explanationRequestIdRef.current !== requestId) return;
      setExplanationErrors((current) => ({ ...current, [question.id]: getAiErrorMessage(error) }));
    } finally {
      if (mountedRef.current && explanationRequestIdRef.current === requestId) setExplanationLoadingId(null);
    }
  }

  async function requestWritingGrade(question) {
    const answerText = writingAnswers[question.id] ?? question.writingAnswer ?? "";
    if (!answerText.trim() || writingGradeLoadingId === question.id) return;
    setWritingGradeLoadingId(question.id);
    setWritingGradeErrors((current) => ({ ...current, [question.id]: "" }));
    try {
      const evaluation = await gradeTopikWritingAnswerRequest(exam.id, question.id, answerText);
      setWritingGrades((current) => ({ ...current, [question.id]: evaluation }));
    } catch (error) {
      setWritingGradeErrors((current) => ({ ...current, [question.id]: getTopikErrorMessage(error) }));
    } finally {
      setWritingGradeLoadingId(null);
    }
  }

  const playRange = async () => {
    const audio = audioRef.current;
    if (!audio || !selected || selected.audioStartSec == null || selected.audioEndSec == null) return;
    if (playingId === selected.id) {
      playRequestIdRef.current += 1;
      audio.pause();
      setPlayingId(null);
      return;
    }
    const requestId = ++playRequestIdRef.current;
    audio.pause();
    audio.currentTime = Number(selected.audioStartSec);
    setPlayingId(selected.id);
    audio.ontimeupdate = () => {
      if (audio.currentTime >= Number(selected.audioEndSec)) {
        audio.pause();
        setPlayingId(null);
      }
    };
    try {
      await audio.play();
    } catch {
      if (playRequestIdRef.current === requestId) setPlayingId(null);
    }
  };

  return <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6">
    {exam.audioUrl && <audio ref={audioRef} src={exam.audioUrl} preload="metadata" onEnded={() => setPlayingId(null)} className="hidden" />}
    <section className="rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <p className="text-sm font-semibold text-emerald-700">{exam.title}</p>
      <p className="mt-3 text-5xl font-bold text-gray-900">{displayScore ?? "—"}<span className="text-xl font-semibold text-gray-400">/100</span></p>
      {questions.some((question) => question.section === "writing") && <p className="mt-2 text-xs text-gray-500">{submittedWriting.length > 0 && !allWritingGraded ? "Điểm hiện tại chỉ gồm trắc nghiệm. Bạn có thể yêu cầu AI chấm từng câu viết bên dưới." : "Bài viết được chấm riêng khi bạn yêu cầu AI chấm từng câu."}</p>}
      <p className="mt-2 text-sm text-gray-500">Số câu đúng {correctCount} · Sai {wrongCount} · Bỏ qua {unansweredCount} · Thời gian {formatDuration(elapsedSec)}</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" onClick={onRetry} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"><RotateCcw className="h-4 w-4" />Làm lại đề này</button>
        <Link to="/topik" className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700">Chọn đề khác</Link>
      </div>
    </section>
    <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="text-base font-bold text-gray-900">Phiếu trả lời</h2>
      <div className="mt-4 space-y-5">{groups.filter((group) => group.questions.length).map((group) => <div key={group.id}>
        <h3 className="mb-2 text-sm font-bold text-gray-700">{group.label}</h3>
        <div className="flex flex-wrap gap-2">{group.questions.map((question, index) => {
          const questionStatus = question.section === "writing"
            ? writingAnswers[question.id]?.trim() ? "answered" : "unanswered"
            : answers[question.id] === undefined ? "unanswered" : answers[question.id] === question.answerIndex ? "correct" : "wrong";
          const n = questionNumber(question, index);
          return <button key={question.id} type="button" onClick={() => selectQuestion(question)} title={`Câu ${n}: ${statusLabel[questionStatus]}`} className={`h-9 min-w-9 rounded-lg border px-2 text-xs font-bold ${statusStyle[questionStatus]} ${selected?.id === question.id ? "ring-2 ring-emerald-500" : ""}`}>{n}</button>;
        })}</div>
      </div>)}</div>
    </section>
    {selected && <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="text-gray-900">Câu {number}</span>
          <span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-600">{sectionLabel(selected.section)}</span>
          <span className={`rounded-md border px-2 py-0.5 ${statusStyle[status]}`}>{statusLabel[status]}</span>
        </div>
        <button type="button" aria-expanded={Boolean(detailOpen[selected.id])} onClick={() => setDetailOpen((current) => ({ ...current, [selected.id]: !current[selected.id] }))} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
          {detailOpen[selected.id] ? "Thu gọn chi tiết" : "Chi tiết"}
        </button>
      </div>
      {selected.passage && <p className="mt-3 whitespace-pre-line rounded-xl bg-gray-50 p-3 text-sm leading-loose text-gray-800">{selected.passage}</p>}
      {isWriting && selected.writingInfo && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-sm leading-relaxed text-gray-800">{selected.writingInfo}</p>}
      {selected.imageUrl && <img src={selected.imageUrl} alt={`Hình minh họa câu ${number}`} className="mt-3 max-h-72 rounded-xl border border-gray-200 object-contain" />}
      <p className="mt-3 whitespace-pre-wrap text-sm font-semibold leading-relaxed text-gray-900">{selected.text}</p>
      {detailOpen[selected.id] && <div className="mt-4 space-y-4 border-t border-gray-100 pt-4">
        {!isWriting && <ul className="space-y-1.5">{(selected.options ?? []).map((option, index) => {
          const isCorrect = index === selected.answerIndex;
          const isSelectedWrong = index === answers[selected.id] && !isCorrect;
          return <li key={index} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${isCorrect ? "border-emerald-300 bg-emerald-50 text-emerald-900" : isSelectedWrong ? "border-red-200 bg-red-50 text-red-800" : "border-gray-100 text-gray-600"}`}>
            <span className="font-semibold text-gray-400">{OPTION_MARKS[index]}</span><span className="flex-1">{option}</span>
            {isCorrect && <b className="text-[11px]">Đáp án đúng</b>}{isSelectedWrong && <b className="text-[11px]">Bạn chọn</b>}
          </li>;
        })}</ul>}
        {isWriting && <div className="space-y-3">
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
            <p className="text-xs font-bold text-blue-800">Bài làm của bạn</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{formatWritingAnswer(writingAnswers[selected.id], selected.writingType)}</p>
          </div>
          {(writingAnswers[selected.id] ?? selected.writingAnswer ?? "").trim() && <div className="space-y-2">
            <button type="button" disabled={writingGradeLoadingId === selected.id} onClick={() => requestWritingGrade(selected)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{writingGradeLoadingId === selected.id ? "AI đang chấm bài..." : selectedWritingGrade ? "Chấm lại bài viết bằng AI" : "AI chấm và nhận xét bài viết"}</button>
            {writingGradeErrors[selected.id] && <p role="alert" className="text-sm text-red-700">{writingGradeErrors[selected.id]}</p>}
            {selectedWritingGrade && <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3"><p className="font-bold text-emerald-800">Điểm AI: {selectedWritingGrade.score}/{selectedWritingGrade.maxScore}</p><p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{selectedWritingGrade.overallFeedbackVi}</p>{selectedWritingGrade.criteria?.map((criterion) => <p key={criterion.name} className="mt-2 text-sm text-gray-700">{criterion.name}: {criterion.score}/{criterion.maxScore} · {criterion.commentVi}</p>)}</div>}
          </div>}
          {((writingGrades[selected.id] ?? selected.writingEvaluation)?.modelEssay || selected.modelEssay) && <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
            <p className="text-xs font-bold text-emerald-800">Đáp án tham khảo</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{(writingGrades[selected.id] ?? selected.writingEvaluation)?.modelEssay || selected.modelEssay}</p>
          </div>}
        </div>}
        {selected.section === "listening" && selected.script && <div className="rounded-xl bg-gray-50 p-3">
          <p className="text-xs font-bold text-gray-600">Kịch bản bài nghe</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{selected.script}</p>
        </div>}
        <div>
          <button type="button" disabled={explanationLoadingId === selected.id} onClick={() => requestExplanation(selected)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
            {explanationLoadingId === selected.id ? "Đang tạo giải thích..." : "Giải thích (AI)"}
          </button>
          {explanationErrors[selected.id] && <p role="alert" className="mt-2 text-sm text-red-700">{explanationErrors[selected.id]}</p>}
          {explanationOpen[selected.id] && explanations[selected.id] && <div className="relative mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 pr-12 text-sm text-amber-950 shadow-sm">
            <button type="button" aria-label="Đóng giải thích" onClick={() => setExplanationOpen((current) => ({ ...current, [selected.id]: false }))} className="absolute right-2 top-2 rounded-md px-2 py-1 text-lg leading-none text-amber-900 hover:bg-amber-100">×</button>
            <p className="whitespace-pre-wrap leading-relaxed">{explanations[selected.id]}</p>
          </div>}
        </div>
      </div>}
      {selected.audioStartSec != null && selected.audioEndSec != null && exam.audioUrl && <button type="button" onClick={playRange} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700"><Volume2 className="h-4 w-4" />{playingId === selected.id ? "Dừng nghe" : "Nghe lại đoạn này"}</button>}
    </section>}
  </div>;
}
