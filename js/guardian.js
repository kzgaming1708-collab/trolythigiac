// Kết nối người bảo trợ qua ntfy.sh (không cần máy chủ riêng). Chỉ gửi vị trí và thông báo; ảnh camera không rời thiết bị.
// Mã kết nối ngẫu nhiên 20 ký tự đóng vai trò khoá bí mật của kênh. Chỉ gửi khi người sáng mắt đã bấm chia sẻ liên kết.
const NTFY = 'https://ntfy.sh';
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

export function code() {
  let c = get('gcode');
  if (!c) { c = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => (b % 36).toString(36)).join(''); put('gcode', c); }
  return c;
}
export const link = () => new URL('guardian.html', location.href).href + '#' + code();
export const enabled = () => get('gon') === '1';
export const enable = () => put('gon', '1');

// Gửi thất bại (mất mạng) thì xếp hàng, có mạng lại sẽ gửi tiếp
const queue = [];
const post = async (p) => { if (!(await fetch(NTFY, { method: 'POST', body: JSON.stringify({ topic: 'tgv-' + code(), ...p }) })).ok) throw new Error('lỗi gửi'); };
const notify = (p) => post(p).catch(() => { queue.push(p); });
async function flush() { while (queue.length) { try { await post(queue[0]); queue.shift(); } catch { return; } } }
addEventListener('online', flush);
setInterval(flush, 30000);

export const where = (hi) => new Promise((ok) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition((p) => ok(p.coords), () => ok(null), { enableHighAccuracy: hi, timeout: hi ? 10000 : 6000, maximumAge: hi ? 0 : 60000 })
  : ok(null));
const fmt = (c) => (c ? `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)} (±${Math.round(c.accuracy)} m)` : 'không lấy được vị trí');
const TITLE = { sos: 'SOS: người thân cần giúp', loc: 'Vị trí của người thân', log: 'Nhật ký đi đường' };

/** kind: sos | loc | log. Luôn trả về vị trí; chỉ gửi đi khi đã kết nối người bảo trợ. */
export async function share(kind, text, hi) {
  const c = await where(hi);
  if (enabled()) await notify({ title: TITLE[kind], message: `${text}. Vị trí: ${fmt(c)}`, tags: [kind], priority: kind === 'sos' ? 5 : kind === 'log' ? 1 : 3,
    click: c ? `https://maps.google.com/?q=${c.latitude},${c.longitude}` : undefined });
  return c;
}

// Nhật ký đi đường: mỗi 3 phút ghi một điểm khi đang chạy (giới hạn của ntfy.sh miễn phí là 250 tin mỗi ngày)
let jt = 0;
export const startJournal = (line) => { clearInterval(jt); jt = setInterval(() => share('log', line() || 'Đang di chuyển', false), 180000); };
export const stopJournal = () => clearInterval(jt);
