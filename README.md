# Trợ lý thị giác cho người khiếm thị

Ứng dụng web chạy hoàn toàn trên trình duyệt (không có máy chủ, ảnh camera không rời khỏi thiết bị), hỗ trợ người khiếm thị nhận biết môi trường bằng giọng nói, âm báo định hướng và rung.

## Cách hoạt động

Không có chế độ để chọn. Sau khi bắt đầu, trợ lý luôn quan sát và tự cảnh báo vật cản. Người dùng chỉ cần nói tự nhiên, trợ lý tự hiểu ý định (js/intent.js).

| Nói | Trợ lý làm gì | Phương pháp |
|---|---|---|
| (luôn chạy) | Báo vật thể, trái/phải, gần/xa, vật đang tới gần, vật dễ gây vấp | COCO-SSD (MobileNetV2), theo dõi IoU |
| “Phía trước có gì?” | Mô tả vật thể, độ sáng, màu ở giữa, rồi tự dò và đọc chữ nếu có | Tổng hợp các bộ trên + Tesseract.js |
| “Tìm cái ghế”, “Điện thoại ở đâu?” | Dẫn hướng bằng âm báo trái/phải tới vật được gọi tên | COCO-SSD |
| “Đọc chữ giúp tôi” | Chụp một khung hình và đọc thành tiếng | Tesseract.js, ngôn ngữ `vie` |
| “Cái này màu gì?” | Gọi tên màu tại vòng tròn giữa khung hình (10 giây) | Không gian màu HSL |
| “Ở đây có sáng không?” | Báo mức sáng, cao độ âm báo tăng theo độ sáng (10 giây) | Độ chói trung bình (Rec. 601) |
| “Tờ tiền này bao nhiêu?” | Gợi ý mệnh giá tiền polymer (thử nghiệm, 12 giây) | Màu chủ đạo vùng trung tâm |
| “Bật đèn”, “nhắc lại”, “nói nhanh hơn”, “khẩn cấp”, “dừng”, “thôi” | Điều khiển thiết bị | |

Ba nút chính: **Bắt đầu/Dừng**, **Xem giúp tôi** (mô tả cảnh một lần), **Hỏi bằng giọng nói**. Cử chỉ: chạm một lần nhắc lại, chạm hai lần bắt đầu/dừng, nhấn giữ để hỏi. Tốc độ đọc, cỡ chữ, tương phản cao, tiết kiệm pin, đèn pin nằm trong hộp thoại Cài đặt. Trình duyệt không có nhận dạng giọng nói sẽ hiện ô gõ câu hỏi.

Nguyên tắc ưu tiên: cảnh báo nguy hiểm luôn được nói ngay, kể cả khi trợ lý đang trả lời; thông tin thường thì không ngắt lời nhau.

## Cấu trúc thư mục

```
index.html          Giao diện
css/style.css       Kiểu hiển thị (sáng/tối theo hệ thống, tương phản cao)
js/config.js        Từ điển nhãn, nhóm vật thể nguy hiểm, ngưỡng tin cậy
js/intent.js        Hiểu câu nói tự nhiên thành ý định
js/audio.js         Giọng đọc, âm báo stereo, rung
js/ui.js            Cập nhật giao diện
js/vision.js        Nhận diện, theo dõi, mô tả cảnh, màu, ánh sáng, tiền, OCR
js/main.js          Điều phối, giọng nói, cử chỉ, cài đặt, SOS
```

## Đưa lên GitHub thủ công

1. Tạo repository mới, chọn **uploading an existing file**.
2. Kéo thả **toàn bộ thư mục** (Chrome hoặc Edge) để giữ nguyên `css/` và `js/`. Nếu tải từng tệp, dùng **Add file → Create new file** và gõ đường dẫn như `js/main.js` để tạo thư mục.
3. Vào **Settings → Pages**, chọn nhánh `main`, thư mục `/ (root)`.
4. Mở đường dẫn `https://<tên-tài-khoản>.github.io/<tên-repo>/` trên điện thoại. Camera, micro và định vị chỉ hoạt động trên HTTPS. Mở trực tiếp tệp `index.html` từ ổ đĩa sẽ không chạy vì dùng ES module.

## Cách nâng độ chính xác

- Ảnh đưa vào mô hình giữ đúng tỷ lệ khung hình, rộng 416 px (bản trước kéo méo về 320×240).
- Ngưỡng tin cậy riêng cho từng lớp; lớp dễ nhầm (sofa, giường, ghế dài, chậu cây) dùng ngưỡng cao hơn.
- Loại nhãn trùng trên cùng một vật bằng NMS liên lớp (IoU > 0,7).
- Vật chỉ được báo sau khi xuất hiện ở 2 khung liên tiếp; khung bao được làm mượt và giữ thêm 2 khung khi mất dấu.
- Độ tin cậy dưới 60% được đọc là “Có thể là …”.
- Khoảng cách tính theo mô hình lỗ kim d = f·H/h với chiều cao điển hình H của từng loại vật.
- Tìm đồ vật không phân biệt dấu và hiểu từ gọi thông dụng (ví dụ “ly”, “điện thoại”).
- Chữ được tăng tương phản trước khi nhận dạng; khi tự dò chữ lúc mô tả cảnh chỉ giữ từ có độ tin cậy từ 65% để không đọc ký tự rác.

## Hạn chế đã biết

- COCO-SSD chỉ nhận diện 80 nhóm vật thể, không phát hiện bậc thang, ổ gà hay mép đường.
- Khoảng cách (mét) chỉ là ước lượng, sai số có thể vài chục phần trăm; vật bị cắt khỏi khung hình thì chỉ báo gần/xa. Để chính xác hơn cần cảm biến độ sâu hoặc mô hình ước lượng độ sâu.
- Nhận diện mệnh giá theo màu dễ sai khi ánh sáng thay đổi. Cần thay bằng mô hình phân loại được huấn luyện trên ảnh tiền thật trước khi dùng nghiêm túc.
- Nhận dạng giọng nói tiếng Việt phụ thuộc trình duyệt (tốt nhất trên Chrome và Edge).
- Chưa được kiểm thử với người dùng khiếm thị. Không dùng như thiết bị an toàn duy nhất.

## Hướng phát triển

Chạy ngoại tuyến (service worker), mô hình ước lượng độ sâu, huấn luyện bộ phân loại tiền Việt Nam, đánh giá khả dụng với nhóm người dùng mục tiêu.

## Tài liệu tham khảo

- Lin, T.-Y. et al. (2014). *Microsoft COCO: Common Objects in Context*. ECCV.
- Sandler, M. et al. (2018). *MobileNetV2: Inverted Residuals and Linear Bottlenecks*. CVPR.
- Smilkov, D. et al. (2019). *TensorFlow.js: Machine Learning for the Web and Beyond*. SysML.
- Smith, R. (2007). *An Overview of the Tesseract OCR Engine*. ICDAR.
- W3C (2023). *Web Content Accessibility Guidelines (WCAG) 2.2*.
