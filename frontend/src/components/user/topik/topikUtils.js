// Hằng số và hàm dùng chung cho phần luyện đề TOPIK.

export const TOPIK_LEVELS = ["TOPIK I", "TOPIK II"];

export function serializeWonGoJiRows(rows) {
  const lines = rows.map((row) => {
    const indented = Boolean(row[0] && /^\s+$/.test(row[0]));
    const lastFilled = row.reduce((last, cell, index) => cell.trim() ? index : last, -1);
    if (lastFilled < 0) return "";
    const firstCell = indented ? 1 : 0;
    const text = row.slice(firstCell, lastFilled + 1).map((cell) => cell.trim() || " ").join("").replace(/[ \t]+$/, "");
    return `${indented ? "  " : ""}${text}`;
  });
  const lastNonEmptyLine = lines.reduce((last, line, index) => line.trim() ? index : last, -1);
  return lastNonEmptyLine < 0 ? "" : lines.slice(0, lastNonEmptyLine + 1).join("\n");
}

export const SECTIONS = [
  { value: "reading", label: "Đọc" },
  { value: "listening", label: "Nghe" },
  { value: "writing", label: "Viết" },
];

export const OPTION_MARKS = ["①", "②", "③", "④"];

export function sectionLabel(section) {
  return SECTIONS.find((item) => item.value === section)?.label ?? "Đọc";
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes} phút ${seconds} giây` : `${seconds} giây`;
}

export function bestAttempt(attempts, examId) {
  return attempts
    .filter((attempt) => attempt.examId === examId)
    .reduce((best, attempt) => (!best || attempt.score > best.score ? attempt : best), null);
}

export function emptyQuestion(section = "reading") {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `q-${Math.random().toString(36).slice(2)}`,
    section,
    text: "",
    passage: "",
    script: "",
    options: ["", "", "", ""],
    answerIndex: 0,
    explanation: "",
    writingType: section === "writing" ? 53 : null,
    writingInfo: "",
    minCharacters: section === "writing" ? 200 : null,
    maxCharacters: section === "writing" ? 300 : null,
    modelEssay: "",
    gradingCriteria: "",
  };
}

export function validateTopikExam(exam, audioDurationSec = null) {
  const errors = [];
  const questions = Array.isArray(exam.questions) ? exam.questions : [];
  const questionErrors = questions.map(() => []);
  const isPublished = false;

  if (!String(exam.title ?? "").trim()) {
    errors.push({ message: "Vui lòng nhập tên đề thi.", questionIndex: null });
  }
  if (questions.length === 0) {
    errors.push({
      message: "Đề thi cần ít nhất 1 câu hỏi.",
      questionIndex: null,
    });
  }

  const year = Number(exam.year);
  if (
    !String(exam.year ?? "").trim() ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100
  ) {
    errors.push({
      message: "Năm phải là số nguyên từ 2000 đến 2100.",
      questionIndex: null,
    });
  }

  const durationMinutes = Number(exam.durationMinutes);
  if (
    !String(exam.durationMinutes ?? "").trim() ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 300
  ) {
    errors.push({
      message: "Thời gian làm bài phải từ 1 đến 300 phút.",
      questionIndex: null,
    });
  }

  questions.forEach((question, index) => {
    const addQuestionError = (message) => {
      const error = `Câu ${index + 1}: ${message}`;
      questionErrors[index].push(error);
      errors.push({ message: error, questionIndex: index });
    };

    if (isPublished && !String(question.text ?? "").trim()) {
      addQuestionError("chưa nhập nội dung câu hỏi.");
    }

    const sourceNumberText = String(question.sourceNumber ?? "").trim();
    if (sourceNumberText !== "") {
      const sourceNumber = Number(sourceNumberText);
      if (!Number.isInteger(sourceNumber) || sourceNumber < 1 || sourceNumber > 500) {
        addQuestionError("Số câu gốc (PDF) phải là số nguyên từ 1 đến 500.");
      }
    }

    if (question.section === "writing") {
      if (exam.level !== "TOPIK II") {
        addQuestionError("phần Viết chỉ dùng cho đề TOPIK II.");
      }
      if (isPublished && ![51, 52, 53, 54].includes(Number(question.writingType))) {
        addQuestionError("vui lòng chọn câu viết từ 51 đến 54.");
      }
      const minCharacters = Number(question.minCharacters);
      const maxCharacters = Number(question.maxCharacters);
      if (isPublished && [53, 54].includes(Number(question.writingType)) && (!Number.isInteger(minCharacters) || minCharacters < 1)) {
        addQuestionError("số chữ tối thiểu phải là số nguyên dương.");
      }
      if (isPublished && [53, 54].includes(Number(question.writingType)) && (!Number.isInteger(maxCharacters) || maxCharacters < minCharacters)) {
        addQuestionError("số chữ tối đa phải lớn hơn hoặc bằng số chữ tối thiểu.");
      }
      return;
    }

    const options = Array.isArray(question.options) ? question.options : [];
    if (isPublished && options.some((option) => !String(option ?? "").trim())) {
      addQuestionError("cần nhập đủ 4 đáp án.");
    }

    const uniqueOptions = new Set(
      options.map((option) => String(option ?? "").trim()),
    );
    if (isPublished && uniqueOptions.size < options.length) {
      addQuestionError("các đáp án không được trùng nhau.");
    }

    if (
      isPublished &&
      question.section === "listening" &&
      !String(question.script ?? "").trim()
    ) {
      addQuestionError("câu nghe cần có kịch bản bài nghe.");
    }

    const startText = String(question.audioStartSec ?? "").trim();
    const endText = String(question.audioEndSec ?? "").trim();
    const start = Number(question.audioStartSec);
    const end = Number(question.audioEndSec);
    const hasStart = startText !== "";
    const hasEnd = endText !== "";

    if (
      (hasStart && (!Number.isFinite(start) || start < 0 || start * 10 % 1)) ||
      (hasEnd && (!Number.isFinite(end) || end < 0 || end * 10 % 1))
    ) {
      addQuestionError("mốc thời gian phải là số không âm, tối đa 1 chữ số thập phân.");
    }
    if (hasStart && hasEnd && end <= start) {
      addQuestionError("thời điểm kết thúc phải lớn hơn thời điểm bắt đầu.");
    }
    if (Number.isFinite(audioDurationSec)) {
      if (hasStart && start > audioDurationSec) {
        addQuestionError("thời điểm bắt đầu vượt quá thời lượng âm thanh.");
      }
      if (hasEnd && end > audioDurationSec) {
        addQuestionError("thời điểm kết thúc vượt quá thời lượng âm thanh.");
      }
    }
  });

  return { errors, questionErrors, isValid: errors.length === 0 };
}
