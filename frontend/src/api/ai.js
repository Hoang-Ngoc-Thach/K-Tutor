import { ApiError, apiFetch } from "./client";

export function translateTextRequest(text) {
  return apiFetch("/ai/translate", { method: "POST", body: { text } });
}

export function getAiErrorMessage(error) {
  if (!(error instanceof ApiError)) return "Không thể dịch nội dung lúc này. Vui lòng thử lại.";
  if (error.status === 0) return "Không thể kết nối tới máy chủ. Vui lòng thử lại sau.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.status === 503 || error.message.includes("AI_NOT_CONFIGURED")) return "Tính năng dịch chưa được cấu hình. Vui lòng thử lại sau.";
  if (error.status === 502 || error.message.includes("AI_SERVICE_FAILED")) return "Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau.";
  if (error.status === 400) return "Văn bản cần dịch không hợp lệ hoặc dài quá 200 ký tự.";
  return "Không thể dịch nội dung lúc này. Vui lòng thử lại.";
}
