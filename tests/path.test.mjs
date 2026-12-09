// Chạy: node tests/path.test.mjs
import assert from 'node:assert/strict';
import { planPath } from '../js/path.js';
const N = 18, R = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const floor = () => Float32Array.from({ length: 324 }, (_, i) => 0.2 + 0.05 * Math.floor(i / N)); // sàn: càng thấp càng gần
const bump = (g, xs, ys, f) => { for (const y of ys) for (const x of xs) g[y * N + x] *= f; return g; };
assert.equal(planPath({ g: floor(), k: 1.5 }).key, 'C', 'sàn trống: đi thẳng');
assert.equal(planPath({ g: bump(floor(), R(0, 6), R(8, 15), 2) }).key, 'C', 'vật bên trái, giữa thoáng');
const mid = planPath({ g: bump(floor(), R(6, 12), R(8, 15), 2) });
assert.ok(['L', 'R'].includes(mid.key) && mid.lanes[1].blocked, 'vật ở giữa: lệch sang bên thoáng');
assert.equal(planPath({ g: bump(bump(floor(), R(0, 6), R(8, 15), 2), R(6, 12), R(8, 15), 2) }).key, 'R', 'chắn trái và giữa: sang phải');
assert.equal(planPath({ g: bump(floor(), R(0, 18), R(8, 15), 2), k: 1.5 }).key, 'X', 'tường ngang (cần k): dừng lại');
assert.equal(planPath({ g: null, objs: [{ x0: 0.4, x1: 0.6, y1: 0.9, m: 1.5, r: 0.2 }] }).lanes[1].blocked, true, 'chỉ có khung vật: người ở giữa chắn lối');
assert.equal(planPath({ g: null }).key, 'C0', 'không có dữ liệu độ sâu thì không khẳng định thông thoáng');
console.log('path: tất cả kiểm thử đạt');
