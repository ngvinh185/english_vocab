# Nguồn từ vựng PREP cho LexiLane

Thu thập ngày 29/11/2026 bằng tiện ích Firecrawl đã kết nối. Firecrawl Python SDK 4.59.0 cũng đã được cài trong môi trường dự án; lần thu thập này dùng tiện ích, không dùng API key trong mã ứng dụng.

## Phạm vi đã đọc

- 7 bài người dùng cung cấp, từ `tu-vung-part-1-toeic` đến `tu-vung-part-7-toeic` trên https://prepedu.com/vi/blog/.
- Các bài blog liên kết trực tiếp trong phần nội dung của 7 bài.
- Tiếp tục lần theo các liên kết bài từ vựng TOEIC trong nội dung những bài mở rộng, đến khi không còn URL phù hợp chưa đọc.
- Tổng cộng 51 trang trả về HTTP 200. 23 trang có bảng từ vựng trích được.
- Không mở rộng đệ quy qua menu, chân trang, trang danh mục, mạng xã hội, quảng cáo hay liên kết tải sách. Đây là phạm vi bài học liên quan, không phải toàn bộ website và mọi website mà nó trỏ tới.

## Kết quả

| Nguồn gốc | Mục trong bảng |
| --- | ---: |
| Part 1 | 49 |
| Part 2 | 62 |
| Part 3 | 100 |
| Part 4 | 48 |
| Part 5 | 100 |
| Part 6 | 40 |
| Part 7 | 71 |
| Tổng 7 bài | 470 |

Toàn bộ phạm vi mở rộng có 1.563 lượt xuất hiện, sau gộp trùng chính xác còn 1.409 cặp từ–nghĩa, tương ứng 1.223 chuỗi từ/cụm từ khác nhau. Nghĩa khác nhau của cùng từ vẫn được giữ riêng. Ngoài ra có 68 mẫu diễn đạt email được giữ trong danh sách chờ bổ sung bản dịch.

Số liệu dựa trên nội dung đọc được, không lấy con số quảng cáo trong tiêu đề bài viết làm số lượng thực tế. Chỉ trích các trường từ/cụm từ, nghĩa ngắn, loại từ và phiên âm; không sao chép đoạn bài viết, câu ví dụ, hình ảnh, âm thanh hay nội dung sách tải về vào kho học.

## Dùng dữ liệu

- `catalogue.unreviewed.json`: mục đã gộp trùng, mỗi mục có các URL nguồn và vị trí bảng/dòng.
- `observations.json`: từng lượt xuất hiện trước khi gộp.
- `sources.json`: trang đã đọc, mã scrape và các bảng được bỏ qua hoặc cần xử lý.
- `link-inventory.json`: liên kết đã phát hiện và trạng thái truy cập/phạm vi.
- `phrases.pending-translation.json`: 68 mẫu diễn đạt chưa có bản dịch nguồn.
- `vocabulary.unreviewed.csv`: toàn bộ dữ liệu dưới dạng CSV lưu trữ.
- `vocabulary.batch-1.csv` đến `vocabulary.batch-3.csv`: các đợt tối đa 500 mục, phù hợp giới hạn nhập hiện tại của app. Dùng các đợt này khi nhập để tránh bỏ sót phần sau dòng 500.

Toàn bộ dữ liệu đang ở trạng thái **chưa rà soát**. Một số nghĩa, phiên âm hoặc chính tả trên nguồn có lỗi; chưa tự gán mốc 350/550/750/900+, chưa bổ sung câu ví dụ/cấu trúc động từ, chưa đưa tự động vào dữ liệu người dùng hay kho bài học đang chạy. Không suy ra mốc điểm TOEIC từ số Part. Các mốc điểm sẽ là cách biên soạn của app, không phải danh sách từ chính thức của ETS.

## Kiểm tra và tái tạo

Checkpoint nội dung Firecrawl nằm trong `.local/prep-source/documents/`, không đi vào bản web. Khi có checkpoint, chạy từ thư mục app:

```powershell
.\.venv\Scripts\python.exe scripts\prep_catalogue.py
.\.venv\Scripts\python.exe -m unittest discover -s scripts -p test_prep_catalogue.py
node scripts/check-prep-import.mjs
```

8 kiểm thử bao phủ bảng có ô gộp, lỗi tên cột trên nguồn, tách phiên âm/loại từ, bảo toàn cấu trúc giới từ, loại bảng quảng cáo, tách mẫu email và gộp trùng giữ nguồn/nghĩa riêng. Cả 1.409 mục đã được kiểm tra xem trước–nhập–đọc lại qua interface thực của app bằng bộ nhớ thử; không ghi lên tài khoản Supabase.
