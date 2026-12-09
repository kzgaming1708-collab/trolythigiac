# Kịch bản trình diễn IT Got Talent (khoảng 4 phút)

Mở bằng `…/index.html?demo=1` (chia sẻ màn hình qua cáp, bật toàn màn hình bằng phím F). Số liệu về người khiếm thị: tự điền từ nguồn chính thống (Hội Người mù Việt Nam, Tổng cục Thống kê), đừng dùng số không có nguồn.

| Giờ | Làm gì | Màn hình cho khán giả thấy |
|---|---|---|
| 0:00 | Kể một tình huống đời thường: bước ra khỏi cửa mà không thấy gì. Nhấn **cách** để bắt đầu | Camera bật, phụ đề “Sẵn sàng…” |
| 0:40 | Đi chậm về phía một chiếc ghế đặt giữa sân khấu | Radar: chấm đỏ tiến lại, trợ lý nói “Cảnh báo, ghế…” |
| 1:30 | Nói “Trợ lý ơi, **đi thẳng được không**” rồi nhờ người đứng chắn lối | Làn giữa đỏ, làn trái xanh, trợ lý bảo lệch sang trái |
| 2:15 | “Trợ lý ơi, **tìm cái ghế**” rồi xoay máy | Âm báo trái/phải dẫn tới ghế |
| 2:50 | Đưa một tờ giấy có chữ: “**đọc chữ giúp tôi**” | Phụ đề là nội dung đọc được |
| 3:20 | Rút mạng (tắt wifi) và làm lại một lệnh | Chip “ngoại tuyến”, vẫn chạy: ảnh không rời thiết bị |
| 3:40 | Chốt: miễn phí, chạy trên điện thoại phổ thông, có người bảo trợ nhận SOS từ xa | |

## Trước giờ G
- Mở app bằng mạng tốt **một lần** để mô hình được lưu lại, rồi thử tắt mạng. Chuẩn bị `models/yolo.onnx` (xem mục v4) vì COCO-SSD kém hơn.
- Dùng micro cài áo hoặc tai nghe có dây. Hội trường ồn thì bấm nút lệnh hoặc phím 1–7 thay vì nói. Đặt âm lượng loa trước.
- Chuẩn bị 2 thiết bị và một video quay sẵn bản chạy thật, dùng khi sự cố, nói rõ đó là video.
- Tắt thông báo, sạc đầy, ánh sáng sân khấu đủ sáng (đèn quá chói làm độ sâu và nhận diện kém).
- Không bấm SOS khi diễn, vì sẽ gửi tin thật cho người bảo trợ.

## Câu giám khảo hay hỏi
- *Chính xác đến đâu?* Trả lời thẳng: khoảng cách là ước lượng, sai số vài chục phần trăm; chỉ bổ trợ gậy dẫn đường. Nêu cách bạn kiểm tra.
- *Đã thử với người khiếm thị chưa?* Nếu chưa, hãy liên hệ chi hội người mù ở địa phương thử trước cuộc thi và trích phản hồi thật. Đây là điểm cộng lớn nhất còn thiếu.
- *Khác gì Be My Eyes, Seeing AI?* Chạy hoàn toàn trên thiết bị, không cần mạng, nói tiếng Việt, báo vật cản liên tục thay vì chụp rồi hỏi.
- *Hướng phát triển?* Mô hình nhận diện ổ gà, bậc thang, cột điện của đường phố Việt Nam; bộ nhận diện tiền Việt; mô tả cảnh bằng mô hình ngôn ngữ chạy tại chỗ.
