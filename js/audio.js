// Giọng đọc, âm báo định hướng trái/phải và rung.
let ctx = null, rate = 1, unlocked = false;

export function unlock() {
  if (unlocked && ctx?.state === 'running') return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    if ('speechSynthesis' in window) {
      speechSynthesis.resume();
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
    unlocked = true;
  } catch (e) { console.error(e); }
}

export const setRate = (r) => { rate = r; };
const hooks = [];
/** Đăng ký hàm nhận mỗi câu trợ lý thực sự đọc (dùng cho phụ đề). */
export const onSpeak = (f) => hooks.push(f);

/** mode: '' (bỏ qua nếu đang đọc) | 'queue' (xếp hàng sau câu đang đọc) | 'now' (ngắt, đọc ngay) | 'urgent' (ngắt, nhanh và cao hơn) */
export function speak(text, mode = '') {
  if (!('speechSynthesis' in window) || !text) return;
  const s = speechSynthesis;
  s.resume();
  if (mode === 'now' || mode === 'urgent') s.cancel(); else if (!mode && s.speaking) return;
  hooks.forEach((f) => f(text, mode));
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'vi-VN';
  u.rate = mode === 'urgent' ? Math.min(2, rate + 0.2) : rate;
  u.pitch = mode === 'urgent' ? 1.15 : 1;
  const v = s.getVoices().find((x) => x.lang?.toLowerCase().startsWith('vi'));
  if (v) u.voice = v;
  s.speak(u);
}

export const isSpeaking = () => 'speechSynthesis' in window && speechSynthesis.speaking;
export const silence = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };

// Một số trình duyệt tự tạm dừng bộ đọc sau vài giây.
setInterval(() => { if ('speechSynthesis' in window && speechSynthesis.paused) speechSynthesis.resume(); }, 2000);

/** pan: -1 (trái) đến 1 (phải). */
export function beep(pan = 0, freq = 880, dur = 0.12) {
  unlock();
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  let out = g;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p);
    out = p;
  }
  out.connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

export function haptic(type = 'detect') {
  if (!('vibrate' in navigator)) return;
  navigator.vibrate(type === 'danger' ? [150, 50, 150, 50, 250] : type === 'target' ? [100, 30, 100] : 45);
}
