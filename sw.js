// Chạy ngoại tuyến: lưu giao diện, thư viện và mô hình vào máy. Lần đầu cần mạng, các lần sau mở gần như ngay.
const V = 'tgv-v8';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/main.js', 'js/vision.js', 'js/ai.js', 'js/guardian.js', 'guardian.html', 'huong-dan.html', 'js/worker.js', 'js/audio.js', 'js/ui.js', 'js/intent.js', 'js/config.js', 'js/path.js', 'js/stage.js', 'js/noise.js'];
const HOSTS = ['cdn.jsdelivr.net', 'huggingface.co'];

addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => clients.claim())));

const keep = (r, res) => {
  if (res.status === 200) { const c = res.clone(); caches.open(V).then((ch) => ch.put(r, c)); }
  return res;
};
addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url), own = u.origin === location.origin;
  if (r.method !== 'GET' || !(own || HOSTS.includes(u.hostname))) return;
  // Mô hình và thư viện: ưu tiên bản đã lưu. Mã của ứng dụng: ưu tiên bản mới, mất mạng thì dùng bản đã lưu.
  const stat = !own || u.pathname.includes('/models/');
  e.respondWith(stat
    ? caches.match(r).then((h) => h || fetch(r).then((res) => keep(r, res)))
    : fetch(r).then((res) => keep(r, res)).catch(() => caches.match(r)));
});
