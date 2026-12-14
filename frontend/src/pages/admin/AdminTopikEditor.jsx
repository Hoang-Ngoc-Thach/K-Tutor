import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import {
  createTopikExamRequest,
  getTopikErrorMessage,
  getTopikExamRequest,
  updateTopikExamRequest,
} from "../../api/topikExams";
import {
  deleteUpload,
  uploadAudio,
  uploadImage,
} from "../../api/uploads";
import { ApiError } from "../../api/client";
import {
  emptyQuestion,
  OPTION_MARKS,
  sectionLabel,
  SECTIONS,
  TOPIK_LEVELS,
  validateTopikExam,
} from "../../components/user/topik/topikUtils";
import AdminSidebar from "../../layout/admin/AdminSidebar";
import TopikPdfScannerPane from "../../components/admin/TopikPdfScannerPane";

function createEmptyExam() {
  return {
    title: "",
    level: TOPIK_LEVELS[0],
    year: String(new Date().getFullYear()),
    round: "",
    durationMinutes: "40",
    status: "draft",
    description: "",
    audioUrl: "",
    audioPublicId: "",
    questions: [],
  };
}

function createEmptyQuestion(section) {
  return {
    ...emptyQuestion(section),
    sourceNumber: null,
    imageUrl: "",
    imagePublicId: "",
    audioStartSec: "",
    audioEndSec: "",
    category: "",
  };
}

function getQuestionSourceNumber(question) {
  if (Number.isInteger(question?.questionNumber) && question.questionNumber > 0) {
    return question.questionNumber;
  }
  const leadingNumber = String(question?.text ?? "").match(/^\s*(\d+)\s*[.)]/);
  if (leadingNumber) return Number(leadingNumber[1]);
  return null;
}

function parseBlankReferenceAnswers(modelEssay) {
  const value = String(modelEssay ?? "");
  const firstMatch = value.match(/^\s*\(\u3131\)\s*([\s\S]*?)(?=\n\s*\(\u3134\)\s*|$)/);
  const secondMatch = value.match(/(?:^|\n)\s*\(\u3134\)\s*([\s\S]*)$/);
  if (!firstMatch) return { first: value, second: "" };
  return { first: firstMatch[1].trim(), second: secondMatch?.[1]?.trim() ?? "" };
}

function serializeBlankReferenceAnswers(first, second) {
  const firstAnswer = String(first ?? "").trim();
  const secondAnswer = String(second ?? "").trim();
  if (!firstAnswer && !secondAnswer) return "";
  return `(${String.fromCharCode(0x3131)}) ${firstAnswer}${String.fromCharCode(10)}(${String.fromCharCode(0x3134)}) ${secondAnswer}`;
}

function collectUploadRefs(exam) {
  const uploads = [];
  if (exam.audioPublicId) {
    uploads.push({ publicId: exam.audioPublicId, kind: "audio" });
  }
  exam.questions?.forEach((question) => {
    if (question.imagePublicId) {
      uploads.push({ publicId: question.imagePublicId, kind: "image" });
    }
  });
  return [
    ...new Map(
      uploads.map((upload) => [`${upload.kind}:${upload.publicId}`, upload]),
    ).values(),
  ];
}

function getUploadErrorMessage(error) {
  if (!(error instanceof ApiError)) {
    return "Không thể tải tệp lên. Vui lòng thử lại.";
  }
  if (error.status === 401) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (error.status === 403) {
    return "Bạn không có quyền tải tệp lên.";
  }
  if (error.message.includes("FILE_REQUIRED")) {
    return "Vui lòng chọn tệp cần tải lên.";
  }
  if (error.message.includes("FILE_TOO_LARGE")) {
    return "Tệp vượt quá dung lượng cho phép.";
  }
  if (error.message.includes("UNSUPPORTED_FILE_TYPE")) {
    return "Định dạng tệp không được hỗ trợ.";
  }
  if (error.message.includes("INVALID_PUBLIC_ID")) {
    return "Mã tệp không hợp lệ.";
  }
  if (error.message.includes("STORAGE_UPLOAD_FAILED")) {
    return "Không thể lưu tệp vào kho lưu trữ. Vui lòng thử lại.";
  }
  if (error.status === 0) {
    return "Không thể kết nối tới máy chủ. Vui lòng thử lại sau.";
  }
  return "Không thể tải tệp lên. Vui lòng thử lại.";
}

function toEditorForm(exam) {
  return {
    id: exam.id,
    title: exam.title ?? "",
    level: exam.level ?? TOPIK_LEVELS[0],
    year: String(exam.year ?? new Date().getFullYear()),
    round: exam.round ?? "",
    durationMinutes: String(exam.durationMinutes ?? 40),
    status: exam.status ?? "draft",
    description: exam.description ?? "",
    audioUrl: exam.audioUrl ?? "",
    audioPublicId: exam.audioPublicId ?? "",
    questions: Array.isArray(exam.questions)
      ? exam.questions.map((question) => ({
          ...question,
          id: question.id ?? emptyQuestion(question.section).id,
          sourceNumber: question.sourceNumber ?? null,
          text: question.text ?? "",
          passage: question.passage ?? "",
          script: question.script ?? "",
          writingType: question.writingType ?? (question.section === "writing" ? 53 : null),
          writingInfo: question.writingInfo ?? "",
          minCharacters: question.minCharacters ?? (question.section === "writing" ? (Number(question.writingType ?? 53) === 54 ? 600 : Number(question.writingType ?? 53) === 53 ? 200 : null) : null),
          maxCharacters: question.maxCharacters ?? (question.section === "writing" ? (Number(question.writingType ?? 53) === 54 ? 700 : Number(question.writingType ?? 53) === 53 ? 300 : null) : null),
          modelEssay: question.modelEssay ?? "",
          gradingCriteria: question.gradingCriteria ?? "",
          options: Array.isArray(question.options)
            ? [...question.options]
            : ["", "", "", ""],
          answerIndex: question.answerIndex ?? 0,
          explanation: question.explanation ?? "",
          imageUrl: question.imageUrl ?? "",
          imagePublicId: question.imagePublicId ?? "",
          audioStartSec:
            question.audioStartSec == null
              ? ""
              : String(question.audioStartSec),
          audioEndSec:
            question.audioEndSec == null ? "" : String(question.audioEndSec),
          category: question.category ?? "",
        }))
      : [],
  };
}

export default function AdminTopikEditor() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(createEmptyExam);
  const formRef = useRef(form);
  const [loadedExamId, setLoadedExamId] = useState(null);
  const [loadErrorState, setLoadErrorState] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [questionListExpanded, setQuestionListExpanded] = useState(true);
  const [step, setStep] = useState(examId ? 2 : 1);
  const [activeSection, setActiveSection] = useState("listening");
  const [examInfoOpen, setExamInfoOpen] = useState(false);
  const [hasValidated, setHasValidated] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const questionEditorRef = useRef(null);
  const audioRef = useRef(null);
  const rangePreviewEndRef = useRef(null);
  const persistedUploadsRef = useRef([]);
  const [isUploading, setIsUploading] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [audioMetadata, setAudioMetadata] = useState({
    url: "",
    duration: null,
  });
  const audioDurationSec =
    audioMetadata.url === form.audioUrl ? audioMetadata.duration : null;
  const loadError =
    loadErrorState && loadErrorState.examId === examId
      ? loadErrorState.message
      : "";
  const isLoading =
    Boolean(examId) && loadedExamId !== examId && !loadError;

  useEffect(() => {
    formRef.current = form;
  }, [form]);

  useEffect(() => {
    if (!examId) return undefined;

    let active = true;

    getTopikExamRequest(examId)
      .then((exam) => {
        if (!active) return;
        if (!exam) {
          setLoadErrorState({
            examId,
            message: "Không tìm thấy đề thi.",
          });
          return;
        }
        const editorForm = toEditorForm(exam);
        setForm(editorForm);
        persistedUploadsRef.current = collectUploadRefs(editorForm);
        setLoadedExamId(examId);
        setIsDirty(false);
        setHasValidated(false);
        setCurrentQuestionIndex(0);
        setActiveSection(editorForm.questions[0]?.section ?? "listening");
        setStep(2);
      })
      .catch((error) => {
        if (active) {
          setLoadErrorState({
            examId,
            message: getTopikErrorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [examId]);

  useEffect(() => {
    if (!isDirty) return undefined;

    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (currentQuestionIndex >= 0) {
      questionEditorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [currentQuestionIndex]);

  const validation = useMemo(
    () =>
      hasValidated ? validateTopikExam(form, audioDurationSec) : null,
    [form, hasValidated, audioDurationSec],
  );
  const questionsBySection = useMemo(
    () =>
      SECTIONS.filter((section) => form.level === "TOPIK II" || section.value !== "writing").map((section) => ({
        ...section,
        questions: form.questions
          .map((question, index) => ({ question, index }))
          .filter(({ question }) => question.section === section.value),
      })),
    [form.questions, form.level],
  );
  const currentQuestion = form.questions[currentQuestionIndex] ?? null;
  const activeQuestionEntries = useMemo(
    () => form.questions.map((question, index) => ({ question, index }))
      .filter(({ question }) => question.section === activeSection),
    [form.questions, activeSection],
  );
  const activeQuestionPosition = activeQuestionEntries.findIndex(({ index }) => index === currentQuestionIndex);

  function selectActiveSection(section) {
    setActiveSection(section);
    setCurrentQuestionIndex(form.questions.findIndex((question) => question.section === section));
  }

  function validateExamBasics() {
    const errors = [];
    if (!form.title.trim()) errors.push("Vui lòng nhập tên đề thi.");
    const year = Number(form.year);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) errors.push("Năm phải là số nguyên từ 2000 đến 2100.");
    const duration = Number(form.durationMinutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 300) errors.push("Thời gian làm bài phải từ 1 đến 300 phút.");
    return errors;
  }

  function continueToQuestions() {
    const errors = validateExamBasics();
    if (errors.length) {
      setSaveError(errors.join(" "));
      return;
    }
    setSaveError("");
    setStep(2);
  }

  function markChanged() {
    setIsDirty(true);
    setSaveError("");
  }

  function updateExamField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    if (field === "audioUrl") rangePreviewEndRef.current = null;
    markChanged();
  }

  function updateQuestion(index, changes) {
    setForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...changes } : question,
      ),
    }));
    markChanged();
  }

  function updateQuestionById(questionId, changes) {
    setForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question) =>
        question.id === questionId ? { ...question, ...changes } : question,
      ),
    }));
    markChanged();
  }

  function applyScannedQuestion(targetQuestionId, scanned) {
    if (!targetQuestionId || !scanned || !formRef.current.questions.some((question) => question.id === targetQuestionId)) return;
    setForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question) => question.id === targetQuestionId
        ? {
            ...question,
            section: ["reading", "listening", "writing"].includes(scanned.section) ? scanned.section : activeSection,
            text: scanned.text ?? "",
            passage: scanned.passage ?? "",
            script: scanned.script ?? "",
            options: Array.isArray(scanned.options)
              ? [...scanned.options, "", "", "", ""].slice(0, 4)
              : ["", "", "", ""],
            category: scanned.category ?? "",
            writingType: scanned.writingType ?? question.writingType,
            writingInfo: scanned.writingInfo ?? question.writingInfo,
            ...(scanned.section === "writing" && scanned.writingType
              ? {
                  minCharacters: scanned.writingType === 53 ? 200 : scanned.writingType === 54 ? 600 : null,
                  maxCharacters: scanned.writingType === 53 ? 300 : scanned.writingType === 54 ? 700 : null,
                }
              : {}),
            sourceNumber: getQuestionSourceNumber(scanned) ?? question.sourceNumber ?? null,
          }
        : question),
    }));
    markChanged();
  }

  function applyScannedImage(targetQuestionId, uploaded) {
    if (!targetQuestionId) return;
    updateQuestionById(targetQuestionId, {
      imageUrl: uploaded.url,
      imagePublicId: uploaded.publicId,
    });
  }

  function importScannedQuestions(questions) {
    if (!Array.isArray(questions) || questions.length === 0) return;
    const imported = questions.map((question) => {
      const writingType = question.writingType ?? (activeSection === "writing" ? 51 : null);
      return {
        ...createEmptyQuestion(activeSection),
        section: activeSection,
        text: question.text ?? "",
        passage: question.passage ?? "",
        script: question.script ?? "",
        options: Array.isArray(question.options)
          ? [...question.options, "", "", "", ""].slice(0, 4)
          : ["", "", "", ""],
        category: question.category ?? "",
        writingType,
        writingInfo: question.writingInfo ?? "",
        minCharacters: writingType === 53 ? 200 : writingType === 54 ? 600 : null,
        maxCharacters: writingType === 53 ? 300 : writingType === 54 ? 700 : null,
        sourceNumber: getQuestionSourceNumber(question),
      };
    });
    setForm((previous) => ({ ...previous, questions: [...previous.questions, ...imported] }));
    setCurrentQuestionIndex(form.questions.length);
    markChanged();
  }

  function applyParsedQuestionValues(items, field, label, targetSection) {
    if (!Array.isArray(items) || items.length === 0) {
      setMediaError(`Không tìm thấy ${label} hợp lệ trong PDF.`);
      return 0;
    }

    const questionSnapshot = form.questions;
    const targetQuestions = questionSnapshot.filter((question) => {
      if (field === "script" && question.section !== "listening") return false;
      return !targetSection || field === "script" || question.section === targetSection;
    });
    if (targetQuestions.length === 0) {
      setMediaError(field === "script"
        ? "Không có câu nghe để ghép lời thoại."
        : "Không có câu hỏi thuộc phần thi đã chọn để ghép đáp án.");
      return 0;
    }

    const scopedItems = field === "script"
      ? items
      : items.filter((item) => !item.section || !targetSection || item.section === targetSection);
    const patchByQuestionId = new Map();
    const consumedItems = new Set();
    const ambiguousQuestionIds = new Set();
    const warnings = [];
    const sourceNumbers = [...new Set(scopedItems
      .map((item) => item.questionNumber)
      .filter((number) => Number.isInteger(number) && number > 0))];

    sourceNumbers.forEach((sourceNumber) => {
      const itemIndexes = scopedItems
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.questionNumber === sourceNumber)
        .map(({ index }) => index);
      const questionMatches = targetQuestions.filter((question) => question.sourceNumber === sourceNumber);

      if (questionMatches.length > 1 || itemIndexes.length > 1) {
        questionMatches.forEach((question) => ambiguousQuestionIds.add(question.id));
        itemIndexes.forEach((index) => consumedItems.add(index));
        warnings.push(`Số câu gốc ${sourceNumber} bị trùng hoặc không duy nhất; đã bỏ qua để tránh ghi nhầm.`);
        return;
      }

      if (questionMatches.length === 1 && itemIndexes.length === 1) {
        const question = questionMatches[0];
        const itemIndex = itemIndexes[0];
        patchByQuestionId.set(question.id, { [field]: scopedItems[itemIndex][field] });
        consumedItems.add(itemIndex);
      }
    });

    const unmatchedItemIndexes = scopedItems
      .map((_, index) => index)
      .filter((index) => !consumedItems.has(index));
    const unmatchedQuestions = targetQuestions.filter((question) =>
      !patchByQuestionId.has(question.id) && !ambiguousQuestionIds.has(question.id),
    );
    const unnumberedQuestions = unmatchedQuestions.filter((question) =>
      !Number.isInteger(question.sourceNumber) || question.sourceNumber < 1,
    );

    const needsFallback =
      unnumberedQuestions.length > 0 ||
      patchByQuestionId.size === 0 ||
      unmatchedItemIndexes.length > 0;
    if (needsFallback) {
      const fallbackQuestions = unnumberedQuestions.length > 0
        ? unnumberedQuestions
        : unmatchedQuestions;
      if (unmatchedItemIndexes.length > 0 && fallbackQuestions.length > 0) {
        const confirmed = window.confirm(
          `Một số câu chưa có hoặc không khớp “Số câu gốc (PDF)”. Bạn có muốn ghép ${label} còn lại theo thứ tự vị trí không?`,
        );
        if (confirmed) {
          unmatchedItemIndexes.forEach((itemIndex, position) => {
            const question = fallbackQuestions[position];
            if (question) patchByQuestionId.set(question.id, { [field]: scopedItems[itemIndex][field] });
          });
          if (unmatchedItemIndexes.length > fallbackQuestions.length) {
            warnings.push(`Một số ${label} chưa được ghép. Hãy đặt “Số câu gốc (PDF)” cho các câu còn lại.`);
          }
        } else {
          warnings.push(`Chưa ghép ${label} theo vị trí. Hãy đặt “Số câu gốc (PDF)” cho câu cần ghép.`);
        }
      } else {
        warnings.push(`Có câu chưa được ghép ${label}. Hãy kiểm tra và đặt “Số câu gốc (PDF)” cho các câu tương ứng.`);
      }
    }

    if (patchByQuestionId.size === 0) {
      setMediaError(warnings.join(" ") || `Không ghép được ${label}. Hãy đặt “Số câu gốc (PDF)” cho các câu tương ứng.`);
      return 0;
    }
    setForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question) => {
        const patch = patchByQuestionId.get(question.id);
        return patch ? { ...question, ...patch } : question;
      }),
    }));
    setMediaError(warnings.join(" "));
    markChanged();
    return patchByQuestionId.size;
  }

  function applyScannedAnswers(answers, targetSection) {
    return applyParsedQuestionValues(answers, "answerIndex", "đáp án", targetSection);
  }

  function applyScannedScripts(targetQuestionId, scriptText) {
    if (!targetQuestionId || !scriptText) return;
    updateQuestionById(targetQuestionId, { script: scriptText });
  }

  async function handleUpload(kind, file, questionId = null) {
    if (!file || isSaving) return;
    setIsUploading(true);
    setMediaError("");
    try {
      const uploaded =
        kind === "audio" ? await uploadAudio(file) : await uploadImage(file);
      if (kind === "audio") {
        updateExamField("audioUrl", uploaded.url);
        updateExamField("audioPublicId", uploaded.publicId);
      } else {
        updateQuestionById(questionId, {
          imageUrl: uploaded.url,
          imagePublicId: uploaded.publicId,
        });
      }
    } catch (error) {
      setMediaError(getUploadErrorMessage(error));
    } finally {
      setIsUploading(false);
    }
  }

  function getCurrentAudioTime() {
    if (!audioRef.current) return null;

    const rounded = Math.round(audioRef.current.currentTime * 10) / 10;
    return Number.isFinite(audioRef.current.duration)
      ? Math.min(rounded, Math.floor(audioRef.current.duration * 10) / 10)
      : rounded;
  }

  async function playAudioRange() {
    const start = Number(currentQuestion?.audioStartSec);
    const end = Number(currentQuestion?.audioEndSec);
    if (
      !audioRef.current ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start
    ) {
      setMediaError("Vui lòng nhập mốc bắt đầu và kết thúc hợp lệ.");
      return;
    }

    setMediaError("");
    rangePreviewEndRef.current = end;
    audioRef.current.currentTime = start;
    try {
      await audioRef.current.play();
    } catch {
      rangePreviewEndRef.current = null;
      setMediaError("Không thể phát âm thanh. Vui lòng thử lại.");
    }
  }

  function stopAudioAtRangeEnd(event) {
    if (
      rangePreviewEndRef.current !== null &&
      event.currentTarget.currentTime >= rangePreviewEndRef.current
    ) {
      event.currentTarget.pause();
      rangePreviewEndRef.current = null;
    }
  }

  function updateOption(questionIndex, optionIndex, value) {
    setForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              options: question.options.map((option, currentOptionIndex) =>
                currentOptionIndex === optionIndex ? value : option,
              ),
            }
          : question,
      ),
    }));
    markChanged();
  }

  function addQuestion() {
    const newIndex = form.questions.length;
    const sectionQuestions = form.questions.filter((question) => question.section === activeSection);
    const writingType = activeSection === "writing"
      ? [51, 52, 53, 54][Math.min(sectionQuestions.length, 3)]
      : null;
    setForm((previous) => ({
      ...previous,
      questions: [
        ...previous.questions,
        {
          ...createEmptyQuestion(activeSection),
          ...(writingType ? { writingType, options: [] } : {}),
          minCharacters: writingType === 53 ? 200 : writingType === 54 ? 600 : null,
          maxCharacters: writingType === 53 ? 300 : writingType === 54 ? 700 : null,
        },
      ],
    }));
    setCurrentQuestionIndex(newIndex);
    markChanged();
  }

  function duplicateQuestion() {
    if (!currentQuestion) return;
    const duplicateId = emptyQuestion(currentQuestion.section).id;
    const duplicate = {
      ...currentQuestion,
      id: duplicateId,
      options: [...currentQuestion.options],
    };
    const nextQuestions = [...form.questions];
    nextQuestions.splice(currentQuestionIndex + 1, 0, duplicate);
    setForm((previous) => ({ ...previous, questions: nextQuestions }));
    setCurrentQuestionIndex(currentQuestionIndex + 1);
    markChanged();
  }

  function removeQuestion() {
    if (!currentQuestion) return;
    const nextQuestions = form.questions.filter(
      (_, index) => index !== currentQuestionIndex,
    );
    setForm((previous) => ({ ...previous, questions: nextQuestions }));
    setCurrentQuestionIndex(
      Math.min(currentQuestionIndex, Math.max(0, nextQuestions.length - 1)),
    );
    markChanged();
  }

  function requestLeave(event) {
    event?.preventDefault();
    if (isSaving || isUploading) return;
    if (
      isDirty &&
      !window.confirm("Bạn có thay đổi chưa lưu. Bạn có chắc muốn rời trang?")
    ) {
      return;
    }
    navigate("/admin/topik");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving || isUploading) return;

    const basicErrors = validateExamBasics();
    if (basicErrors.length) {
      setSaveError(basicErrors.join(" "));
      return;
    }
    if (form.questions.length === 0) {
      setSaveError("Đề thi cần ít nhất 1 câu hỏi để lưu.");
      return;
    }
    const formValidation = validateTopikExam(form, audioDurationSec);
    const questionFieldErrors = formValidation.errors.filter(
      (error) => error.questionIndex !== null,
    );
    if (questionFieldErrors.length > 0) {
      setHasValidated(true);
      setCurrentQuestionIndex(questionFieldErrors[0].questionIndex);
      setActiveSection(form.questions[questionFieldErrors[0].questionIndex]?.section ?? activeSection);
      setSaveError("Vui lòng kiểm tra số câu gốc và các mốc audio đã nhập.");
      return;
    }

    const payload = {
      id: form.id,
      title: form.title.trim(),
      level: form.level,
      year: Number(form.year) || new Date().getFullYear(),
      round: form.round.trim(),
      durationMinutes: Math.max(1, Number(form.durationMinutes) || 1),
      status: form.status,
      description: form.description.trim(),
      audioUrl: form.audioUrl || null,
      audioPublicId: form.audioPublicId || null,
      questions: form.questions.map((question) => ({
        id: question.id,
        section: question.section,
        text: question.text.trim(),
        writingType: question.section === "writing" && question.writingType ? Number(question.writingType) : null,
        writingInfo: question.section === "writing" ? question.writingInfo.trim() : "",
        minCharacters: question.section === "writing" ? (Number(question.minCharacters) || (Number(question.writingType) === 54 ? 600 : Number(question.writingType) === 53 ? 200 : null)) : null,
        maxCharacters: question.section === "writing" ? (Number(question.maxCharacters) || (Number(question.writingType) === 54 ? 700 : Number(question.writingType) === 53 ? 300 : null)) : null,
        modelEssay: question.section === "writing" ? question.modelEssay.trim() : "",
        gradingCriteria: question.section === "writing" ? question.gradingCriteria.trim() : "",
        passage: question.passage.trim(),
        script:
          question.section === "listening" ? question.script.trim() : "",
        options: question.options.map((option) => option.trim()),
        answerIndex: question.answerIndex,
        explanation: question.explanation.trim(),
        imageUrl: question.imageUrl || null,
        imagePublicId: question.imagePublicId || null,
        audioStartSec:
          question.section === "listening" &&
          String(question.audioStartSec ?? "").trim() !== "" &&
          !(Number(question.audioStartSec) === 0 && Number(question.audioEndSec ?? 0) === 0)
            ? Number(question.audioStartSec)
            : null,
        audioEndSec:
          question.section === "listening" &&
          String(question.audioEndSec ?? "").trim() !== "" &&
          Number(question.audioEndSec) > 0
            ? Number(question.audioEndSec)
            : null,
        category: (question.category ?? "").trim(),
        sourceNumber:
          question.sourceNumber === null ||
          question.sourceNumber === undefined ||
          String(question.sourceNumber).trim() === ""
            ? null
            : Number(question.sourceNumber),
      })),
    };

    setIsSaving(true);
    setSaveError("");
    try {
      if (examId) {
        await updateTopikExamRequest(examId, payload);
      } else {
        await createTopikExamRequest(payload);
      }
      setIsDirty(false);
      const currentUploads = collectUploadRefs(payload);
      const currentKeys = new Set(
        currentUploads.map((upload) => `${upload.kind}:${upload.publicId}`),
      );
      const obsoleteUploads = persistedUploadsRef.current.filter(
        (upload) =>
          !currentKeys.has(`${upload.kind}:${upload.publicId}`),
      );
      const uniqueObsoleteUploads = [
        ...new Map(
          obsoleteUploads.map((upload) => [
            `${upload.kind}:${upload.publicId}`,
            upload,
          ]),
        ).values(),
      ];
      for (const upload of uniqueObsoleteUploads) {
        void deleteUpload(upload.publicId, upload.kind).catch((error) => {
          console.error(
            "Failed to delete replaced TOPIK media:",
            getUploadErrorMessage(error),
            error,
          );
        });
      }
      persistedUploadsRef.current = currentUploads;
      navigate("/admin/topik");
    } catch (error) {
      setSaveError(getTopikErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  if (step === 1 && !examId) {
    return (
      <div className="flex min-h-screen bg-gray-50/60">
        <div className="hidden md:block"><AdminSidebar /></div>
        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
          <div className="mx-auto max-w-3xl">
            <header className="mb-6 border-b border-gray-200 pb-5">
              <Link to="/admin/topik" onClick={requestLeave} className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-emerald-800"><ArrowLeft className="h-4 w-4" />Quay lại danh sách đề</Link>
              <h1 className="text-2xl font-black text-gray-900">Tạo đề thi TOPIK · Bước 1</h1>
              <p className="mt-1 text-sm text-gray-500">Nhập thông tin đề thi trước, sau đó thêm câu hỏi theo từng phần.</p>
            </header>
            <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold text-gray-900">Thông tin đề thi</h2>
              <Field label="Tên đề thi"><input type="text" maxLength={150} value={form.title} onChange={(event) => updateExamField("title", event.target.value)} className={inputClass} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Cấp"><select value={form.level} onChange={(event) => updateExamField("level", event.target.value)} className={inputClass}>{TOPIK_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}</select></Field>
                <Field label="Năm"><input type="number" min="2000" max="2100" value={form.year} onChange={(event) => updateExamField("year", event.target.value)} className={inputClass} /></Field>
                <Field label="Kỳ thi / bộ đề"><input type="text" maxLength={50} value={form.round} onChange={(event) => updateExamField("round", event.target.value)} className={inputClass} /></Field>
                <Field label="Thời gian (phút)"><input type="number" min="1" max="300" value={form.durationMinutes} onChange={(event) => updateExamField("durationMinutes", event.target.value)} className={inputClass} /></Field>
                <Field label="Trạng thái"><select value={form.status} onChange={(event) => updateExamField("status", event.target.value)} className={inputClass}><option value="draft">Bản nháp (học viên chưa thấy)</option><option value="published">Xuất bản (học viên có thể làm)</option></select></Field>
              </div>
              <Field label="Mô tả"><textarea maxLength={500} rows={3} value={form.description} onChange={(event) => updateExamField("description", event.target.value)} className={textareaClass} /></Field>
              {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
              <button type="button" onClick={continueToQuestions} className="rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-900">Tiếp tục tạo câu hỏi</button>
            </section>
          </div>
        </main>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen bg-gray-50/60">
        <div className="hidden md:block">
          <AdminSidebar />
        </div>
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <p className="mx-auto max-w-3xl rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">
            Đang tải...
          </p>
        </main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen bg-gray-50/60">
        <div className="hidden md:block">
          <AdminSidebar />
        </div>
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <div className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-6">
            <p role="alert" className="text-sm text-red-700">
              {loadError}
            </p>
            <Link
              to="/admin/topik"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Về danh sách đề
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50/60">
      <div className="hidden md:block">
        <AdminSidebar />
      </div>
      <main className="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
        <div className="mx-auto max-w-[1600px]">
        <header className="mb-6 flex flex-col gap-4 border-b border-gray-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <Link
              to="/admin/topik"
              onClick={requestLeave}
              className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-gray-500 transition hover:text-emerald-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại danh sách đề
            </Link>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="text-xl font-black tracking-tight text-gray-900 md:text-2xl">
                {examId ? "Sửa đề thi TOPIK" : "Thêm đề thi TOPIK"}
              </h1>
              <span className="text-xs font-medium text-gray-500">
                {form.questions.length} câu hỏi
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen((open) => !open)}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              {scannerOpen ? "Đóng quét PDF" : "Mở công cụ quét PDF"}
            </button>
            <button
              type="button"
              onClick={requestLeave}
              disabled={isSaving || isUploading}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="topik-exam-editor"
              disabled={isSaving || isUploading}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {isUploading
                ? "Đang tải lên..."
                : isSaving
                  ? "Đang lưu..."
                  : "Lưu đề thi"}
            </button>
          </div>
        </header>

        {validation?.errors.length > 0 && (
          <section
            role="alert"
            className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4"
          >
            <h2 className="text-sm font-bold text-red-800">
              Vui lòng sửa các lỗi sau ({validation.errors.length}):
            </h2>
            <ul className="mt-2 max-h-40 list-inside list-disc space-y-1 overflow-y-auto text-xs text-red-700">
              {validation.errors.map((error, index) => (
                <li key={`${error.message}-${index}`}>
                  {error.questionIndex === null ? (
                    error.message
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentQuestionIndex(error.questionIndex)
                      }
                      className="text-left underline decoration-red-300 underline-offset-2 hover:text-red-900"
                    >
                      {error.message}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {(saveError || mediaError) && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            {saveError || mediaError}
          </p>
        )}

        <div className={scannerOpen ? "grid grid-cols-1 items-start gap-6 lg:grid-cols-2" : ""}>
        {scannerOpen && (
          <TopikPdfScannerPane
            currentQuestion={currentQuestion}
            defaultSection={activeSection}
            strictSection
            onApplySingleQuestion={applyScannedQuestion}
            onApplyQuestionImage={applyScannedImage}
            onImportPageQuestions={importScannedQuestions}
            onApplyAnswers={applyScannedAnswers}
            onApplyScripts={applyScannedScripts}
          />
        )}
        <form
          id="topik-exam-editor"
          onSubmit={handleSubmit}
          noValidate
          className={scannerOpen ? "grid grid-cols-1 items-start gap-5" : "grid grid-cols-1 items-start gap-5 xl:grid-cols-[320px_minmax(0,1fr)]"}
        >
          <aside className="space-y-4 xl:sticky xl:top-5 xl:max-h-[calc(100vh-2.5rem)] xl:overflow-y-auto">
            <button type="button" onClick={() => setExamInfoOpen((open) => !open)} className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-sm font-bold text-gray-800">{examInfoOpen ? "Thu gọn thông tin đề thi" : "Thông tin đề thi"}</button>
            {examInfoOpen && <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 text-sm font-bold text-gray-900">
                Thông tin đề thi
              </h2>
              <div className="space-y-3">
                <Field label="Tên đề thi">
                  <input
                    type="text"
                    maxLength={150}
                    value={form.title}
                    onChange={(event) =>
                      updateExamField("title", event.target.value)
                    }
                    placeholder="Ví dụ: Đề thử TOPIK I - Bộ 3"
                    className={inputClass}
                  />
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Cấp">
                    <select
                      value={form.level}
                      onChange={(event) =>
                        updateExamField("level", event.target.value)
                      }
                      className={inputClass}
                    >
                      {TOPIK_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Năm">
                    <input
                      type="number"
                      min="2000"
                      max="2100"
                      value={form.year}
                      onChange={(event) =>
                        updateExamField("year", event.target.value)
                      }
                      className={inputClass}
                    />
                  </Field>
                </div>

                <Field label="Kỳ thi / bộ đề">
                  <input
                    type="text"
                    maxLength={50}
                    value={form.round}
                    onChange={(event) =>
                      updateExamField("round", event.target.value)
                    }
                    placeholder="Ví dụ: Kỳ 91"
                    className={inputClass}
                  />
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Thời gian (phút)">
                    <input
                      type="number"
                      min="1"
                      max="300"
                      value={form.durationMinutes}
                      onChange={(event) =>
                        updateExamField("durationMinutes", event.target.value)
                      }
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Trạng thái">
                    <select
                      value={form.status}
                      onChange={(event) =>
                        updateExamField("status", event.target.value)
                      }
                      className={inputClass}
                    >
                      <option value="draft">
                        Bản nháp (học viên chưa thấy)
                      </option>
                      <option value="published">
                        Xuất bản (học viên có thể làm)
                      </option>
                    </select>
                  </Field>
                </div>

                <Field label="Mô tả">
                  <textarea
                    maxLength={500}
                    rows={3}
                    value={form.description}
                    onChange={(event) =>
                      updateExamField("description", event.target.value)
                    }
                    placeholder="Mô tả ngắn về nội dung đề (không bắt buộc)"
                    className={textareaClass}
                  />
                </Field>

                {activeSection === "listening" && <div className="border-t border-gray-100 pt-4">
                  <p className="mb-2 text-xs font-semibold text-gray-700">
                    Audio của đề
                  </p>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,audio/ogg,.mp3,.m4a,.aac,.wav,.ogg"
                    disabled={isUploading || isSaving}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      handleUpload("audio", file);
                    }}
                    className="block w-full text-xs text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-emerald-800 hover:file:bg-emerald-100 disabled:opacity-50"
                  />
                  {isUploading && (
                    <p className="mt-2 text-xs text-gray-500">
                      Đang tải lên...
                    </p>
                  )}
                  {form.audioUrl && (
                    <div className="mt-3 space-y-2">
                      <audio
                        ref={audioRef}
                        src={form.audioUrl}
                        controls
                        preload="metadata"
                        onLoadedMetadata={(event) => {
                          const duration = event.currentTarget.duration;
                          setAudioMetadata({
                            url: form.audioUrl,
                            duration: Number.isFinite(duration)
                              ? duration
                              : null,
                          });
                        }}
                        onTimeUpdate={stopAudioAtRangeEnd}
                        className="w-full"
                      />
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => {
                          updateExamField("audioUrl", "");
                          updateExamField("audioPublicId", "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-100 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa audio
                      </button>
                    </div>
                  )}
                </div>}
              </div>
            </section>}

            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-3">
                {SECTIONS.filter((section) => form.level === "TOPIK II" || section.value !== "writing").map((section) => {
                  const count = form.questions.filter((question) => question.section === section.value).length;
                  return <button key={section.value} type="button" onClick={() => selectActiveSection(section.value)} className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${activeSection === section.value ? "border-emerald-700 bg-emerald-800 text-white" : "border-gray-200 text-gray-600 hover:border-emerald-300"}`}>{section.label} ({count})</button>;
                })}
              </div>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-gray-900">
                  Danh sách câu hỏi
                </h2>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-gray-100 px-2 py-1 text-[10px] font-bold text-gray-500">
                    {form.questions.length}
                  </span>
                  <button type="button" onClick={() => setQuestionListExpanded((expanded) => !expanded)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-gray-500 hover:bg-gray-100">
                    {questionListExpanded ? <><ChevronUp className="h-3.5 w-3.5" />Thu gọn</> : <><ChevronDown className="h-3.5 w-3.5" />Mở rộng</>}
                  </button>
                </div>
              </div>

              {questionListExpanded && <div className="space-y-4">
                {questionsBySection.filter((section) => section.value === activeSection).map((section) => (
                  <section key={section.value}>
                    <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                      {section.label} ({section.questions.length})
                    </h3>
                    {section.questions.length === 0 ? (
                      <p className="text-xs text-gray-400">Chưa có câu hỏi.</p>
                    ) : (
                      <div className="grid grid-cols-4 gap-2">
                        {section.questions.map(({ question, index }, questionPosition) => {
                          const isCurrent = currentQuestionIndex === index;
                          const writingType = Number(question.writingType);
                          const displayNumber = section.value === "writing"
                            ? ([51, 52, 53, 54].includes(writingType) ? writingType : 51 + questionPosition)
                            : questionPosition + 1;
                          const hasErrors =
                            (validation?.questionErrors[index]?.length ?? 0) >
                            0;
                          return (
                            <button
                              key={form.questions[index].id}
                              type="button"
                              onClick={() => setCurrentQuestionIndex(index)}
                              aria-label={`Câu ${displayNumber}, ${section.label}${
                                hasErrors ? ", có lỗi" : ""
                              }`}
                              aria-current={isCurrent ? "step" : undefined}
                              aria-invalid={hasErrors}
                              className={`relative rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                                hasErrors
                                  ? "border-red-300 bg-red-50 text-red-700"
                                  : isCurrent
                                    ? "border-emerald-700 bg-emerald-800 text-white"
                                    : "border-gray-200 bg-white text-gray-600 hover:border-emerald-300 hover:text-emerald-800"
                              } ${isCurrent && hasErrors ? "ring-2 ring-emerald-500 ring-offset-1" : ""}`}
                            >
                              {displayNumber}
                              {hasErrors && (
                                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                ))}
              </div>}

              <button
                type="button"
                onClick={addQuestion}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                <Plus className="h-4 w-4" />
                Thêm câu hỏi
              </button>
            </section>
          </aside>

          <section
            ref={questionEditorRef}
            className="min-w-0 scroll-mt-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-7"
          >
            {currentQuestion?.section === activeSection ? (
              <>
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                      Câu {currentQuestion.section === "writing"
                        ? ([51, 52, 53, 54].includes(Number(currentQuestion.writingType))
                          ? Number(currentQuestion.writingType)
                          : 51 + activeQuestionPosition)
                        : activeQuestionPosition + 1} · {sectionLabel(currentQuestion.section)}
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-gray-900">
                      Nội dung câu hỏi
                    </h2>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={duplicateQuestion}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Nhân bản
                    </button>
                    <button
                      type="button"
                      onClick={removeQuestion}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-100 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa câu
                    </button>
                  </div>
                </div>

                <div className="space-y-5">
                  <Field label="Phần thi">
                    <select
                      value={currentQuestion.section}
                      onChange={(event) => {
                        const section = event.target.value;
                        selectActiveSection(section);
                        updateQuestion(currentQuestionIndex, {
                          section,
                          ...(section === "writing"
                            ? { writingType: 51, sourceNumber: null, minCharacters: null, maxCharacters: null, options: [] }
                            : section === "listening"
                              ? { options: ["", "", "", ""] }
                              : {}),
                          ...(section !== "listening"
                            ? { audioStartSec: "", audioEndSec: "" }
                            : {}),
                        });
                      }}
                      className={inputClass}
                    >
                      {SECTIONS.filter((section) => form.level === "TOPIK II" || section.value !== "writing").map((section) => (
                        <option key={section.value} value={section.value}>
                          {section.label}
                        </option>
                      ))}
                    </select>
                  </Field>

                  {!(currentQuestion.section === "writing" && [53, 54].includes(Number(currentQuestion.writingType))) && (<Field label="S&#7889; c&#226;u g&#7889;c (PDF)">
                    <input
                      type="number"
                      min="1"
                      max="500"
                      step="1"
                      value={currentQuestion.sourceNumber ?? ""}
                      onChange={(event) =>
                        updateQuestion(currentQuestionIndex, {
                          sourceNumber: event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        })
                      }
                      placeholder="Không bắt buộc"
                      className={`${inputClass} max-w-40`}
                    />
                  </Field>)}
                  {!(currentQuestion.section === "writing" && [53, 54].includes(Number(currentQuestion.writingType))) && <Field label="N&#7897;i dung c&#226;u h&#7887;i / &#273;&#7873; b&#224;i">
                    <textarea
                      rows={4}
                      value={currentQuestion.text}
                      onChange={(event) =>
                        updateQuestion(currentQuestionIndex, {
                          text: event.target.value,
                        })
                      }
                      placeholder="Ví dụ: 다음 ( )에 들어갈 말로 알맞은 것을 고르십시오."
                      className={textareaClass}
                    />
                  </Field>}

                  {currentQuestion.section === "writing" ? (
                    <>
                      <Field label="Loại câu viết">
                        <select value={currentQuestion.writingType ?? 53} onChange={(event) => {
                          const writingType = Number(event.target.value);
                          updateQuestion(currentQuestionIndex, { writingType, minCharacters: writingType === 53 ? 200 : writingType === 54 ? 600 : null, maxCharacters: writingType === 53 ? 300 : writingType === 54 ? 700 : null });
                        }} className={inputClass}>
                          <option value={51}>Câu 51 · Điền chỗ trống</option>
                          <option value={52}>Câu 52 · Điền chỗ trống</option>
                          <option value={53}>Câu 53 · Phân tích biểu đồ (200–300 chữ)</option>
                          <option value={54}>Câu 54 · Nghị luận (600–700 chữ)</option>
                        </select>
                      </Field>
                      {[51, 52].includes(Number(currentQuestion.writingType)) ? (
                        <>
                          <Field label="Đề bài / Đoạn văn có chỗ trống (ㄱ), (ㄴ)"><textarea rows={7} value={currentQuestion.writingInfo} onChange={(event) => updateQuestion(currentQuestionIndex, { writingInfo: event.target.value })} className={textareaClass} /></Field>
                          {(() => {
                            const answers = parseBlankReferenceAnswers(currentQuestion.modelEssay);
                            const updateAnswer = (key, value) => {
                              const next = { ...answers, [key]: value };
                              updateQuestion(currentQuestionIndex, { modelEssay: serializeBlankReferenceAnswers(next.first, next.second) });
                            };
                            return <div className="grid gap-3 sm:grid-cols-2">
                              <Field label="Đáp án tham khảo (ㄱ)"><input value={answers.first} onChange={(event) => updateAnswer("first", event.target.value)} className={inputClass} /></Field>
                              <Field label="Đáp án tham khảo (ㄴ)"><input value={answers.second} onChange={(event) => updateAnswer("second", event.target.value)} className={inputClass} /></Field>
                            </div>;
                          })()}
                          <p className="text-xs text-gray-500">Có thể thêm ảnh minh họa ở phần ảnh bên dưới.</p>
                        </>
                      ) : (
                        <Field label="Đáp án / Bài viết tham khảo (không bắt buộc)"><textarea rows={8} value={currentQuestion.modelEssay} onChange={(event) => updateQuestion(currentQuestionIndex, { modelEssay: event.target.value })} className={textareaClass} /></Field>
                      )}
                    </>
                  ) : currentQuestion.section === "listening" ? (
                    <Field label="Kịch bản bài nghe (được đọc bằng giọng đọc của trình duyệt)">
                      <textarea
                        rows={7}
                        value={currentQuestion.script}
                        onChange={(event) =>
                          updateQuestion(currentQuestionIndex, {
                            script: event.target.value,
                          })
                        }
                        placeholder="남자: 안녕하세요? 여자: 안녕하세요."
                        className={textareaClass}
                      />
                    </Field>
                  ) : currentQuestion.section === "reading" ? (
                    <Field label="Đoạn văn / câu đề (không bắt buộc)">
                      <textarea
                        rows={7}
                        value={currentQuestion.passage}
                        onChange={(event) =>
                          updateQuestion(currentQuestionIndex, {
                            passage: event.target.value,
                          })
                        }
                        placeholder="Nhập đoạn văn hoặc câu có chỗ trống ( )"
                        className={textareaClass}
                      />
                    </Field>
                  ) : null}

                  <Field label="Ảnh của câu hỏi">
                    <div className="mt-2 space-y-3">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        disabled={isUploading || isSaving}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          handleUpload("image", file, currentQuestion.id);
                        }}
                        className="block w-full text-xs text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-emerald-800 hover:file:bg-emerald-100 disabled:opacity-50"
                      />
                      {currentQuestion.imageUrl && (
                        <div className="space-y-2">
                          <img
                            src={currentQuestion.imageUrl}
                            alt={`Ảnh câu hỏi ${currentQuestionIndex + 1}`}
                            className="max-h-60 max-w-full rounded-xl border border-gray-200 object-contain"
                          />
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() =>
                              updateQuestion(currentQuestionIndex, {
                                imageUrl: "",
                                imagePublicId: "",
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-100 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa ảnh
                          </button>
                        </div>
                      )}
                    </div>
                  </Field>

                  {!(currentQuestion.section === "writing" && [53, 54].includes(Number(currentQuestion.writingType))) && (<Field label="D&#7841;ng c&#226;u h&#7887;i">
                    <input
                      type="text"
                      maxLength={100}
                      list="topik-question-categories"
                      value={currentQuestion.category ?? ""}
                      onChange={(event) =>
                        updateQuestion(currentQuestionIndex, {
                          category: event.target.value,
                        })
                      }
                      placeholder="Ví dụ: Hội thoại ngắn"
                      className={inputClass}
                    />
                    <datalist id="topik-question-categories">
                      <option value="Chọn tranh" />
                      <option value="Hội thoại ngắn" />
                      <option value="Hội thoại dài" />
                      <option value="Đọc hiểu" />
                    </datalist>
                  </Field>)}

                  {currentQuestion.section === "listening" && form.audioUrl && (
                    <div className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4 md:grid-cols-2">
                      <Field label="Bắt đầu (giây)">
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={currentQuestion.audioStartSec}
                            onChange={(event) =>
                              updateQuestion(currentQuestionIndex, {
                                audioStartSec: event.target.value,
                              })
                            }
                            className={inputClass}
                          />
                          <button
                            type="button"
                            disabled={!form.audioUrl}
                            onClick={() => {
                              const time = getCurrentAudioTime();
                              if (time !== null) {
                                updateQuestion(currentQuestionIndex, {
                                  audioStartSec: String(time),
                                });
                              }
                            }}
                            className="mt-1.5 shrink-0 rounded-xl border border-gray-200 bg-white px-2.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                          >
                            Lấy từ trình phát
                          </button>
                        </div>
                      </Field>
                      <Field label="Kết thúc (giây)">
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={currentQuestion.audioEndSec}
                            onChange={(event) =>
                              updateQuestion(currentQuestionIndex, {
                                audioEndSec: event.target.value,
                              })
                            }
                            className={inputClass}
                          />
                          <button
                            type="button"
                            disabled={!form.audioUrl}
                            onClick={() => {
                              const time = getCurrentAudioTime();
                              if (time !== null) {
                                updateQuestion(currentQuestionIndex, {
                                  audioEndSec: String(time),
                                });
                              }
                            }}
                            className="mt-1.5 shrink-0 rounded-xl border border-gray-200 bg-white px-2.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                          >
                            Lấy từ trình phát
                          </button>
                        </div>
                      </Field>
                      <button
                        type="button"
                        onClick={playAudioRange}
                        className="w-fit rounded-xl bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 md:col-span-2"
                      >
                        Nghe thử
                      </button>
                    </div>
                  )}

                  {currentQuestion.section !== "writing" && <fieldset>
                    <legend className="mb-3 text-xs font-semibold text-gray-700">
                      Đáp án (chọn nút tròn ở đáp án đúng)
                    </legend>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {currentQuestion.options.map((option, optionIndex) => (
                        <label
                          key={optionIndex}
                          className={`flex min-h-14 items-center gap-3 rounded-xl border bg-white px-4 py-3 ${
                            currentQuestion.answerIndex === optionIndex
                              ? "border-emerald-500 ring-2 ring-emerald-100"
                              : "border-gray-200"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`answer-${currentQuestion.id}`}
                            checked={
                              currentQuestion.answerIndex === optionIndex
                            }
                            onChange={() =>
                              updateQuestion(currentQuestionIndex, {
                                answerIndex: optionIndex,
                              })
                            }
                            aria-label={`Đáp án ${optionIndex + 1} là đáp án đúng`}
                            className="h-4 w-4 accent-emerald-600"
                          />
                          <span className="text-sm font-bold text-gray-400">
                            {OPTION_MARKS[optionIndex]}
                          </span>
                          <input
                            type="text"
                            value={option}
                            onChange={(event) =>
                              updateOption(
                                currentQuestionIndex,
                                optionIndex,
                                event.target.value,
                              )
                            }
                            aria-label={`Nội dung đáp án ${optionIndex + 1}`}
                            className="min-w-0 flex-1 bg-transparent text-sm text-gray-800 outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </fieldset>}

                  {currentQuestion.section !== "writing" && <Field label="Giải thích đáp án (hiện sau khi học viên nộp bài)">
                    <textarea
                      rows={5}
                      value={currentQuestion.explanation}
                      onChange={(event) =>
                        updateQuestion(currentQuestionIndex, {
                          explanation: event.target.value,
                        })
                      }
                      className={textareaClass}
                    />
                  </Field>}

                  {validation?.questionErrors[currentQuestionIndex]?.length >
                    0 && (
                    <ul className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">
                      {validation.questionErrors[currentQuestionIndex].map(
                        (error) => (
                          <li key={error}>{error}</li>
                        ),
                      )}
                    </ul>
                  )}
                </div>

                <div className="mt-7 flex items-center justify-between border-t border-gray-100 pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentQuestionIndex(activeQuestionEntries[activeQuestionPosition - 1]?.index ?? currentQuestionIndex)
                    }
                    disabled={activeQuestionPosition <= 0}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Câu trước
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentQuestionIndex(activeQuestionEntries[activeQuestionPosition + 1]?.index ?? currentQuestionIndex)
                    }
                    disabled={activeQuestionPosition >= activeQuestionEntries.length - 1}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Câu tiếp
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex min-h-72 flex-col items-center justify-center text-center">
                <p className="text-sm font-semibold text-gray-600">
                  Đề thi chưa có câu hỏi.
                </p>
                <button
                  type="button"
                  onClick={addQuestion}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-900"
                >
                  <Plus className="h-4 w-4" />
                  Thêm câu hỏi
                </button>
              </div>
            )}
          </section>
        </form>
        </div>
        </div>
      </main>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-gray-700">
        {label}
        {children}
      </label>
    </div>
  );
}

const inputClass =
  "mt-1.5 h-10 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm font-normal text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

const textareaClass =
  "mt-1.5 w-full resize-y rounded-xl border border-gray-200 bg-white px-3.5 py-3 text-sm font-normal text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
