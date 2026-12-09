// Tìm lối đi: chia khung hình thành 3 làn (trái, giữa, phải) và xem làn nào thông thoáng. Không phụ thuộc module khác.
// g: độ sâu nghịch đảo 18×18 (lớn = gần) hoặc null; k: mét = k / giá trị, hoặc null; objs: [{x0, x1, y1, m, r}] theo tỷ lệ khung 0..1.
// Mỗi ô độ sâu được so với "mặt sàn" của hàng đó (trung vị cả hàng) để chỉ bắt vật nhô lên, không nhầm sàn nhà với vật cản.
const N = 18, LANES = [['L', 'bên trái', 0], ['C', 'phía trước', 6], ['R', 'bên phải', 12]];
const low = (a) => [...a].sort((p, q) => p - q)[a.length >> 2]; // phân vị 25%: sàn là phần xa nhất, vật cản chiếm hơn nửa hàng vẫn bị bắt
const fm = (m) => (m < 1 ? 'dưới 1 mét' : `khoảng ${Math.round(m * 2) / 2} mét`.replace('.', ','));

export function planPath({ g, k, objs = [] }) {
  const ls = LANES.map(([id, name, x0]) => ({ id, name, x0, x1: x0 + 6, bad: 0, cells: 0, near: null, hit: false }));
  if (g) for (let y = 6; y <= 16; y++) {
    const floor = low(Array.from({ length: N }, (_, x) => g[y * N + x]));
    for (const l of ls) for (let x = l.x0; x < l.x1; x++) {
      const v = g[y * N + x]; l.cells++;
      if (v > floor * 1.4 || (k && y <= 11 && k / v < 1.6)) { l.bad++; if (k) l.near = Math.min(l.near ?? 99, k / v); }
    }
  }
  for (const o of objs) { // vật đã nhận ra, ở thấp trong khung và gần
    if (o.y1 < 0.45 || (o.m != null ? o.m > 3 : o.r < 0.12)) continue;
    for (const l of ls) if (o.x0 < l.x1 / N && o.x1 > l.x0 / N) { l.hit = true; l.near = Math.min(l.near ?? 99, o.m ?? 1.5); }
  }
  for (const l of ls) l.blocked = l.hit || (!!g && l.bad / l.cells > 0.18);
  const c = ls[1], free = ls.filter((l) => !l.blocked), lanes = ls.map(({ id, name, blocked, near }) => ({ id, name, blocked, near }));
  if (!c.blocked) return g ? { key: 'C', lanes, text: 'Phía trước thông thoáng, đi thẳng được.' }
    : { key: 'C0', lanes, text: 'Tôi chỉ dựa vào vật đã nhận ra: phía trước chưa thấy vật cản.' };
  if (!free.length) return { key: 'X', lanes, text: 'Cả ba hướng đều có vật chắn. Hãy dừng lại, dùng gậy hoặc nhờ người giúp.' };
  const p = free.sort((a, b) => a.bad - b.bad)[0];
  return { key: p.id, lanes, text: `Phía trước có vật chắn${c.near ? ', ' + fm(c.near) : ''}. Lối thoáng ${p.name}, hãy lệch sang ${p.id === 'L' ? 'trái' : 'phải'}.` };
}
