import { ApiError, apiFetch } from './client';

export function createAdminNotificationRequest({ title, body, userId, userIds, channels = ['in_app'] } = {}) {
  const payload = { title, body };
  if (Array.isArray(userIds) && userIds.length) payload.userIds = userIds;
  else if (userId) payload.userId = userId;
  payload.channels = channels;
  return apiFetch('/admin/notifications', { method: 'POST', body: payload });
}

export function getAdminNotificationsRequest() {
  return apiFetch('/admin/notifications');
}

export function getNotificationErrorMessage(error) {
  if (!(error instanceof ApiError)) return 'Đã xảy ra lỗi. Vui lòng thử lại.';
  if (error.status === 0) return 'Không thể kết nối tới máy chủ. Vui lòng thử lại sau.';
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error.status === 403) return 'Bạn không có quyền gửi thông báo.';
  if (error.status === 404 && error.message.includes('LEARNER_NOT_FOUND')) return 'Không tìm thấy học viên này.';
  if (error.status === 400) return 'Tiêu đề hoặc nội dung thông báo chưa hợp lệ.';
  return 'Không thể xử lý thông báo. Vui lòng thử lại.';
}
