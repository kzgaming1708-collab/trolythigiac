// Cầu nối tới worker AI, để giao diện và giọng đọc không bị giật khi mô hình chạy.
let worker = null, ready = null, id = 0;
const pending = new Map();

const send = (op, bmp, extra = {}) => new Promise((ok, no) => {
  pending.set(++id, { ok, no });
  worker.postMessage({ id, op, bmp, ...extra }, bmp ? [bmp] : []);
});

/** Khởi động worker và nạp YOLO. Báo lỗi nếu thiếu models/yolo.onnx (khi đó vision.js dùng COCO-SSD). */
export function initAI() {
  return (ready ??= (async () => {
    worker = new Worker('js/worker.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id);
      pending.delete(data.id);
      if (data.err) p?.no(new Error(data.err)); else p?.ok(data.ok);
    };
    worker.onerror = (e) => { for (const p of pending.values()) p.no(new Error(e.message)); pending.clear(); };
    return send('init');
  })().catch((e) => { worker?.terminate(); worker = ready = null; throw e; }));
}

const snap = (video, w) => createImageBitmap(video, { resizeWidth: w, resizeQuality: 'low' });

/** Trả về các khung theo toạ độ của video. */
export async function detect(video, thr) {
  const b = await snap(video, 640), k = video.videoWidth / b.width; // tính trước khi chuyển b sang worker
  return (await send('detect', b, { thr })).map((p) => ({ ...p, bbox: p.bbox.map((v) => v * k) }));
}
/** Lưới độ sâu 18×18 (Float32Array), hoặc null nếu mô hình độ sâu chưa tải xong. */
export const depth = async (video) => send('depth', await snap(video, 252));
/** { label, p } hoặc null nếu không có models/money.onnx. */
export async function money(video) {
  const w = video.videoWidth, h = video.videoHeight;
  return send('money', await createImageBitmap(video, w * 0.2, h * 0.2, w * 0.6, h * 0.6));
}

/** Nhận diện trên một mảnh [x, y, rộng, cao] của video, phóng to để thấy vật nhỏ. Trả về khung theo toạ độ video. */
export async function detectCrop(video, [x, y, w, h], thr) {
  const b = await createImageBitmap(video, x, y, w, h, { resizeWidth: 640, resizeQuality: 'low' }), k = w / b.width;
  return (await send('detect', b, { thr })).map((p) => ({ ...p, bbox: [p.bbox[0] * k + x, p.bbox[1] * k + y, p.bbox[2] * k, p.bbox[3] * k] }));
}
