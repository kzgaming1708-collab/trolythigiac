# Xuất YOLOv8n sang ONNX cho ứng dụng. Chạy một lần trên máy tính có Python: python tools/xuat-yolo.py
# Cần: pip install ultralytics   (Ultralytics theo giấy phép AGPL-3.0, ghi rõ khi nộp bài)
import shutil
from ultralytics import YOLO

path = YOLO('yolov8n.pt').export(format='onnx', imgsz=416, simplify=True)  # imgsz phải trùng SIZE trong js/worker.js
shutil.copy(path, 'models/yolo.onnx')
print('Đã ghi models/yolo.onnx. Chạy lại ứng dụng bằng mạng tốt một lần để service worker lưu mô hình.')
