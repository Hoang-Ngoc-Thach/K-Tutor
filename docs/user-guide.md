# K-Tutor User Guide

Hướng dẫn sử dụng các tính năng đã triển khai trên hệ thống học tiếng Hàn **K-Tutor** dành cho **Học viên (Learner)** và **Quản trị viên (Admin)**.

---

## 1. Dành cho Học viên (Learner)

### 1.1 Đăng ký, Đăng nhập & Chọn mục tiêu
1. Truy cập `/auth`, đăng ký tài khoản mới hoặc đăng nhập bằng email và mật khẩu (tối thiểu 8 ký tự).
2. Nếu tài khoản chưa chọn mục tiêu, hệ thống gợi ý chọn mục tiêu học (**Giao tiếp** hoặc **Luyện thi TOPIK**).

### 1.2 Học Từ vựng & Ngữ pháp theo Chủ đề
1. Vào **Chủ đề từ vựng** (`/topics`), chọn cấp độ (Sơ cấp, Trung cấp...).
2. Mở một chủ đề để xem danh sách **Từ vựng** và **Ngữ pháp**:
   - **Flashcard**: bấm để lật thẻ xem nghĩa tiếng Việt, ví dụ và bấm biểu tượng loa để nghe phát âm tiếng Hàn (`ko-KR`).
   - Đánh dấu **Đã nhớ** hoặc **Cần ôn** để lưu tiến độ và duy trì chuỗi học (**Ôn tập giữ chuỗi**).
   - **Ngữ pháp**: đọc giải thích chi tiết kèm câu ví dụ song ngữ Hàn – Việt.

### 1.3 Ôn tập từ vựng (`/review`)
- Hỗ trợ các chế độ luyện tập tương tác: Trắc nghiệm, Ghép cặp, Gõ từ tiếng Hàn, Sắp xếp câu.
- **Ôn tập giữ chuỗi** (`/daily-review`): hoàn thành 4 chặng mini-game từ các từ đã nhớ để tính chuỗi học trong ngày.

### 1.4 Flashcard cá nhân (`/my-flashcards`)
1. Vào **Flashcard của tôi** trên thanh điều hướng bên trái.
2. Bấm **Tạo bộ thẻ mới** để tạo bộ thẻ riêng (ví dụ: *Từ vựng TOPIK II*).
3. Mở bộ thẻ để:
   - **Thêm / Sửa / Xóa thẻ** (Từ tiếng Hàn, Nghĩa tiếng Việt, Ví dụ, Ghi chú).
   - **Tìm kiếm** nhanh theo từ, nghĩa hoặc ví dụ.
   - Chuyển sang tab **Học Flashcard** để lật thẻ, nghe phát âm và **Xáo trộn** thứ tự học.

### 1.5 Luyện thi TOPIK (`/topik`)
1. Chọn một đề thi đã xuất bản trong danh sách **Luyện đề TOPIK**.
2. Chọn chế độ nghe (nếu đề có phần Nghe):
   - **Luyện từng câu**: phát lại từng đoạn audio theo mốc thời gian của từng câu hỏi.
   - **Thi thử**: phát audio 1 lần xuyên suốt, không tua lại, giống thi thật.
3. Làm bài với đồng hồ đếm ngược và bấm **Nộp bài**.
4. Xem màn hình **Kết quả kiểu Study4**:
   - Tổng điểm, số câu đúng / sai / chưa làm.
   - Phân tích chi tiết theo từng phần thi (Nghe / Đọc) và dạng câu hỏi (`category`).
   - Lưới điều hướng câu hỏi, bộ lọc (Tất cả / Sai / Chưa làm), xem ảnh minh họa, giải thích đáp án và nghe lại đúng đoạn audio của từng câu.

---

## 2. Dành cho Quản trị viên (Admin)

1. Đăng nhập bằng tài khoản `admin` để truy cập khu vực `/admin`.
2. **Quản lý Cấp độ & Chủ đề** (`/admin/levels`, `/admin/topics`): thêm, sửa, xóa và sắp xếp thứ tự hiển thị.
3. **Quản lý Nội dung** (`/admin/contents`): thêm/sửa/xóa Từ vựng và Ngữ pháp, hỗ trợ **Import Excel (`.xlsx`)** hàng loạt.
4. **Soạn đề thi TOPIK** (`/admin/topik/new`, `/admin/topik/:id/edit`):
   - Tải lên 1 file audio chung cho toàn đề thi (MP3/WAV/M4A/OGG, tối đa 90 MB).
   - Thêm từng câu hỏi Nghe / Đọc, gán **Dạng câu hỏi**, tải **ảnh minh họa** (tối đa 5 MB), nhập **mốc thời gian bắt đầu – kết thúc (giây)** và bấm **Nghe thử** để kiểm tra đoạn cắt audio.
   - Chọn trạng thái **Nháp** hoặc **Xuất bản** và bấm **Lưu đề thi**.
5. **Quản lý Người dùng & Thống kê** (`/admin/users`, `/admin`): xem thống kê học viên, khóa/mở khóa tài khoản học viên.
