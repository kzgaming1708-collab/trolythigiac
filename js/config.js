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

// Ngưỡng tin cậy riêng cho từng lớp (mặc định 0,5). Lớp dễ nhầm có ngưỡng cao hơn.
export const CONF = { person: 0.55, couch: 0.6, bed: 0.6, bench: 0.6, 'dining table': 0.55, 'potted plant': 0.55, 'cell phone': 0.45, bottle: 0.45 };

// Chiều cao điển hình (mét), dùng để ước lượng khoảng cách.
export const HEIGHT = {
  person: 1.7, bicycle: 1.1, car: 1.5, motorcycle: 1.2, bus: 3, truck: 3, chair: 0.9, couch: 0.85, 'dining table': 0.75,
  tv: 0.5, laptop: 0.25, bottle: 0.25, cup: 0.1, refrigerator: 1.7, 'potted plant': 0.5, dog: 0.5, cat: 0.25,
  suitcase: 0.6, backpack: 0.45, bed: 0.6, toilet: 0.4, bench: 0.85
};

// Từ gọi thông dụng khi tìm đồ vật bằng giọng nói.
const ALIAS = {
  'điện thoại': ['cell phone'], 'di động': ['cell phone'], ly: ['cup', 'wine glass'], cốc: ['cup'], chén: ['cup', 'bowl'],
  bát: ['bowl'], xe: ['car', 'motorcycle', 'bicycle', 'bus', 'truck'], bàn: ['dining table'], ghế: ['chair', 'couch', 'bench'],
  chai: ['bottle'], sách: ['book'], 'máy tính': ['laptop'], 'tủ lạnh': ['refrigerator'], dao: ['knife'], thìa: ['spoon'], muỗng: ['spoon']
};
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

/** Trả về các nhãn COCO khớp với tên người dùng nói, không phân biệt dấu. */
export function classesFor(q) {
  const n = norm(q), out = new Set();
  if (!n) return [];
  for (const [k, v] of Object.entries(DICT)) if (norm(v).includes(n)) out.add(k);
  for (const [a, cs] of Object.entries(ALIAS)) if (norm(a) === n) cs.forEach((c) => out.add(c));
  return [...out];
}

export const HINTS = {
  nav: 'Báo vật thể phía trước, hướng và khoảng cách ước lượng. Cảnh báo khi vật đang lại gần.',
  ocr: 'Hướng camera vào văn bản, giữ máy ổn định rồi nhấn “Đọc văn bản”.',
  money: 'Đặt tờ tiền vào giữa khung hình. Kết quả mang tính thử nghiệm.',
  target: 'Nhấn giữ màn hình hoặc nút giọng nói, rồi nói “tìm” kèm tên đồ vật.',
  color: 'Hướng vòng tròn ở giữa khung hình vào vật cần xem màu.',
  light: 'Âm báo càng cao thì nơi đó càng sáng.'
};
