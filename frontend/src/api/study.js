import { ApiError, apiFetch } from "./client";

export function getLearnedRequest(topicId) {
  const query = topicId ? `?topicId=${encodeURIComponent(topicId)}` : "";
  return apiFetch(`/study/learned${query}`);
}

// learned = true: đánh dấu đã học; false: bỏ đánh dấu. Trả về { learnedCount }.
export function setLearnedRequest(vocabularyIds, learned) {
  return apiFetch("/study/learned", {
    method: "PUT",
    body: { vocabularyIds, learned },
  });
}

export function getStudyErrorMessage(error) {
  if (!(error instanceof ApiError)) {
    return "Đã có lỗi xảy ra. Vui lòng thử lại.";
  }
  if (error.status === 0) {
    return "Không thể kết nối tới máy chủ. Vui lòng thử lại sau.";
  }
  if (error.status === 401) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (error.status === 404) {
    return "Từ vựng không còn tồn tại. Vui lòng tải lại trang.";
  }
  return "Đã có lỗi xảy ra. Vui lòng thử lại.";
}
