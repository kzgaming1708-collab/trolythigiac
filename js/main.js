// Điểm vào: nối giao diện, giọng nói, cử chỉ và các module xử lý. Một trợ lý duy nhất, không có chế độ để chọn.
import { $, setStatus, setListening } from './ui.js';
import { speak, unlock, setRate, beep, haptic, silence, isSpeaking } from './audio.js';
import { parseIntent, hasWake, stripWake } from './intent.js';
import * as G from './guardian.js';
import * as V from './vision.js';
import * as Stage from './stage.js';
import * as Noise from './noise.js';

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

const HELP = 'Bạn cứ nói tự nhiên. Ví dụ: phía trước có gì. Tìm cái ghế. Đi thẳng được không. Đọc chữ giúp tôi. Cái này màu gì. Ở đây có sáng không. Bật đèn. Khẩn cấp. Gửi vị trí. Gọi “trợ lý ơi” rồi nói lệnh. Muốn dừng thì nói trợ lý ơi dừng.';

// ---- Bắt đầu và dừng ----
async function toggle(quiet = false) {
  unlock();
  if (V.isRunning()) V.stop(); else await V.start({ quiet });
  const on = V.isRunning();
  $('toggle-text').textContent = on ? 'Dừng' : 'Bắt đầu';
  $('toggle').dataset.on = on;
  if (on) G.startJournal(V.lastMessage); else G.stopJournal();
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
async function applyNoise(on, say = false) {
  try { if (on) await Noise.start(); else Noise.stop(); } catch { on = false; speak('Không bật được lọc ồn, micro đang bận hoặc chưa cấp quyền.', 'now'); say = false; }
  sw('noise', on); put('noise', on ? '1' : '0');
  if (say) speak(on ? 'Đã bật lọc ồn' : 'Đã tắt lọc ồn', 'now');
}
$('noise').onclick = () => applyNoise(!isOn('noise'), true);
if (get('noise') === '1') applyNoise(true);
$('torch').onclick = async () => { if (await ensure()) { await V.toggleTorch(); syncTorch(); } };
V.setCamera(get('cam') || '');
$('open-settings').onclick = async () => {
  $('settings').showModal();
  try { // danh sách camera, ví dụ GoPro cắm làm webcam
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'), sel = $('cam-sel');
    sel.replaceChildren(new Option('Mặc định (camera sau)', ''), ...ds.map((d, i) => new Option(d.label || `Camera ${i + 1}`, d.deviceId)));
    sel.value = get('cam') || '';
  } catch { /* không bắt buộc */ }
};
$('cam-sel').onchange = async (e) => {
  put('cam', e.target.value); V.setCamera(e.target.value);
  if (V.isRunning()) { await toggle(true); await toggle(true); }
};
$('g-link').value = G.link();
$('g-share').onclick = async () => {
  G.enable();
  try { await navigator.share({ title: 'Theo dõi người thân', text: 'Mở liên kết này để xem vị trí và nhận cảnh báo SOS', url: G.link() }); }
  catch { try { await navigator.clipboard.writeText(G.link()); } catch { /* người dùng tự chép */ } }
};
$('g-test').onclick = () => { G.enable(); G.share('loc', 'Tin nhắn thử', false).then(() => speak('Đã gửi thử cho người bảo trợ', 'now')); };
if (new URLSearchParams(location.search).has('nut')) document.documentElement.dataset.ui = 'buttons';
$('close-settings').onclick = () => $('settings').close();
$('settings').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ---- Khẩn cấp: gửi vị trí cho người bảo trợ, lặp mỗi phút (tối đa 10 lần) cho đến khi người dùng nói “không sao” ----
let sosT = 0, fallT = 0, armAt = 0, lastMove = 0;
async function sos(reason = 'Người dùng gọi khẩn cấp') {
  unlock();
  haptic('danger');
  clearInterval(sosT);
  armAt = Date.now() + 6000; // bỏ qua tiếng nói trong lúc trợ lý đang đọc, tránh nghe nhầm chính nó
  setStatus('Đang gửi tín hiệu khẩn cấp…', 'alert');
  speak('Đang gửi vị trí khẩn cấp', 'now');
  let n = 0;
  const send = async () => {
    const c = await G.share('sos', reason, true), t = c ? `Vĩ độ ${c.latitude.toFixed(4)}, kinh độ ${c.longitude.toFixed(4)}` : 'Không lấy được vị trí';
    setStatus(`${G.enabled() ? 'Đã gửi cho người bảo trợ.' : 'Chưa kết nối người bảo trợ.'} ${t}`, 'alert');
    if (!n++) speak(G.enabled() ? 'Đã gửi vị trí cho người bảo trợ. Nếu ổn, hãy nói tôi ổn.' : `Chưa kết nối người bảo trợ. ${t}`, 'now');
    if (n >= 10) { clearInterval(sosT); sosT = 0; }
  };
  sosT = setInterval(send, 60000);
  send();
}
const shareNow = async () => {
  speak('Đang lấy vị trí', 'now');
  const c = await G.share('loc', 'Người dùng chia sẻ vị trí', true);
  speak(!c ? 'Không lấy được vị trí' : G.enabled() ? 'Đã gửi vị trí cho người bảo trợ' : 'Chưa kết nối người bảo trợ. Hãy nhờ người sáng mắt cài đặt giúp.', 'now');
};
function safe() {
  clearTimeout(fallT); fallT = 0;
  if (sosT) { clearInterval(sosT); sosT = 0; G.share('loc', 'Người dùng báo đã an toàn', false); }
  speak('Đã hủy. Mừng là bạn ổn.', 'now');
}

// Phát hiện ngã: va chạm mạnh rồi nằm yên. Hỏi lại, 10 giây không ai trả lời thì tự gửi SOS.
addEventListener('devicemotion', (e) => {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x == null) return;
  const a = Math.hypot(g.x, g.y, g.z);
  if (Math.abs(a - 9.8) > 2) lastMove = Date.now();
  if (a > 35 && !fallT && !sosT && V.isRunning()) fallT = setTimeout(() => {
    if (Date.now() - lastMove < 2500) { fallT = 0; return; } // vẫn đang cử động: không phải ngã
    armAt = Date.now() + 7000;
    speak('Bạn vừa bị ngã? Nếu ổn, hãy nói tôi ổn. Sau mười giây tôi sẽ gọi khẩn cấp.', 'now');
    fallT = setTimeout(() => { fallT = 0; sos('Phát hiện có thể bị ngã và không phản hồi'); }, 10000);
  }, 3000);
}, { passive: true });

// ---- Thực hiện ý định ----
async function act(i) {
  switch (i.type) {
    case 'demo': return Stage.toggle();
    case 'sos': return sos();
    case 'safe': return safe();
    case 'share': return shareNow();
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
    case 'color': case 'light': case 'money': case 'path': return V.focusOn(i.type);
    case 'describe': V.cancelFocus(); return V.describe();
  }
}
const run = (text) => { setStatus(`Bạn nói: “${text}”`); Stage.heard(text); return act(parseIntent(text)); };
Stage.init({ run, toggle });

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
      if (!r.isFinal || isSpeaking()) return; // micro đang thu chính giọng đọc của trợ lý: bỏ qua
      const alts = Array.from(r, (a) => a.transcript.trim()), conf = r[0].confidence;
      const urgent = (fallT || sosT) && Date.now() > armAt && alts.some((t) => parseIntent(t).type === 'safe');
      if (!Noise.heardVoice() && !urgent) return; // chỉ có tiếng ồn nền, không có giọng nói đủ to
      const called = alts.find(hasWake);
      if (mode !== 'ask' && !called && !urgent) return;
      if (conf && conf < 0.45 && !urgent) return; // nghe không chắc (ồn): bỏ qua thay vì làm bừa
      const cands = (urgent && !called ? alts : alts.map(stripWake)).filter(Boolean);
      if (!cands.length) return askFor(); // chỉ gọi tên: bíp rồi chờ lệnh
      mode = 'wake'; setListening(false); clearTimeout(askT);
      run(cands.find((t) => parseIntent(t).type !== 'unknown') ?? cands[0]); // thử cả các phương án nhận dạng khác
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
$('sos').onclick = () => sos();
document.addEventListener('click', unlock, { once: true });
document.addEventListener('touchstart', unlock, { once: true, passive: true });
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();

// Chạy ngoại tuyến: lưu mô hình và thư viện vào máy sau lần tải đầu
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Tự chạy khi mở trang: bật camera, nghe lệnh. Nếu trình duyệt chặn vì chưa có thao tác nào thì chạm bất cứ đâu để bắt đầu.
addEventListener('load', () => { toggle(); startWake(); });
