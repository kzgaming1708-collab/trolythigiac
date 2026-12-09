// Cập nhật giao diện. Không phụ thuộc module khác.
export const $ = (id) => document.getElementById(id);

/** level: '' | 'ok' | 'alert' */
export function setStatus(text, level = '') {
  $('status').textContent = text;
  $('card').dataset.level = level;
}

let phase = '';
/** Dòng nhỏ cho biết trợ lý đang làm gì. on: đang chạy camera. */
export function setPhase(text, on) {
  if (text === phase) return;
  phase = text;
  $('phase-text').textContent = text;
  $('phase').dataset.on = String(!!on);
}

export const setEngine = (text) => { $('engine').textContent = text; };
export const setLive = (on) => $('viewport').classList.toggle('live', on);
export const setReticle = (on) => { $('reticle').hidden = !on; };
export const setListening = (on) => { $('viewport').dataset.listening = String(on); $('ask').dataset.on = String(on); };
