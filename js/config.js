// Cấu hình dùng chung: từ điển nhãn COCO-SSD sang tiếng Việt, nhóm vật thể nguy hiểm, danh sách chế độ.
export const MODES = ['nav', 'ocr', 'money', 'target', 'color', 'light'];

export const HAZARD = new Set(['car', 'truck', 'bus', 'motorcycle', 'train', 'person', 'bicycle', 'dog']);
export const TRIP = new Set(['chair', 'couch', 'potted plant', 'suitcase', 'backpack', 'bottle', 'bowl', 'cat', 'dog']);

export const DICT = {
  person: 'Người', bicycle: 'Xe đạp', car: 'Ô tô', motorcycle: 'Xe máy', airplane: 'Máy bay', bus: 'Xe buýt',
  train: 'Tàu hỏa', truck: 'Xe tải', boat: 'Thuyền', 'traffic light': 'Đèn giao thông', 'fire hydrant': 'Trụ cứu hỏa',
  'stop sign': 'Biển dừng', 'parking meter': 'Đồng hồ đỗ xe', bench: 'Ghế dài', bird: 'Con chim', cat: 'Con mèo',
  dog: 'Con chó', horse: 'Con ngựa', sheep: 'Con cừu', cow: 'Con bò', elephant: 'Con voi', bear: 'Con gấu',
  zebra: 'Ngựa vằn', giraffe: 'Hươu cao cổ', backpack: 'Ba lô', umbrella: 'Cái ô', handbag: 'Túi xách', tie: 'Cà vạt',
  suitcase: 'Vali', frisbee: 'Đĩa bay', skis: 'Ván trượt tuyết', 'sports ball': 'Quả bóng', kite: 'Cái diều',
  'baseball bat': 'Gậy bóng chày', skateboard: 'Ván trượt', surfboard: 'Ván lướt sóng', 'tennis racket': 'Vợt tennis',
  bottle: 'Chai nước', 'wine glass': 'Ly thủy tinh', cup: 'Cái cốc', fork: 'Cái nĩa', knife: 'Con dao', spoon: 'Cái thìa',
  bowl: 'Cái bát', banana: 'Quả chuối', apple: 'Quả táo', sandwich: 'Bánh mì', orange: 'Quả cam', broccoli: 'Súp lơ',
  carrot: 'Cà rốt', 'hot dog': 'Xúc xích', pizza: 'Bánh pizza', donut: 'Bánh donut', cake: 'Bánh ngọt', chair: 'Cái ghế',
  couch: 'Ghế sofa', 'potted plant': 'Chậu cây', bed: 'Giường', 'dining table': 'Bàn ăn', toilet: 'Bồn cầu', tv: 'Tivi',
  laptop: 'Máy tính xách tay', mouse: 'Chuột máy tính', remote: 'Điều khiển', keyboard: 'Bàn phím', 'cell phone': 'Điện thoại',
  microwave: 'Lò vi sóng', oven: 'Lò nướng', toaster: 'Máy nướng bánh', sink: 'Bồn rửa', refrigerator: 'Tủ lạnh',
  book: 'Quyển sách', clock: 'Đồng hồ', vase: 'Bình hoa', scissors: 'Cái kéo', 'teddy bear': 'Gấu bông',
  'hair drier': 'Máy sấy tóc', toothbrush: 'Bàn chải đánh răng'
};
