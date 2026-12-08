// Cập nhật giao diện. Chỉ phụ thuộc config.js.
import { HINTS } from './config.js';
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
  $('hint').textContent = HINTS[mode];
}

export const setLive = (on) => $('viewport').classList.toggle('live', on);
