import { ApiError, apiFetch } from "./client";

export function getPersonalDecksRequest() {
  return apiFetch("/personal-flashcards/decks");
}

export function createPersonalDeckRequest(body) {
  return apiFetch("/personal-flashcards/decks", { method: "POST", body });
}

export function getPersonalDeckRequest(id) {
  return apiFetch(`/personal-flashcards/decks/${id}`);
}

export function updatePersonalDeckRequest(id, body) {
  return apiFetch(`/personal-flashcards/decks/${id}`, { method: "PATCH", body });
}

export function deletePersonalDeckRequest(id) {
  return apiFetch(`/personal-flashcards/decks/${id}`, { method: "DELETE" });
}

export function createPersonalCardRequest(deckId, body) {
  return apiFetch(`/personal-flashcards/decks/${deckId}/cards`, { method: "POST", body });
}

export function updatePersonalCardRequest(cardId, body) {
  return apiFetch(`/personal-flashcards/cards/${cardId}`, { method: "PATCH", body });
}

export function deletePersonalCardRequest(cardId) {
  return apiFetch(`/personal-flashcards/cards/${cardId}`, { method: "DELETE" });
}

export function getPersonalFlashcardErrorMessage(error) {
  if (!(error instanceof ApiError)) return "Đã có lỗi xảy ra. Vui lòng thử lại.";
  if (error.status === 0) return "Không thể kết nối tới máy chủ. Vui lòng thử lại sau.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.message.includes("DECK_TITLE_EXISTS")) return "Bạn đã có bộ thẻ cùng tên này.";
  if (error.message.includes("DECK_NOT_FOUND")) return "Bộ thẻ không còn tồn tại.";
  if (error.message.includes("CARD_NOT_FOUND")) return "Thẻ không còn tồn tại.";
  if (error.status === 404) return "Không tìm thấy dữ liệu yêu cầu.";
  if (error.status === 400) return "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.";
  return "Đã có lỗi xảy ra. Vui lòng thử lại.";
}
