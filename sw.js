// Forge (früher Gymlog) Service Worker: macht die App offline nutzbar.
// Bei Änderungen an der App die Versionsnummer erhöhen.
const CACHE = 'gymlog-v49';
const NAV_WAIT = 3500; // ms: so lange wartet der App-Start höchstens auf das Netz, wenn eine gespeicherte Version da ist
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './vendor/supabase.js'];

self.addEventListener('install', e => {
  // cache: 'reload' – sonst kann eine bis zu 10 min alte index.html aus dem Browser-Cache in den neuen App-Cache geraten
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Seite selbst: zuerst Netz (für Updates), sonst Cache (offline).
  // Schlechter Empfang (z. B. im Gym-Keller): Antwortet das Netz nicht innerhalb von NAV_WAIT, startet die App aus dem Cache;
  // die Netz-Antwort wird im Hintergrund trotzdem gespeichert und gilt beim nächsten Öffnen.
  // Nur echte Seiten (Status 200) ersetzen die gespeicherte App – nie eine Fehlerseite (404/500), sonst startet die App offline nicht mehr.
  if (req.mode === 'navigate') {
    const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {
      if (r.ok && r.type === 'basic') { const copy = r.clone(); return caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {}).then(() => r); }
      return r;
    });
    e.respondWith(new Promise(resolve => {
      let done = false;
      const give = r => { if (!done && r) { done = true; resolve(r); } };
      const cached = () => caches.match('./index.html').catch(() => undefined);
      const t = setTimeout(() => cached().then(give), NAV_WAIT);
      net.then(r => {
        clearTimeout(t);
        if (r.ok) return give(r);
        // Fehlerseite vom Server: lieber die gespeicherte App zeigen, sonst die Fehlerseite
        return cached().then(hit => give(hit || r));
      }, () => {
        clearTimeout(t);
        return cached().then(hit => give(hit || Response.error()));
      });
    }));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  // Alles andere (Icons, Schriften): zuerst Cache, sonst Netz und merken (Fehler-Antworten nicht merken)
  if (url.origin === location.origin || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com') || url.hostname === 'cdnjs.cloudflare.com') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return r;
    })));
  }
});

// Push-Mitteilungen (z. B. Wasser-Erinnerung) anzeigen
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Forge', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png',
    tag: d.tag || 'gymlog', renotify: true, data: { url: d.url || './#essen' }
  }));
});

// Tippen auf die Mitteilung öffnet die App
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
