# Trợ lý riêng trên máy

Cổng này dùng **Claude Agent SDK Python 0.2.189**, gọi phiên Claude Code cá nhân đang đăng nhập trên máy. Chỉ UUID của chủ website được ghi trong cấu hình và có quyền quản trị thực trong Supabase mới được gọi. Không cung cấp AI bằng subscription cá nhân cho người dùng khác.

Tài khoản Claude Pro có thể dùng Google/email khác với tài khoản Supabase. `owner_id` là UUID đăng nhập website; phiên Claude Code là tài khoản Claude có Pro trên máy. Hai danh tính được kiểm tra cho hai mục đích riêng và không so sánh email. Chủ máy cần đăng nhập Claude Code bằng đúng tài khoản có Pro; bridge không tự đổi hay gộp các tài khoản.

Tại thư mục `app`, chạy PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r bridge/requirements.txt
.\.venv\Scripts\python.exe bridge/server.py
```

Cấu hình hiện tại ở `.local/sdk-config.json`, nằm ngoài Git. Máy mới có thể sao chép `bridge/config.example.json` đến đó rồi điền UUID từ Supabase Auth, origin chính xác của website và đường dẫn CLI. Không dùng wildcard origin, không thêm `null` và không mở cổng 8787 ra Internet. Không cần service role key hay Anthropic API key.

Mở website trên cùng máy, đăng nhập tài khoản chủ rồi chọn **Cài đặt → Trợ lý cá nhân**. Website gửi access token hiện tại; cổng xác minh lại bằng Supabase Auth và RPC kiểm tra quản trị trước khi gọi SDK. Nếu Claude Code chưa đăng nhập, chủ máy cần đăng nhập CLI trước. Máy phải bật và cổng phải đang chạy. Trình duyệt có thể yêu cầu quyền truy cập mạng cục bộ.

SDK không có công cụ shell, đọc/ghi file, MCP hay plugin; không tải cấu hình/skill của project. Mỗi lần là phiên riêng trong thư mục tạm, không lưu hội thoại. Văn bản yêu cầu được gửi đến Claude theo thao tác của chủ tài khoản; kết quả chỉ hiển thị cho chủ và không tự công bố vào kho chung. Giới hạn 15.000 ký tự, một yêu cầu đồng thời, 20 yêu cầu/giờ, timeout 150 giây. Không ghi token hoặc nội dung vào log.

Cổng từ chối khởi động khi phát hiện biến môi trường API/provider có thể chuyển sang thanh toán riêng. Hạn mức Claude Code/subscription vẫn áp dụng. Không tự bật API trả phí.

Kiểm tra quyền cổng (không gọi Claude):

```powershell
python -m unittest discover -s bridge -p test_*.py
```

Các kiểm tra này dùng danh tính giả ở ranh giới mạng; việc xác thực Supabase, gọi Claude thật và quyền mạng cục bộ của trình duyệt phải được kiểm tra trên môi trường chạy có kết nối. Không coi kiểm tra này là bằng chứng gọi SDK thành công.

Kiểm tra tích hợp thật, dùng phiên Claude Code hiện tại và không mở công cụ:

```powershell
.\.venv\Scripts\python.exe bridge/server.py --check-sdk
```

Ngày 29/11/2026 đã cài SDK 0.2.189 và chạy lệnh trên thành công bằng gói Pro. Đây là bằng chứng SDK/CLI hoạt động; chưa thay thế kiểm tra đăng nhập chủ website và gọi từ trình duyệt qua cổng bảo vệ.
