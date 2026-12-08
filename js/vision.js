// Thị giác máy tính: phát hiện vật thể, theo dõi IoU, màu, ánh sáng, tiền, OCR.
import { DICT, HAZARD, TRIP, CONF, HEIGHT, classesFor } from './config.js';
import { speak, beep, haptic } from './audio.js';
import { $, setStatus, setEngine, setLive } from './ui.js';

const CDN = {
  tf: 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.10.0/dist/tf.min.js',
  coco: 'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js',
  ocr: 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'
};
const loaded = {};
const load = (src) => (loaded[src] ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src;
  s.onload = ok;
  s.onerror = () => { delete loaded[src]; no(new Error('Không tải được thư viện')); };
  document.head.append(s);
}));

const video = $('cam'), canvas = $('overlay'), ctx = canvas.getContext('2d');
const small = document.createElement('canvas'); // kích thước đặt khi khởi động, giữ đúng tỷ lệ khung hình
const sctx = small.getContext('2d', { alpha: false });
const scratch = document.createElement('canvas');
const pctx = scratch.getContext('2d', { willReadFrequently: true });

const S = {
  mode: 'nav', running: false, starting: false, busy: false, last: 0, gap: 120,
  tracks: [], id: 1, target: '', tc: new Set(), model: null, ocr: null, stream: null, wake: null,
  torch: false, spoken: '', spokeAt: 0, votes: {}
};

export const isRunning = () => S.running;
export const mode = () => S.mode;
export const torchOn = () => S.torch;
export const lastMessage = () => S.spoken;
export const setTarget = (t) => { S.target = t; S.tc = new Set(classesFor(t)); };

export function setMode(m) {
  S.mode = m;
  S.votes = {};
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export async function start() {
  if (S.running || S.starting) return;
  S.starting = true;
  setStatus('Đang tải mô hình nhận diện…');
  speak('Đang khởi động', 'now');
  try {
    await load(CDN.tf);
    await load(CDN.coco);
    S.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    video.srcObject = S.stream;
    await video.play();
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    small.width = 416;
    small.height = Math.round((416 * video.videoHeight) / video.videoWidth);
    S.model ??= await cocoSsd.load({ base: 'mobilenet_v2' });
    try { S.wake = await navigator.wakeLock?.request('screen'); } catch { /* không bắt buộc */ }
    S.running = true;
    setLive(true);
    setEngine(`Chạy trên ${tf.getBackend().toUpperCase()}`);
    setStatus('Đã sẵn sàng.', 'ok');
    speak('Sẵn sàng', 'now');
    loop();
  } catch (e) {
    console.error(e);
    const denied = e.name === 'NotAllowedError';
    const msg = denied ? 'Chưa được cấp quyền camera. Hãy cho phép truy cập camera trong cài đặt trình duyệt.'
      : 'Không khởi động được. Kiểm tra kết nối mạng và camera, rồi thử lại.';
    setStatus(msg, 'alert');
    speak(msg, 'now');
    S.stream?.getTracks().forEach((t) => t.stop());
  } finally { S.starting = false; }
}

export function stop() {
  S.running = false;
  setLive(false);
  S.stream?.getTracks().forEach((t) => t.stop());
  S.stream = null;
  S.torch = false;
  S.wake?.release?.();
  S.wake = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  setEngine('Đã dừng');
  setStatus('Đã dừng.');
  speak('Đã dừng', 'now');
}

export async function toggleTorch() {
  const t = S.stream?.getVideoTracks()[0];
  if (!t?.getCapabilities?.().torch) return speak('Thiết bị không hỗ trợ đèn pin.', 'now');
  try {
    S.torch = !S.torch;
    await t.applyConstraints({ advanced: [{ torch: S.torch }] });
    speak(S.torch ? 'Đã bật đèn pin' : 'Đã tắt đèn pin', 'now');
  } catch { S.torch = !S.torch; speak('Không điều khiển được đèn pin.', 'now'); }
}

async function loop() {
  if (!S.running) return;
  const t = performance.now();
  if (!S.busy && t - S.last >= S.gap) {
    S.busy = true;
    try {
      await step();
      S.gap = Math.max(90, Math.min(450, (performance.now() - t) * 1.3)); // tự điều chỉnh tần suất theo tải
    } catch (e) { console.error(e); } finally { S.busy = false; S.last = performance.now(); }
  }
  requestAnimationFrame(loop);
}

async function step() {
  const m = S.mode;
  if (m === 'nav' || m === 'target') {
    sctx.drawImage(video, 0, 0, small.width, small.height);
    const raw = await S.model.detect(small, 12, 0.3);
    const k = canvas.width / small.width;
    const list = track(clean(raw.map((p) => ({ class: p.class, score: p.score, bbox: p.bbox.map((v) => v * k) }))));
    draw(list);
    if (m === 'nav') navigate(list); else search(list);
  } else ({ color, light, money })[m]?.();
}

// ---- Lọc nhiễu và theo dõi vật thể bằng IoU ----
const iou = (a, b) => {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const i = w * h;
  return i / (a[2] * a[3] + b[2] * b[3] - i);
};

// Ngưỡng riêng từng lớp, bỏ khung quá nhỏ, và loại nhãn trùng trên cùng một vật (vd. vừa “ghế” vừa “sofa”).
function clean(preds) {
  const frame = canvas.width * canvas.height;
  const ok = preds.filter((p) => p.score >= (CONF[p.class] ?? 0.5) && p.bbox[2] * p.bbox[3] > frame * 0.004)
    .sort((a, b) => b.score - a.score);
  return ok.filter((p, i) => !ok.slice(0, i).some((q) => iou(p.bbox, q.bbox) > 0.7));
}

// Vật chỉ được báo sau khi thấy ở 2 khung liên tiếp; khung bao được làm mượt; mất dấu tối đa 2 khung vẫn giữ.
function track(preds) {
  const frame = canvas.width * canvas.height, used = new Set(), next = [];
  for (const p of preds) {
    let best = null, top = 0.3;
    for (const t of S.tracks) {
      if (t.cls !== p.class || used.has(t)) continue;
      const v = iou(p.bbox, t.box);
      if (v > top) { top = v; best = t; }
    }
    const area = p.bbox[2] * p.bbox[3];
    if (best) {
      used.add(best);
      best.approaching = (area - best.raw) / best.raw > 0.22 && area > frame * 0.04;
      best.box = best.box.map((v, i) => v * 0.5 + p.bbox[i] * 0.5);
      Object.assign(best, { raw: area, area: best.box[2] * best.box[3], score: p.score, hits: best.hits + 1, miss: 0 });
      next.push(best);
    } else next.push({ id: S.id++, cls: p.class, box: p.bbox, raw: area, area, score: p.score, hits: 1, miss: 0, approaching: false });
  }
  for (const t of S.tracks) if (!used.has(t) && ++t.miss <= 2) { t.approaching = false; next.push(t); }
  S.tracks = next;
  return next.filter((t) => t.hits >= 2);
}

function draw(list) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.lineWidth = 4;
  for (const o of list) {
    const [x, y, w, h] = o.box, name = DICT[o.cls] || 'Vật thể';
    const trip = TRIP.has(o.cls) && y + h > canvas.height * 0.7;
    const hit = S.mode === 'target' && S.tc.has(o.cls);
    const c = hit ? '#5be584' : o.approaching || HAZARD.has(o.cls) ? '#ff5a5f' : trip ? '#ffc247' : '#7fd1ff';
    const tag = `${name} ${Math.round(o.score * 100)}%` + (o.approaching ? ' – đang tới gần' : trip ? ' – chú ý vấp' : '');
    const ty = y > 28 ? y - 28 : y;
    ctx.strokeStyle = c;
    ctx.setLineDash(o.miss ? [8, 6] : []);
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = c;
    ctx.fillRect(x, ty, ctx.measureText(tag).width + 12, 26);
    ctx.fillStyle = '#000';
    ctx.fillText(tag, x + 6, ty + 20);
  }
  ctx.setLineDash([]);
}

const sideOf = (pan, t) => (pan < -t ? 'bên trái' : pan > t ? 'bên phải' : 'phía trước');

// Khoảng cách theo mô hình lỗ kim: d = f·H/h, H là chiều cao điển hình của vật, f ≈ 1,07 × chiều cao khung (góc nhìn dọc ≈ 50°).
// Khi giữ máy dọc, cạnh dài là chiều cao nên dùng hệ số 0,8. Khung bao bị cắt mép thì không ước lượng.
function meters(o) {
  const H = HEIGHT[o.cls], [, y, , h] = o.box;
  if (!H || y < 4 || y + h > canvas.height - 4) return null;
  return (canvas.height * (canvas.height > canvas.width ? 0.8 : 1.07) * H) / h;
}
const say = (m) => (m < 1 ? 'dưới 1 mét' : `khoảng ${Math.round(m * 2) / 2} mét`.replace('.', ','));

// ---- Chế độ dẫn đường ----
function navigate(list) {
  const now = Date.now(), frame = canvas.width * canvas.height;
  let alarm = false, near = 0;
  const out = [];
  list.sort((a, b) => b.area - a.area);
  for (const o of list.slice(0, 3)) {
    const name = DICT[o.cls];
    if (!name) continue;
    const [x, y, w, h] = o.box, r = o.area / frame, m = meters(o), pan = ((x + w / 2) / canvas.width) * 2 - 1;
    const side = sideOf(pan, 0.3);
    const far = m == null ? (r > 0.25 ? 'rất gần' : r > 0.08 ? 'ở gần' : 'ở xa') : say(m);
    const label = o.score < 0.6 ? `Có thể là ${name.toLowerCase()}` : name;
    near = Math.max(near, r);
    if (o.approaching || (HAZARD.has(o.cls) && (m != null ? m < (o.cls === 'person' ? 1.2 : 3) : r > 0.2))) {
      alarm = true;
      out.unshift(`Cảnh báo, ${label} ${o.approaching ? 'đang tiến lại, ' : ''}${far} ${side}`);
      beep(pan, 1200, 0.2);
    } else if (y + h > canvas.height * 0.75 && TRIP.has(o.cls)) {
      out.unshift(`Chú ý vấp, ${label} dưới chân ${side}`);
      beep(pan, 650, 0.15);
    } else out.push(`${label} ${far} ${side}`);
  }
  if (near > 0.12 && !alarm) beep(0, 400 + Math.min(1000, near * 2000), 0.08);
  const msg = out.join('. ');
  setStatus(msg || 'Chưa phát hiện vật thể.', alarm ? 'alert' : '');
  if (alarm) haptic('danger');
  if (msg && now - S.spokeAt > 2600 && (msg !== S.spoken || alarm || now - S.spokeAt > 5000)) {
    speak(msg, alarm ? 'urgent' : 'now');
    S.spoken = msg;
    S.spokeAt = now;
  }
}

// ---- Chế độ tìm đồ vật ----
function search(list) {
  if (!S.target) return setStatus('Nói “tìm” kèm tên đồ vật, ví dụ “tìm cái ghế”.');
  if (!S.tc.size) {
    const msg = `Chưa nhận diện được “${S.target}”. Hãy thử gọi tên khác, ví dụ ghế, bàn, chai, điện thoại.`;
    setStatus(msg, 'alert');
    if (Date.now() - S.spokeAt > 6000) { speak(msg, 'now'); S.spokeAt = Date.now(); }
    return;
  }
  const o = list.find((x) => S.tc.has(x.cls));
  if (!o) return setStatus(`Đang tìm “${S.target}”…`);
  const pan = ((o.box[0] + o.box[2] / 2) / canvas.width) * 2 - 1, m = meters(o);
  const msg = `Thấy ${DICT[o.cls].toLowerCase()} ${m == null ? '' : say(m) + ' '}${sideOf(pan, 0.25)}`;
  setStatus(msg, 'ok');
  beep(pan, 1300, 0.12);
  const now = Date.now();
  if (now - S.spokeAt > 2500) { speak(msg, 'now'); haptic('target'); S.spoken = msg; S.spokeAt = now; }
}

// ---- Lấy mẫu điểm ảnh ----
function pixels(sx, sy, sw, sh, w, h) {
  scratch.width = w;
  scratch.height = h;
  pctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  return pctx.getImageData(0, 0, w, h).data;
}
function mean(d, step = 4) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += step) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  return [r / n, g / n, b / n];
}

// Chỉ đọc khi 3 lần lấy mẫu liên tiếp cho cùng kết quả, để tránh báo sai do nhiễu.
function announce(key, val, fmt) {
  const v = (S.votes[key] ??= []);
  v.push(val);
  if (v.length > 3) v.shift();
  if (v.length < 3 || !v.every((x) => x === val)) return;
  const msg = fmt(val), now = Date.now();
  setStatus(msg, 'ok');
  if (msg !== S.spoken || now - S.spokeAt > 6000) { speak(msg, 'now'); S.spoken = msg; S.spokeAt = now; }
}

// ---- Màu sắc (HSL, vùng 100×100 px ở trung tâm) ----
function colorName(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510;
  if (l < 0.15) return 'đen';
  if (l > 0.85) return 'trắng';
  const d = mx - mn;
  if (d === 0) return 'xám';
  const s = l > 0.5 ? d / (510 - mx - mn) : d / (mx + mn);
  if (s < 0.15) return 'xám';
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h < 15 || h >= 345 ? 'đỏ' : h < 45 ? 'cam' : h < 70 ? 'vàng' : h < 165 ? 'xanh lá' : h < 260 ? 'xanh dương' : h < 310 ? 'tím' : 'hồng';
}
function color() {
  const [r, g, b] = mean(pixels(video.videoWidth / 2 - 50, video.videoHeight / 2 - 50, 100, 100, 50, 50));
  announce('color', colorName(r, g, b), (n) => `Màu ${n}`);
}

// ---- Ánh sáng ----
function light() {
  const d = pixels(0, 0, video.videoWidth, video.videoHeight, 64, 48);
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const v = Math.round(s / (d.length / 4));
  beep(0, 180 + v * 6, 0.08); // cao độ tăng theo độ sáng
  const lv = v > 180 ? 'rất sáng' : v > 100 ? 'đủ sáng' : v > 40 ? 'ánh sáng yếu' : 'tối';
  announce('light', lv, (x) => `Ánh sáng: ${x}`);
  setStatus(`Độ sáng ${v}/255, ${lv}`);
}

// ---- Tiền polymer Việt Nam (thử nghiệm, phân loại theo màu chủ đạo) ----
function money() {
  const w = video.videoWidth, h = video.videoHeight;
  const [r, g, b] = mean(pixels(w * 0.2, h * 0.2, w * 0.6, h * 0.6, 200, 150), 16);
  let d = '';
  if (b > r * 1.3 && b > g * 1.1) d = g > 100 ? '500.000 đồng' : '20.000 đồng';
  else if (r > b * 1.3 && r > g * 1.1) d = g > 100 ? '200.000 đồng' : '50.000 đồng';
  else if (g > r * 1.1 && g > b * 1.1) d = '100.000 đồng';
  else if (r > 130 && g > 110 && b < 90) d = '10.000 đồng';
  if (!d) return setStatus('Đặt tờ tiền vào giữa khung hình.');
  announce('money', d, (x) => `Có thể là ${x}. Kết quả thử nghiệm, hãy kiểm tra lại.`);
}

// ---- Đọc văn bản (Tesseract, tiếng Việt) ----
export async function readText() {
  await start();
  if (!S.running) return;
  speak('Đang đọc văn bản', 'now');
  setStatus('Đang nhận dạng văn bản…');
  try {
    await load(CDN.ocr);
    S.ocr ??= await Tesseract.createWorker('vie');
    scratch.width = video.videoWidth;
    scratch.height = video.videoHeight;
    pctx.drawImage(video, 0, 0);
    const { data: { text } } = await S.ocr.recognize(scratch);
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length > 2) { setStatus(t, 'ok'); speak(`Nội dung: ${t}`, 'now'); S.spoken = t; }
    else { setStatus('Không thấy chữ rõ ràng. Hãy đưa văn bản lại gần và giữ máy ổn định.'); speak('Không tìm thấy chữ.', 'now'); }
  } catch (e) {
    console.error(e);
    setStatus('Không đọc được văn bản. Kiểm tra kết nối mạng và thử lại.', 'alert');
    speak('Không đọc được văn bản.', 'now');
  }
}
