# LexiLane: bản tập trung học từ

## Mục tiêu đã chốt

App chuyên học từ/cụm từ, có kho sẵn và bộ riêng do người dùng nhập hoặc tải file. Kho sẵn được biên soạn theo các mốc 350, 550, 750, 900+; mục tiêu cao bao gồm nền tảng ở mốc trước. Các mốc dùng để tổ chức học liệu, không phải danh sách từ ETS hay dự báo điểm.

## Hành vi

Người học tìm từ theo mục tiêu, chủ đề, Part nguồn hoặc từ khóa. Mỗi mục có từ và nghĩa; từ loại/IPA giữ theo nguồn khi có. Mục đã biên soạn có ví dụ mới và bản dịch; theo yêu cầu nạp hết của người dùng, mục nguồn chưa có ví dụ vẫn được đưa vào học và ghi rõ phần còn trống. Mẫu đi kèm được chọn theo đúng từ/nghĩa, gồm giới từ, to + V, V-ing, tân ngữ hoặc mệnh đề khi phù hợp. Ví dụ của từng mẫu cũng có bản dịch và có thể chọn từ để lưu vào bộ riêng.

Kho chung giữ URL nguồn. Bản sao trong bộ cá nhân có định danh kho để không tạo bản sao khi thêm lại; ghi chú và tiến độ cá nhân được giữ. Những mục có cùng từ và nghĩa trong bộ của người học được tái sử dụng. Tiến độ mục tiêu dựa trên các lượt ôn và mức nhớ thực tế, có thể giảm khi người học đánh dấu quên.

Học theo mục tiêu ưu tiên mục đã lưu đến hạn, sau đó chọn một nhóm nhỏ từ chưa học theo ngân sách thời gian. Sau khi người dùng chọn mục tiêu, nạp toàn bộ bộ của mục tiêu đó vào bộ cá nhân, chia theo chủ đề và buổi học. Trước khi có mục tiêu không tự nạp. File/từ riêng được đưa vào bộ mục tiêu đang học. Người dùng vẫn thêm/sửa/xóa/nhập file và học sáu chế độ trong bộ riêng. Lộ trình hiển thị mục tiêu, thời gian mỗi ngày và lịch học từ; ẩn mục luyện nói, luyện viết, luyện đề khỏi bản đầu.

## Biên soạn dữ liệu

Firecrawl thu thập 51 trang PREP và lưu provenance; dữ liệu đầu vào có 1.409 cặp từ–nghĩa và 68 mẫu diễn đạt email. Đợt đầu có 540 bản biên soạn từ Claude Agent SDK. Phần còn lại được Codex biên soạn trực tiếp trong ledger để sửa lỗi nguồn, viết ví dụ/bản dịch mới và sắp xếp bậc học, không phụ thuộc tài khoản hoặc hạn mức Claude. Mỗi mục giữ dấu vết người/công cụ biên soạn. Không gửi thông tin tài khoản hoặc bài làm của người học để soạn kho.

Đầu vào không rõ hoặc ghép sai được giữ trong báo cáo chờ xử lý thay vì tự đưa vào bài học. Nội dung biên soạn với AI được ghi rõ; không tuyên bố đây là dữ liệu được ETS hoặc giáo viên chứng nhận. Giữ dữ liệu thô để đối chiếu, không sao chép ví dụ/ảnh/audio/sách từ nguồn vào kho học.

## Kiểm tra

Giữ hai seam đã thống nhất: interface `createWorkspace` mà UI sử dụng và phân quyền Supabase thật. Các kiểm thử mới kiểm tra thêm từ kho không nhân bản/ghi đè ghi chú, tiến độ đi theo lượt ôn và giảm khi quên. SQL rollback kiểm tra hai tài khoản có thể học cùng mục kho nhưng không đọc/sửa dữ liệu nhau; định danh kho là duy nhất trong mỗi tài khoản.

QA trình duyệt bao gồm tạo bộ, thêm từ riêng, mở từ kho, lưu mục từ, chọn từ trong ví dụ, học flashcard, bộ lọc và chọn mục tiêu. Dữ liệu biên soạn được kiểm tra trước khi tạo `dist/data/catalogue.json`.
