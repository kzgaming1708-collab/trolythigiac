// Thị giác máy tính. Một vòng quan sát liên tục (vật thể, theo dõi IoU, cảnh báo), cộng các việc làm theo yêu cầu:
// mô tả cảnh, tìm đồ vật, xem màu, đo sáng, đọc tiền, đọc chữ.
import { DICT, HAZARD, TRIP, CONF, HEIGHT, classesFor } from './config.js';
import { speak, beep, haptic, isSpeaking } from './audio.js';
import { $, setStatus, setPhase, setEngine, setLive, setReticle } from './ui.js';
import * as AI from './ai.js';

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
const ocrCanvas = document.createElement('canvas');
const octx = ocrCanvas.getContext('2d');

const S = {
  running: false, starting: false, busy: false, last: 0, gap: 120,
  tracks: [], list: [], id: 1,
  target: '', tc: new Set(), targetUntil: 0, hintAt: 0,
  focus: null, reading: false, quietUntil: 0,
  model: null, ocr: null, stream: null, wake: null, torch: false,
  spoken: '', spokeAt: 0, votes: {}, greeted: false,
  cam: '', ai: false, backend: '', walking: false, n: 0, lastAI: 0, shakeAt: 0, depthAt: 0, depthBusy: false
};

export const isRunning = () => S.running;
export const setCamera = (id) => { S.cam = id; };
export const torchOn = () => S.torch;
export const lastMessage = () => S.spoken;

// ---- Trạng thái hiển thị ----
function refreshPhase() {
  if (!S.running) return setPhase(S.stream === null && S.greeted ? 'Đã dừng' : 'Chưa bắt đầu', false);
  if (S.reading) return setPhase('Đang đọc chữ', true);
  if (S.focus) return setPhase(FOCUS[S.focus.type].label, true);
  if (S.tc.size) return setPhase(`Đang tìm: ${S.target}`, true);
  setPhase('Đang quan sát', true);
}

// ---- Tìm đồ vật ----
/** Trả về false nếu không biết tên vật này (không nằm trong 80 nhóm nhận diện). */
export function setTarget(t) {
  const tc = new Set(classesFor(t));
  if (!tc.size) return false;
  Object.assign(S, { target: t, tc, targetUntil: Date.now() + 90000, hintAt: Date.now() });
  refreshPhase();
  return true;
}
export function clearTarget() {
  S.target = '';
  S.tc = new Set();
  refreshPhase();
}

// ---- Việc tạm thời theo yêu cầu: màu, ánh sáng, tiền (tự trở lại quan sát sau vài giây) ----
const FOCUS = {
  color: { ms: 10000, label: 'Đang xem màu', reticle: true, say: 'Hướng vòng tròn vào vật cần xem màu' },
  light: { ms: 10000, label: 'Đang đo ánh sáng', say: 'Đang đo ánh sáng. Âm báo càng cao thì càng sáng' },
  money: { ms: 12000, label: 'Đang xem tiền, thử nghiệm', reticle: true, say: 'Đặt tờ tiền vào giữa khung hình' }
};
export function focusOn(type) {
  const f = FOCUS[type];
  S.focus = { type, until: Date.now() + f.ms };
  S.votes = {};
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  setReticle(!!f.reticle);
  setStatus(f.say + '.');
  speak(f.say, 'now');
  refreshPhase();
}
export function cancelFocus() {
  if (!S.focus) return;
  S.focus = null;
  setReticle(false);
  refreshPhase();
}

// ---- Khởi động và dừng ----
export async function start({ quiet = false } = {}) {
  if (S.running || S.starting) return;
  S.starting = true;
  try { DeviceMotionEvent.requestPermission?.().catch(() => {}); } catch { /* không bắt buộc */ }
  setStatus('Đang tải mô hình nhận diện…');
  setPhase('Đang khởi động', false);
  if (!quiet) speak('Đang khởi động', 'now');
  try {
    if (!S.ai) {
      try { S.backend = (await AI.initAI()).backend; S.ai = true; } catch (e) { console.warn('Không có YOLO, dùng COCO-SSD', e); }
    }
    if (!S.ai) { await load(CDN.tf); await load(CDN.coco); }
    S.stream = await navigator.mediaDevices.getUserMedia({
      video: { ...(S.cam ? { deviceId: { exact: S.cam } } : { facingMode: 'environment' }), width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    video.srcObject = S.stream;
    await video.play();
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    small.width = 416;
    small.height = Math.round((416 * video.videoHeight) / video.videoWidth);
    if (!S.ai) S.model ??= await cocoSsd.load({ base: 'mobilenet_v2' });
    await keepAwake();
    S.running = true;
    S.tracks = [];
    setLive(true);
    setEngine(S.ai ? `YOLO, chạy trên ${S.backend}` : `COCO-SSD, chạy trên ${tf.getBackend().toUpperCase()}`);
    setStatus('Đã sẵn sàng. Tôi sẽ báo vật cản phía trước.', 'ok');
    if (!quiet) speak(S.greeted ? 'Sẵn sàng' : 'Sẵn sàng. Tôi sẽ báo vật cản phía trước. Gọi trợ lý ơi để hỏi, hoặc nhấn giữ màn hình.', 'now');
    S.greeted = true;
    refreshPhase();
    loop();
  } catch (e) {
    console.error(e);
    const denied = e.name === 'NotAllowedError';
    const msg = denied ? 'Chưa được cấp quyền camera. Hãy cho phép truy cập camera trong cài đặt trình duyệt.'
      : 'Không khởi động được. Kiểm tra kết nối mạng và camera, rồi thử lại.';
    setStatus(msg, 'alert');
    speak(msg, 'now');
    S.stream?.getTracks().forEach((t) => t.stop());
    S.stream = null;
    refreshPhase();
  } finally { S.starting = false; }
}

export function stop() {
  S.running = false;
  S.focus = null;
  S.reading = false;
  clearTarget();
  setReticle(false);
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
  refreshPhase();
}

async function keepAwake() {
  try { S.wake = await navigator.wakeLock?.request('screen'); } catch { /* không bắt buộc */ }
}
document.addEventListener('visibilitychange', () => { if (S.running && document.visibilityState === 'visible') keepAwake(); });

export async function toggleTorch() {
  const t = S.stream?.getVideoTracks()[0];
  if (!t?.getCapabilities?.().torch) { speak('Thiết bị không hỗ trợ đèn pin.', 'now'); return false; }
  try {
    S.torch = !S.torch;
    await t.applyConstraints({ advanced: [{ torch: S.torch }] });
    speak(S.torch ? 'Đã bật đèn pin' : 'Đã tắt đèn pin', 'now');
  } catch { S.torch = !S.torch; speak('Không điều khiển được đèn pin.', 'now'); }
  return S.torch;
}

// ---- Vòng lặp chính ----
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
  const now = Date.now();
  if (S.tc.size && now > S.targetUntil) { clearTarget(); speak(`Đã ngừng tìm ${S.target}`, 'queue'); }
  const f = S.focus;
  if (f) {
    if (now > f.until) { cancelFocus(); speak('Tiếp tục quan sát', 'queue'); return; }
    await ({ color, light, money })[f.type]();
    return;
  }
  const diff = frameDiff();
  if (diff > (S.walking ? 55 : 40)) { // khung bị rung hoặc nhòe do chuyển động: bỏ qua, không đoán bừa
    if (now - S.shakeAt > 8000) { S.shakeAt = now; speak('Hình đang rung, hãy giữ máy ổn định.', 'queue'); }
    return;
  }
  // Đứng yên và cảnh gần như không đổi: quét thưa lại để tiết kiệm pin
  if (!S.walking && diff < 2.5 && now - S.lastAI < 1500 && !S.list.some((o) => HAZARD.has(o.cls))) return;
  S.lastAI = now;
  let raw;
  if (S.ai) raw = await AI.detect(video, 0.3);
  else {
    sctx.drawImage(video, 0, 0, small.width, small.height);
    const k = canvas.width / small.width;
    raw = (await S.model.detect(small, 12, 0.3)).map((p) => ({ class: p.class, score: p.score, bbox: p.bbox.map((x) => x * k) }));
  }
  const list = track(clean(raw));
  S.list = list;
  draw(list);
  watch(list);
  if (S.ai && !S.depthBusy && ++S.n % 4 === 0) { // độ sâu nặng hơn nên chạy thưa, không chặn vòng chính
    S.depthBusy = true;
    AI.depth(video).then((g) => g && depthCheck(g, list)).catch(() => {}).finally(() => { S.depthBusy = false; });
  }
}

// ---- Biết người dùng đang đi hay đứng (gia tốc kế), và khung hình có đang rung không ----
let energy = 0, prev = null;
addEventListener('devicemotion', (e) => {
  const a = e.acceleration;
  if (!a || a.x == null) return;
  energy = energy * 0.9 + Math.hypot(a.x, a.y, a.z) * 0.1;
  S.walking = energy > 0.8;
});
function frameDiff() {
  const d = pixels(0, 0, video.videoWidth, video.videoHeight, 32, 24);
  let s = 0;
  if (prev) for (let i = 1; i < d.length; i += 4) s += Math.abs(d[i] - prev[i]);
  const v = prev ? s / (d.length / 4) : 0;
  prev = d;
  return v;
}

// ---- Vật lạ ở phía trước, nhờ ước lượng độ sâu ----
// Độ sâu của mô hình chỉ là tương đối. Ta quy ra mét bằng các vật đã biết khoảng cách (d ≈ k / độ sâu), rồi tìm vùng
// gần ở giữa khung hình mà không nằm trong khung của vật nào đã nhận ra: bậc, cột, vật lạ.
function depthCheck(g, list) {
  const N = 18, cw = canvas.width / N, ch = canvas.height / N, at = (x, y) => g[y * N + x];
  const ks = [];
  for (const o of list) {
    const m = meters(o);
    const x = Math.floor((o.box[0] + o.box[2] / 2) / cw), y = Math.floor((o.box[1] + o.box[3] * 0.7) / ch);
    if (m && x >= 0 && x < N && y >= 0 && y < N) ks.push(at(x, y) * m);
  }
  if (!ks.length) return;
  const k = ks.sort((a, b) => a - b)[ks.length >> 1], hits = [];
  for (let y = 5; y <= 10; y++) for (let x = 6; x <= 11; x++) {
    const px = (x + 0.5) * cw, py = (y + 0.5) * ch;
    if (list.some((o) => px > o.box[0] && px < o.box[0] + o.box[2] && py > o.box[1] && py < o.box[1] + o.box[3])) continue;
    const m = k / at(x, y);
    if (m < 1.5) hits.push(m);
  }
  const now = Date.now();
  if (hits.length < 6 || now - S.depthAt < 4000) return;
  S.depthAt = now;
  const msg = `Cảnh báo, có vật chưa nhận ra phía trước, ${say(hits.sort((a, b) => a - b)[hits.length >> 1])}`;
  setStatus(msg, 'alert');
  speak(msg, 'urgent');
  beep(0, 1200, 0.2);
  haptic('danger');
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
  for (const t of next) if (!t.miss) { (t.hist ??= []).push(rawMeters(t.cls, t.box)); if (t.hist.length > 6) t.hist.shift(); }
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
    const hit = S.tc.has(o.cls);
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
const panOf = (o) => ((o.box[0] + o.box[2] / 2) / canvas.width) * 2 - 1;

// Khoảng cách theo mô hình lỗ kim: d = f·H/h, H là chiều cao điển hình của vật, f ≈ 1,07 × chiều cao khung (góc nhìn dọc ≈ 50°).
// Khi giữ máy dọc, cạnh dài là chiều cao nên dùng hệ số 0,8. Khung bao bị cắt mép thì không ước lượng.
const rawMeters = (cls, [, y, , h]) => {
  const H = HEIGHT[cls];
  if (!H || y < 4 || y + h > canvas.height - 4) return null;
  return (canvas.height * (canvas.height > canvas.width ? 0.8 : 1.07) * H) / h;
};
// Lấy trung vị của vài khung gần nhất cho số không nhảy lung tung; chưa đủ 3 lần đo ổn định thì chưa báo mét
function meters(o) {
  const a = (o.hist ?? []).filter((x) => x != null).sort((p, q) => p - q);
  return a.length >= 3 ? a[a.length >> 1] : null;
}
const say = (m) => (m < 1 ? 'dưới 1 mét' : m < 4 ? `khoảng ${Math.round(m * 2) / 2} mét`.replace('.', ',') : m < 8 ? `khoảng ${Math.round(m)} mét` : 'xa, trên 8 mét'); // xa thì sai số lớn nên chỉ báo mức
const distance = (o) => {
  const m = meters(o), r = o.area / (canvas.width * canvas.height);
  return m == null ? (r > 0.25 ? 'rất gần' : r > 0.08 ? 'ở gần' : 'ở xa') : say(m);
};
const labelOf = (o) => (o.score < 0.6 ? `Có thể là ${DICT[o.cls].toLowerCase()}` : DICT[o.cls]);

// ---- Quan sát liên tục: cảnh báo an toàn luôn ưu tiên; khi đang tìm đồ vật hoặc đang trả lời thì bớt nói ----
function watch(list) {
  const now = Date.now(), frame = canvas.width * canvas.height;
  const searching = S.tc.size > 0, quiet = now < S.quietUntil;
  let alarm = false, warn = false, near = 0; // alarm: nguy hiểm; warn: nguy hiểm hoặc dễ vấp, được nói cả khi đang trả lời
  const out = [];
  list.sort((a, b) => b.area - a.area);
  for (const o of list.slice(0, 4)) {
    if (!DICT[o.cls]) continue;
    const [, y, , h] = o.box, r = o.area / frame, m = meters(o), pan = panOf(o);
    const side = sideOf(pan, 0.3), far = distance(o), label = labelOf(o);
    near = Math.max(near, r);
    if (o.approaching || (HAZARD.has(o.cls) && (m != null ? m < (o.cls === 'person' ? 1.2 : 3) : r > 0.2))) {
      alarm = warn = true;
      out.unshift(`Cảnh báo, ${label} ${o.approaching ? 'đang tiến lại, ' : ''}${far} ${side}`);
      beep(pan, 1200, 0.2);
    } else if (y + h > canvas.height * 0.75 && TRIP.has(o.cls)) {
      warn = true;
      out.unshift(`Chú ý vấp, ${label} dưới chân ${side}`);
      beep(pan, 650, 0.15);
    } else if (!searching && (!S.walking || r > 0.12)) out.push(`${label} ${far} ${side}`); // đang đi: chỉ báo vật gần
  }

  // Đang tìm đồ vật: thêm thông báo khi thấy vật
  let hit = null;
  if (searching) {
    hit = list.find((x) => S.tc.has(x.cls));
    if (hit) {
      const m = meters(hit), pan = panOf(hit);
      out.push(`Thấy ${DICT[hit.cls].toLowerCase()} ${m == null ? '' : say(m) + ' '}${sideOf(pan, 0.25)}`);
      if (!quiet) beep(pan, 1300, 0.12);
    }
  }

  if (quiet && !warn) return;
  if (!quiet && !warn && !searching && near > 0.12) beep(0, 400 + Math.min(1000, near * 2000), 0.08);

  const msg = out.join('. ');
  setStatus(msg || (searching ? `Đang tìm “${S.target}”… hãy xoay máy chậm quanh bạn.` : 'Chưa phát hiện vật thể.'), alarm ? 'alert' : hit ? 'ok' : '');
  if (alarm) haptic('danger'); else if (hit && now - S.spokeAt > 2500) haptic('target');

  if (msg) {
    const gap = hit && !alarm ? 2500 : 2600;
    if (now - S.spokeAt > gap && (warn || !isSpeaking()) && (msg !== S.spoken || warn || hit || now - S.spokeAt > 5000)) {
      speak(msg, alarm ? 'urgent' : 'now');
      S.spoken = msg;
      S.spokeAt = now;
    }
  } else if (searching && now - S.hintAt > 10000 && !isSpeaking()) {
    S.hintAt = now;
    speak(`Chưa thấy ${S.target}. Hãy xoay máy chậm quanh bạn.`, '');
  }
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
const centerColor = () => colorName(...mean(pixels(video.videoWidth / 2 - 50, video.videoHeight / 2 - 50, 100, 100, 50, 50)));
function color() { announce('color', centerColor(), (n) => `Màu ${n}`); }

// ---- Ánh sáng ----
function brightness() {
  const d = pixels(0, 0, video.videoWidth, video.videoHeight, 64, 48);
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return Math.round(s / (d.length / 4));
}
const levelOf = (v) => (v > 180 ? 'rất sáng' : v > 100 ? 'đủ sáng' : v > 40 ? 'ánh sáng yếu' : 'tối');
function light() {
  const v = brightness(), lv = levelOf(v);
  beep(0, 180 + v * 6, 0.08); // cao độ tăng theo độ sáng
  announce('light', lv, (x) => `Ánh sáng: ${x}`);
  setStatus(`Độ sáng ${v}/255, ${lv}`);
}

// ---- Tiền polymer Việt Nam (thử nghiệm, phân loại theo màu chủ đạo) ----
async function money() {
  if (S.ai) { // ưu tiên bộ phân loại đã huấn luyện nếu có models/money.onnx
    const r = await AI.money(video).catch(() => null);
    if (r) return r.p > 0.7 ? announce('money', r.label, (x) => `Có thể là ${x}. Hãy kiểm tra lại nếu cần.`) : setStatus('Đặt tờ tiền vào giữa khung hình, giữ máy thẳng.');
  }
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

// ---- Đọc chữ (Tesseract, tiếng Việt) ----
// strict: chỉ giữ từ có độ tin cậy cao, dùng khi tự dò chữ trong lúc mô tả để không đọc ký tự rác.
async function recognize(strict) {
  await load(CDN.ocr);
  const w = video.videoWidth, h = video.videoHeight;
  ocrCanvas.width = w; ocrCanvas.height = h;
  // Lấy 5 khung liên tiếp, chọn khung nét nhất (độ nét = trung bình độ chênh sáng giữa các điểm lân cận)
  let best = null;
  for (let i = 0; i < 5; i++) {
    const d = pixels(0, 0, w, h, 160, 120), e = new Float32Array(19200);
    let s = 0;
    for (let y = 1; y < 119; y++) for (let x = 1; x < 159; x++) {
      const j = y * 160 + x;
      s += e[j] = Math.abs(d[(j + 1) * 4 + 1] - d[(j - 1) * 4 + 1]) + Math.abs(d[(j + 160) * 4 + 1] - d[(j - 160) * 4 + 1]);
    }
    s /= 19200;
    if (!best || s > best.s) {
      best = { s, e };
      octx.filter = 'grayscale(1) contrast(1.35)'; // trình duyệt nào không hỗ trợ thì bỏ qua
      octx.drawImage(video, 0, 0);
      octx.filter = 'none';
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  if (best.s < 3) return { text: '', ok: false, blur: true }; // quá mờ: không đoán chữ
  // Cắt vùng có nhiều nét (chữ) để nhận dạng nhanh và ít rác hơn
  let x0 = 160, y0 = 120, x1 = 0, y1 = 0, n = 0;
  for (let y = 1; y < 119; y++) for (let x = 1; x < 159; x++) if (best.e[y * 160 + x] > best.s * 3) {
    n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const p = 8, ax = Math.max(0, x0 - p), ay = Math.max(0, y0 - p), bx = Math.min(160, x1 + p), by = Math.min(120, y1 + p);
  const rect = n > 40 && (bx - ax) * (by - ay) < 160 * 120 * 0.85
    ? { left: ax * w / 160, top: ay * h / 120, width: (bx - ax) * w / 160, height: (by - ay) * h / 120 } : null;
  S.ocr ??= await Tesseract.createWorker('vie');
  const { data } = await S.ocr.recognize(ocrCanvas, rect ? { rectangle: rect } : {});
  const min = strict ? 65 : 45;
  const text = (data.words?.length
    ? data.words.filter((w) => w.confidence >= min && /[\p{L}\p{N}]/u.test(w.text)).map((w) => w.text).join(' ')
    : data.confidence >= min ? data.text : '').replace(/\s+/g, ' ').trim();
  const ok = strict ? text.length >= 8 && text.split(' ').length >= 2 : text.length > 2;
  return { text, ok };
}

export async function readText() {
  if (!S.running || S.reading) return;
  S.reading = true;
  S.quietUntil = Date.now() + 60000;
  refreshPhase();
  speak('Đang đọc chữ', 'now');
  setStatus('Đang nhận dạng chữ…');
  try {
    const { text, ok, blur } = await recognize(false);
    if (ok) { setStatus(text, 'ok'); speak(`Nội dung: ${text}`, 'now'); S.spoken = text; }
    else { const m = blur ? 'Hình đang mờ. Hãy giữ máy ổn định rồi thử lại.' : 'Không thấy chữ rõ ràng. Hãy đưa văn bản lại gần và giữ máy ổn định.'; setStatus(m); speak(m, 'now'); }
  } catch (e) {
    console.error(e);
    setStatus('Không đọc được chữ. Kiểm tra kết nối mạng và thử lại.', 'alert');
    speak('Không đọc được chữ.', 'now');
  } finally { S.reading = false; S.quietUntil = Date.now() + 10000; refreshPhase(); }
}

// ---- Mô tả cảnh: vật thể, ánh sáng, màu ở giữa, rồi tự dò chữ ----
export async function describe() {
  if (!S.running || S.reading) return;
  const groups = {}; // gộp theo loại để nhiều vật vẫn đọc gọn: “3 người, gần nhất …”
  for (const o of [...S.list].filter((x) => DICT[x.cls]).sort((a, b) => b.area - a.area)) (groups[o.cls] ??= []).push(o);
  const items = Object.values(groups).slice(0, 8).map((g) => (g.length > 1
    ? `${g.length} ${DICT[g[0].cls].toLowerCase()}, gần nhất ${distance(g[0])} ${sideOf(panOf(g[0]), 0.3)}`
    : `${labelOf(g[0]).toLowerCase()} ${distance(g[0])} ${sideOf(panOf(g[0]), 0.3)}`));
  let text = items.length ? `Phía trước có ${items.join(', ')}.` : 'Tôi chưa thấy vật thể quen thuộc nào.';
  text += ` ${levelOf(brightness()).replace(/^./, (c) => c.toUpperCase())}. Màu ở giữa khung hình là ${centerColor()}.`;
  S.quietUntil = Date.now() + 60000;
  S.spoken = text;
  setStatus(text, 'ok');
  speak(text, 'now');

  S.reading = true;
  refreshPhase();
  try {
    const { text: t, ok } = await recognize(true);
    if (ok) {
      const more = `Có chữ: ${t}`;
      S.spoken = `${text} ${more}`;
      setStatus(`${text}\n${more}`, 'ok');
      speak(more, 'queue');
    }
  } catch (e) { console.error(e); } finally { S.reading = false; S.quietUntil = Date.now() + 10000; refreshPhase(); }
}
