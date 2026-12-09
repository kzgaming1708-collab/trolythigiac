// Web Worker chạy AI ngoài luồng giao diện: YOLO (phát hiện), Depth Anything (độ sâu), bộ phân loại tiền.
// Ưu tiên WebGPU, tự lùi về WASM. Mô hình đặt trong thư mục models/ (xem README).
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const DEPTH = 'https://huggingface.co/Xenova/depth-anything-small-hf/resolve/main/onnx/model_quantized.onnx';
const COCO = 'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(',');
const IMN = [[0.485, 0.456, 0.406], [0.229, 0.224, 0.225]];
const SIZE = 416; // phải trùng imgsz khi xuất mô hình YOLO

let ort, ySes, dSes, mSes, labels = COCO, mLabels = [], backend = '';
const cv = new OffscreenCanvas(1, 1), cx = cv.getContext('2d', { willReadFrequently: true });

async function make(url, eps) {
  try {
    const s = await ort.InferenceSession.create(url, { executionProviders: eps });
    backend ||= eps[0] === 'webgpu' ? 'WebGPU' : 'WASM';
    return s;
  } catch (e) { if (eps.length > 1) return make(url, ['wasm']); throw e; }
}

async function init() {
  ort = await import(ORT + 'ort.webgpu.min.mjs');
  ort.env.wasm.wasmPaths = ORT;
  const eps = navigator.gpu ? ['webgpu', 'wasm'] : ['wasm'];
  labels = await fetch('../models/labels.json').then((r) => (r.ok ? r.json() : COCO)).catch(() => COCO);
  ySes = await make('../models/yolo.onnx', eps).catch(() => null); // thiếu tệp này thì main dùng COCO-SSD, độ sâu vẫn chạy
  mSes = await make('../models/money.onnx', eps).catch(() => null);
  mLabels = await fetch('../models/money.json').then((r) => r.json()).catch(() => []);
  make(DEPTH, eps).then((s) => { dSes = s; }).catch(() => {}); // tải nền, chưa xong thì chưa dùng độ sâu
  return { backend: backend || (navigator.gpu ? 'WebGPU' : 'WASM'), yolo: !!ySes };
}

// Vẽ ảnh vào canvas rồi đổi sang tensor NCHW. letter: giữ tỷ lệ, đệm xám; norm: [mean, std] hoặc bỏ trống (chỉ chia 255).
function tensor(bmp, w, h, letter, norm) {
  cv.width = w; cv.height = h;
  const s = letter ? Math.min(w / bmp.width, h / bmp.height) : 1;
  const dw = letter ? bmp.width * s : w, dh = letter ? bmp.height * s : h, ox = (w - dw) / 2, oy = (h - dh) / 2;
  cx.fillStyle = '#727272'; cx.fillRect(0, 0, w, h);
  cx.drawImage(bmp, ox, oy, dw, dh);
  const px = cx.getImageData(0, 0, w, h).data, n = w * h, f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    const v = px[i * 4 + c] / 255;
    f[c * n + i] = norm ? (v - norm[0][c]) / norm[1][c] : v;
  }
  return { t: new ort.Tensor('float32', f, [1, 3, h, w]), s, ox, oy };
}

const iou = (a, b) => {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a[2] * a[3] + b[2] * b[3] - w * h);
};

// YOLOv8/v11: đầu ra [1, 4+số lớp, số ô]. Trả về khung theo toạ độ của ảnh gửi vào.
async function runYolo(bmp, thr) {
  const { t, s, ox, oy } = tensor(bmp, SIZE, SIZE, true);
  const out = (await ySes.run({ [ySes.inputNames[0]]: t }))[ySes.outputNames[0]];
  const N = out.dims[2], nc = out.dims[1] - 4, d = out.data, r = [];
  for (let i = 0; i < N; i++) {
    let b = 0, m = 0;
    for (let c = 0; c < nc; c++) { const v = d[(4 + c) * N + i]; if (v > m) { m = v; b = c; } }
    if (m < thr) continue;
    const w = d[2 * N + i], h = d[3 * N + i];
    r.push({ class: labels[b], score: m, bbox: [(d[i] - w / 2 - ox) / s, (d[N + i] - h / 2 - oy) / s, w / s, h / s] });
  }
  r.sort((a, b) => b.score - a.score);
  const keep = [];
  for (const p of r) if (!keep.some((q) => q.class === p.class && iou(p.bbox, q.bbox) > 0.5)) keep.push(p);
  return keep.slice(0, 25);
}

// Độ sâu tương đối (nghịch đảo khoảng cách, lớn là gần), gộp về lưới 18×18.
async function depthGrid(bmp) {
  const { t } = tensor(bmp, 252, 252, false, IMN);
  const o = (await dSes.run({ [dSes.inputNames[0]]: t }))[dSes.outputNames[0]], d = o.data;
  const H = o.dims.at(-2), W = o.dims.at(-1), g = new Float32Array(324);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[((y * 18 / H) | 0) * 18 + ((x * 18 / W) | 0)] += d[y * W + x];
  return g.map((v) => v / ((H * W) / 324));
}

// Phân loại mệnh giá tiền (Ultralytics classify, 224×224, không chuẩn hoá ImageNet).
async function classify(bmp) {
  const { t } = tensor(bmp, 224, 224, false);
  const l = Array.from((await mSes.run({ [mSes.inputNames[0]]: t }))[mSes.outputNames[0]].data);
  const sum = l.reduce((a, b) => a + b), mx = Math.max(...l);
  const p = Math.abs(sum - 1) < 0.01 && Math.min(...l) >= 0 ? l : l.map((v) => Math.exp(v - mx));
  const z = p.reduce((a, b) => a + b), i = p.indexOf(Math.max(...p));
  return { label: mLabels[i] ?? String(i), p: p[i] / z };
}

onmessage = async ({ data: { id, op, bmp, thr } }) => {
  try {
    let ok = null;
    if (op === 'init') ok = await init();
    else if (op === 'detect') ok = await runYolo(bmp, thr);
    else if (op === 'depth') ok = dSes ? await depthGrid(bmp) : null;
    else if (op === 'money') ok = mSes ? await classify(bmp) : null;
    postMessage({ id, ok });
  } catch (e) { postMessage({ id, err: String(e.message || e) }); } finally { bmp?.close?.(); }
};
