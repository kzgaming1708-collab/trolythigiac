// Cập nhật giao diện. Module này không phụ thuộc module nào khác.
export const $ = (id) => document.getElementById(id);

/** level: '' | 'ok' | 'alert' */
export function setStatus(text, level = '') {
  const el = $('status');
  el.textContent = text;
  el.dataset.level = level;
}

export const setEngine = (text) => { $('engine').textContent = text; };

export function markMode(mode) {
  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
  $('reticle').hidden = !(mode === 'color' || mode === 'money');
}
