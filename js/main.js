// Điểm vào: nối giao diện, giọng nói, cử chỉ và các module xử lý.
import { MODES } from './config.js';
import { $, setStatus, markMode } from './ui.js';
import { speak, unlock, setRate, beep, haptic } from './audio.js';
import * as V from './vision.js';

const NAMES = {
  nav: 'Chế độ dẫn đường', ocr: 'Chế độ đọc văn bản', money: 'Chế độ nhận diện tiền, thử nghiệm',
  target: 'Chế độ tìm đồ vật', color: 'Chế độ nhận diện màu', light: 'Chế độ đo ánh sáng'
};

function setMode(m, quiet = false) {
  unlock();
  V.setMode(m);
  markMode(m);
  if (!quiet) speak(NAMES[m], 'now');
}

async function toggle() {
  unlock();
  if (V.isRunning()) V.stop(); else await V.start();
  const on = V.isRunning();
  $('toggle').textContent = on ? 'Dừng' : 'Bắt đầu';
  $('toggle').dataset.on = on;
}

// ---- Tốc độ đọc ----
const rateEl = $('rate'), RATES = ['1', '1.3', '1.6'];
function applyRate(v, say = false) {
  rateEl.value = v;
  setRate(+v);
  try { localStorage.setItem('rate', v); } catch { /* bỏ qua */ }
  if (say) speak(`Tốc độ đọc ${rateEl.selectedOptions[0].text.toLowerCase()}`, 'now');
}
try { applyRate(RATES.includes(localStorage.getItem('rate')) ? localStorage.getItem('rate') : '1'); } catch { /* bỏ qua */ }
rateEl.onchange = () => applyRate(rateEl.value, true);
const cycleRate = () => applyRate(RATES[(RATES.indexOf(rateEl.value) + 1) % RATES.length], true);

// ---- Khẩn cấp ----
function sos() {
  unlock();
  haptic('danger');
  if (!navigator.geolocation) return speak('Thiết bị không hỗ trợ định vị.', 'now');
  speak('Đang lấy vị trí khẩn cấp', 'now');
  setStatus('Đang lấy vị trí GPS…', 'alert');
  navigator.geolocation.getCurrentPosition((p) => {
    const a = p.coords.latitude.toFixed(5), o = p.coords.longitude.toFixed(5);
    const text = `Tôi cần trợ giúp. Vị trí của tôi: https://maps.google.com/?q=${a},${o}`;
    setStatus(text, 'alert');
    speak(`Đã xác định vị trí. Vĩ độ ${a}, kinh độ ${o}`, 'now');
    navigator.share?.({ title: 'Yêu cầu trợ giúp', text }).catch(() => {});
  }, () => {
    setStatus('Không lấy được vị trí. Kiểm tra quyền truy cập vị trí.', 'alert');
    speak('Không lấy được vị trí.', 'now');
  }, { enableHighAccuracy: true, timeout: 10000 });
}

// ---- Giọng nói ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const has = (c, ...k) => k.some((x) => c.includes(x));

function run(c) {
  setStatus(`Lệnh: “${c}”`);
  if (c.includes('tìm')) {
    const t = c.replace(/tìm|cái|con/g, '').trim();
    V.setTarget(t);
    setMode('target', true);
    speak(`Đang tìm ${t}`, 'now');
  } else if (has(c, 'đọc chữ', 'văn bản')) { setMode('ocr'); V.readText(); }
  else if (has(c, 'đọc tiền', 'mệnh giá')) setMode('money');
  else if (has(c, 'màu')) setMode('color');
  else if (has(c, 'ánh sáng', 'đo sáng')) setMode('light');
  else if (has(c, 'bật đèn')) { if (!V.torchOn()) V.toggleTorch(); }
  else if (has(c, 'tắt đèn')) { if (V.torchOn()) V.toggleTorch(); }
  else if (has(c, 'dẫn đường', 'đi đường')) setMode('nav');
  else if (has(c, 'khẩn cấp', 'cứu', 'vị trí')) sos();
  else if (has(c, 'nhanh', 'chậm', 'tốc độ')) cycleRate();
  else if (has(c, 'tương phản')) $('contrast').click();
  else if (has(c, 'bắt đầu')) { if (!V.isRunning()) toggle(); }
  else if (has(c, 'dừng')) { if (V.isRunning()) toggle(); }
  else speak('Chưa hiểu lệnh. Hãy nói lại.', 'now');
}

function listen() {
  unlock();
  if (!SR) return speak('Trình duyệt không hỗ trợ ra lệnh bằng giọng nói.', 'now');
  if (!rec) {
    rec = new SR();
    rec.lang = 'vi-VN';
    rec.onstart = () => { setStatus('Đang lắng nghe…'); beep(0, 950, 0.1); };
    rec.onresult = (e) => run(e.results[0][0].transcript.toLowerCase().trim());
    rec.onerror = () => speak('Không nghe được lệnh. Hãy thử lại.', 'now');
  }
  try { rec.start(); } catch { /* đang lắng nghe */ }
}

// ---- Cử chỉ (bỏ qua khi chạm vào nút, ô chọn, liên kết) ----
let sx = 0, sy = 0, lastTap = 0, hold = null, tapTimer = null, held = false;
const onControl = (t) => t.closest('button,select,summary,a,label');

addEventListener('touchstart', (e) => {
  if (onControl(e.target)) return;
  const t = e.changedTouches[0];
  sx = t.screenX; sy = t.screenY; held = false;
  hold = setTimeout(() => { held = true; haptic('target'); listen(); }, 900);
}, { passive: true });
addEventListener('touchmove', () => clearTimeout(hold), { passive: true });
addEventListener('touchend', (e) => {
  clearTimeout(hold);
  if (onControl(e.target) || held) return;
  const t = e.changedTouches[0], dx = t.screenX - sx, dy = t.screenY - sy, now = Date.now();
  if (Math.abs(dx) > 80 && Math.abs(dy) < 60) {
    const i = (MODES.indexOf(V.mode()) + (dx < 0 ? 1 : -1) + MODES.length) % MODES.length;
    return setMode(MODES[i]);
  }
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
  if (now - lastTap < 350) { clearTimeout(tapTimer); lastTap = 0; return toggle(); }
  lastTap = now;
  tapTimer = setTimeout(() => speak(V.lastMessage() || $('status').textContent, 'now'), 360);
}, { passive: true });

// ---- Nút ----
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
$('toggle').onclick = toggle;
$('voice').onclick = listen;
$('ocr').onclick = () => { unlock(); V.readText(); };
$('torch').onclick = V.toggleTorch;
$('sos').onclick = sos;
$('stealth').onclick = (e) => {
  const on = $('viewport').classList.toggle('dim');
  e.currentTarget.setAttribute('aria-pressed', on);
  speak(on ? 'Đã tắt hiển thị để tiết kiệm pin' : 'Đã bật lại hiển thị', 'now');
};
document.addEventListener('click', unlock, { once: true });
document.addEventListener('touchstart', unlock, { once: true, passive: true });
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
// ---- Hiển thị: tương phản cao và cỡ chữ ----
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };
function applyContrast(on, say = false) {
  document.documentElement.dataset.contrast = on ? 'high' : '';
  $('contrast').setAttribute('aria-pressed', on);
  put('contrast', on ? '1' : '0');
  if (say) speak(on ? 'Đã bật tương phản cao' : 'Đã tắt tương phản cao', 'now');
}
function applySize(v) {
  document.documentElement.style.setProperty('--fs', `${v}%`);
  $('size').value = v;
  put('size', v);
}
$('contrast').onclick = () => applyContrast($('contrast').getAttribute('aria-pressed') !== 'true', true);
$('size').onchange = () => applySize($('size').value);
applyContrast(get('contrast') === '1');
applySize(['100', '125', '150'].includes(get('size')) ? get('size') : '100');
markMode('nav');
