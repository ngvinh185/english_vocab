# LexiLane

Web học tiếng Anh tiếng Việt: bộ từ, cấu trúc đi kèm, nhập tài liệu, flashcard và năm dạng luyện khác, ôn cách quãng, bài đọc/nghe, nói/viết, bài luyện có đồng hồ và lộ trình theo mục tiêu TOEIC.

## Chạy thử

Cần Node.js 22 trở lên. Phần web không cần cài npm dependency để khởi động:

```powershell
npm start
```

Mở `http://127.0.0.1:5300`. Dùng thử lưu trên trình duyệt; đăng nhập dùng dữ liệu riêng trong Supabase. Kết nối Internet cần cho đăng nhập, đồng bộ, tra từ và tải các thư viện đọc PDF/DOCX/Excel. `dist/index.html` cần được phục vụ qua HTTP/HTTPS để các module hoạt động.

```powershell
npm run check
python -m unittest discover -s bridge -p test_*.py
```

Kiểm tra đầu chạy cú pháp JavaScript, 16 hành vi qua interface `createWorkspace` và render 43 trạng thái màn hình. Kiểm tra Python có 4 trường hợp phân quyền cổng SDK với danh tính giả ở ranh giới mạng. Kiểm tra tích hợp riêng `bridge/server.py --check-sdk` đã gọi Claude Pro thật và nhận được giải thích `try to + V` / `try + V-ing`.

## Cấu trúc

- `dist/core/workspace.js`: interface nghiệp vụ dùng chung cho UI và kiểm thử; chống trùng, nhập dữ liệu, lịch ôn, bài làm, bản nháp, mục tiêu và tiến độ.
- `dist/lib/cloud.js`: Supabase và bộ đọc file; cùng interface lưu trữ với bộ nhớ/persistence của khách.
- `dist/views.js`, `dist/app.js`, `dist/styles.css`: giao diện và các tương tác trình duyệt.
- `dist/content.js`: nội dung nguyên bản để khởi động: 16 mục từ/cấu trúc, 4 bài đọc/nghe, 14 câu hỏi và 4 nhiệm vụ nói/viết. Bài luyện ngắn không quy đổi thành điểm TOEIC chính thức. Các Part chưa có câu hỏi được báo chưa có nội dung.
- `supabase/001_*.sql` đến `004_*.sql`: schema đã áp dụng lên project `english-learning`.
- `supabase/rls-check.sql`: dữ liệu thử cô lập, kiểm tra bằng các role thật trong PostgreSQL rồi rollback.
- `bridge/`: dịch vụ Claude Agent SDK cá nhân, hướng dẫn riêng tại `bridge/README.md`.

## Dữ liệu và quyền

Client chỉ có URL và publishable key của Supabase. Mật khẩu do Supabase Auth quản lý; không có password/hash hay service-role key trong bảng hồ sơ hoặc mã client. Các bảng cá nhân có RLS, kiểm tra quyền sở hữu khi ghi, và khóa ngoại kết hợp ngăn gắn mục từ vào bộ của người khác.

Bộ từ riêng tư mặc định. Người học chỉ công bố nội dung bộ khi chủ động chia sẻ; lịch ôn, bài làm và bản ghi âm vẫn riêng tư. Âm thanh dùng bucket private theo thư mục UUID. File PDF/DOCX/CSV/Excel/TXT được trích xuất trên trình duyệt; file gốc không được tự tải lên hay lưu trên server. PDF scan không có lớp chữ được báo rõ; không dùng camera/OCR.

Quản trị được cấp trong schema `private`, không lấy từ metadata người dùng tự sửa. Cổng SDK kiểm tra cả UUID chủ website và quyền quản trị từ server. Tài khoản Claude Pro có thể khác email Supabase; Claude Code trên máy phải đăng nhập đúng tài khoản có Pro.

## Tình trạng phát hành

Đã có [bản online riêng tư](https://lexilane-english-vinh.peacefulfable3.chatgpt.site). Đây là bản triển khai đầu tiên, còn các luồng cần nghiệm thu. Xem `STATUS.md` cho bằng chứng kiểm tra và các phần còn lại.

Trước khi phát hành cần hoàn tất cấu hình Supabase Auth URL/redirect cho tên miền thật, xác minh email/reset password/Google trên môi trường chạy, kiểm tra đồng bộ hai thiết bị, ghi âm private bằng Storage API và các file tài liệu thật. Google OAuth cần thông tin kết nối của chủ website. Không tự nâng gói hay bật dịch vụ trả phí.

Cảnh báo Supabase còn lại: tính năng kiểm tra mật khẩu đã rò rỉ chưa bật; theo tài liệu hiện hành tính năng này cần gói hỗ trợ. Tham khảo: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## SDK riêng

Xem `bridge/README.md`. SDK 0.2.189 đã được cài trong môi trường `.venv`; lần kiểm tra tích hợp đã gọi Claude thật thành công bằng phiên Pro của CLI. Chạy dịch vụ trên cùng máy với trình duyệt bằng `.\.venv\Scripts\python.exe bridge/server.py`. Cổng vẫn xác thực tài khoản Supabase của chủ website trước mỗi yêu cầu từ web; luồng web → Supabase → SDK cần tiếp tục nghiệm thu bằng đăng nhập thật. Bridge không tự đổi tài khoản Google hay sao chép credential.
