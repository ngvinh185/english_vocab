# Đợt Firecrawl bổ sung — 29/11/2026

Nguồn chính:
- https://prepedu.com/vi/blog/tu-vung-toeic-theo-chu-de
- https://study4.com/posts/999/tong-hop-chu-de-tu-vung-toeic-thong-dung-ban-can-biet/
- https://vn.elsaspeak.com/tu-vung-toeic-thong-dung-theo-chu-de-thi-toeic-moi-nhat/

Đã lấy 23 trang bằng Firecrawl trong lượt này, tái sử dụng kho 51 trang trước. Cả 27 URL blog PREP được dẫn từ bài tổng hợp đều đã được đọc ở lượt này hoặc lượt trước. Link trong cùng trang, điều hướng, banner, đăng nhập và đường dẫn tham khảo không được hiểu là một bài từ vựng mới. Xem inventory để biết phạm vi thực tế.

3.416 quan sát từ/nghĩa ngoài PDF thành 3.024 cặp sau gộp nội bộ; 316 cặp đã có trong kho trước; 2.708 cặp mới hoặc biến thể cách diễn đạt nghĩa, gồm 1.876 từ/cụm chưa có theo chính tả. Những gloss khác nhau chưa bị tự gộp làm một nghĩa. `merged-headwords.unreviewed.json` gom theo từ và giữ các nghĩa/nguồn. Có 1.252 quan sát PDF được giữ riêng để sửa lỗi font, chưa đưa vào học.

Theo yêu cầu nạp ngay, `scripts/build-full-catalogue.py` kết hợp phần đã biên soạn, toàn bộ cặp nguồn có đủ dữ liệu và nguồn bổ sung thành 4.108 mục (3.104 từ/cụm). Mục không có ví dụ biên soạn vẫn để trống, có nhãn nguồn; không dùng ví dụ hay bài tập sao chép từ trang. Bậc mới là xếp sơ bộ theo tần suất wordfreq 3.1.1 và chủ đề, không phải mốc chính thức ETS. Bản CSV tối đa 500 mục/lô có bốn trường word/pos/ipa/meaning.

`publication-summary.json` là số liệu xuất bản; `summary.json` là số liệu thu thập. Thay đổi cách chuẩn hóa có thể làm số headword giữa hai báo cáo khác nhẹ. URL và vị trí bảng/dòng vẫn được lưu để đối chiếu.

Tham chiếu phương pháp tần suất: https://github.com/rspeer/wordfreq . Thư viện chỉ dùng khi dựng dữ liệu, không chạy trong trình duyệt. Tần suất là một tín hiệu tổ chức, không đo đầy đủ độ khó của nghĩa hay cấu trúc.
