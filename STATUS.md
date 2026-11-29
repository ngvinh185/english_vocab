# Trạng thái LexiLane — 29/11/2026

Đã phát hành [bản online riêng tư](https://lexilane-english-vinh.peacefulfable3.chatgpt.site). Bản đầu đã chạy; chưa coi toàn bộ ticket là hoàn tất nghiệm thu.

- 16/16 kiểm thử nghiệp vụ qua interface mà UI sử dụng.
- 4/4 kiểm thử quyền gateway SDK với danh tính giả tại ranh giới mạng.
- 43 trạng thái màn hình được render để kiểm tra lỗi template; cú pháp toàn bộ JavaScript qua kiểm tra.
- RLS đã được kiểm tra bằng role thật trong database: tài khoản khác không đọc/sửa dữ liệu cá nhân, bản nháp và metadata file ghi âm; không tự nâng quyền; chia sẻ bộ chỉ mở nội dung; review gửi lại không cộng trùng. Dữ liệu thử rollback.
- SDK Python 0.2.189 đã cài. Lệnh `bridge/server.py --check-sdk` gọi Claude Pro thật thành công; nhận được giải thích và ví dụ cho hai cấu trúc `try`.
- Supabase Auth quản lý mật khẩu/hash. Tài khoản quản trị dùng UUID kiểm tra phía server; email Claude Pro có thể khác email Supabase.

## Đang hoàn thiện

1. Nghiệm thu luồng tài khoản, email xác nhận/khôi phục và URL redirect trên tên miền thật. Email chủ project đã tồn tại và được xác minh từ trước; đăng ký lại không thay mật khẩu. Bản sửa UI tách bước xác nhận email, có đăng nhập/khôi phục/gửi lại và trạng thái đang xử lý.
2. Kiểm tra toàn bộ PDF/DOCX/Excel thật, file lỗi/mật khẩu/scan. CSV đã qua kiểm thử nghiệp vụ và đã thao tác được trong bản Chrome local trước đây.
3. Kiểm tra ghi âm/upload/phát lại qua Storage API và đồng bộ hai thiết bị.
4. Kiểm tra lời gọi từ web tới cổng SDK với phiên đăng nhập chủ website và quyền mạng cục bộ. Lần gọi trực tiếp SDK đã thành công.
5. Google OAuth cần cấu hình kết nối của chủ website; chưa được bật. Nhắc nền/email chưa được bật.
6. Kho khởi động có 16 mục từ/cấu trúc, 4 bài đọc/nghe, 14 câu hỏi và 4 nhiệm vụ nói/viết. Chưa có đề đầy đủ mọi Part; UI báo rõ phạm vi và không quy đổi bài ngắn thành điểm TOEIC chính thức.

Bản riêng tư yêu cầu đăng nhập ChatGPT ở cổng truy cập trước khi dùng app. Tài khoản học bên trong app do Supabase quản lý riêng. Không tự mở quyền truy cập công khai trong đợt kiểm tra này.

Security advisor còn cảnh báo tính năng kiểm tra mật khẩu đã rò rỉ chưa bật. Không tự nâng gói để bật. [Hướng dẫn Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
