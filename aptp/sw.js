// 앱 파일을 휴대폰에 보관합니다. V는 파일 내용이 바뀌면 build.py가 새로 적습니다
const V = 'aptp-cfc03cf935', FONT = 'aptp-font';
const FILES = ["./index.html", "./site.js", "./data.js", "./calc.js", "./fee.js", "./tools.js", "./excel.js", "./biz.js", "./office.js", "./backup.js", "./bill.js", "./app.js", "./style.css", "./vendor/xlsx.full.min.js", "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-mask.png"];
const fill = async () => { const c = await caches.open(V), has = (await c.keys()).length; if (has < FILES.length) await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))); };
self.addEventListener('install', e => { e.waitUntil(fill()); self.skipWaiting(); });
// 같은 주소에 있는 다른 앱의 보관함은 건드리지 않습니다
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('aptp-') && k !== V && k !== FONT).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'fill') e.waitUntil(fill().catch(() => {})); });
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { e.respondWith(caches.open(FONT).then(async c => { const hit = await c.match(q); if (hit) return hit; const r = await fetch(q); if (r.ok) c.put(q, r.clone()); return r; })); return; }
  if (u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(q.mode === 'navigate' ? './index.html' : q, { ignoreSearch: true })) || fetch(q)));
});
