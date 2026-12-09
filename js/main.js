// Điểm vào: nối giao diện, giọng nói, cử chỉ và các module xử lý. Một trợ lý duy nhất, không có chế độ để chọn.
import { $, setStatus, setListening } from './ui.js';
import { speak, unlock, setRate, beep, haptic, silence } from './audio.js';
import { parseIntent } from './intent.js';
import * as V from './vision.js';

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

const HELP = 'Bạn cứ nói tự nhiên. Ví dụ: phía trước có gì. Tìm cái ghế. Đọc chữ giúp tôi. Cái này màu gì. Ở đây có sáng không. Bật đèn. Khẩn cấp. Gọi “trợ lý ơi” rồi nói lệnh. Muốn dừng thì nói trợ lý ơi dừng.';

// ---- Bắt đầu và dừng ----
async function toggle(quiet = false) {
  unlock();
  if (V.isRunning()) V.stop(); else await V.start({ quiet });
  const on = V.isRunning();
  $('toggle-text').textContent = on ? 'Dừng' : 'Bắt đầu';
  $('toggle').dataset.on = on;
  if (!on) syncTorch();
}
async function ensure() {
  if (!V.isRunning()) await toggle(true);
  return V.isRunning();
}

// ---- Cài đặt ----
const sw = (id, on) => $(id).setAttribute('aria-checked', String(on));
const isOn = (id) => $(id).getAttribute('aria-checked') === 'true';
const syncTorch = () => sw('torch', V.torchOn());

const rateEl = $('rate'), RATES = ['1', '1.3', '1.6'];
function applyRate(v, say = false) {
  rateEl.value = v;
  setRate(+v);
  put('rate', v);
  if (say) speak(`Tốc độ đọc ${rateEl.selectedOptions[0].text.toLowerCase()}`, 'now');
}
const cycleRate = () => applyRate(RATES[(RATES.indexOf(rateEl.value) + 1) % RATES.length], true);

function applyContrast(on, say = false) {
  document.documentElement.dataset.contrast = on ? 'high' : '';
  sw('contrast', on);
  put('contrast', on ? '1' : '0');
  if (say) speak(on ? 'Đã bật tương phản cao' : 'Đã tắt tương phản cao', 'now');
}
function applySaver(on, say = false) {
  $('viewport').classList.toggle('saver', on);
  sw('saver', on);
  if (say) speak(on ? 'Đã tắt hiển thị để tiết kiệm pin' : 'Đã bật lại hiển thị', 'now');
}
function applySize(v) {
  document.documentElement.style.setProperty('--fs', `${v}%`);
  $('size').value = v;
  put('size', v);
}

applyRate(RATES.includes(get('rate')) ? get('rate') : '1');
applyContrast(get('contrast') === '1');
applySize(['100', '125', '150'].includes(get('size')) ? get('size') : '100');
rateEl.onchange = () => applyRate(rateEl.value, true);
$('size').onchange = () => applySize($('size').value);
$('contrast').onclick = () => applyContrast(!isOn('contrast'), true);
$('saver').onclick = () => applySaver(!isOn('saver'), true);
$('torch').onclick = async () => { if (await ensure()) { await V.toggleTorch(); syncTorch(); } };
$('open-settings').onclick = () => $('settings').showModal();
$('close-settings').onclick = () => $('settings').close();
$('settings').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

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

// ---- Thực hiện ý định ----
async function act(i) {
  switch (i.type) {
    case 'sos': return sos();
    case 'repeat': return speak(V.lastMessage() || $('status').textContent, 'now');
    case 'speed': return cycleRate();
    case 'contrast': return applyContrast(!isOn('contrast'), true);
    case 'help': setStatus(HELP); return speak(HELP, 'now');
    case 'start': return V.isRunning() ? speak('Đang chạy rồi', 'now') : toggle();
    case 'stop': return V.isRunning() ? toggle() : undefined;
    case 'cancel':
      V.cancelFocus(); V.clearTarget();
      return speak('Đã hủy. Tiếp tục quan sát.', 'now');
    case 'unknown':
      setStatus('Tôi chưa hiểu. Hãy thử: “phía trước có gì”, “tìm cái ghế”, “đọc chữ”, “màu gì”.');
      return speak('Tôi chưa hiểu. Bạn có thể hỏi: phía trước có gì, tìm cái ghế, đọc chữ, hoặc cái này màu gì.', 'now');
  }

  // Các việc dưới đây cần camera: tự bật nếu chưa chạy.
  if (!(await ensure())) return;
  switch (i.type) {
    case 'torch_on': if (!V.torchOn()) await V.toggleTorch(); return syncTorch();
    case 'torch_off': if (V.torchOn()) await V.toggleTorch(); return syncTorch();
    case 'find': {
      if (!i.target) return speak('Bạn muốn tìm gì?', 'now');
      V.cancelFocus();
      if (V.setTarget(i.target)) { setStatus(`Đang tìm “${i.target}”…`); return speak(`Đang tìm ${i.target}. Hãy xoay máy chậm quanh bạn.`, 'now'); }
      const msg = `Tôi chưa nhận diện được “${i.target}”. Hãy thử gọi tên khác, ví dụ ghế, bàn, chai, điện thoại.`;
      setStatus(msg, 'alert');
      return speak(msg, 'now');
    }
    case 'read': V.cancelFocus(); return V.readText();
    case 'color': case 'light': case 'money': return V.focusOn(i.type);
    case 'describe': V.cancelFocus(); return V.describe();
  }
}
const run = (text) => { setStatus(`Bạn nói: “${text}”`); return act(parseIntent(text)); };

// ---- Giọng nói ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, wakeOn = false, mode = 'wake', askT = 0; // wake: chờ câu gọi “trợ lý ơi”; ask: nhận ngay một câu lệnh

function askFor(ms = 8000) {
  mode = 'ask';
  setListening(true);
  beep(0, 950, 0.1);
  clearTimeout(askT);
  askT = setTimeout(() => { mode = 'wake'; setListening(false); }, ms);
}

// Nghe liên tục. Chỉ làm theo khi có câu gọi “trợ lý ...”, hoặc ngay sau khi người dùng nhấn giữ.
function startWake() {
  if (!SR) return;
  wakeOn = true;
  if (!rec) {
    rec = new SR();
    rec.lang = 'vi-VN';
    rec.continuous = true;
    rec.onstart = () => { listening = true; };
    rec.onend = () => { listening = false; if (wakeOn) setTimeout(startWake, 400); }; // trình duyệt tự ngắt sau một lúc, nên nghe lại
    rec.onresult = (e) => {
      const r = e.results[e.results.length - 1];
      if (!r.isFinal) return;
      const text = r[0].transcript.trim(), called = /tr[ợo]\s*l[ýy]/i.test(text);
      if (mode !== 'ask' && !called) return;
      const cmd = text.replace(/tr[ợo]\s*l[ýy](\s*ơi)?/gi, '').trim();
      if (!cmd) return askFor(); // chỉ gọi tên: báo bằng tiếng bíp rồi chờ lệnh
      mode = 'wake'; setListening(false); clearTimeout(askT);
      run(cmd);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wakeOn = false; speak('Chưa được cấp quyền micro.', 'now'); }
    };
  }
  if (!listening) try { rec.start(); } catch { /* đang nghe */ }
}

function listen() { // nhấn giữ màn hình hoặc nút “Hỏi bằng giọng nói”
  unlock();
  if (!SR) return speak('Trình duyệt không hỗ trợ ra lệnh bằng giọng nói. Hãy gõ câu hỏi vào ô bên dưới.', 'now');
  silence(); // tránh micro thu lại chính giọng đọc
  setStatus('Đang lắng nghe…');
  askFor();
  startWake();
}

// Trình duyệt không có nhận dạng giọng nói (Firefox, một số bản iOS): hiện ô gõ câu hỏi.
if (!SR) {
  $('typed').hidden = false;
  $('typed').onsubmit = (e) => { e.preventDefault(); const t = $('typed-input').value.trim(); if (t) { $('typed-input').value = ''; unlock(); run(t); } };
}

// ---- Cử chỉ: chạm 1 lần nhắc lại, chạm 2 lần bắt đầu/dừng, nhấn giữ để hỏi (bỏ qua khi chạm vào nút, ô nhập, hộp thoại) ----
let sx = 0, sy = 0, lastTap = 0, hold = null, tapTimer = null, held = false;
const onControl = (t) => t.closest('button,select,input,summary,a,label,dialog');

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
  const t = e.changedTouches[0], now = Date.now();
  if (Math.abs(t.screenX - sx) > 10 || Math.abs(t.screenY - sy) > 10) return;
  if (!V.isRunning()) { startWake(); return toggle(); } // chưa chạy: chạm ở đâu cũng bắt đầu
  if (now - lastTap < 350) { clearTimeout(tapTimer); lastTap = 0; return toggle(); }
  lastTap = now;
  tapTimer = setTimeout(() => speak(V.lastMessage() || $('status').textContent, 'now'), 360);
}, { passive: true });

// ---- Nút chính ----
$('toggle').onclick = () => toggle();
$('ask').onclick = listen;
$('look').onclick = () => { unlock(); act({ type: 'describe' }); };
$('sos').onclick = sos;
document.addEventListener('click', unlock, { once: true });
document.addEventListener('touchstart', unlock, { once: true, passive: true });
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();

// Chạy ngoại tuyến: lưu mô hình và thư viện vào máy sau lần tải đầu
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Tự chạy khi mở trang: bật camera, nghe lệnh. Nếu trình duyệt chặn vì chưa có thao tác nào thì chạm bất cứ đâu để bắt đầu.
addEventListener('load', () => { toggle(); startWake(); });
