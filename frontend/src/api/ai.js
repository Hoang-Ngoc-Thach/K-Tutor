import { ApiError, apiFetch } from "./client";

export function translateTextRequest(text) {
  return apiFetch("/ai/translate", { method: "POST", body: { text } });
}

export function ocrTopikQuestionRequest(body) {
  return apiFetch("/ai/topik/ocr-question", { method: "POST", body });
}

export function parseTopikAnswersRequest(payload) {
  const body = typeof payload === "string" ? { text: payload } : payload;
  return apiFetch("/ai/topik/parse-answers", { method: "POST", body });
}

export function parseTopikScriptsRequest(payload) {
  const body = typeof payload === "string" ? { text: payload } : payload;
  return apiFetch("/ai/topik/parse-scripts", { method: "POST", body });
}

export function ocrWritingRequest(formData) {
  return apiFetch("/ai/topik/ocr-writing", { method: "POST", body: formData });
}

export function gradeWritingRequest(body) {
  return apiFetch("/ai/topik/grade-writing", { method: "POST", body });
}

export function explainTopikQuestionRequest(body) {
  return apiFetch("/ai/topik/explain-question", { method: "POST", body });
}

export function getAiErrorMessage(error) {
  if (!(error instanceof ApiError)) return "Không thể xử lý yêu cầu AI lúc này. Vui lòng thử lại.";
  if (error.status === 0) return "Không thể kết nối tới máy chủ. Vui lòng thử lại sau.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.status === 503 || error.message.includes("AI_NOT_CONFIGURED")) return "Dịch vụ AI chưa được cấu hình. Vui lòng thử lại sau.";
  if (error.status === 502 || error.message.includes("AI_SERVICE_FAILED")) return "Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau.";
  if (error.status === 400) return "Dữ liệu gửi tới dịch vụ AI không hợp lệ.";
  return "Không thể xử lý yêu cầu AI lúc này. Vui lòng thử lại.";
}
