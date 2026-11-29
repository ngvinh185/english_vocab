# Trạng thái LexiLane - 29/11/2026

## Làm mới giao diện theo hướng dẫn ui-ux-pro-max — 29/11/2026

Áp dụng hướng dẫn (đọc file md/CSV, không cài hay chạy script của skill): bảng màu "Language Learning App" (chàm #4F46E5, nền #F5F6FC, xanh tiến độ), chữ phụ đạt tương phản ≥ 4,5:1 (#5F5C78), không còn chữ dưới 11px, chữ thân 15px (16px trên điện thoại), thẻ bo 18px có bóng mềm, nút và thẻ có phản hồi khi rê/bấm (chỉ transform, 120–180ms; tắt khi bật giảm chuyển động). Màu tím cũ viết cứng trong CSS và hình SVG được đổi về sắc chàm. Kiểm tra 10 trang ở 1024px và 8 trang ở 375px: không tràn ngang, không nút bị cắt chữ. Chưa xem lại kỹ chế độ tối.

## Trợ lý tra từ, nhập file năm cột, cột câu ví dụ — 29/11/2026

Nút "Tra từ" ở góc phải mở trợ lý tra từ: gõ từ/cụm tiếng Anh (hoặc câu hỏi tiếng Việt có chứa từ đó) để nhận phiên âm, từ loại, nghĩa tiếng Việt + câu ví dụ + bản dịch từ kho LexiLane và định nghĩa/ví dụ Anh–Anh từ dictionaryapi.dev (miễn phí, chỉ gửi từ được tra). Từ chưa có trong kho thì nghĩa tiếng Việt lấy từ Wiktionary tiếng Việt (vi.wiktionary.org, dữ liệu FVDP, CC BY-SA; chỉ lấy nghĩa, phiên âm và ví dụ vẫn từ dictionaryapi.dev); CSP đã cho phép vi.wiktionary.org. Gõ nghĩa tiếng Việt (có hoặc không dấu) để tra ngược trong kho. Không dùng Oxford/Cambridge vì cần key trả phí. Logic nằm ở `dist/lib/dictionary.js`, dùng chung cho nút "Tra từ điển Anh–Anh" cũ.

Nhập file có năm cột Từ mới / Từ loại / Phiên âm / Nghĩa của từ / Câu ví dụ; nhận tiêu đề "Câu ví dụ", "Ví dụ" hoặc "example"; bảng không tiêu đề nhận cột câu tiếng Anh sau cột nghĩa. Thiếu cột nào thì để trống. Bảng "Bộ từ của tôi" có cột Câu ví dụ kèm bản dịch; thẻ trong Kho từ TOEIC hiện thêm bản dịch. 34 test nghiệp vụ, render và thao tác thật (tra deadline / hạn chót / câu hỏi tiếng Việt, nhập CSV năm cột rồi đọc lại) đều qua.

## Gộp nghĩa trùng, chủ đề theo nguồn, lộ trình theo ngày — 29/11/2026

Mọi quy tắc biên soạn kho (nhận diện nghĩa, lọc liên quan TOEIC, bậc, chủ đề) nằm trong `scripts/curate.py`; `build-full-catalogue.py` chỉ đọc/ghi file. Cùng từ có chung một nghĩa hoặc chung câu ví dụ thì gộp thành một mục, id cũ giữ trong `aliases`. Mục chỉ đến từ trang động từ bất quy tắc / con vật / cơ thể người được giữ, gán chủ đề riêng: Động từ bất quy tắc (351), Động vật (123), Cơ thể người (106); bậc theo tần suất (go → 350, outsleep → 900). Chỉ chặn 1 từ tục. Từ có trong trang TOEIC dùng ngưỡng tần suất thấp hơn (receipt, brochure, postpone → 550). Kho còn 3.314 mục: 350 = 810; 550 = 2.507; 750 = 3.015; 900+ = 3.314 (tích lũy). Bậc vẫn là ước lượng, không phải danh sách ETS.

Lộ trình hiện đủ từ + nghĩa của từng ngày, mở sẵn ngày hôm nay. Bảng từ không lặp tag chủ đề. Bộ đã nạp trên tài khoản vẫn giữ các dòng trùng cũ; app không tự xóa. 20 test Python, 29 test nghiệp vụ, render và kiểm tra 3.314 mục qua interface đều qua.

## Kho 4.108 mục, bộ riêng theo mục tiêu và nút chuyển thẻ — 29/11/2026

Đã nạp toàn bộ mục có đủ từ/nghĩa từ kho nguồn trước và đợt Firecrawl mới: 4.108 mục từ-nghĩa, 3.104 từ/cụm theo chính tả. Giữ 884 mục có ví dụ biên soạn; 3.224 mục nguồn chưa có ví dụ để trống và báo rõ. Phần PDF ELSA lỗi font được tách khỏi kho học. Không sao chép ví dụ, bài tập, hình hoặc audio từ bài nguồn.

Bộ mục tiêu tích lũy hiện có: 350 = 893 mục; 550 = 2.665; 750 = 3.671; 900+ = 4.108. Mốc của mục đã biên soạn được giữ. Mục mới dùng bậc sơ bộ từ wordfreq 3.1.1 (tần suất tiếng Anh, điều chỉnh cụm từ) và chủ đề của nguồn; không phải thang điểm chính thức hoặc phân loại đã được giáo viên chứng nhận.

Chọn mục tiêu trước rồi mới tạo/nạp bộ từ riêng của mục tiêu đó. Bộ chia chủ đề và buổi học theo thời gian mỗi ngày; ưu tiên từ đến hạn. File nhập được gắn vào bộ mục tiêu đang học, có chọn chủ đề cho từ chưa có chủ đề. Mỗi mục tiêu có bộ riêng; nạp lại giữ ghi chú và kết quả ôn. Tài khoản khác được RLS ngăn đọc/sửa; RPC dùng SECURITY INVOKER và auth.uid(), yêu cầu mục tiêu đã chọn.

Flashcard có Thẻ trước/Thẻ tiếp theo, có thể xem tiếp mà không tăng tiến độ. Kết quả báo số thẻ đã đánh giá thực; đánh giá tự sang thẻ mới. Giữ một event ID cho mỗi thẻ trong buổi, chặn gửi kép khi đang lưu. Đã thao tác thật trên bản 884 mục: từ tài khoản trống chọn 350 mới có bộ, học theo chủ đề, chuyển/quay lại/đánh giá, chỉ 1/10 được ghi khi lướt phần còn lại, thêm từ vào đúng chủ đề và lịch. Không có lỗi console trong luồng đó.

24 ca nghiệp vụ, kiểm tra toàn bộ 4.108 mục qua interface nạp bộ/nhập lại/tiến độ, 13 ca parser. SQL kiểm tra RPC, hai mục tiêu cùng tài khoản và hai tài khoản riêng đã rollback thành công. Lượt browser QA cuối cho bộ mở rộng bị automatic approval review từ chối do hết usage, không phải người dùng từ chối; không thử lách bằng bề mặt khác. Vì vậy chưa khẳng định đã QA tương tác bộ 900+ trên browser với đủ 4.108 mục.

Tài khoản email chủ website đã tồn tại, đã xác nhận từ trước; nhật ký ghi user_repeated_signup. Màn email nói rõ dùng link xác nhận, không phải mã số. Chưa có phiên quản trị Supabase trên browser để kiểm tra/chỉnh SMTP hoặc bật Google OAuth; không thay mật khẩu hay tắt xác nhận email.

## Nhập file theo bốn cột — 29/11/2026

Bảng xem trước dùng Từ mới / Từ loại / Phiên âm / Nghĩa của từ, bỏ STT. Nhận tiêu đề Việt/Anh; bảng không tiêu đề nhận được STT, nhãn từ loại và IPA có dấu bao. Cột không tồn tại nhận -1 và để trống. Cho sửa từng ô, đổi cách ghép cả bốn cột; trạng thái hợp lệ/trùng/chọn cập nhật ngay. Từ loại/IPA không bắt buộc; từ và nghĩa cần bổ sung trước khi lưu. CSV mẫu có đủ bốn cột.

DOCX đọc bảng qua HTML tách rời, chỉ lấy text, giữ rowspan/colspan và cho chọn từng bảng. PDF dùng vị trí các mục chữ với hàng tiêu đề để giữ ô trống thay vì dồn cột. Excel giữ dữ liệu ô từ adapter cũ. Không dùng OCR.

Đã thao tác thật với CSV và DOCX có ô gộp: hai nghĩa resolve tách riêng, ô thiếu pos/IPA trống, sửa nghĩa, lưu ba từ và đọc lại đúng pos/IPA. Đổi mapping IPA sang không có để trống cũng qua. 21 kiểm thử nghiệp vụ và kiểm tra nhập đủ 1.409 mục nguồn đã qua. Lần xin tải file thử tiếp theo bị người dùng từ chối ở trình duyệt; không lách cổng đó. Do vậy PDF/Excel bốn cột chưa được nghiệm thu lại bằng binary trong lượt này; không coi kiểm tra cú pháp là QA tương tác cho chúng.

Kho đang soạn có 884 mục công bố sau gộp; chưa hoàn tất toàn bộ 1.477 mục nguồn.

## Cập nhật flashcard và tài khoản mới — 29/11/2026

Flashcard lật hai chiều khi bấm trực tiếp vào thẻ hoặc Enter/phím cách. Mặt sau có nghĩa, ví dụ và bản dịch, phiên âm/nút nghe, các cấu trúc có nghĩa và ví dụ riêng, cùng collocation nếu có. Nút nghe và chọn từ trong ví dụ hoạt động riêng. Nút Thoát buổi học đưa về màn chọn chế độ ngay; các lượt đã đánh giá vẫn được giữ. Đã thao tác thật: lật hai chiều, nghe, đánh giá, thoát, bắt đầu lại với bài chưa ôn.

Đã sửa ngân sách từ mới cho người chưa có bộ riêng: lộ trình lấy được tối đa 10 mục từ kho thay vì trả về 0. Đã kiểm tra bằng trình duyệt trên không gian trống: tạo mục tiêu 350 rồi bắt đầu 10 từ.

Kho hiện có 769 mục đã biên soạn và gộp; phần còn lại đang hoàn thiện trực tiếp bằng Codex, không phụ thuộc hạn mức Claude. Dữ liệu đầu vào vẫn đủ 1.477 mục nguồn. Đã sửa bộ tách IPA nhận nhầm usually/regularly/often. Kiểm tra: 19 ca nghiệp vụ, 9 ca parser, renderer và 769 mục lưu/đọc/nhập lại qua interface ứng dụng. Các giới hạn nghiệm thu tài khoản/OAuth/Storage bên dưới vẫn áp dụng.

## Bản chuyên học từ đang hoàn thiện

Đã triển khai Kho từ TOEIC với mục tiêu 350/550/750/900+, lọc chủ đề/Part, tìm kiếm, phân trang, xem ví dụ/cấu trúc và lưu/học bằng bộ riêng. Lộ trình tập trung học từ; các mục nói/viết/luyện đề được ẩn khỏi bản đầu. Không tự xóa bộ từ hoặc tiến độ cũ.

Đợt đầu đã xử lý 540/1.477 mục đầu vào, xuất bản 537 mục sau kiểm tra/gộp trùng; đang tiếp tục biên soạn phần còn lại. Đầu vào gồm 1.409 cặp từ–nghĩa và 68 mẫu email từ nguồn Firecrawl. Ví dụ/bản dịch được viết mới với Claude SDK; mục nguồn ghép sai được tách riêng. Mốc điểm là bậc biên soạn của app, không phải danh sách ETS hoặc dự báo điểm thi.

Đã sửa lỗi `form.id` bị ô ẩn cùng tên che mất, xác nhận tạo bộ và thêm từ bằng thao tác trình duyệt. Đã QA: tìm từ, mở ví dụ/cấu trúc, lưu từ kho, chọn từ trong ví dụ rồi lưu câu gốc, bắt đầu flashcard, lật thẻ, ghi nhận lượt ôn, lưu mục tiêu 750 và giao diện điện thoại 390px. Không có lỗi console trong luồng này.

18 kiểm thử nghiệp vụ, 8 kiểm thử bộ trích xuất và 4 kiểm thử gateway đã qua. Renderer kiểm tra các màn hình và bốn mục tiêu với dữ liệu thật. RLS cũ và SQL kiểm tra mới cho định danh kho theo tài khoản đều chạy thành công, rollback fixture; Security Advisor không có cảnh báo RLS mới. Auth email redirect, Google OAuth và Storage binary vẫn chưa được coi là đã nghiệm thu bởi đợt này.

Xem `docs/vocabulary-focus.md`, `docs/issues/13-toeic-vocabulary-catalogue.md` và `dist/data/catalogue.json` để biết phạm vi và số liệu hiện tại. Các ghi nhận cũ bên dưới là lịch sử trước đợt chuyển hướng này.

## Kho từ PREP vừa thu thập

Đã đọc 51 trang bằng Firecrawl, gồm 7 bài Part 1–7 người dùng cung cấp và các bài liên kết liên quan. Có 470 mục ở 7 bài gốc; toàn bộ phạm vi mở rộng có 1.409 cặp từ–nghĩa sau gộp trùng (1.223 từ/cụm từ), cùng 68 mẫu diễn đạt cần dịch. Xem `data/prep/README.md` và `data/prep/summary.json`.

Dữ liệu chưa rà soát nằm ngoài `dist`, chưa tự nhập vào tài khoản hoặc kho học mẫu. Chưa gán mốc điểm 350/550/750/900+. Hướng chuyên học từ và việc ẩn luyện nói/viết/luyện đề đã được chốt nhưng chưa triển khai. 8 kiểm thử bộ trích xuất đã qua; cả 1.409 mục được nhập/đọc lại đúng qua interface app bằng bộ nhớ thử.

Luồng đọc file đã sửa lỗi văn bản PDF/DOCX/CSV bị textarea rỗng ghi đè và lỗi dọn tài nguyên PDF.js. Đã thao tác thật với DOCX, XLSX, PDF có chữ, PDF không có chữ và PDF lỗi ở bản local. Chưa nghiệm thu lại đầy đủ trên miền triển khai. Lỗi lưu bộ từ quan sát trong QA vẫn cần chẩn đoán.

Quyền truy cập website do dịch vụ trả về tại lần kiểm tra hiện tại là `public`; giữ nguyên cấu hình đó. Phần ghi nhận bản riêng tư bên dưới là lịch sử bản đầu.

## Ghi nhận bản đầu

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
6. Kho khởi động có 16 mục từ/cấu trúc, 34 bài đọc/nghe (30 bài Part 3/4/6/7 viết mới, dựng bằng `scripts/build-context-lessons.py` từ `data/context-sources/lessons/`; dạng bài tham khảo hướng dẫn PREP/STUDY4, không chép nội dung, có mục "Đọc thêm" dẫn về trang gốc), 14 câu hỏi và 4 nhiệm vụ nói/viết. Chưa có đề đầy đủ mọi Part; UI báo rõ phạm vi và không quy đổi bài ngắn thành điểm TOEIC chính thức.

Bản riêng tư yêu cầu đăng nhập ChatGPT ở cổng truy cập trước khi dùng app. Tài khoản học bên trong app do Supabase quản lý riêng. Không tự mở quyền truy cập công khai trong đợt kiểm tra này.

Security advisor còn cảnh báo tính năng kiểm tra mật khẩu đã rò rỉ chưa bật. Không tự nâng gói để bật. [Hướng dẫn Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
