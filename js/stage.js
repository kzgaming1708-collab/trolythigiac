// Chế độ trình diễn: radar nhìn từ trên xuống, phụ đề lời trợ lý, số đo hiệu năng, nút lệnh dự phòng khi hội trường ồn.
// Bật bằng ?demo=1 hoặc nói “chế độ trình diễn”. Chỉ đọc dữ liệu từ vision.js, không can thiệp vào xử lý.
import { $ } from './ui.js';
import { onSpeak } from './audio.js';
import * as V from './vision.js';
import * as Noise from './noise.js';

const CMDS = ['Phía trước có gì', 'Đi thẳng được không', 'Tìm cái ghế', 'Đọc chữ giúp tôi', 'Cái này màu gì', 'Ở đây có sáng không', 'Thôi']; // không có SOS để khỏi gửi tin thật
const F = 0.56; // nửa góc nhìn ngang (rad) của camera

/** Radar: gốc ở dưới giữa, vòng 1/2/4/8 m. objs: [{name, m, pan, r, approaching, hazard}], path: kết quả planPath hoặc null. */
export function drawRadar(c, objs, path, t = 0) {
  const w = c.canvas.width, h = c.canvas.height, ox = w / 2, oy = h - 14, R = h - 34, up = -Math.PI / 2;
  const pt = (a, m) => [ox + Math.sin(a) * (m / 8) * R, oy - Math.cos(a) * (m / 8) * R];
  c.clearRect(0, 0, w, h);
  c.font = '600 13px system-ui, sans-serif';
  path?.lanes.forEach((l, i) => {
    const a0 = (i - 1.5) * 2 * F / 3;
    c.beginPath(); c.moveTo(ox, oy); c.arc(ox, oy, R, up + a0, up + a0 + 2 * F / 3); c.closePath();
    c.fillStyle = l.blocked ? 'rgba(255,90,95,.28)' : 'rgba(91,229,132,.24)'; c.fill();
  });
  c.strokeStyle = 'rgba(160,190,230,.35)'; c.fillStyle = 'rgba(160,190,230,.8)'; c.lineWidth = 1;
  for (const m of [1, 2, 4, 8]) { c.beginPath(); c.arc(ox, oy, (m / 8) * R, up - F, up + F); c.stroke(); c.fillText(`${m} m`, ox + 4, oy - (m / 8) * R + 12); }
  for (const s of [-F, F]) { c.beginPath(); c.moveTo(ox, oy); c.lineTo(...pt(s, 8)); c.stroke(); }
  const sw = Math.sin(t / 700) * F; // tia quét
  c.strokeStyle = 'rgba(76,201,240,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(ox, oy); c.lineTo(...pt(sw, 8)); c.stroke();
  for (const o of objs) {
    const known = o.m != null, m = Math.min(8, known ? o.m : o.r > 0.25 ? 1 : o.r > 0.08 ? 2.5 : 6), [x, y] = pt(o.pan * F, m);
    const col = o.approaching || o.hazard ? '#ff5a5f' : '#7fd1ff';
    c.beginPath(); c.arc(x, y, 7, 0, 7); c.lineWidth = 3; c.strokeStyle = col; c.fillStyle = col;
    known ? c.fill() : c.stroke(); // vòng rỗng: chưa đo được mét, chỉ ước theo cỡ vật
    c.fillStyle = '#fff'; c.fillText(`${o.name}${known ? ' ' + o.m.toFixed(1).replace('.', ',') + ' m' : ''}`, x + 11, y + 4);
  }
  c.fillStyle = '#4cc9f0'; c.beginPath(); c.moveTo(ox, oy - 10); c.lineTo(ox - 8, oy + 6); c.lineTo(ox + 8, oy + 6); c.fill();
}

let on = false, ct = 0, heatAt = 0;
const tiny = Object.assign(document.createElement('canvas'), { width: 18, height: 18 });
// Bản đồ nhiệt độ sâu phủ lên camera: đỏ là gần, xanh là xa.
function paintHeat() {
  const { g, at } = V.depth(), h = $('heat');
  if (!g || at === heatAt || !document.documentElement.dataset.heat) return;
  heatAt = at;
  const o = $('overlay'), t = tiny.getContext('2d'), lo = Math.min(...g), hi = Math.max(...g);
  h.width = Math.max(16, o.width / 20 | 0); h.height = Math.max(12, o.height / 20 | 0);
  g.forEach((v, i) => { t.clearRect(i % 18, i / 18 | 0, 1, 1); t.fillStyle = `hsla(${(1 - (v - lo) / (hi - lo || 1)) * 230},90%,55%,.6)`; t.fillRect(i % 18, i / 18 | 0, 1, 1); });
  const c = h.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(tiny, 0, 0, h.width, h.height);
}
const log = (who, text) => {
  const p = document.createElement('p'), b = document.createElement('b');
  b.textContent = who + ': '; p.append(b, text);
  $('log').prepend(p);
  while ($('log').children.length > 6) $('log').lastChild.remove();
};
export function toggle(force) {
  on = force ?? !on;
  document.documentElement.dataset.demo = on ? '1' : '';
  document.documentElement.dataset.heat = on ? '1' : '';
  $('hud').hidden = !on;
}
export const heard = (t) => { if (on) log('Bạn nói', t); };

export function init({ run, toggle: tg }) {
  CMDS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'btn sm'; b.type = 'button'; b.textContent = `${i + 1}. ${c}`; b.onclick = () => run(c);
    $('chips').append(b);
  });
  onSpeak((t) => {
    if (!on) return;
    $('caption').textContent = t; log('Trợ lý', t);
    clearTimeout(ct); ct = setTimeout(() => { $('caption').textContent = ''; }, Math.max(4000, t.length * 70));
  });
  addEventListener('keydown', (e) => {
    if (!on || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === ' ') { e.preventDefault(); tg(); }
    else if (e.key >= '1' && e.key <= String(CMDS.length)) run(CMDS[e.key - 1]);
    else if (e.key === 'f') document.documentElement.requestFullscreen?.();
    else if (e.key === 'h') document.documentElement.dataset.heat = document.documentElement.dataset.heat ? '' : '1';
  });
  const rc = $('radar').getContext('2d');
  (function frame(t) {
    if (on) {
      drawRadar(rc, V.objects(), V.pathState(), t);
      paintHeat();
      const m = V.metrics();
      $('metrics').textContent = `${m.model} · ${m.backend || '—'} · ${m.ms} ms · ${m.fps.toFixed(1)} khung/s · độ sâu ${m.depth ? 'bật' : 'chưa'} · ${navigator.onLine ? 'có mạng' : 'ngoại tuyến'} · lọc ồn ${Noise.info().on ? Math.round(Noise.info().level * 100) + '/' + Math.round(Noise.info().floor * 100) : 'tắt'}`;
    }
    requestAnimationFrame(frame);
  })(0);
  if (new URLSearchParams(location.search).has('demo')) toggle(true);
}
