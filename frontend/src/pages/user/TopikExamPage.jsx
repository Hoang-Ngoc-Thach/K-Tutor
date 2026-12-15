import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Clock, FileQuestion, Play } from "lucide-react";
import TopikTakingForm from "../../components/user/topik/TopikTakingForm";
import TopikResult from "../../components/user/topik/TopikResult";
import TopikWritingPage from "./TopikWritingPage";
import {
  gradeTopikWritingAnswerRequest,
  getTopikErrorMessage,
  getTopikExamRequest,
  submitTopikAttemptRequest,
} from "../../api/topikExams";

// Luồng một đề: giới thiệu -> làm bài -> kết quả.
export default function TopikExamPage() {
  const { examId } = useParams();
  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState("intro"); // intro | taking | result
  const [attemptKey, setAttemptKey] = useState(0);
  const [outcome, setOutcome] = useState(null);
  const [audioMode, setAudioMode] = useState("practice");
  const [writingQuestionId, setWritingQuestionId] = useState(null);
  const [examMode, setExamMode] = useState("practice");
  const [selectedSkills, setSelectedSkills] = useState(["listening", "reading", "writing"]);
  const [practiceDuration, setPracticeDuration] = useState(40);
  const [practiceError, setPracticeError] = useState("");
  const submissionCacheRef = useRef({ sessionKey: null, mcqResult: null, writingResults: new Map() });

  useEffect(() => {
    let active = true;

    getTopikExamRequest(examId, { publishedOnly: true })
      .then((data) => {
        if (active) { setExam(data); setPracticeDuration(data.durationMinutes); setSelectedSkills([...new Set(data.questions.map((question) => question.section))]); }
      })
      .catch((err) => {
        if (active) setError(getTopikErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [examId]);

  // Server chấm điểm. Ném lỗi (đã dịch sang tiếng Việt) để form làm bài
  // giữ nguyên bài làm và cho học viên thử nộp lại.
  async function handleSubmit({ answers, writingAnswers, elapsedSec }) {
    const sessionKey = `${exam.id}:${attemptKey}`;
    if (submissionCacheRef.current.sessionKey !== sessionKey) {
      submissionCacheRef.current = { sessionKey, mcqResult: null, writingResults: new Map() };
    }
    const submissionCache = submissionCacheRef.current;
    let response = { review: [], score: 0, correct: 0, total: 0, durationSec: elapsedSec };
    const multipleChoiceQuestions = activeQuestions.filter((question) => question.section !== "writing");
    if (multipleChoiceQuestions.length && !submissionCache.mcqResult) {
      try {
        submissionCache.mcqResult = await submitTopikAttemptRequest(exam.id, {
          answers,
          questionIds: multipleChoiceQuestions.map((question) => question.id),
          durationSec: elapsedSec,
        });
      } catch (err) {
        throw new Error(getTopikErrorMessage(err));
      }
    }
    if (multipleChoiceQuestions.length) response = submissionCache.mcqResult;

    // Đáp án và giải thích chỉ được trả về sau khi nộp bài.
    const review = new Map(response.review.map((item) => [item.questionId, item]));
    const writingEvaluationById = new Map();
    for (const question of activeQuestions.filter((item) => item.section === "writing")) {
      if (submissionCache.writingResults.has(question.id)) {
        writingEvaluationById.set(question.id, submissionCache.writingResults.get(question.id));
        continue;
      }
      const answerText = writingAnswers?.[question.id] ?? "";
      let evaluation;
      if (!answerText.trim()) {
        const writingType = Number(question.writingType);
        evaluation = {
          score: 0,
          maxScore: writingType === 51 || writingType === 52 ? 20 : writingType === 53 ? 30 : 50,
          criteria: [],
          corrections: [],
          overallFeedbackVi: "Chưa làm",
          modelEssay: question.modelEssay ?? null,
        };
      } else {
        try {
          evaluation = await gradeTopikWritingAnswerRequest(exam.id, question.id, answerText);
        } catch (err) {
          throw new Error(getTopikErrorMessage(err));
        }
      }
      submissionCache.writingResults.set(question.id, evaluation);
      writingEvaluationById.set(question.id, evaluation);
    }
    const gradedExam = {
      ...exam,
      questions: activeQuestions.map((question) => ({
        ...question,
        answerIndex: review.get(question.id)?.answerIndex,
        explanation: review.get(question.id)?.explanation ?? "",
        writingAnswer: writingAnswers?.[question.id] ?? "",
        writingEvaluation: writingEvaluationById.get(question.id) ?? null,
      })),
    };

    setOutcome({
      gradedExam,
      answers,
      writingAnswers: writingAnswers ?? {},
      elapsedSec: response.durationSec,
      result: {
        score: response.score,
        correct: response.correct,
        total: response.total,
      },
    });
    setPhase("result");
  }

  function startExam() {
    if (examMode === "practice" && (!Number.isInteger(practiceDuration) || practiceDuration < 1 || practiceDuration > 300)) {
      setPracticeError("Thời gian luyện tập phải là số nguyên từ 1 đến 300 phút.");
      return;
    }
    setPracticeError("");
    const nextAttemptKey = attemptKey + 1;
    submissionCacheRef.current = { sessionKey: `${exam.id}:${nextAttemptKey}`, mcqResult: null, writingResults: new Map() };
    setAttemptKey(nextAttemptKey);
    setOutcome(null);
    setPhase("taking");
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">
          Đang tải...
        </p>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error || "Không tìm thấy đề thi."}
        </p>
        <Link
          to="/topik"
          className="mt-4 inline-flex rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Về danh sách đề
        </Link>
      </div>
    );
  }

  if (exam.questions.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">
          Đề này chưa có câu hỏi nào.
        </p>
      </div>
    );
  }

  const writingQuestions = exam.questions.filter((question) => question.section === "writing");

  if (phase === "writing") {
    const question = writingQuestions.find((item) => item.id === writingQuestionId) ?? writingQuestions[0];
    return <TopikWritingPage key={question.id} examId={exam.id} question={question} onBack={() => setPhase("intro")} />;
  }

  const activeDuration = examMode === "exam" ? exam.durationMinutes : practiceDuration;
  const activeQuestions = exam.questions.filter((question) => examMode === "exam" || selectedSkills.includes(question.section));

  if (phase === "taking") {
    return (
      <TopikTakingForm
        key={attemptKey}
        exam={{ ...exam, durationMinutes: activeDuration, questions: activeQuestions }}
        audioMode={examMode === "exam" ? "exam" : audioMode}
        onSubmit={handleSubmit}
        onQuit={() => setPhase("intro")}
      />
    );
  }

  if (phase === "result" && outcome) {
    return (
      <TopikResult
        exam={outcome.gradedExam}
        answers={outcome.answers}
        writingAnswers={outcome.writingAnswers}
        result={outcome.result}
        elapsedSec={outcome.elapsedSec}
        onRetry={startExam}
      />
    );
  }

  const listeningCount = exam.questions.filter(
    (question) => question.section === "listening",
  ).length;
  const multipleChoiceCount = exam.questions.length;
  const hasExamAudio = Boolean(exam.audioUrl);

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:px-6">
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
          {exam.level}
        </span>
        <h1 className="mt-3 text-xl font-bold text-gray-900">{exam.title}</h1>
        {exam.description && (
          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            {exam.description}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-600">
          <span className="inline-flex items-center gap-1.5">
            <FileQuestion className="h-4 w-4 text-gray-400" />
            {exam.questions.length} câu
            {listeningCount > 0 && ` (${listeningCount} câu nghe)`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-gray-400" />
            {exam.durationMinutes} phút
          </span>
        </div>

        <ul className="mt-6 list-disc space-y-1.5 rounded-xl bg-gray-50 py-4 pl-9 pr-4 text-sm text-gray-600">
          <li>Đồng hồ bắt đầu chạy khi bạn bấm "Bắt đầu làm bài".</li>
          <li>Hết giờ, hệ thống tự nộp bài với các câu đã chọn.</li>
          <li>Có thể đánh dấu câu cần xem lại và chuyển câu bằng bảng số câu.</li>
          {listeningCount > 0 && hasExamAudio && (
            <li>Đề có audio nghe. Chọn luyện từng câu để nghe lại hoặc thi thử để nghe audio một lần như thi thật.</li>
          )}
          {listeningCount > 0 && !hasExamAudio && (
            <li>Câu nghe được đọc bằng giọng đọc của trình duyệt, bạn có thể nghe nhiều lần.</li>
          )}
        </ul>

        {writingQuestions.length > 0 && (
          <section className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
            <h2 className="text-sm font-bold text-emerald-900">Luyện viết trong đề thi này</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {writingQuestions.map((question) => (
                <button key={question.id} type="button" onClick={() => { setWritingQuestionId(question.id); setPhase("writing"); }} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                  Luyện câu {question.writingType ?? question.sourceNumber ?? "viết"}
                </button>
              ))}
            </div>
          </section>
        )}

        <fieldset className="mt-5 grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-gray-800">Chế độ làm bài</legend>
          <label className={`cursor-pointer rounded-xl border p-4 ${examMode === "practice" ? "border-emerald-500 bg-emerald-50" : "border-gray-200"}`}><input type="radio" name="examMode" checked={examMode === "practice"} onChange={() => setExamMode("practice")} className="mr-2 accent-emerald-600" /><span className="text-sm font-bold">Chế độ Luyện tập</span><span className="mt-1 block pl-6 text-xs text-gray-600">Chọn kỹ năng và thời gian luyện tập.</span></label>
          <label className={`cursor-pointer rounded-xl border p-4 ${examMode === "exam" ? "border-emerald-500 bg-emerald-50" : "border-gray-200"}`}><input type="radio" name="examMode" checked={examMode === "exam"} onChange={() => setExamMode("exam")} className="mr-2 accent-emerald-600" /><span className="text-sm font-bold">Chế độ Thi thật (Thi thử)</span><span className="mt-1 block pl-6 text-xs text-gray-600">Làm toàn bộ kỹ năng trong thời gian đề thi.</span></label>
        </fieldset>
        {examMode === "practice" && <div className="mt-4 rounded-xl border border-gray-200 p-4"><p className="text-sm font-semibold">Chọn kỹ năng luyện tập</p><div className="mt-3 flex flex-wrap gap-4">{[["listening", "Nghe"], ["reading", "Đọc"], ["writing", "Viết"]].filter(([skill]) => exam.questions.some((question) => question.section === skill)).map(([skill, label]) => <label key={skill} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedSkills.includes(skill)} onChange={(event) => setSelectedSkills((current) => event.target.checked ? [...current, skill] : current.filter((item) => item !== skill))} className="accent-emerald-600" />{label}</label>)}</div><label className="mt-4 flex items-center gap-3 text-sm">Thời gian (phút)<input type="number" min="1" max="300" value={practiceDuration} onChange={(event) => { setPracticeDuration(Number(event.target.value)); setPracticeError(""); }} className="w-24 rounded-lg border px-3 py-2" /></label>{practiceError && <p role="alert" className="mt-2 text-sm text-red-700">{practiceError}</p>}</div>}

        {examMode === "practice" && listeningCount > 0 && hasExamAudio && (
          <fieldset className="mt-5 grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold text-gray-800">Chế độ phát audio khi luyện nghe</legend>
            <label className={`cursor-pointer rounded-xl border p-4 transition ${audioMode === "practice" ? "border-emerald-500 bg-emerald-50" : "border-gray-200 hover:border-gray-300"}`}>
              <input type="radio" name="audioMode" value="practice" checked={audioMode === "practice"} onChange={() => setAudioMode("practice")} className="mr-2 accent-emerald-600" />
              <span className="text-sm font-bold text-gray-900">Luyện từng câu</span>
              <span className="mt-1 block pl-6 text-xs leading-relaxed text-gray-600">Nghe từng đoạn audio theo câu hỏi và có thể nghe lại nhiều lần.</span>
            </label>
            <label className={`cursor-pointer rounded-xl border p-4 transition ${audioMode === "exam" ? "border-emerald-500 bg-emerald-50" : "border-gray-200 hover:border-gray-300"}`}>
              <input type="radio" name="audioMode" value="exam" checked={audioMode === "exam"} onChange={() => setAudioMode("exam")} className="mr-2 accent-emerald-600" />
              <span className="text-sm font-bold text-gray-900">Thi thử (nghe 1 lần)</span>
              <span className="mt-1 block pl-6 text-xs leading-relaxed text-gray-600">Audio phát liên tục một lần như thi thật, không tua hoặc nghe lại.</span>
            </label>
          </fieldset>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {multipleChoiceCount > 0 && (examMode === "exam" || selectedSkills.length > 0) && (
          <button
            type="button"
            onClick={startExam}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            <Play className="h-4 w-4" />
            Bắt đầu làm bài
          </button>
          )}
          <Link
            to="/topik"
            className="rounded-xl border border-gray-200 px-6 py-3 text-center text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            Quay lại
          </Link>
        </div>
      </section>
    </div>
  );
}
