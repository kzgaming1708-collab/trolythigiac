# Trợ lý thị giác cho người khiếm thị

Ứng dụng web chạy hoàn toàn trên trình duyệt (không có máy chủ, ảnh camera không rời khỏi thiết bị), hỗ trợ người khiếm thị nhận biết môi trường bằng giọng nói, âm báo định hướng và rung.

## Cách hoạt động

Không có chế độ để chọn. Sau khi bắt đầu, trợ lý luôn quan sát và tự cảnh báo vật cản. Người dùng chỉ cần nói tự nhiên, trợ lý tự hiểu ý định (js/intent.js).

| Nói | Trợ lý làm gì | Phương pháp |
|---|---|---|
| (luôn chạy) | Báo vật thể, trái/phải, gần/xa, vật đang tới gần, vật dễ gây vấp, vật lạ ở phía trước | YOLO (ONNX Runtime Web) + ước lượng độ sâu, theo dõi IoU |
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

## Nâng cấp v4: chính xác hơn và nhẹ hơn

Ứng dụng vẫn chạy khi chưa có mô hình nào: không thấy `models/yolo.onnx` thì tự lùi về COCO-SSD như bản trước.

### Chuẩn bị mô hình (thư mục `models/`)

| Tệp | Bắt buộc | Nội dung |
|---|---|---|
| `yolo.onnx` | Có (nếu muốn dùng YOLO) | YOLOv8n hoặc YOLO11n, đầu vào 416×416 |
| `labels.json` | Không | Mảng tên lớp, dùng khi huấn luyện thêm lớp (cột điện, ổ gà, bậc thang, bậc vỉa hè). Không có thì dùng 80 lớp COCO |
| `money.onnx`, `money.json` | Không | Bộ phân loại tiền và mảng tên mệnh giá, ví dụ `["10.000 đồng","20.000 đồng"]` |

Xuất mô hình bằng Ultralytics (nên dùng bản nén để nhẹ và nhanh):

```
yolo export model=yolov8n.pt format=onnx imgsz=416 half=True    # fp16, hợp WebGPU
yolo export model=yolov8n.pt format=onnx imgsz=416 int8=True    # int8, hợp WASM
```

Đổi tên kết quả thành `models/yolo.onnx`. Mô hình độ sâu Depth Anything V2 Small (bản lượng tử hoá) tự tải từ Hugging Face ở lần chạy đầu rồi được lưu lại.

Huấn luyện thêm lớp Việt Nam: chụp và gán nhãn ảnh (Roboflow, CVAT), huấn luyện `yolo detect train data=vn.yaml model=yolov8n.pt imgsz=416`, rồi xuất như trên và ghi `labels.json` đúng thứ tự lớp.

Huấn luyện nhận diện tiền: chụp khoảng 100–200 ảnh mỗi mệnh giá ở nhiều điều kiện sáng, xếp thư mục theo mệnh giá, `yolo classify train data=money model=yolov8n-cls.pt imgsz=224`, rồi xuất ONNX `imgsz=224`.

### Độ chính xác

- YOLO thay COCO-SSD; ảnh giữ tỷ lệ, đệm xám (letterbox), NMS theo lớp.
- Độ sâu tương đối được quy ra mét nhờ các vật đã biết khoảng cách; vùng gần ở giữa khung hình mà không thuộc vật nào đã nhận ra thì cảnh báo “vật chưa nhận ra”.
- Nhận diện tiền bằng bộ phân loại khi có `money.onnx` (cần độ tin cậy trên 70%); không có thì dùng cách đoán theo màu cũ.
- Đọc chữ: lấy 5 khung, chọn khung nét nhất, từ chối khi quá mờ, cắt vùng có chữ trước khi nhận dạng. Nếu Tesseract vẫn yếu với tiếng Việt có dấu thì đổi sang PaddleOCR (chưa tích hợp).
- Lớp riêng cho cột điện, ổ gà, bậc thang, bậc vỉa hè nằm sẵn trong `config.js`, chỉ cần mô hình có các lớp đó.

### Hiệu suất

- Toàn bộ AI chạy trong Web Worker (`js/worker.js`), dùng WebGPU khi có và tự lùi về WASM.
- Dùng gia tốc kế để biết đang đi hay đứng: đang đi thì chỉ đọc vật gần; đứng yên và cảnh không đổi thì quét thưa lại để tiết kiệm pin.
- Khung bị rung hoặc nhòe được bỏ qua, và trợ lý nhắc giữ máy ổn định.
- Service worker (`sw.js`) lưu giao diện, thư viện và mô hình để chạy ngoại tuyến. Khi sửa mã, đổi `V` trong `sw.js` nếu cần buộc làm mới bộ nhớ.

## Nâng cấp v5: giọng nói hoàn toàn, người bảo trợ

- **Không cần nút:** nút điều khiển và SOS được ẩn, mọi thao tác bằng giọng nói. Thêm `?nut=1` vào địa chỉ để hiện nút khi thử nghiệm. Giao diện nền trắng, chữ lớn.
- **Người bảo trợ:** người sáng mắt mở Cài đặt, bấm Chia sẻ liên kết và gửi cho người bảo trợ. Trang `guardian.html` hiện vị trí trên Google Maps, nhật ký đi đường (mỗi 3 phút một điểm) và chuông SOS. Muốn nhận thông báo đẩy khi đóng trang thì cài ứng dụng ntfy và đăng ký kênh `tgv-<mã>` hiển thị trên trang. Dữ liệu đi qua ntfy.sh; mã ngẫu nhiên 20 ký tự là khoá bí mật của kênh. Bản miễn phí giới hạn 250 tin mỗi ngày, nên không theo dõi từng giây; muốn thật sự trực tiếp thì tự dựng máy chủ ntfy hoặc dùng Firebase.
- **SOS:** gửi vị trí GPS chính xác cho người bảo trợ, lặp mỗi phút tới khi nói “tôi ổn”. Phát hiện ngã (va chạm mạnh rồi nằm yên) thì hỏi lại, 10 giây không trả lời sẽ tự gửi SOS.
- **Nghe tiếng Việt:** thử cả 5 phương án nhận dạng, chấp nhận câu gọi bị nhận sai (“chợ lý”, “trở lí”…), bỏ qua kết quả kém chắc chắn và tiếng của chính trợ lý.
- **Khoảng cách:** lấy trung vị 6 khung gần nhất, chỉ báo mét khi đủ 3 lần đo, từ 8 mét trở lên chỉ báo “xa”.
- **Nhiều vật:** mô tả cảnh gộp theo loại (“3 người, gần nhất …”), tối đa 8 nhóm.
- **GoPro, tai nghe:** chọn camera trong Cài đặt. Tai nghe Bluetooth dùng làm loa và micro qua hệ điều hành.

## Nâng cấp v6: dẫn đường và chế độ trình diễn

- **Dẫn đường** (“đi thẳng được không?”, “dẫn đường”, nói “thôi” để dừng): chia khung hình thành 3 làn trái/giữa/phải rồi chỉ lối thoáng (`js/path.js`). Dùng độ sâu so với “mặt sàn” của từng hàng và khung các vật đã nhận ra; chỉ nói khi kết luận đổi, cảnh báo nguy hiểm vẫn được nói chen. Không có độ sâu thì chỉ dựa vào vật đã nhận ra và nói rõ như vậy. Tường chắn ngang cả khung cần hệ số quy mét (có ít nhất một vật quen thuộc trong khung) mới bị bắt.
- **Chế độ trình diễn** (`?demo=1` hoặc nói “chế độ trình diễn”): nền tối, radar nhìn từ trên xuống (vòng 1/2/4/8 m, làn xanh/đỏ khi dẫn đường), phụ đề lớn lời trợ lý, dòng “Bạn nói”, số đo (mô hình, WebGPU/WASM, ms, khung/s, mạng), nút lệnh dự phòng và phím 1–7 khi hội trường ồn. Không có nút SOS trong danh sách lệnh để khỏi gửi tin thật.
- **Độ sâu không còn phụ thuộc YOLO**: thiếu `models/yolo.onnx` thì nhận diện dùng COCO-SSD nhưng độ sâu và dẫn đường vẫn chạy.
- **Kiểm thử**: `node tests/path.test.mjs`, `node tests/intent.test.mjs`. Phần camera, giọng nói và mô hình cần thử trên máy thật.

## Nâng cấp v6.1: lọc ồn và xuất mô hình

- **Lọc ồn nâng cao** (Cài đặt, mặc định tắt): mở thêm một luồng micro có khử ồn, khử vang, đo mức ồn nền (`js/noise.js`) và bỏ qua kết quả nhận dạng khi không có tiếng to hơn nền trong 4 giây trước đó. Trong chế độ trình diễn, HUD hiện “mức tiếng/nền”. Một số máy Android không cho hai luồng micro cùng lúc: nếu bật mà nhận lệnh hỏng thì tắt đi. Cần thử trên đúng thiết bị sẽ dùng.
- **`tools/xuat-yolo.py`**: một lệnh để ra `models/yolo.onnx` (imgsz 416). Cần Python và `pip install ultralytics` (giấy phép AGPL-3.0).

## Nâng cấp v6.2: ổn định số đo và giao diện

- **Độ chính xác**: độ sâu được trung bình trượt theo thời gian và hệ số quy mét được làm mượt, nên khoảng cách và lối đi ít nhấp nháy. Máy chậm (khung xử lý trên 250 ms) tự đo độ sâu thưa hơn để nhường tài nguyên cho nhận diện.
- **Bản đồ nhiệt độ sâu** trong chế độ trình diễn (phím H): đỏ gần, xanh xa, phủ lên camera.
- **Giao diện**: viền khung hình đổi đỏ khi có cảnh báo, biểu tượng ✓/⚠ trước câu trạng thái, viền camera xanh khi đang chạy, phản hồi khi chạm nút, tôn trọng chế độ giảm chuyển động. Cần trình duyệt hỗ trợ `:has()` (Chrome, Edge, Safari, Firefox hiện đại).

## Nâng cấp v6.3: quét đa mục tiêu

- Lệnh “phía trước có gì” giờ **quét kỹ**: nhận diện trên cả khung và 4 mảnh chồng lấn được phóng to (`deepScan` trong `js/vision.js`), gộp bằng NMS theo loại có xét vật bị cắt ở mép mảnh. Bắt được vật nhỏ, xa, bị che tốt hơn, đổi lại mất khoảng 1–2 giây cho một lần hỏi.
- Kết quả đọc **theo từng phía** (bên trái / phía trước / bên phải), vật gần đọc trước, mỗi phía tối đa 4 nhóm rồi “và N nhóm khác”, mở đầu bằng tổng số vật khi có từ 3 vật trở lên.
- Vòng quan sát liên tục vẫn nhẹ như cũ. COCO-SSD dự phòng nhận tối đa 25 vật thay vì 12.
