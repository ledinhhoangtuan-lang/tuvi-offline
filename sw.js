/* Service Worker — offline 100% (app shell + tài nguyên tĩnh), tương thích GitHub Pages subpath, iOS & Android */
const VERSION = 'tuvi-e8eeae7e';
const CORE = ["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png","fonts/tv-sans-regular.woff","fonts/tv-sans-bold.woff"];
const PRECACHE = ["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png","fonts/tv-sans-regular.woff","fonts/tv-sans-bold.woff","icon-32.png","icon-180.png","icon-maskable-512.png"];
const SHELL = 'index.html';
const NET_TIMEOUT = 6000; // mạng chập chờn: quá 6s coi như mất mạng

const fetchTO = (req, ms = NET_TIMEOUT) => {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  return fetch(req, { signal: ac.signal }).finally(() => clearTimeout(t));
};
const OFFLINE_HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tử Vi</title>' +
  '<body style="font:16px/1.5 system-ui,sans-serif;text-align:center;padding:12vh 24px;color:#4a1313;background:#f4efe6"><h2>Chưa có bản offline</h2>' +
  '<p>Hãy mở ứng dụng một lần khi có mạng để lưu bản offline.</p><p><a href="./" style="color:#830103">Thử lại</a></p></body>';

// Tải 1 file vào cache (thử lại 3 lần). Trả true nếu thành công.
async function grab(cache, u) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetchTO(new Request(u, { cache: 'reload' }), 20000); if (r.ok) { await cache.put(u, r); return true; } } catch (_) {}
  }
  return false;
}
// File CỐT LÕI phải đủ thì install mới thành công; file phụ lỗi thì bỏ qua, không làm hỏng install
async function precacheAll(cache) {
  const res = await Promise.all(CORE.map(u => grab(cache, u)));
  if (res.includes(false)) throw new Error('thiếu file cốt lõi: ' + CORE.filter((u, i) => !res[i]).join(', '));
  await Promise.all(PRECACHE.filter(u => !CORE.includes(u)).map(u => grab(cache, u)));
}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(precacheAll).then(() => self.skipWaiting()).catch(err => caches.delete(VERSION).then(() => { throw err; })));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tuvi-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// trang hỏi/nhờ sửa: nạp bù file thiếu, rồi báo lại "offline sẵn sàng" chỉ khi mọi file cốt lõi đã có trong cache
self.addEventListener('message', e => {
  if (e.data !== 'repair' && e.data !== 'check') return;
  const src = e.source;
  e.waitUntil(caches.open(VERSION).then(async c => {
    for (const u of PRECACHE) if (!(await c.match(u))) await grab(c, u);
    let okAll = true; for (const u of CORE) if (!(await c.match(u))) okAll = false;
    if (src) src.postMessage({ type: 'offline-ready', ok: okAll, version: VERSION });
  }));
});

async function shell() {
  const c = await caches.open(VERSION);
  const hit = (await c.match(SHELL, { ignoreSearch: true })) || (await c.match('./', { ignoreSearch: true })) || (await caches.match(SHELL, { ignoreSearch: true }));
  if (hit) return hit;                       // luôn ưu tiên bản đã lưu → mở tức thì, không phụ thuộc mạng
  try { const r = await fetchTO(SHELL); if (r.ok) { c.put(SHELL, r.clone()); return r; } } catch (_) {}
  return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
async function asset(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try { const r = await fetchTO(req); if (r && r.ok) c.put(req, r.clone()); return r; }
  catch (_) { return (await caches.match(req, { ignoreSearch: true })) || Response.error(); }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(req.mode === 'navigate' ? shell() : asset(req));
});
