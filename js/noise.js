// Lọc tiếng ồn cho lệnh giọng nói. Mở thêm một luồng micro (bật khử ồn, khử vang, tự chỉnh âm lượng của trình duyệt),
// đo mức ồn nền, và chỉ cho nhận lệnh khi vừa có tiếng to hơn hẳn nền. Web Speech API không cho chèn bộ lọc vào micro của nó nên chỉ chặn được ở lớp ngoài.
let on = false, stream = null, ac = null, timer = 0, rms = 0, floor = 0.01, voiceAt = 0;

export async function start() {
  if (on) return;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } });
  ac = new AudioContext();
  const an = ac.createAnalyser(), buf = new Float32Array(1024);
  an.fftSize = 1024;
  ac.createMediaStreamSource(stream).connect(an);
  on = true;
  timer = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    rms = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
    floor = rms < floor ? floor * 0.9 + rms * 0.1 : floor * 0.9995 + rms * 0.0005; // nền giảm nhanh, tăng chậm để tiếng nói không bị tính là nền
    if (rms > Math.max(floor * 2.5, 0.02)) voiceAt = Date.now();
  }, 100);
}
export function stop() {
  on = false; clearInterval(timer);
  stream?.getTracks().forEach((t) => t.stop()); ac?.close();
  stream = ac = null;
}
/** Chưa bật bộ lọc thì luôn đúng. Bật rồi thì chỉ đúng khi trong ms vừa qua có tiếng to hơn nền. */
export const heardVoice = (ms = 4000) => !on || Date.now() - voiceAt < ms;
export const info = () => ({ on, level: rms, floor });
