// Automatische Tests für Gymlog (A2). Aufruf: node tests/run.cjs
// Lädt die App ohne Supabase (Login blockiert sonst) in headless Chromium und prüft Kernabläufe.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

let navMode = 'ok';
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  // Service-Worker-Tests: App-Seite kann Fehler liefern (500) oder sehr langsam antworten (schlechter Empfang)
  if ((p === '/index.html') && navMode === '500') { res.writeHead(500, { 'Content-Type': 'text/html' }); return res.end('<h1>Serverfehler</h1>'); }
  if ((p === '/index.html') && navMode === 'slow') { navMode = 'slow-pending'; return setTimeout(() => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<title>neu</title>langsam'); }, 6000); }
  let body = fs.readFileSync(f);
  // ohne Supabase; Block-Klammer um das App-Skript entfernen, damit die Tests auf S, merge() usw. zugreifen können
  if (p === '/index.html') body = body.toString().replace(/<script src="vendor\/supabase\.js"><\/script>/, '').replace('<script>\n{\n', '<script>\n').replace(/\n\}\n<\/script>/, '\n</script>');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(body);
});

let fails = 0, passes = 0;
const clone2 = o => JSON.parse(JSON.stringify(o));
const ok = (cond, name) => { if (cond) { passes++; console.log('  ✓ ' + name) } else { fails++; console.log('  ✗ ' + name) } };

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (state) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true });
    if (state) await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gymlog-state', s); sessionStorage.setItem('seeded', '1') } }, JSON.stringify(state));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) });
    await page.goto(url); await page.waitForTimeout(300);
    return page;
  };

  console.log('Start');
  const page = await newPage();
  ok(await page.evaluate(() => document.querySelector('#v-start') !== null), 'Startseite wird angezeigt');
  ok(await page.evaluate(() => S.st && typeof S.st.settings === 'number' && typeof S.st.plan === 'number'), 'norm() setzt Bereichs-Zeitstempel');

  console.log('Ältere Daten (ohne Zeitstempel)');
  const legacy = { updated: 1000, settings: { weight: 82 }, plan: { push: [['bank', 4, '6–8'], ['lat', 3, '8–10']], pull: [], legs: [] }, custom: {}, workouts: [{ id: 'w1', date: '2026-11-01', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] }] };
  const p2 = await newPage(legacy);
  const r2 = await p2.evaluate(() => ({ w: S.settings.weight, n: S.workouts.length, st: S.st, rb: S.settings.restBig, plan0: S.plan.push[1][0] }));
  ok(r2.w === 82 && r2.n === 1, 'Einstellungen und Trainings bleiben erhalten');
  ok(r2.st.settings === 1000 && r2.st.plan === 1000, 'Zeitstempel = updated für alte Daten');
  ok(r2.rb === 150, 'fehlende Einstellung bekommt Standardwert');
  ok(r2.plan0 === 'klimm', 'Migration Latzug → Klimmzüge läuft');

  console.log('Zusammenführen (merge)');
  const m = await page.evaluate(() => {
    const base = norm(clone(DEF)); base.updated = 100; base.st = { settings: 100, plan: 100 };
    // Gerät A: Plan geändert um 200; Gerät B: später nur Training + Gewicht geändert um 300
    const A = clone(base); A.plan.push = A.plan.push.slice(0, 2); A.updated = 200; A.st.plan = 200;
    const B = clone(base); B.settings.weight = 90; B.workouts = [{ id: 'wb', date: '2026-11-20', type: 'pull', sets: [] }]; B.updated = 300; B.st.settings = 300;
    const ab = merge(A, B), ba = merge(B, A);
    // Alte Logik-Fall: keine Bereichs-Änderungen, nur neuere Seite
    const C = clone(base); C.settings.weight = 70; C.updated = 400; C.st.settings = 400;
    const D2 = clone(base); D2.settings.weight = 71; D2.updated = 350; D2.st.settings = 350;
    const cd = merge(D2, C);
    // Ältere Remote-Daten ohne st (vorheriger App-Stand)
    const old = clone(B); delete old.st; old.updated = 500; old.plan.legs = [];
    const on = merge(A, norm(old));
    return {
      abPlan: ab.plan.push.length, abW: ab.settings.weight, abN: ab.workouts.length, abSt: ab.st, baPlan: ba.plan.push.length, baW: ba.settings.weight,
      cdW: cd.settings.weight, onLegs: on.plan.legs.length, onPush: on.plan.push.length, upd: ab.updated
    };
  });
  ok(m.abPlan === 2 && m.baPlan === 2, 'Plan-Änderung von Gerät A bleibt erhalten (beide Richtungen)');
  ok(m.abW === 90 && m.baW === 90, 'Einstellungs-Änderung von Gerät B bleibt erhalten');
  ok(m.abN === 1, 'Trainings werden vereinigt');
  ok(m.abSt.plan === 200 && m.abSt.settings === 300 && m.upd === 300, 'Zeitstempel werden übernommen');
  ok(m.cdW === 70, 'neuere Einstellung gewinnt');
  ok(m.onLegs === 0 && m.onPush === 6, 'Daten ohne Zeitstempel verhalten sich wie bisher (neuere Seite gewinnt)');

  console.log('save() stempelt nur geänderte Bereiche');
  const s1 = await page.evaluate(async () => {
    const p0 = S.st.plan; await new Promise(r => setTimeout(r, 5)); S.settings.weight = 77; save(); const a = { p: S.st.plan === p0, s: S.st.settings === S.updated };
    await new Promise(r => setTimeout(r, 5)); const s0 = S.st.settings; S.workouts.push({ id: 'wx', date: '2026-11-02', type: 'legs', sets: [] }); save();
    return { ...a, s2: S.st.settings === s0, stored: JSON.parse(localStorage.getItem('gymlog-state')).st.settings === s0 };
  });
  ok(s1.p && s1.s, 'nur Einstellungen neu gestempelt');
  ok(s1.s2 && s1.stored, 'Training speichern ändert Einstellungs-Stempel nicht');

  console.log('Training eintragen und speichern');
  const t = await newPage();
  await t.evaluate(() => { location.hash = '#training' }); await t.waitForTimeout(200);
  const n0 = await t.evaluate(() => S.workouts.length);
  await t.fill('#train input[data-i="0"][data-j="0"][data-f="w"]', '60');
  await t.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '8');
  ok(await t.evaluate(() => touched()), 'Eingabe wird als Entwurf erkannt');
  await t.click('#train button[data-act="save"]'); await t.waitForTimeout(200);
  const after = await t.evaluate(() => ({ n: S.workouts.length, w: S.workouts[S.workouts.length - 1]?.sets?.[0], touched: touched(), ls: JSON.parse(localStorage.getItem('gymlog-state')).workouts.length }));
  ok(after.n === n0 + 1 && after.ls === n0 + 1, 'Training gespeichert (auch im Gerätespeicher)');
  ok(after.w && after.w.w === 60 && after.w.r === 8, 'Satz mit 60 kg × 8 gespeichert');
  ok(!after.touched, 'Entwurf danach leer');
  // Fehler 2026-12-07: Fokus auf „Training speichern“ verhinderte das Neuzeichnen – die Training-Seite zeigte danach den alten Tag mit alten Werten
  await t.evaluate(() => { location.hash = '#training' }); await t.waitForTimeout(200);
  const fresh = await t.evaluate(() => ({ type: D.type, on: document.querySelector('#train .types .on')?.dataset.type, first: document.querySelector('#train .exh b').textContent, want: exName(D.ex[0].id),
    vals: [...document.querySelectorAll('#train input[data-f]')].map(x => x.value).join('') }));
  ok(fresh.on === fresh.type && fresh.first === fresh.want, 'Training-Seite zeigt nach dem Speichern den neuen Tag');
  ok(fresh.vals === '', 'keine alten Werte mehr in den Feldern');
  await t.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '7');
  ok(await t.evaluate(() => D.ex[0].sets[0].r === '7' && document.querySelector('#train input[data-i="0"][data-j="0"][data-f="r"]').closest('.ex').querySelector('b').textContent === exName(D.ex[0].id)), 'Eingabe landet bei der angezeigten Übung');
  // Seite wird beim Öffnen aus dem Entwurf gezeichnet, auch wenn sie vorher nicht neu gezeichnet wurde
  await t.evaluate(() => { location.hash = '#start'; D.ex[0].sets[0].r = ''; saveDraft(); D = mkDraft('legs'); saveDraft() }); await t.waitForTimeout(100);
  await t.evaluate(() => { location.hash = '#training' }); await t.waitForTimeout(200);
  ok(await t.evaluate(() => document.querySelector('#train .types .on')?.dataset.type === 'legs'), 'Öffnen der Training-Seite zeigt den aktuellen Entwurf');

  console.log('Synchronisierung mit (simuliertem) Server');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const base = { settings: { weight: 80 }, plan: { push: [['bank', 4, '6–8'], ['ohp', 3, '8–10']], pull: [['klimm', 4, '6–10']], legs: [['squat', 4, '6–8']] }, custom: {}, mig: { klimm: 1 } };
    // Server: Plan am anderen Gerät geändert (Zeit 2000), ein Training von dort
    const remote = { ...JSON.parse(JSON.stringify(base)), updated: 2000, st: { settings: 1000, plan: 2000 }, workouts: [{ id: 'r1', date: '2026-11-20', type: 'pull', sets: [{ ex: 'klimm', w: 80, r: 8 }] }] };
    remote.plan.push.push(['seit', 4, '12–15']);
    // Handy: offline Gewicht geändert und Training eingetragen (Zeit 3000), noch nicht synchronisiert
    const local = { ...JSON.parse(JSON.stringify(base)), updated: 3000, st: { settings: 3000, plan: 1000 }, workouts: [{ id: 'l1', date: '2026-11-21', type: 'push', sets: [{ ex: 'bank', w: 70, r: 8 }] }] };
    local.settings.weight = 83;
    await ctx.addInitScript(([l, r]) => {
      if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gymlog-state', l); localStorage.setItem('gymlog-dirty', '1'); sessionStorage.setItem('seeded', '1') }
      window.__remote = JSON.parse(r); window.__uploads = 0;
      const q = (t) => { const b = { _t: t, select() { return b }, eq() { return b }, order() { return b }, limit() { return b }, gte() { return b }, lte() { return b }, delete() { if (t === 'rest_timers') window.__restDel = (window.__restDel || 0) + 1; return b },
        maybeSingle() { return Promise.resolve({ data: t === 'gymlog_state' && window.__remote ? { data: JSON.parse(JSON.stringify(window.__remote)) } : null, error: null }) },
        upsert(row) { if (t === 'gymlog_state') { window.__remote = JSON.parse(JSON.stringify(row.data)); window.__uploads++; const f = window.__duringUpload; window.__duringUpload = null; if (f) return new Promise(res => setTimeout(() => { f(); res({ error: null }) }, 20)) } return Promise.resolve({ error: null }) },
        then(res) { return Promise.resolve({ data: [], error: null }).then(res) } }; return b };
      window.supabase = { createClient: () => ({ from: q, functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
        auth: { onAuthStateChange(cb) { setTimeout(() => cb('SIGNED_IN', { user: { id: 'u1', email: 'test@example.com' } }), 0); return { data: { subscription: { unsubscribe() {} } } } },
          signOut: () => Promise.resolve({}) } }) };
    }, [JSON.stringify(local), JSON.stringify(remote)]);
    const sp = await ctx.newPage();
    sp.on('pageerror', e => errors.push(e.message));
    await sp.goto(url); await sp.waitForTimeout(800);
    const r = await sp.evaluate(() => { const S = JSON.parse(localStorage.getItem('gymlog-state')); return { push: S.plan.push.length, w: S.settings.weight, n: S.workouts.length, rpush: window.__remote.plan.push.length, rw: window.__remote.settings.weight, rn: window.__remote.workouts.length, up: window.__uploads, dirty: localStorage.getItem('gymlog-dirty') } });
    ok(r.push === 3 && r.rpush === 3, 'Plan-Änderung vom anderen Gerät geht nicht verloren');
    ok(r.w === 83 && r.rw === 83, 'eigene Einstellungs-Änderung bleibt und wird hochgeladen');
    ok(r.n === 2 && r.rn === 2, 'Trainings beider Geräte vorhanden');
    ok(r.up >= 1 && r.dirty === null, 'hochgeladen, nichts mehr offen');
    // Training wird gespeichert, während das Hochladen noch läuft: darf nicht als „synchronisiert“ gelten
    const race = await sp.evaluate(async () => {
      window.__duringUpload = () => { S.workouts.push({ id: 'race1', date: '2026-11-22', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 5 }] }); save() };
      S.settings.weight = 84; save(); await sync(); const d1 = localStorage.getItem('gymlog-dirty');
      await new Promise(r => setTimeout(r, 300));
      return { d1, d2: localStorage.getItem('gymlog-dirty'), remote: window.__remote.workouts.some(w => w.id === 'race1') };
    });
    ok(race.d1 === '1', 'Speichern während des Hochladens bleibt als „offen“ markiert');
    ok(race.remote && race.d2 === null, 'zweiter Durchgang lädt das neue Training hoch');
    // Abmelden ohne Verbindung: Daten dürfen nicht still gelöscht werden
    await sp.evaluate(() => { location.hash = '#verlauf' }); await sp.waitForTimeout(100);
    await sp.evaluate(() => { window.__off = true; Object.defineProperty(navigator, 'onLine', { get: () => !window.__off, configurable: true });
      S.workouts.push({ id: 'offl1', date: '2026-11-23', type: 'push', sets: [{ ex: 'bank', w: 72.5, r: 8 }] }); save() });
    await sp.click('#logout'); await sp.waitForTimeout(300);
    const o1 = await sp.evaluate(() => ({ kept: JSON.parse(localStorage.getItem('gymlog-state')).workouts.some(w => w.id === 'offl1'), warn: !!document.querySelector('#bkMsg [data-out]'), btn: document.querySelector('#logout')?.textContent }));
    ok(o1.kept && o1.warn && o1.btn === 'Trotzdem abmelden', 'Abmelden offline: Warnung statt Löschen, Daten bleiben');
    await sp.evaluate(() => { window.__off = false }); await sp.evaluate(() => sync()); await sp.waitForTimeout(200);
    ok(await sp.evaluate(() => !document.querySelector('#bkMsg [data-out]') && document.querySelector('#logout').textContent === 'Abmelden' && window.__remote.workouts.some(w => w.id === 'offl1')), 'nach erfolgreicher Synchronisierung: Warnung weg, Training auf dem Server');
    // A40: laufende Pause und gemerkte Diagramm-Übung beim Abmelden mit löschen
    await sp.evaluate(async () => { R = { end: Date.now() + 90000, total: 90, label: 'Pause · danach: Test', src: 'bank|0' }; saveRest(); rRest(); await restSync();
      PG.ex = 'bank'; savePG(); window.__restDel = 0 });
    ok(await sp.evaluate(() => !document.querySelector('#rest').hidden && !!localStorage.getItem('gymlog-rest')), 'Pause läuft vor dem Abmelden');
    await sp.click('#logout'); await sp.waitForTimeout(300);
    ok(await sp.evaluate(() => S.workouts.length === 0 && window.__remote.workouts.some(w => w.id === 'offl1')), 'synchronisiert: Abmelden leert das Gerät, Server behält alles');
    const lo = await sp.evaluate(() => ({ R, hidden: document.querySelector('#rest').hidden, ls: localStorage.getItem('gymlog-rest'), pg: localStorage.getItem('gymlog-prog'), pgEx: PG.ex, del: window.__restDel }));
    ok(lo.R === null && lo.hidden && lo.ls === null, 'Abmelden beendet die laufende Pause (A40)');
    ok(lo.del >= 1, 'Pausen-Eintrag auf dem Server gelöscht (keine Push-Mitteilung nach dem Abmelden)');
    ok(lo.pg === null && lo.pgEx === '', 'gemerkte Übung im Fortschritts-Diagramm gelöscht');
    await sp.waitForTimeout(400);
    ok(await sp.evaluate(() => window.__restDel) === lo.del, 'kein verspäteter Pausen-Abgleich nach dem Abmelden');
    await ctx.close();
  }
  console.log('Pausen-Abgleich mit dem Server (A66)');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(() => {
      window.__rt = null; window.__ops = []; window.__mode = {};
      const run = (op, row) => { const m = window.__mode[op] || 'ok'; window.__ops.push(op);
        if (m === 'hang') return new Promise(() => {});
        if (m === 'err') return Promise.resolve({ error: { message: 'Serverfehler' } });
        const apply = () => { window.__rt = op === 'upsert' ? row : null; return { error: null } };
        if (m === 'slow') return new Promise(res => setTimeout(() => res(apply()), 300));
        return Promise.resolve(apply()) };
      const q = (t) => { let op = null, row = null; const b = { select() { return b }, eq() { return b }, order() { return b }, limit() { return b },
        delete() { op = 'delete'; return b }, maybeSingle() { return Promise.resolve({ data: null, error: null }) },
        upsert(r) { if (t !== 'rest_timers') return Promise.resolve({ error: null }); op = 'upsert'; row = r; return b },
        then(res, rej) { return (t === 'rest_timers' && op ? run(op, row) : Promise.resolve({ data: [], error: null })).then(res, rej) } }; return b };
      window.supabase = { createClient: () => ({ from: q, functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
        auth: { onAuthStateChange(cb) { setTimeout(() => cb('SIGNED_IN', { user: { id: 'u1', email: 'test@example.com' } }), 0); return { data: { subscription: { unsubscribe() {} } } } },
          signOut: () => Promise.resolve({}) } }) };
    });
    const rp = await ctx.newPage();
    rp.on('pageerror', e => errors.push(e.message));
    await rp.goto(url); await rp.waitForTimeout(500);
    const W = ms => rp.waitForTimeout(ms);
    // 1) langsamer Eintrag, danach Pause beendet: Löschen darf ihn nicht überholen
    await rp.evaluate(async () => { REST_TO = 1000; REST_RETRY = 300; window.__mode = { upsert: 'slow' };
      R = { end: Date.now() + 90000, total: 90, label: 'Pause · danach: Test', src: 'bank|0' }; restSync(); await new Promise(r => setTimeout(r, 50)); R = null; restSync() });
    await W(600);
    ok(await rp.evaluate(() => window.__rt === null && window.__ops.join() === 'upsert,delete'), 'langsamer Eintrag + Pause beendet: Server hat am Ende keine Pause (Reihenfolge bleibt)');
    // 2) ohne Empfang gestartet: beim Wiederverbinden nachholen
    await rp.evaluate(() => { window.__ops = []; window.__mode = {}; window.__off = true; Object.defineProperty(navigator, 'onLine', { get: () => !window.__off, configurable: true });
      R = { end: Date.now() + 90000, total: 90, label: 'Pause · danach: Rudern', src: 'bank|0' }; restSync() });
    await W(100);
    ok(await rp.evaluate(() => window.__ops.length === 0), 'ohne Empfang: kein Aufruf');
    await rp.evaluate(() => { window.__off = false; dispatchEvent(new Event('online')) }); await W(100);
    ok(await rp.evaluate(() => window.__rt && window.__rt.label === 'Weiter: Rudern'), 'beim Wiederverbinden wird die Pause nachgemeldet (Push-Mitteilung kommt)');
    // 3) hängender Aufruf: Zeitlimit, danach automatisch neuer Versuch
    await rp.evaluate(() => { window.__ops = []; window.__mode = { delete: 'hang' }; R = null; restSync(); setTimeout(() => { window.__mode = {} }, 500) });
    await W(1900);
    ok(await rp.evaluate(() => window.__rt === null && window.__ops.filter(o => o === 'delete').length >= 2), 'hängendes Löschen: nach Zeitlimit erneut versucht, Pause auf dem Server weg');
    // 4) Serverfehler beim Löschen wird erkannt und wiederholt
    await rp.evaluate(() => { R = { end: Date.now() + 90000, total: 90, label: 'Pause · X', src: 'bank|0' }; return restSync() });
    await rp.evaluate(() => { window.__ops = []; window.__mode = { delete: 'err' }; R = null; restSync(); setTimeout(() => { window.__mode = {} }, 100) });
    await W(600);
    ok(await rp.evaluate(() => window.__rt === null && window.__ops.length >= 2), 'Fehler beim Löschen wird erkannt und wiederholt');
    // 5) längst abgelaufene Pause wird nicht mehr nachgemeldet
    await rp.evaluate(() => { window.__ops = []; R = { end: Date.now() - 5 * 60000, total: 90, label: 'Pause · alt', src: 'bank|0' }; return restSync() });
    ok(await rp.evaluate(() => window.__rt === null && !window.__ops.includes('upsert')), 'abgelaufene Pause (Handy lange offline) löst keine verspätete Mitteilung aus');
    // 6) Abmelden während eines langsamen Eintrags: Löschen kommt trotzdem an
    await rp.evaluate(() => { window.__ops = []; window.__mode = { upsert: 'slow' }; R = { end: Date.now() + 90000, total: 90, label: 'Pause · Y', src: 'bank|0' }; restSync() });
    await rp.evaluate(() => { location.hash = '#verlauf' }); await W(50);
    await rp.click('#logout'); await W(800);
    ok(await rp.evaluate(() => window.__rt === null && window.__ops.join() === 'upsert,delete'), 'Abmelden während laufendem Abgleich: Pause auf dem Server gelöscht');
    await ctx.close();
  }
  console.log('Backup einspielen: auf dem Server gelöschtes Training zurückholen');
  {
    // Gerät kennt die Löschung noch nicht (anderes Gerät hat gelöscht), Server hat sie schon
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const W = (id, d) => ({ id, date: d, type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] });
    const base = { settings: { weight: 80 }, plan: { push: [['bank', 4, '6–8']], pull: [['klimm', 4, '6–10']], legs: [['squat', 4, '6–8']] }, custom: {}, mig: { klimm: 1 } };
    const local = { ...clone2(base), updated: 1000, workouts: [W('a1', '2026-11-01'), W('a2', '2026-11-03')] };
    const remote = { ...clone2(base), updated: 2000, deleted: ['a2'], workouts: [W('a1', '2026-11-01'), W('a3', '2026-11-05')] };
    await ctx.addInitScript(([l, r]) => {
      if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gymlog-state', l); sessionStorage.setItem('seeded', '1'); window.__first = 1 }
      window.__remote = JSON.parse(r);
      const q = (t) => { const b = { select() { return b }, eq() { return b }, order() { return b }, limit() { return b }, delete() { return b },
        maybeSingle() { return Promise.resolve({ data: t === 'gymlog_state' && window.__remote ? { data: JSON.parse(JSON.stringify(window.__remote)) } : null, error: null }) },
        upsert(row) { if (t === 'gymlog_state') window.__remote = JSON.parse(JSON.stringify(row.data)); return Promise.resolve({ error: null }) },
        then(res) { return Promise.resolve({ data: [], error: null }).then(res) } }; return b };
      window.supabase = { createClient: () => ({ from: q, functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
        auth: { onAuthStateChange(cb) { setTimeout(() => cb('SIGNED_IN', { user: { id: 'u1', email: 'test@example.com' } }), 0); return { data: { subscription: { unsubscribe() {} } } } }, signOut: () => Promise.resolve({}) } }) };
    }, [JSON.stringify(local), JSON.stringify(remote)]);
    const bp = await ctx.newPage(); bp.on('pageerror', e => errors.push(e.message));
    // Backup (mit a1, a2) vor dem ersten Sync einspielen: Gerät weiß noch nichts von der Löschung von a2
    await bp.goto(url); await bp.waitForTimeout(600);
    ok(await bp.evaluate(() => !S.workouts.some(w => w.id === 'a2')), 'ohne Backup: Löschung vom anderen Gerät wird übernommen');
    await bp.evaluate(() => { location.hash = '#verlauf' }); await bp.waitForTimeout(100);
    await bp.setInputFiles('#bkFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(local)) }); await bp.waitForTimeout(150);
    await bp.click('#bkOk'); await bp.waitForTimeout(150);
    await bp.evaluate(() => sync()); await bp.waitForTimeout(300);
    const r = await bp.evaluate(() => ({ ids: S.workouts.map(w => w.id).sort().join(','), rem: window.__remote.workouts.map(w => w.id).sort().join(','), rv: localStorage.getItem('gymlog-restore'), dirty: localStorage.getItem('gymlog-dirty') }));
    ok(r.ids === 'a1,a2r,a3' && r.rem === 'a1,a2r,a3', 'gelöschtes Training aus dem Backup kommt zurück und wird hochgeladen (' + r.ids + ' / ' + r.rem + ')');
    ok(r.rv === null && r.dirty === null, 'nach dem Hochladen: keine offene Wiederherstellung mehr');
    // später wieder löschen funktioniert normal
    await bp.evaluate(() => { location.hash = '#verlauf' }); await bp.waitForTimeout(100);
    await bp.evaluate(() => { document.querySelector('#hist [data-del="a2r"]').click(); document.querySelector('#hist [data-del="a2r"]').click() }); await bp.waitForTimeout(100);
    await bp.evaluate(() => sync()); await bp.waitForTimeout(300);
    ok(await bp.evaluate(() => !S.workouts.some(w => w.id === 'a2r') && !window.__remote.workouts.some(w => w.id === 'a2r')), 'wiederhergestelltes Training lässt sich normal löschen');
    await ctx.close();
  }

  console.log('Gewicht vergessen');
  {
    const hist = { updated: 1000, settings: {}, plan: { push: [['bank', 2, '6–8']], pull: [['klimm', 1, '6–10']], legs: [['squat', 1, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'h1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const g = await newPage(hist);
    await g.evaluate(() => { location.hash = '#training' }); await g.waitForTimeout(200);
    ok(await g.evaluate(() => D.type === 'push'), 'nächster Tag ist Push');
    await g.fill('#train input[data-i="0"][data-j="0"][data-f="w"]', '60');
    await g.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '8');
    await g.fill('#train input[data-i="0"][data-j="1"][data-f="r"]', '8');
    await g.click('#train button[data-act="save"]'); await g.waitForTimeout(150);
    const blk = await g.evaluate(() => ({ n: S.workouts.length, msg: document.querySelector('#train .msg')?.textContent || '' }));
    ok(blk.n === 1 && /Satz 2 das Gewicht/.test(blk.msg), 'Satz ohne Gewicht wird nicht als 0 kg gespeichert, Hinweis erscheint');
    await g.fill('#train input[data-i="0"][data-j="1"][data-f="w"]', '60');
    await g.click('#train button[data-act="save"]'); await g.waitForTimeout(150);
    ok(await g.evaluate(() => S.workouts.length === 2 && S.workouts[1].sets.every(x => x.w === 60)), 'mit Gewicht wird gespeichert');
    // Körpergewichtsübung: leer = ohne Zusatzgewicht, weiterhin erlaubt
    await g.evaluate(() => { D = mkDraft('pull'); saveDraft(); location.hash = '#training' }); await g.waitForTimeout(150);
    await g.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '8');
    await g.click('#train button[data-act="save"]'); await g.waitForTimeout(150);
    ok(await g.evaluate(() => S.workouts.length === 3), 'Klimmzüge ohne Zusatzgewicht weiterhin speicherbar');
    await g.context().close();
  }

  console.log('Entwurf folgt dem nächsten Trainingstag');
  {
    const st = { updated: 1000, settings: {}, plan: { push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'n1', date: '2026-11-01', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] }, { id: 'n2', date: '2026-11-03', type: 'pull', sets: [{ ex: 'klimm', w: 80, r: 8 }] }] };
    const f = await newPage(st);
    await f.evaluate(() => { location.hash = '#training' }); await f.waitForTimeout(150);
    ok(await f.evaluate(() => D.type === 'legs' && D.auto === 1), 'automatischer Entwurf: Legs nach Pull');
    // letztes Training (Pull) im Verlauf löschen → Entwurf wechselt auf Pull
    await f.evaluate(() => { location.hash = '#verlauf' }); await f.waitForTimeout(100);
    await f.evaluate(() => document.querySelector('#hist [data-del="n2"]').closest('details').open = true);
    await f.click('#hist [data-del="n2"]'); await f.click('#hist [data-del="n2"]'); await f.waitForTimeout(150);
    ok(await f.evaluate(() => D.type === 'pull' && D.ex[0].id === 'klimm' && document.querySelector('#train .types .on')?.textContent === 'Pull'), 'nach Löschen des letzten Trainings: Entwurf zeigt Pull');
    // Training von einem anderen Gerät (per Sync) → nächster Tag
    await f.evaluate(() => { S.workouts.push({ id: 'n3', date: '2026-11-05', type: 'pull', sets: [{ ex: 'klimm', w: 80, r: 8 }] }); renderAll() });
    ok(await f.evaluate(() => D.type === 'legs'), 'neues Training von woanders: Entwurf springt auf Legs');
    // bewusst gewählter Tag bleibt
    await f.evaluate(() => { location.hash = '#training' }); await f.waitForTimeout(100);
    await f.click('#train button[data-type="push"]'); await f.waitForTimeout(100);
    await f.evaluate(() => { S.workouts = S.workouts.filter(w => w.id !== 'n3'); renderAll() });
    ok(await f.evaluate(() => D.type === 'push' && !D.auto), 'bewusst gewählter Tag (Push) bleibt');
    // angefangener Entwurf bleibt
    await f.evaluate(() => { D = mkDraft('legs', 1); D.ex[0].sets[0].r = '5'; saveDraft(); renderAll() });
    ok(await f.evaluate(() => D.type === 'legs' && D.ex[0].sets[0].r === '5'), 'angefangener Entwurf wird nicht gewechselt');
    await f.context().close();
  }

  console.log('Aufwärmsatz markieren (B12)');
  {
    const st = { updated: 1000, settings: { restBig: 150, restIso: 90 }, plan: { push: [['bank', 2, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'k1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const k = await newPage(st);
    await k.evaluate(() => { location.hash = '#training' }); await k.waitForTimeout(150);
    ok(await k.evaluate(() => D.type === 'push' && document.querySelectorAll('#train .sets .wu').length === 2), 'A-Schalter pro Satzzeile');
    await k.click('#train button[data-act="addset"][data-i="0"]'); await k.waitForTimeout(80);
    await k.click('#train button[data-act="wu"][data-i="0"][data-j="0"]'); await k.waitForTimeout(80);
    ok(await k.evaluate(() => D.ex[0].sets[0].wu === 1 && document.querySelector('#train button[data-act="wu"][data-j="0"]').classList.contains('on') && document.querySelector('#train input[data-i="0"][data-j="0"][data-f="w"]').classList.contains('wuset')), 'Aufwärmsatz markiert und grau');
    await k.fill('#train input[data-i="0"][data-j="0"][data-f="w"]', '40'); await k.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '10');
    await k.press('#train input[data-i="0"][data-j="0"][data-f="r"]', 'Tab'); await k.waitForTimeout(80);
    ok(await k.evaluate(() => !R), 'kein Pausen-Timer nach Aufwärmsatz');
    for (const j of [1, 2]) { await k.fill(`#train input[data-i="0"][data-j="${j}"][data-f="w"]`, '80'); await k.fill(`#train input[data-i="0"][data-j="${j}"][data-f="r"]`, '8') }
    await k.press('#train input[data-i="0"][data-j="2"][data-f="r"]', 'Tab'); await k.waitForTimeout(80);
    ok(await k.evaluate(() => !!R), 'Pausen-Timer nach Arbeitssatz');
    await k.click('#train button[data-act="save"]'); await k.waitForTimeout(150);
    const sv = await k.evaluate(() => { const w = S.workouts.find(x => x.type === 'push'); const l = lastSets('bank'); const mu = muscles([w]);
      return { wu: w.sets.filter(x => x.wu).length, n: w.sets.length, ls: l.s.length, lw: l.wu.length, brust: mu.brust, next: nextKg('bank', l, 'push'), prog: progData().bank[0].s.length, str: setStr(w.sets) } });
    ok(sv.wu === 1 && sv.n === 3, 'gespeichert mit Markierung (wu)');
    ok(sv.ls === 2 && sv.lw === 1 && sv.brust === 2, '„Letztes Mal“ und Statistik ohne Aufwärmsatz');
    ok(sv.next && sv.next.w === 82.5, 'Steigerung trotz Aufwärmsatz (2 Sätze geplant)');
    ok(sv.prog === 2 && /^A 40×10/.test(sv.str), 'Fortschritt ohne, Verlauf zeigt „A“');
    // nächster Push-Tag: Vorschlagswerte – markierte Zeile bekommt Aufwärm-, die anderen Arbeitswerte
    await k.evaluate(() => { D = mkDraft('push'); D.ex[0].sets.unshift({ w: '', r: '', wu: 1 }); D.ex[0].mod = 1; saveDraft(); rTraining() });
    ok(await k.evaluate(() => [0, 1, 2].map(j => document.querySelector(`#train input[data-i="0"][data-j="${j}"][data-f="w"]`).placeholder).join() === '40,80,80'), 'graue Werte: 40 für Aufwärmzeile, 80 für Arbeitssätze');
    // Markierung hat Vorrang vor der 60-%-Regel
    ok(await k.evaluate(() => muscles([{ sets: [{ ex: 'bank', w: 40, r: 10 }, { ex: 'bank', w: 70, r: 5, wu: 1 }, { ex: 'bank', w: 80, r: 8 }] }]).brust === 2), 'markiert: nur Markierung zählt');
    await k.context().close();
  }

  console.log('Pausen-Timer: Korrekturen starten die Pause nicht neu');
  {
    const st = { updated: 1000, settings: { restBig: 150, restIso: 90 }, plan: { push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'p1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const q = await newPage(st);
    await q.evaluate(() => { location.hash = '#training' }); await q.waitForTimeout(150);
    const inp = (j, f) => `#train input[data-i="0"][data-j="${j}"][data-f="${f}"]`;
    await q.fill(inp(0, 'w'), '80'); await q.fill(inp(0, 'r'), '8'); await q.press(inp(0, 'r'), 'Tab'); await q.waitForTimeout(60);
    const e1 = await q.evaluate(() => R && R.end);
    ok(!!e1 && await q.evaluate(() => R.src === 'bank|0'), 'Timer nach Satz 1 merkt sich den Satz');
    await q.evaluate(() => { R.end -= 30000; saveRest() });
    await q.fill(inp(0, 'r'), '9'); await q.press(inp(0, 'r'), 'Tab'); await q.waitForTimeout(60);
    ok(await q.evaluate(e => R && R.end === e - 30000, e1), 'Wdh. von Satz 1 in seiner Pause korrigiert: Timer läuft weiter');
    await q.fill(inp(1, 'w'), '80'); await q.fill(inp(1, 'r'), '8'); await q.press(inp(1, 'r'), 'Tab'); await q.waitForTimeout(60);
    const e2 = await q.evaluate(() => R && R.src === 'bank|1' && R.end);
    ok(!!e2, 'Satz 2 startet neue Pause');
    await q.fill(inp(0, 'r'), '7'); await q.press(inp(0, 'r'), 'Tab'); await q.waitForTimeout(60);
    ok(await q.evaluate(e => R && R.src === 'bank|1' && R.end === e, e2), 'Korrektur von Satz 1 nach Satz 2: Pause von Satz 2 bleibt');
    await q.click('#train button[data-act="wu"][data-i="0"][data-j="0"]'); await q.waitForTimeout(60);
    ok(await q.evaluate(() => !!R && D.ex[0].sets[0].wu === 1), 'früheren Satz als Aufwärmsatz markieren beendet fremde Pause nicht');
    await q.click('#train button[data-act="wu"][data-i="0"][data-j="1"]'); await q.waitForTimeout(60);
    ok(await q.evaluate(() => !R && document.querySelector('#rest').hidden), 'Satz nachträglich als Aufwärmsatz markiert: seine Pause endet');
    await q.context().close();
  }

  console.log('Kaputte Daten legen die App nicht lahm');
  {
    const broken = { updated: 5, settings: { days: 'x' }, plan: { push: [['bank', 3, '6–8'], null] }, custom: {}, workouts: [{ id: 'b1', date: '2026-11-03', type: 'push' }, null] };
    const b = await newPage(broken);
    const r = await b.evaluate(() => ({ legs: Array.isArray(S.plan.legs) && S.plan.legs.length > 0, push: S.plan.push.length, n: S.workouts.length, sets: Array.isArray(S.workouts[0].sets), days: Array.isArray(S.settings.days) }));
    ok(r.legs && r.push === 1 && r.n === 1 && r.sets && r.days, 'fehlende Teile ergänzt, vorhandenes Training bleibt');
    for (const h of ['start', 'uebersicht', 'training', 'verlauf', 'plan']) { await b.evaluate(h => { location.hash = '#' + h }, h); await b.waitForTimeout(100) }
    await b.context().close();
  }

  console.log('Kaputte Trainings reparieren statt App lahmzulegen (A41)');
  {
    const ms = new Date(2026, 11, 3, 18, 30).getTime(), kid = ms.toString(36);
    const bad = { updated: 5, plan: { push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 }, water: { '2026-12-01': '1500' },
      workouts: [
        { id: kid, type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] },
        { id: kid + 'r', date: '2026-12-02T09:00:00Z', type: 'pull', sets: [{ ex: 'klimm', w: 80, r: 6 }] },
        { id: 'x1', date: '2026-12-01', type: 'Beine', sets: [{ ex: 'squat', w: 100, r: 6 }, { ex: 'calf', w: 50, r: 12 }] },
        { id: 'x2', date: '2026-11-30', type: 'push', sets: [null, { ex: 'bank', w: 77.5, r: 8 }, 5] },
        { id: 17, date: '2026-11-29', type: 'pull', sets: [{ ex: 'rud', w: 60, r: 10 }] },
        { date: '2026-11-28', type: 'legs', sets: [{ ex: 'squat', w: 95, r: 8 }] }] };
    const before = errors.length;
    const q = await newPage(bad);
    for (const h of ['start', 'uebersicht', 'training', 'verlauf', 'plan']) { await q.evaluate(h => { location.hash = '#' + h }, h); await q.waitForTimeout(80) }
    const r = await q.evaluate(() => ({ ws: clone(S.workouts), hist: document.querySelectorAll('#hist details').length, water: S.water['2026-12-01'] }));
    const by = id => r.ws.find(w => w.id === id);
    ok(errors.length === before, 'App startet trotz kaputter Trainings ohne Fehler');
    ok(r.ws.length === 6 && r.hist === 6, 'alle 6 Trainings bleiben erhalten und stehen im Verlauf');
    ok(by(kid) && by(kid).date === '2026-12-03', 'fehlendes Datum aus dem Speicherzeitpunkt (ID) ergänzt');
    ok(by(kid + 'r') && by(kid + 'r').date === '2026-12-02', 'Datum mit Uhrzeit auf den Tag gekürzt');
    ok(by('x1') && by('x1').type === 'legs' && by('x1').t0 === 'Beine' && by('x1').sets.length === 2, 'unbekannter Tag aus den Übungen erkannt, alter Wert gemerkt');
    ok(by('x2') && by('x2').sets.length === 1 && by('x2').sets[0].w === 77.5, 'leere Satz-Einträge entfernt, echter Satz bleibt');
    ok(by('17') && by('17').sets[0].w === 60, 'Zahl als ID wird zu Text');
    const fx = r.ws.find(w => /^fx/.test(w.id));
    ok(fx && fx.date === '2026-11-28' && fx.sets[0].w === 95, 'fehlende ID ergänzt');
    const fx2 = await q.evaluate(b => { const s = JSON.parse(b); return norm(s).workouts.find(w => /^fx/.test(w.id)).id }, JSON.stringify(bad));
    ok(fx2 === fx.id, 'ergänzte ID ist bei jedem Laden gleich (keine Doppelten beim Synchronisieren)');
    ok(r.water === 1500, 'Wasser als Text wird zur Zahl');
    await q.close();
  }

  console.log('Backup herunterladen und einspielen');
  {
    const k = await newPage({ updated: 10, settings: { weight: 81 }, plan: { push: [['bank', 3, '6–8']], pull: [], legs: [] }, custom: {}, mig: { klimm: 1 }, workouts: [{ id: 'k1', date: '2026-11-04', type: 'push', sets: [{ ex: 'bank', w: 70, r: 8 }] }] });
    await k.evaluate(() => { location.hash = '#verlauf' }); await k.waitForTimeout(150);
    const [dl] = await Promise.all([k.waitForEvent('download'), k.click('#bkExp')]);
    const exp = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok(exp.settings.weight === 81 && exp.workouts.length === 1 && exp.workouts[0].sets[0].w === 70, 'Backup enthält Einstellungen und Trainings');
    await k.setInputFiles('#bkFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"plan":{},"workouts":[{"id":"z"}]}') });
    await k.waitForTimeout(150);
    ok(await k.evaluate(() => /keine gültige/.test(document.querySelector('#bkMsg').textContent) && S.workouts.length === 1), 'ungültige Datei wird abgelehnt, Daten unverändert');
    const imp = clone2(exp); imp.workouts.push({ id: 'k2', date: '2026-11-06', type: 'pull', sets: [{ ex: 'klimm', w: 81, x: 0, bw: 1, r: 6 }] }); imp.settings.weight = 79;
    await k.setInputFiles('#bkFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imp)) });
    await k.waitForTimeout(150);
    ok(await k.evaluate(() => !!document.querySelector('#bkOk')), 'gültiges Backup wird erkannt, Rückfrage erscheint');
    await k.click('#bkOk'); await k.waitForTimeout(150);
    const ri = await k.evaluate(() => ({ n: S.workouts.length, w: S.settings.weight, ls: JSON.parse(localStorage.getItem('gymlog-state')).workouts.length }));
    ok(ri.n === 2 && ri.w === 79 && ri.ls === 2, 'Backup eingespielt und gespeichert');
    // versehentlich gelöschtes Training aus dem Backup zurückholen (ohne Server)
    await k.evaluate(() => { location.hash = '#verlauf' }); await k.waitForTimeout(100);
    await k.evaluate(() => { document.querySelector('#hist [data-del="k1"]').click(); document.querySelector('#hist [data-del="k1"]').click() }); await k.waitForTimeout(100);
    ok(await k.evaluate(() => !S.workouts.some(w => w.id === 'k1') && S.deleted.includes('k1')), 'Training gelöscht');
    await k.setInputFiles('#bkFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imp)) }); await k.waitForTimeout(150);
    await k.click('#bkOk'); await k.waitForTimeout(150);
    const rv = await k.evaluate(() => ({ ws: S.workouts.map(w => w.id + ':' + w.date).sort(), msg: document.querySelector('#bkMsg').textContent, del: S.deleted, ls: JSON.parse(localStorage.getItem('gymlog-state')).workouts.length, hist: document.querySelectorAll('#hist details').length }));
    ok(rv.ws.join(',') === 'k1r:2026-11-04,k2:2026-11-06' && rv.ls === 2 && rv.hist === 2, 'gelöschtes Training aus dem Backup ist wieder da (neue ID)');
    ok(/1 gelöschtes Training wiederhergestellt/.test(rv.msg), 'Meldung nennt das wiederhergestellte Training');
    await k.reload(); await k.waitForTimeout(200);
    ok(await k.evaluate(() => S.workouts.length === 2), 'bleibt nach Neuladen erhalten');
    await k.context().close();
  }

  console.log('Steigerungs-Vorschlag (A13)');
  const nk = await page.evaluate(() => {
    const L = s => ({ date: '2026-11-20', s }), W = (w, r) => ({ ex: 'bank', w, r }), K = (x, r) => ({ ex: 'klimm', bw: 1, x, r });
    const work = [W(80, 8), W(80, 8), W(80, 8), W(80, 8)];
    return {
      plain: nextKg('bank', L(work), 'push'),
      warm: nextKg('bank', L([W(40, 5), W(60, 3), ...work]), 'push'),
      backoff: nextKg('bank', L([...work, W(60, 6)]), 'push'),
      miss: nextKg('bank', L([W(40, 5), W(80, 8), W(80, 8), W(80, 7), W(80, 8)]), 'push'),
      tie: nextKg('bank', L([...work, W(80, 5)]), 'push'),
      few: nextKg('bank', L([W(40, 5), W(80, 8), W(80, 8), W(80, 8)]), 'push'),
      iso: nextKg('seit', L([{ ex: 'seit', w: 4, r: 8 }, ...[1, 2, 3, 4].map(() => ({ ex: 'seit', w: 10, r: 15 }))]), 'push'),
      bw: nextKg('klimm', L([K(0, 5), K(10, 10), K(10, 10), K(10, 10), K(10, 10)]), 'pull'),
    };
  });
  ok(nk.plain && nk.plain.w === 82.5, 'alle Sätze geschafft → +2,5 kg');
  ok(nk.warm && nk.warm.w === 82.5, 'eingetragene Aufwärmsätze verhindern den Vorschlag nicht mehr');
  ok(nk.backoff && nk.backoff.w === 82.5, 'leichterer Zusatzsatz am Ende stört nicht');
  ok(nk.miss === null, 'ein Arbeitssatz unter dem Ziel → kein Vorschlag');
  ok(nk.tie === null, 'gleich schwerer Zusatzsatz mit weniger Wdh. → vorsichtig kein Vorschlag');
  ok(nk.few === null, 'weniger Arbeitssätze als geplant → kein Vorschlag');
  ok(nk.iso && nk.iso.w === 11, 'Isolation +1 kg, Aufwärmsatz ignoriert');
  ok(nk.bw && nk.bw.bw && nk.bw.x === 12.5, 'Körpergewicht: Zusatzgewicht +2,5 kg');

  console.log('Graue Vorschlagswerte (A14)');
  {
    const hs = await page.evaluate(() => {
      const L = s => ({ date: '2026-11-20', s }), W = (w, r) => ({ ex: 'bank', w, r }), K = (x, r) => ({ ex: 'klimm', bw: 1, x, r });
      const f = a => a.map(x => (x.bw ? 'K' + x.x : x.w) + 'x' + x.r).join(',');
      return {
        warm: f(hintSets('bank', L([W(40, 10), W(60, 5), W(80, 8), W(80, 8), W(80, 7), W(77.5, 8)]), 4)),
        same: f(hintSets('bank', L([W(80, 8), W(80, 8), W(80, 7)]), 4)),
        drop: f(hintSets('bank', L([W(80, 8), W(80, 8), W(80, 8), W(80, 7), W(60, 12)]), 4)),
        bw: f(hintSets('klimm', L([K(0, 5), K(10, 8), K(10, 7)]), 2)),
        none: hintSets('bank', null, 4).length,
      };
    });
    ok(hs.warm === '80x8,80x8,80x7,77.5x8', 'Aufwärmsätze werden übersprungen, Reihenfolge bleibt');
    ok(hs.same === '80x8,80x8,80x7', 'ohne Zusatzsätze unverändert');
    ok(hs.drop === '80x8,80x8,80x8,80x7', 'leichterer Satz am Ende fällt weg');
    ok(hs.bw === 'K10x8,K10x7' && hs.none === 0, 'Körpergewicht nach Zusatzgewicht, ohne Verlauf leer');
    const v = await newPage({ updated: 10, settings: {}, plan: { push: [['bank', 2, '6–8']], pull: [['klimm', 1, '6–10']], legs: [['squat', 1, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'v0', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }, { id: 'v1', date: '2026-11-03', type: 'push', sets: [{ ex: 'bank', w: 40, r: 10 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'bank', w: 80, r: 7 }] }] });
    await v.evaluate(() => { D = mkDraft('push'); saveDraft(); location.hash = '#training'; rTraining() }); await v.waitForTimeout(150);
    const ph = await v.evaluate(() => [...document.querySelectorAll('#train input[data-i="0"]')].map(x => x.placeholder).join(','));
    ok(ph === '80,8,80,7', 'Satzzeilen zeigen die Arbeitssätze vom letzten Mal (' + ph + ')');
    ok(await v.evaluate(() => /40×10 · 80×8 · 80×7/.test(document.querySelector('#train .last').textContent)), '„Letztes Mal“ zeigt weiterhin alle Sätze');
    await v.context().close();
  }

  console.log('Wdh.-Ziel (A23) und Verlauf ohne Aufwärmsätze (A22)');
  {
    const g = await page.evaluate(() => {
      const L = s => ({ date: '2026-11-20', s }), W = (w, r) => ({ ex: 'bank', w, r });
      const work = [W(80, 8), W(80, 8), W(80, 8), W(80, 8)];
      return {
        miss: progStr('bank', L([W(80, 8), W(80, 8), W(80, 7), W(80, 6)]), 'push'),
        done: progStr('bank', L(work), 'push'),
        few: progStr('bank', L([W(80, 8), W(80, 8)]), 'push'),
        none: progStr('bank', null, 'push'),
        unplanned: progStr('xyz', { date: '2026-11-20', s: [{ ex: 'xyz', w: 10, r: 5 }] }, 'push'),
      };
    });
    ok(g.miss === ' → Ziel: 8 Wdh. in allen Sätzen', 'nicht alle Sätze am oberen Ende → Ziel (' + g.miss + ')');
    ok(g.done === ' → heute 82,5 kg probieren' || g.done === ' → heute 82.5 kg probieren', 'alles geschafft → weiterhin Steigerung (' + g.done + ')');
    ok(g.few === ' → Ziel: 8 Wdh. in allen Sätzen', 'zu wenige Sätze → Ziel');
    ok(g.none === '' && g.unplanned === '', 'ohne Verlauf oder Plan-Eintrag kein Text');
    const sec = await page.evaluate(() => { const p = S.plan.push; const old = clone(p); p.splice(0, p.length, ['bank', 3, '30 s']);
      const r = progStr('bank', { date: '2026-11-20', s: [{ ex: 'bank', w: 0, r: 20 }] }, 'push'); p.splice(0, p.length, ...old); return r });
    ok(sec === '', 'Angabe mit Einheit (z. B. „30 s“) → kein Ziel');
    const h = await newPage({ updated: 10, settings: {}, plan: { push: [['bank', 2, '6–8']], pull: [], legs: [] }, custom: {},
      workouts: [{ id: 'h1', date: '2026-11-03', type: 'push', sets: [{ ex: 'bank', w: 40, r: 10, wu: 1 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'bank', w: 80, r: 7 }] },
        { id: 'h0', date: '2026-11-01', type: 'push', sets: [{ ex: 'bank', w: 80, r: 6 }] }] });
    await h.evaluate(() => { location.hash = '#verlauf'; rHistory(); D = mkDraft('push'); saveDraft(); rTraining() }); await h.waitForTimeout(150);
    const sm = await h.evaluate(() => [...document.querySelectorAll('#hist summary .small')].map(x => x.textContent));
    ok(sm[0] === '2 Sätze (+1 A) · 1.200 kg bewegt' || /^2 Sätze \(\+1 A\) · 1[.’ ]?200 kg bewegt$/.test(sm[0]), 'Verlauf ohne Aufwärmsatz (' + sm[0] + ')');
    ok(/^1 Satz · 480 kg bewegt$/.test(sm[1]), 'ein Satz ohne A unverändert (' + sm[1] + ')');
    ok(await h.evaluate(() => /80×8 · 80×7 → Ziel: 8 Wdh\. in allen Sätzen/.test(document.querySelector('#train .last').textContent)), '„Letztes Mal“ zeigt das Ziel im Training');
    await h.context().close();
  }

  console.log('Statistik: Sätze pro Muskel');
  {
    const mu = await page.evaluate(() => {
      const ws = [{ id: 'm1', date: '2026-11-20', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'bank', w: 80, r: 0 }, { ex: 'seit', w: 10, r: 15 }] }];
      return muscles(ws);
    });
    ok(mu.brust === 2 && mu.trizeps === 1 && mu.schultern === 2, 'Bankdrücken zählt Brust voll, Trizeps/Schultern halb; Satz ohne Wdh. zählt nicht');
  }

  console.log('Aufwärmsätze in den Wochen-Sätzen (A15)');
  {
    const wu = await page.evaluate(() => {
      const one = sets => muscles([{ id: 'x', date: '2026-11-20', type: 'push', sets }]);
      const b = (w, r = 8) => ({ ex: 'bank', w, r });
      return {
        warm: one([b(40, 10), b(60, 5), b(80), b(80), b(80)]).brust,          // 40 kg = 50 % → Aufwärmsatz; 60 kg = 75 % zählt
        drop: one([b(80), b(80), b(45, 12)]).brust,                            // leichter Satz NACH dem schwersten zählt (Drop-Satz)
        pyr: one([b(70, 10), b(75, 9), b(80), b(80)]).brust,                   // aufsteigende Sätze über 60 % zählen alle
        bw: muscles([{ id: 'y', date: '2026-11-20', type: 'pull', sets: [{ ex: 'klimm', w: 80, x: 0, bw: 1, r: 10 }, { ex: 'klimm', w: 100, x: 20, bw: 1, r: 6 }] }]).latiss,
        sep: one([b(80), { ex: 'seit', w: 6, r: 15 }, { ex: 'seit', w: 12, r: 12 }]).schultern  // pro Übung getrennt: 6 ≤ 60 % von 12 → Aufwärmsatz
      };
    });
    ok(wu.warm === 4, 'leichter Aufwärmsatz vorne zählt nicht (' + wu.warm + ' statt 5 Brust-Sätze)');
    ok(wu.drop === 3, 'leichterer Satz nach dem schwersten zählt weiter');
    ok(wu.pyr === 4, 'aufsteigende Arbeitssätze zählen alle');
    ok(wu.bw === 2, 'Körpergewichtsübungen zählen immer alle Sätze');
    ok(wu.sep === 1.5, 'Aufwärm-Erkennung pro Übung (' + wu.sep + ')');
  }

  console.log('Plan sortieren mit veralteter Reihenfolge (A42)');
  {
    const g = await newPage();
    const r = await g.evaluate(() => { const before = JSON.stringify(S.plan.push); S.plan.push.pop(); const now = JSON.stringify(S.plan.push);
      const order = [...Array(S.plan.push.length + 1).keys()].reverse(); moved('push', order);
      return { same: JSON.stringify(S.plan.push) === now, ok: S.plan.push.every(x => Array.isArray(x)), n: S.plan.push.length, b: JSON.parse(before).length } });
    ok(r.same && r.ok && r.n === r.b - 1, 'veraltete Reihenfolge nach Plan-Änderung wird verworfen, keine Übung geht verloren');
    const r2 = await g.evaluate(() => { const ids = S.plan.push.map(x => x[0]); moved('push', [1, 0, ...[...Array(ids.length - 2).keys()].map(i => i + 2)]); return S.plan.push[0][0] === ids[1] && S.plan.push[1][0] === ids[0] });
    ok(r2, 'normale Umsortierung funktioniert weiter');
    await g.close();
  }

  console.log('Training nachtragen: Vergleichswerte vor dem gewählten Datum (A43)');
  {
    const today = new Date(); const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dAgo = n => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d) };
    const st = { updated: 1000, settings: { weight: 80 }, plan: { push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–8']], legs: [['kniebeuge', 3, '6–8']] }, custom: {},
      workouts: [{ id: 'a1', date: dAgo(20), type: 'push', sets: [{ ex: 'bank', w: 70, r: 8 }, { ex: 'bank', w: 70, r: 8 }, { ex: 'bank', w: 70, r: 8 }] },
                 { id: 'a2', date: dAgo(5), type: 'push', sets: [{ ex: 'bank', w: 77.5, r: 6 }, { ex: 'bank', w: 77.5, r: 6 }, { ex: 'bank', w: 77.5, r: 6 }] }] };
    const g = await newPage(st);
    await g.evaluate(() => { D = mkDraft('push'); saveDraft(); location.hash = '#training' }); await g.waitForTimeout(150);
    const last = () => g.evaluate(() => ({ t: document.querySelector('#train .ex .last').textContent, ph: document.querySelector('#train input[data-f="w"][data-i="0"][data-j="0"]').placeholder }));
    let r = await last();
    ok(/77,5×6/.test(r.t) && r.ph === '77,5', 'heute: „Letztes Mal“ = neuestes Training (' + r.t + ')');
    ok(await g.evaluate(d => lastSets('bank', d).date, dAgo(10)) === dAgo(20) && await g.evaluate(() => lastSets('bank').date) === dAgo(5), 'lastSets mit Datum nimmt nur frühere Trainings');
    await g.fill('#tDate', dAgo(10)); await g.waitForTimeout(50);
    r = await last();
    ok(/77,5×6/.test(r.t), 'während des Tippens im Datumsfeld wird nicht neu gezeichnet');
    await g.click('#train input[data-f="r"][data-i="0"][data-j="1"]'); await g.waitForTimeout(80);
    r = await last();
    ok(/70×8/.test(r.t) && r.ph === '70', 'nachgetragenes Datum: Vergleich mit dem Training davor (' + r.t + ')');
    ok(/→/.test(r.t), 'Steigerungs-Vorschlag bezieht sich auf das Training davor');
    ok(await g.evaluate(() => { const a = document.activeElement; return a && a.dataset.f === 'r' && a.dataset.j === '1' }), 'angetipptes Feld behält nach dem Neuzeichnen den Fokus');
    await g.fill('#tDate', dAgo(30)); await g.evaluate(() => document.activeElement.blur()); await g.waitForTimeout(80);
    r = await last();
    ok(/Noch keine Werte/.test(r.t) && r.ph === 'kg', 'Datum vor allen Trainings: keine Vergleichswerte');
    // Datum ändern und direkt einen Knopf antippen: der Tipp darf nicht verloren gehen
    await g.fill('#tDate', dAgo(10)); await g.click('#train button[data-act="addset"][data-i="0"]'); await g.waitForTimeout(80);
    ok(await g.evaluate(() => D.ex[0].sets.length === 4), 'Knopf direkt nach Datumsänderung funktioniert (+ Satz)');
    await g.fill('#tDate', iso(today)); await g.evaluate(() => document.activeElement.blur()); await g.waitForTimeout(80);
    r = await last();
    ok(/77,5×6/.test(r.t), 'zurück auf heute: wieder neuestes Training');
    await g.close();
  }

  console.log('Plan über die Oberfläche ändern');
  {
    const pp = await newPage();
    await pp.evaluate(() => { location.hash = '#plan' }); await pp.waitForTimeout(150);
    const before = await pp.evaluate(() => S.plan.push.map(r => r[0]).join(','));
    await pp.fill('#planCols input[data-t="push"][data-i="0"][data-f="1"]', '5'); await pp.dispatchEvent('#planCols input[data-t="push"][data-i="0"][data-f="1"]', 'change');
    await pp.fill('#planCols input[data-t="push"][data-i="0"][data-f="2"]', '5–7'); await pp.dispatchEvent('#planCols input[data-t="push"][data-i="0"][data-f="2"]', 'change');
    let r = await pp.evaluate(() => ({ row: S.plan.push[0], stored: JSON.parse(localStorage.getItem('gymlog-state')).plan.push[0], st: S.st.plan === S.updated }));
    ok(r.row[1] === 5 && r.row[2] === '5–7' && r.stored[1] === 5, 'Sätze/Wdh. ändern wird gespeichert');
    ok(r.st, 'Plan-Zeitstempel wird gesetzt');
    await pp.fill('#planCols input[data-t="push"][data-i="0"][data-f="1"]', 'abc'); await pp.dispatchEvent('#planCols input[data-t="push"][data-i="0"][data-f="1"]', 'change');
    ok(await pp.evaluate(() => S.plan.push[0][1] === 1), 'ungültige Satzzahl wird zu 1');
    await pp.selectOption('#planCols select[data-add="push"]', 'dips'); await pp.waitForTimeout(50);
    ok(await pp.evaluate(() => { const l = S.plan.push.at(-1); return l[0] === 'dips' && l[1] === 3 }), 'vorhandene Übung hinzufügen');
    const n = await pp.evaluate(() => S.plan.push.length);
    await pp.click(`#planCols button[data-rm="push"][data-i="${n - 1}"]`); await pp.waitForTimeout(50);
    ok(await pp.evaluate(() => !S.plan.push.some(r => r[0] === 'dips')), 'Übung entfernen');
    await pp.focus('#planCols button[data-drag="push"][data-i="0"]'); await pp.keyboard.press('ArrowDown'); await pp.waitForTimeout(50);
    const after = await pp.evaluate(() => S.plan.push.map(r => r[0]));
    const b = before.split(',');
    ok(after[0] === b[1] && after[1] === b[0], 'Reihenfolge per Pfeiltaste ändern');
    ok(await pp.evaluate(() => D.type !== 'push' || D.ex[0].id === S.plan.push[0][0]), 'unberührter Entwurf folgt der neuen Reihenfolge');
    // Notiz, Datum und entfernte Übung im Entwurf bleiben beim Umsortieren des Plans erhalten (früher: Entwurf neu angelegt)
    const keep = await pp.evaluate(() => { D = mkDraft('push'); D.note = 'Schulter zwickt'; D.date = '2026-12-01'; D.dateSet = 1; D.skip = [S.plan.push[2][0]]; D.ex = D.ex.filter(e => e.id !== S.plan.push[2][0]); saveDraft(); return S.plan.push[2][0] });
    await pp.focus('#planCols button[data-drag="push"][data-i="0"]'); await pp.keyboard.press('ArrowDown'); await pp.waitForTimeout(50);
    r = await pp.evaluate(k => ({ note: D.note, date: D.date, skip: !D.ex.some(e => e.id === k), first: D.ex[0].id === S.plan.push[0][0], stored: JSON.parse(localStorage.getItem('gymlog-draft')).note }), keep);
    ok(r.note === 'Schulter zwickt' && r.stored === 'Schulter zwickt', 'Umsortieren im Plan: Notiz im Entwurf bleibt');
    ok(r.date === '2026-12-01' && r.skip && r.first, 'Umsortieren im Plan: Datum und entfernte Übung bleiben, neue Reihenfolge gilt');
    await pp.click('#planCols button[data-new="legs"]'); await pp.waitForTimeout(50);
    await pp.fill('[data-nx=name]', 'Hackenschmidt'); await pp.check('[data-nx=big]'); await pp.fill('[data-nx=sets]', '4');
    await pp.click('#planCols button[data-nxsave="legs"]'); await pp.waitForTimeout(50);
    r = await pp.evaluate(() => { const l = S.plan.legs.at(-1), c = S.custom[l[0]]; return { n: c && c.n, big: isBig(l[0]), sets: l[1], name: exName(l[0]) } });
    ok(r.n === 'Hackenschmidt' && r.big && r.sets === 4 && r.name === 'Hackenschmidt', 'eigene Grundübung anlegen');
    await pp.context().close();
  }

  console.log('Fortschritts-Diagramm: Werte');
  {
    const pg = await page.evaluate(() => {
      const keep = S.workouts; S.workouts = [
        { id: 'p2', date: '2026-11-10', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }, { ex: 'bank', w: 82.5, r: 5 }, { ex: 'bank', w: 100, r: 0 }] },
        { id: 'p1', date: '2026-11-03', type: 'push', sets: [{ ex: 'bank', w: 75, r: 8 }, { ex: 'bank', w: 0, r: 10 }] },
        { id: 'p3', date: '2026-11-12', type: 'pull', sets: [{ ex: 'klimm', w: 90, x: 10, bw: 1, r: 1 }] }];
      const by = progData(); S.workouts = keep;
      return { n: by.bank.length, d0: by.bank[0].date, w: by.bank[1].w, e: by.bank[1].e, e0: by.bank[0].e, k: by.klimm[0].e, sets: by.bank[1].s.length };
    });
    ok(pg.n === 2 && pg.d0 === '2026-11-03', 'Trainings nach Datum sortiert');
    ok(pg.w === 82.5 && pg.sets === 2, 'schwerster Satz ohne Sätze ohne Wdh. (82,5 statt 100)');
    ok(pg.e === 101.5 && pg.e0 === 95, 'geschätztes Max. nach Epley, auf 0,5 kg gerundet (' + pg.e + ', ' + pg.e0 + ')');
    ok(pg.k === 90, '1 Wiederholung = Gewicht (inkl. Körpergewicht)');
  }

  console.log('Keine Eingaben durch einen Fehltipp verlieren (A26)');
  {
    const z = await newPage();
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(200);
    const id1 = await z.evaluate(() => D.ex[1].id), nEx = await z.evaluate(() => D.ex.length);
    // leere Übung: ✕ entfernt sofort
    await z.click('#train button[data-act="rmex"][data-i="1"]'); await z.waitForTimeout(80);
    ok(await z.evaluate((n) => D.ex.length === n - 1, nEx), 'leere Übung wird ohne Rückfrage entfernt');
    // Übung mit Werten: erst Rückfrage
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="w"]', '80');
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '8');
    await z.click('#train .exh button[data-act="rmex"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => D.ex[0].sets[0].w === '80' && !!document.querySelector('#train .ex .msg [data-act="rmex"]')), 'Übung mit Sätzen: erst Rückfrage, nichts gelöscht');
    await z.click('#train .ex .msg [data-act="nrm"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => D.ex[0].sets[0].w === '80' && !document.querySelector('#train .ex .msg')), 'Abbrechen behält die Übung');
    await z.click('#train .exh button[data-act="rmex"][data-i="0"]'); await z.waitForTimeout(80);
    const first = await z.evaluate(() => D.ex[0].id);
    await z.click('#train .ex .msg [data-act="rmex"]'); await z.waitForTimeout(80);
    ok(await z.evaluate((f) => D.ex[0]?.id !== f && D.skip.includes(f), first), '„Trotzdem entfernen“ entfernt die Übung');
    // Neu aus Plan laden
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="w"]', '50');
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '10');
    await z.click('#train button[data-act="reset"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => touched() && !!document.querySelector('#train [data-act="creset"]')), '„Neu aus Plan laden“ fragt erst nach');
    await z.click('#train [data-act="nreset"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => touched() && !document.querySelector('#train [data-act="creset"]')), 'Abbrechen behält die Eingaben');
    await z.click('#train button[data-act="reset"]'); await z.waitForTimeout(80);
    await z.click('#train [data-act="creset"]'); await z.waitForTimeout(80);
    ok(await z.evaluate((id1) => !touched() && !(D.skip || []).length && D.ex.some(e => e.id === id1), id1), '„Trotzdem neu laden“ lädt den Plan neu');
    // leerer Entwurf: sofort neu laden; nur Notiz: Typwechsel fragt nach
    await z.click('#train button[data-act="reset"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => !document.querySelector('#train [data-act="creset"]')), 'leerer Entwurf wird ohne Rückfrage neu geladen');
    await z.fill('#tNote', 'Schulter zwickt');
    const other = await z.evaluate(() => ORDER.find(t => t !== D.type));
    await z.click(`#train .types button[data-type="${other}"]`); await z.waitForTimeout(80);
    ok(await z.evaluate((o) => D.type !== o && D.note === 'Schulter zwickt' && !!document.querySelector('#train [data-act="ctype"]'), other), 'Typwechsel mit Notiz fragt erst nach');
    await z.close();
  }

  console.log('Veraltete Rückfragen (A28/A29)');
  {
    const z = await newPage();
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(200);
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="w"]', '80');
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '8');
    const other = await z.evaluate(() => ORDER.find(t => t !== D.type));
    await z.click(`#train .types button[data-type="${other}"]`); await z.waitForTimeout(80);
    ok(await z.evaluate(() => !!document.querySelector('#train [data-act="ctype"]')), 'Typwechsel mit Werten fragt nach');
    await z.click('#train button[data-act="addset"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => !document.querySelector('#train [data-act="ctype"]') && touched()), 'anderer Tipp schließt die Typwechsel-Frage, Werte bleiben');
    await z.click(`#train .types button[data-type="${other}"]`); await z.waitForTimeout(80);
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(150);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(200);
    ok(await z.evaluate(() => S.workouts.length === 1 && !document.querySelector('#train [data-act="ctype"]')), 'nach dem Speichern keine alte Typwechsel-Frage beim neuen Training');
    const cur = await z.evaluate(() => D.type);
    await z.fill('#train input[data-i="0"][data-j="0"][data-f="r"]', '5');
    const o2 = await z.evaluate(() => ORDER.find(t => t !== D.type));
    await z.click(`#train .types button[data-type="${o2}"]`); await z.waitForTimeout(80);
    await z.click(`#train .types button[data-type="${cur}"]`); await z.waitForTimeout(80);
    ok(await z.evaluate((c) => D.type === c && touched() && !document.querySelector('#train [data-act="ctype"]'), cur), 'Tipp auf den aktuellen Tag bricht die Frage ab');
    // Verlauf: nur der zuletzt angetippte Knopf fragt nach, Seitenwechsel setzt zurück
    await z.evaluate(() => { S.workouts.push({ id: 'h1', date: '2026-11-01', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] }, { id: 'h2', date: '2026-11-03', type: 'pull', sets: [{ ex: 'klimm', w: 80, r: 8 }] }); renderAll(); location.hash = '#verlauf' }); await z.waitForTimeout(150);
    await z.evaluate(() => document.querySelectorAll('#hist details').forEach(d => d.open = true));
    await z.click('#hist [data-del="h1"]'); await z.click('#hist [data-del="h2"]'); await z.waitForTimeout(50);
    ok(await z.evaluate(() => document.querySelector('#hist [data-del="h1"]').textContent === 'Löschen' && document.querySelector('#hist [data-del="h2"]').textContent === 'Wirklich löschen?' && S.workouts.length === 3), 'nur der zuletzt angetippte Knopf fragt „Wirklich löschen?“');
    await z.evaluate(() => { location.hash = '#start' }); await z.waitForTimeout(100);
    await z.evaluate(() => { location.hash = '#verlauf' }); await z.waitForTimeout(100);
    await z.evaluate(() => document.querySelectorAll('#hist details').forEach(d => d.open = true));
    ok(await z.evaluate(() => document.querySelector('#hist [data-del="h2"]').textContent === 'Löschen'), 'Seitenwechsel setzt die Lösch-Rückfrage zurück');
    await z.click('#hist [data-del="h2"]'); await z.waitForTimeout(50);
    ok(await z.evaluate(() => S.workouts.some(w => w.id === 'h2')), 'erster Tipp löscht nach dem Zurücksetzen nicht');
    await z.click('#hist [data-del="h2"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => !S.workouts.some(w => w.id === 'h2') && S.deleted.includes('h2')), 'zweiter Tipp löscht');
    await z.close();
  }

  console.log('Gewicht ohne Wdh. (A32), Pausen-Label (A30), Satz löschen (A31)');
  {
    const st = { updated: 1000, settings: { restBig: 150, restIso: 90 }, plan: { push: [['bank', 2, '6–8'], ['schraeg', 2, '8–10'], ['seit', 2, '12–15']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'p1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const z = await newPage(st);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(150);
    const inp = (i, j, f) => `#train input[data-i="${i}"][data-j="${j}"][data-f="${f}"]`;
    const done = async (i, j, w, r) => { await z.fill(inp(i, j, 'w'), w); await z.fill(inp(i, j, 'r'), r); await z.press(inp(i, j, 'r'), 'Tab'); await z.waitForTimeout(60) };
    // Reihenfolge getauscht: erst Schrägbank (Übung 2) komplett, dann Bankdrücken
    await done(1, 0, '30', '10'); ok(await z.evaluate(() => R && /Schrägbank.*Satz 2/.test(R.label)), 'Pause nennt nächsten Satz derselben Übung');
    await done(1, 1, '30', '9'); ok(await z.evaluate(() => R && /danach: Seitheben$/.test(R.label)), 'nach letztem Satz: nächste offene Übung');
    await done(2, 0, '10', '15'); await done(2, 1, '10', '14');
    ok(await z.evaluate(() => R && /danach: Bankdrücken$/.test(R.label)), 'übersprungene Übung weiter oben wird danach genannt');
    await done(0, 0, '80', '8'); await done(0, 1, '80', '8');
    ok(await z.evaluate(() => R && R.label === 'Pause · letzter Satz geschafft'), 'alles erledigt: „letzter Satz geschafft“');
    // A31: früheren Satz löschen – Pause rückt mit, Korrektur startet sie nicht neu
    await z.evaluate(() => { R = null; saveRest(); D.ex[0].sets.push({ w: '', r: '' }); rTraining() }); await z.waitForTimeout(50);
    await done(0, 2, '80', '7'); const e3 = await z.evaluate(() => R && R.src === 'bank|2' && R.end);
    await z.click('#train button[data-act="rmset"][data-i="0"][data-j="0"]'); await z.waitForTimeout(60);
    ok(!!e3 && await z.evaluate(() => R && R.src === 'bank|1'), 'Satz davor gelöscht: Pause gehört weiter zum selben Satz');
    await z.evaluate(() => { R.end -= 20000; saveRest() });
    await z.fill(inp(0, 1, 'r'), '6'); await z.press(inp(0, 1, 'r'), 'Tab'); await z.waitForTimeout(60);
    ok(await z.evaluate(e => R && R.end === e - 20000, e3), 'Korrektur danach startet die Pause nicht neu');
    // A32: Gewicht ohne Wdh.
    await z.evaluate(() => { D.ex[0].sets.push({ w: '80', r: '' }); D.ex[2].sets.push({ w: '10', r: '' }); rTraining() });
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(100);
    const [m, nw] = await z.evaluate(() => [[...document.querySelectorAll('#train .msg')].map(x => x.textContent).join('|'), S.workouts.length]);
    ok(/Bankdrücken.*Satz 3.*keine Wdh\..*1 weiteren Satz/.test(m) && nw === 1, 'Rückfrage nennt Übung und Satz, nichts gespeichert');
    await z.click('#train [data-act="nsave"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => S.workouts.length === 1 && !document.querySelector('#train [data-act="csave"]') && D.ex[0].sets[2].w === '80'), 'Abbrechen: Eingaben bleiben, Wdh. nachtragen möglich');
    await z.fill(inp(0, 2, 'r'), '6');
    await z.click('#train button[data-act="addset"][data-i="0"]'); await z.waitForTimeout(60);
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(60);
    await z.fill(inp(1, 0, 'r'), '11'); await z.waitForTimeout(30);
    await z.click('#train button[data-act="addset"][data-i="1"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => !document.querySelector('#train [data-act="csave"]')), 'Rückfrage gilt nur für den nächsten Tipp');
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(60);
    await z.click('#train [data-act="csave"]'); await z.waitForTimeout(150);
    const w = await z.evaluate(() => S.workouts.find(x => x.type === 'push'));
    ok(w && w.sets.filter(x => x.ex === 'bank').length === 3 && w.sets.filter(x => x.ex === 'seit').length === 2, '„Trotzdem speichern“ speichert die Sätze mit Wdh.');
    // Aufwärmsatz mit Gewicht ohne Wdh. fragt nicht
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(150);
    await z.evaluate(() => { D.ex[0].sets[0] = { w: '40', r: '', wu: 1 }; D.ex[0].sets[1] = { w: '80', r: '8' }; D.ex[0].mod = 1; rTraining() });
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(150);
    ok(await z.evaluate(() => S.workouts.length === 3), 'leerer Aufwärmsatz mit Gewicht: keine Rückfrage');
    await z.close();
  }

  console.log('Wasser pro Tag zusammenführen (A17)');
  {
    const wm = await page.evaluate(() => {
      const base = norm(clone(DEF)); base.st = { settings: 100, plan: 100 };
      // Handy: heute 1500 ml um 5000 eingetragen, ältere Gesamt-Änderung; Laptop: später nur Plan geändert, Wasser von heute veraltet (500 ml um 2000)
      const P = clone(base); P.water = { '2026-12-10': 2000, '2026-12-11': 1500 }; P.wst = { '2026-12-11': 5000 }; P.updated = 5000;
      const L = clone(base); L.water = { '2026-12-11': 500, '2026-12-09': 1000 }; L.wst = { '2026-12-11': 2000 }; L.updated = 9000; L.st.plan = 9000;
      const pl = merge(P, L), lp = merge(L, P);
      // Wasser reduziert (Korrektur) auf dem neueren Stempel gewinnt auch, wenn der Wert kleiner ist
      const K = clone(base); K.water = { '2026-12-11': 750 }; K.wst = { '2026-12-11': 6000 }; K.updated = 6000;
      const kp = merge(P, K);
      // Ohne Zeitstempel: wie bisher die neuere Seite
      const O1 = clone(base); O1.water = { '2026-12-11': 300 }; O1.updated = 100; const O2 = clone(base); O2.water = { '2026-12-11': 900 }; O2.updated = 200;
      const oo = merge(O1, O2);
      const n = norm({ ...clone(DEF), wst: [1, 2] });
      return { pl: pl.water, lp: lp.water, wst: pl.wst, kp: kp.water['2026-12-11'], oo: oo.water['2026-12-11'], arr: n.wst && !Array.isArray(n.wst), old: norm(clone(DEF)).wst };
    });
    ok(wm.pl['2026-12-11'] === 1500 && wm.lp['2026-12-11'] === 1500, 'zuletzt geänderter Tageswert gewinnt, auch wenn die andere Seite neuer ist');
    ok(wm.pl['2026-12-10'] === 2000 && wm.pl['2026-12-09'] === 1000 && wm.wst['2026-12-11'] === 5000, 'Tage nur auf einer Seite bleiben, Zeitstempel = neuester');
    ok(wm.kp === 750, 'spätere Korrektur nach unten gewinnt');
    ok(wm.oo === 900, 'ohne Zeitstempel: neuere Seite wie bisher');
    ok(wm.arr && wm.old && typeof wm.old === 'object', 'norm() setzt wst als Objekt (alte und kaputte Daten)');
    const wp = await newPage();
    await wp.evaluate(() => { location.hash = '#essen' }); await wp.waitForTimeout(150);
    const before = Date.now();
    await wp.click('#water [data-w]'); await wp.waitForTimeout(80);
    const wr = await wp.evaluate(() => { const t = iso(new Date()); return [S.water[t], S.wst[t], JSON.parse(localStorage.getItem('gymlog-state')).wst[t]] });
    ok(wr[0] > 0 && wr[1] >= before && wr[2] === wr[1], 'Wasser-Knopf setzt Tageswert und Zeitstempel (gespeichert)');
    await wp.close();
  }

  console.log('Pausen-Timer: Satz löschen (A34)');
  {
    const st = { updated: 1000, settings: { restBig: 150, restIso: 90 }, plan: { push: [['bank', 3, '6–8'], ['seit', 2, '12–15']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'p1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const z = await newPage(st);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(150);
    const inp = (i, j, f) => `#train input[data-i="${i}"][data-j="${j}"][data-f="${f}"]`;
    const done = async (i, j, w, r) => { await z.fill(inp(i, j, 'w'), w); await z.fill(inp(i, j, 'r'), r); await z.press(inp(i, j, 'r'), 'Tab'); await z.waitForTimeout(60) };
    await done(0, 0, '80', '8'); await done(0, 1, '80', '8');
    ok(await z.evaluate(() => R && R.src === 'bank|1' && /Bankdrücken, Satz 3$/.test(R.label)), 'Pause nach Satz 2: danach Satz 3');
    await z.click('#train button[data-act="rmset"][data-i="0"][data-j="0"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && R.src === 'bank|0' && /Bankdrücken, Satz 2$/.test(R.label) && document.querySelector('#rest .rl').textContent === R.label), 'früherer Satz gelöscht: „danach: Satz 2“ statt Satz 3 (auch in der Leiste)');
    const end0 = await z.evaluate(() => { R.end -= 30000; saveRest(); return R.end });
    // genau den Satz löschen, zu dem die Pause gehört (z. B. versehentlich eingetragen): Pause läuft weiter, nächster Satz startet neue Pause
    await z.click('#train button[data-act="rmset"][data-i="0"][data-j="0"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(e => R && R.end === e && R.src === 'bank|-1' && /Bankdrücken, Satz 1$/.test(R.label), end0), 'Satz der Pause gelöscht: Pause läuft weiter, danach Satz 1');
    await done(0, 0, '80', '7');
    ok(await z.evaluate(e => R && R.src === 'bank|0' && R.end > e + 20000, end0), 'neu eingetragener Satz startet eine neue Pause');
    // letzten (leeren) Satz der Übung löschen: Leiste nennt die nächste Übung
    await z.evaluate(() => { D.ex[0].sets.push({ w: '', r: '' }, { w: '', r: '' }); rTraining() }); await z.waitForTimeout(40);
    await done(0, 1, '80', '7');
    ok(await z.evaluate(() => /Bankdrücken, Satz 3$/.test(R.label)), 'vorher: danach Satz 3');
    await z.click('#train button[data-act="rmset"][data-i="0"][data-j="2"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && R.src === 'bank|1' && /danach: Seitheben$/.test(R.label)), 'leeren letzten Satz gelöscht: danach nächste Übung');
    // Satz einer anderen Übung löschen ändert nichts
    const r0 = await z.evaluate(() => JSON.stringify(R));
    await z.click('#train button[data-act="rmset"][data-i="1"][data-j="1"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(r => JSON.stringify(R) === r, r0), 'Satz einer anderen Übung löschen: Pause unverändert');
    await z.close();
  }

  console.log('Pausen-Timer: Text nach + Satz / Übung entfernen / Aufwärmsatz (A45)');
  {
    const st = { updated: 1000, settings: { restBig: 150, restIso: 90 }, plan: { push: [['bank', 2, '6–8'], ['schraeg', 2, '8–10'], ['seit', 2, '12–15']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'p1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const z = await newPage(st);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(150);
    const inp = (i, j, f) => `#train input[data-i="${i}"][data-j="${j}"][data-f="${f}"]`;
    const done = async (i, j, w, r) => { await z.fill(inp(i, j, 'w'), w); await z.fill(inp(i, j, 'r'), r); await z.press(inp(i, j, 'r'), 'Tab'); await z.waitForTimeout(60) };
    await done(0, 0, '80', '8'); await done(0, 1, '80', '8');
    ok(await z.evaluate(() => R && /danach: Schrägbank/.test(R.label)), 'vorher: letzter Satz → danach nächste Übung');
    const end0 = await z.evaluate(() => R.end);
    await z.click('#train button[data-act="addset"][data-i="0"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(e => R && R.end === e && /Bankdrücken, Satz 3$/.test(R.label) && document.querySelector('#rest .rl').textContent === R.label, end0), '+ Satz: Pause läuft weiter, nennt jetzt „Bankdrücken, Satz 3“');
    await z.click('#train button[data-act="rmset"][data-i="0"][data-j="2"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && /danach: Schrägbank/.test(R.label)), 'Zusatzsatz wieder gelöscht: wieder nächste Übung');
    // nächste Übung entfernen (Gerät besetzt) → Pause nennt die übernächste
    await z.click('#train button[data-act="rmex"][data-i="1"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && /danach: Seitheben$/.test(R.label) && !D.ex.some(e => e.id === 'schraeg')), 'nächste Übung entfernt: Pause nennt die übernächste');
    // alle übrigen Sätze erledigt, dann Übung hinzufügen
    await z.evaluate(() => { D.ex[1].sets.forEach(x => { x.w = '10'; x.r = '15' }); saveDraft(); relabel(); rTraining() }); await z.waitForTimeout(40);
    ok(await z.evaluate(() => R && R.label === 'Pause · letzter Satz geschafft'), 'alles erledigt: „letzter Satz geschafft“');
    await z.selectOption('#addEx', 'fly'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => R && /danach: Kabel-Fliegende$/.test(R.label)), 'Übung hinzugefügt: Pause nennt sie');
    // Sätze der hinzugefügten Übung als Aufwärmsätze markieren → keine offenen Arbeitssätze mehr
    for (const j of [0, 1, 2]) { await z.click(`#train button[data-act="wu"][data-i="2"][data-j="${j}"]`); await z.waitForTimeout(40) }
    ok(await z.evaluate(() => R && R.label === 'Pause · letzter Satz geschafft'), 'nur Aufwärmsätze offen: „letzter Satz geschafft“');
    // abgelaufene Pause bleibt unverändert
    await z.evaluate(() => { R.done = 1; R.label = 'x'; saveRest() });
    await z.click('#train button[data-act="addset"][data-i="0"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && R.label === 'x'), 'abgelaufene Pause wird nicht umbenannt');
    await z.close();
  }

  console.log('Pausen-Timer: dieselbe Übung zweimal im Training (A49)');
  {
    const st = { updated: 1000, settings: { restBig: 150, restIso: 90 }, plan: { push: [['seit', 2, '12–15'], ['bank', 2, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'p1', date: '2026-11-01', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const z = await newPage(st);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(150);
    const inp = (i, j, f) => `#train input[data-i="${i}"][data-j="${j}"][data-f="${f}"]`;
    const done = async (i, j, w, r) => { await z.fill(inp(i, j, 'w'), w); await z.fill(inp(i, j, 'r'), r); await z.press(inp(i, j, 'r'), 'Tab'); await z.waitForTimeout(60) };
    // Seitheben am Anfang erledigt, Bankdrücken erledigt, Seitheben als Finisher nochmal hinzugefügt
    await done(0, 0, '10', '15'); await done(0, 1, '10', '15'); await done(1, 0, '80', '8'); await done(1, 1, '80', '8');
    await z.selectOption('#addEx', 'seit'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => D.ex.length === 3 && D.ex[2].id === 'seit' && R && /danach: Seitheben$/.test(R.label)), 'Finisher hinzugefügt: Pause nennt Seitheben');
    await done(2, 0, '8', '15');
    ok(await z.evaluate(() => R && R.src === 'seit|0|1' && /Seitheben, Satz 2$/.test(R.label)), 'Satz 1 des zweiten Seithebens: Pause gehört zum zweiten Block');
    await z.click('#train button[data-act="addset"][data-i="2"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && /Seitheben, Satz 2$/.test(R.label)), '+ Satz beim Finisher: „danach: Seitheben, Satz 2“ (vorher aus dem ersten Block berechnet)');
    await z.click('#train button[data-act="addset"][data-i="0"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && R.src === 'seit|0|1' && /Seitheben, Satz 2$/.test(R.label)), '+ Satz beim ersten Seitheben: Pause des Finishers unverändert');
    await z.click('#train button[data-act="rmset"][data-i="0"][data-j="2"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => R && R.src === 'seit|0|1'), 'Satz beim ersten Seitheben gelöscht: Pause bleibt beim Finisher');
    const end0 = await z.evaluate(() => R.end);
    await z.fill(inp(2, 0, 'r'), '14'); await z.press(inp(2, 0, 'r'), 'Tab'); await z.waitForTimeout(60);
    ok(await z.evaluate(e => R && R.end === e, end0), 'Korrektur desselben Satzes startet die Pause nicht neu');
    // ersten Seitheben-Block entfernen → Pause rückt auf Vorkommen 0
    await z.click('#train button[data-act="rmex"][data-i="0"]'); await z.waitForTimeout(60);
    await z.click('#train button[data-act="rmex"][data-i="0"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(() => D.ex.length === 2 && D.ex[1].id === 'seit' && R && R.src === 'seit|0' && /Seitheben, Satz 2$/.test(R.label)), 'ersten Block entfernt: Pause gehört weiter zum Finisher („seit|0“)');
    // Finisher-Pause, dann Finisher entfernen → kein anderer Block übernimmt die Pause
    await z.selectOption('#addEx', 'seit'); await z.waitForTimeout(80);
    await done(2, 0, '8', '15');
    ok(await z.evaluate(() => R && R.src === 'seit|0|1'), 'neuer zweiter Block: Pause gehört zu ihm');
    await z.click('#train button[data-act="rmex"][data-i="2"]'); await z.waitForTimeout(60);
    await z.click('#train button[data-act="rmex"][data-i="2"]'); await z.waitForTimeout(60);
    const lab = await z.evaluate(() => R && R.label);
    await z.click('#train button[data-act="addset"][data-i="1"]'); await z.waitForTimeout(60);
    ok(await z.evaluate(l => D.ex.length === 2 && R && R.label === l && restIdx(String(R.src).split('|')) === -1, lab), 'Block der Pause entfernt: anderer Block derselben Übung übernimmt sie nicht');
    // altes Format (vor dem Update gestartete Pause) funktioniert weiter
    await z.evaluate(() => { R = { end: Date.now() + 60000, total: 90, label: 'x', src: 'seit|0' }; saveRest(); relabel() });
    ok(await z.evaluate(() => R && /Seitheben, Satz 2$/.test(R.label)), 'Pause im alten Format („seit|0“) wird dem ersten Block zugeordnet');
    await z.close();
  }

  console.log('„Letztes Mal“ je Block bei doppelter Übung (A50)');
  {
    const S1 = [{ ex: 'seit', w: 10, r: 15 }, { ex: 'seit', w: 10, r: 15 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'seit', w: 6, r: 20 }, { ex: 'seit', w: 6, r: 18 }];
    const st = { updated: 1000, settings: { restBig: 0, restIso: 0 }, plan: { push: [['seit', 2, '12–15'], ['bank', 2, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'a0', date: '2026-11-20', type: 'push', sets: [{ ex: 'seit', w: 9, r: 15 }, { ex: 'seit', w: 9, r: 15 }, { ex: 'bank', w: 77.5, r: 8 }] },
        { id: 'a1', date: '2026-11-24', type: 'push', sets: S1 }, { id: 'a2', date: '2026-11-26', type: 'legs', sets: [{ ex: 'squat', w: 100, r: 8 }] }] };
    const z = await newPage(st);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(150);
    await z.selectOption('#addEx', 'seit'); await z.waitForTimeout(80);
    const r = await z.evaluate(() => { const L = [...document.querySelectorAll('#train .ex .last')].map(x => x.textContent);
      const ph = i => [...document.querySelectorAll(`#train input[data-i="${i}"][data-f="w"]`)].map(x => x.placeholder);
      return { L, p0: ph(0), p2: ph(2), r2: [...document.querySelectorAll('#train input[data-i="2"][data-f="r"]')].map(x => x.placeholder) } });
    ok(/: 10×15 · 10×15 → heute 11 kg probieren$/.test(r.L[0]), 'erster Block: nur seine Sätze, Steigerung aus seinen Sätzen');
    ok(r.p0.join() === '10,10', 'erster Block: graue Werte 10 kg');
    ok(/: 6×20 · 6×18$/.test(r.L[2]), 'Finisher: „Letztes Mal“ zeigt die Finisher-Sätze, ohne Steigerung (keine eigene Plan-Zeile)');
    ok(r.p2.slice(0, 2).join() === '6,6' && r.r2.slice(0, 2).join() === '20,18', 'Finisher: graue Werte 6 kg × 20/18 (vorher 10 kg aus dem ersten Block)');
    // Training ohne zweiten Block → Finisher sucht weiter zurück; nirgends einer → „Noch keine Werte“
    const r2 = await z.evaluate(() => { S.workouts = S.workouts.filter(w => w.id !== 'a1'); rTraining(); return [...document.querySelectorAll('#train .ex .last')].map(x => x.textContent) });
    ok(/: 9×15 · 9×15/.test(r2[0]) && /^Noch keine Werte/.test(r2[2]), 'ohne früheren Finisher: „Noch keine Werte“ statt Werte vom ersten Block');
    // Plan mit derselben Übung zweimal: zweite Plan-Zeile gilt für den zweiten Block (auch in der Übersicht)
    const r3 = await z.evaluate(() => { S.workouts.push({ id: 'a1', date: '2026-11-24', type: 'push', sets: [{ ex: 'seit', w: 10, r: 12 }, { ex: 'seit', w: 10, r: 12 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'seit', w: 6, r: 20 }, { ex: 'seit', w: 6, r: 20 }] });
      S.plan.push = [['seit', 2, '12–15'], ['bank', 2, '6–8'], ['seit', 2, '15–20']]; D = mkDraft('push'); rTraining(); rOverview();
      return { L: [...document.querySelectorAll('#train .ex .last')].map(x => x.textContent), O: [...document.querySelectorAll('#nextCard li')].map(x => x.textContent) } });
    ok(/10×12 · 10×12 → Ziel: 15 Wdh\./.test(r3.L[0]) && /6×20 · 6×20 → heute 7 kg probieren$/.test(r3.L[2]), 'zwei Plan-Zeilen: jeder Block mit eigenem Ziel/Steigerung');
    ok(/Zuletzt: 10×12 · 10×12/.test(r3.O[0]) && /Zuletzt: 6×20 · 6×20 → heute 7 kg/.test(r3.O[2]), 'Übersicht „Als Nächstes“: jeder Block mit eigenen Werten');
    // normale Trainings (Übung nur einmal) unverändert
    const r4 = await z.evaluate(() => { const l = lastSets('bank'); return l && l.s.length === 1 && l.date === '2026-11-24' });
    ok(r4, 'Übung nur einmal: „Letztes Mal“ wie bisher');
    // Verlauf: Volumen auch mit Text-/fehlenden Werten eine Zahl
    const r5 = await z.evaluate(() => { S.workouts.push({ id: 'v1', date: '2026-11-25', type: 'pull', sets: [{ ex: 'klimm', w: '80', r: '5' }, { ex: 'curl', r: 10 }] }); rHistory(); return document.querySelector('#hist').textContent });
    ok(/400 kg bewegt/.test(r5) && !/NaN/.test(r5), 'Verlauf: Volumen mit fehlendem Gewicht bleibt eine Zahl');
    await z.close();
  }

  console.log('Doppelte Plan-Übung im Training entfernen (A51)');
  {
    const st = { updated: 1000, settings: { restBig: 0, restIso: 0 }, plan: { push: [['seit', 2, '12–15'], ['bank', 2, '6–8'], ['seit', 2, '15–20']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 }, workouts: [] };
    const z = await newPage(st);
    await z.evaluate(() => { D = mkDraft('push'); saveDraft(); location.hash = '#training' }); await z.waitForTimeout(150);
    const ids = () => z.evaluate(() => D.ex.map(e => e.id).join());
    ok(await ids() === 'seit,bank,seit', 'Plan mit Seitheben zweimal: drei Blöcke im Training');
    // Finisher (letzter Block) entfernen → erster Seitheben-Block bleibt an seinem Platz
    await z.click('#train button[data-act="rmex"][data-i="2"]'); await z.waitForTimeout(80);
    ok(await ids() === 'seit,bank', 'Finisher entfernen: erster Seitheben-Block bleibt (vorher verschwand er mit)');
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'seit,bank' && D.skip.join() === 'seit|1' }), 'nach erneutem Zeichnen bleibt es so (gemerkt als „seit|1“)');
    // Erster Block ausgefüllt, dann Finisher entfernen → erster Block rutscht nicht ans Ende
    await z.evaluate(() => { D = mkDraft('push'); D.ex[0].sets[0] = { w: '10', r: '15' }; saveDraft(); rTraining() });
    await z.click('#train button[data-act="rmex"][data-i="2"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'seit,bank' && D.ex[0].sets[0].w === '10' }), 'ausgefüllter erster Block bleibt vorne mit seinen Werten');
    // Ersten Block entfernen (Gerät besetzt) → Finisher bleibt
    await z.evaluate(() => { D = mkDraft('push'); saveDraft(); rTraining() });
    await z.click('#train button[data-act="rmex"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'bank,seit' && D.skip.join() === 'seit' }), 'ersten Block entfernen: Finisher bleibt (gemerkt wie bisher als „seit“)');
    // danach auch den Finisher entfernen → beide weg
    await z.click('#train button[data-act="rmex"][data-i="1"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'bank' && D.skip.join() === 'seit,seit|1' }), 'beide Blöcke nacheinander entfernt: beide bleiben weg');
    // Zusätzlich angehängte Übung entfernen ändert die Plan-Blöcke nicht
    await z.evaluate(() => { D = mkDraft('push'); saveDraft(); rTraining() });
    await z.selectOption('#addEx', 'seit'); await z.waitForTimeout(80);
    await z.click('#train button[data-act="rmex"][data-i="3"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'seit,bank,seit' && !(D.skip || []).length }), 'angehängte Übung entfernen: Plan-Blöcke bleiben, nichts gemerkt');
    // Speichern: nur die verbliebenen Blöcke
    await z.evaluate(() => { D = mkDraft('push'); saveDraft(); rTraining() });
    await z.click('#train button[data-act="rmex"][data-i="2"]'); await z.waitForTimeout(80);
    await z.evaluate(() => { D.ex[0].sets[0] = { w: '10', r: '15' }; D.ex[1].sets[0] = { w: '80', r: '8' }; saveDraft(); rTraining() });
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(100);
    ok(await z.evaluate(() => { const w = S.workouts.at(-1); return w && w.sets.map(x => x.ex).join() === 'seit,bank' }), 'Training speichern: Sätze in richtiger Reihenfolge');
    await z.close();
  }

  console.log('Doppelte Plan-Übung: Plan-Zeile entfernen/verschieben (A52)');
  {
    const st = { updated: 1000, settings: { restBig: 60, restIso: 60 }, plan: { push: [['seit', 2, '12–15'], ['bank', 2, '6–8'], ['seit', 2, '15–20']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 }, workouts: [] };
    const z = await newPage(st);
    const fresh = () => z.evaluate(() => { S.plan.push = [['seit', 2, '12–15'], ['bank', 2, '6–8'], ['seit', 2, '15–20']]; D = mkDraft('push'); R = null; saveDraft(); rPlan(); rTraining() });
    const ids = () => z.evaluate(() => D.ex.map(e => e.id).join());
    await z.evaluate(() => { location.hash = '#plan' }); await z.waitForTimeout(100);
    // Finisher im Training entfernt, dann im Plan die erste Seitheben-Zeile entfernt → Finisher bleibt weg (vorher tauchte er wieder auf)
    await fresh(); await z.evaluate(() => { D.ex.splice(2, 1); D.skip = ['seit|1']; saveDraft() });
    await z.click('#planCols button[data-rm="push"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'bank' && D.skip.join() === 'seit' }), 'entfernter Finisher bleibt weg, wenn im Plan die erste Zeile gelöscht wird');
    // Erster Block im Training entfernt, Plan-Zeile des Finishers gelöscht → erste Zeile bleibt weg (wie vorher)
    await fresh(); await z.evaluate(() => { D.ex.splice(0, 1); D.skip = ['seit']; saveDraft() });
    await z.click('#planCols button[data-rm="push"][data-i="2"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'bank' && D.skip.join() === 'seit' }), 'entfernter erster Block bleibt weg, wenn der Finisher im Plan gelöscht wird');
    // Erster Block im Training entfernt, genau diese Plan-Zeile gelöscht → Merker fällt weg, Finisher bleibt
    await fresh(); await z.evaluate(() => { D.ex.splice(0, 1); D.skip = ['seit']; saveDraft() });
    await z.click('#planCols button[data-rm="push"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'bank,seit' && !D.skip.length }), 'Plan-Zeile des entfernten Blocks gelöscht: Finisher bleibt, Merker weg');
    // Beide Blöcke ausgefüllt, erste Plan-Zeile gelöscht → Finisher-Werte bleiben beim Finisher, Werte des ersten Blocks bleiben als Zusatz erhalten
    await fresh(); await z.evaluate(() => { D.ex[0].sets[0] = { w: '10', r: '15' }; D.ex[2].sets[0] = { w: '6', r: '20' }; saveDraft() });
    await z.click('#planCols button[data-rm="push"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id + ':' + e.sets[0].w).join() === 'bank:,seit:6,seit:10' }), 'erste Zeile gelöscht: Finisher behält seine Werte, eingetragene Werte des ersten Blocks bleiben erhalten');
    // Reihenfolge im Plan: Finisher nach oben → ausgefüllte Blöcke wandern mit ihrer Zeile, entfernter Block bleibt entfernt
    await fresh(); await z.evaluate(() => { D.ex[0].sets[0] = { w: '10', r: '15' }; saveDraft(); moved('push', [2, 0, 1]) });
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id + ':' + e.sets[0].w + ':' + e.sets.length).join() === 'seit::2,seit:10:2,bank::2' }), 'Finisher nach oben verschoben: Werte des ersten Blocks wandern mit seiner Zeile');
    await fresh(); await z.evaluate(() => { D.ex.splice(2, 1); D.skip = ['seit|1']; D.ex[0].sets[0] = { w: '10', r: '15' }; saveDraft(); moved('push', [2, 0, 1]) });
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id + ':' + e.sets[0].w).join() === 'seit:10,bank:' && D.skip.join() === 'seit' }), 'entfernter Finisher nach oben verschoben: bleibt entfernt, erster Block behält Werte');
    // Laufende Pause gehört zum Finisher → zeigt nach dem Löschen der ersten Zeile weiter auf den Finisher
    await fresh(); await z.evaluate(() => { D.ex[2].sets[0] = { w: '6', r: '20' }; saveDraft(); restAfter(2, 0) });
    await z.click('#planCols button[data-rm="push"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { const i = restIdx(String(R.src).split('|')); return D.ex[i] && D.ex[i].sets[0].w === '6' && /Seitheben, Satz 2/.test(R.label) }), 'laufende Pause bleibt beim Finisher');
    // Übung nur einmal im Plan: Löschen/Verschieben wie bisher
    await z.evaluate(() => { S.plan.push = [['bank', 2, '6–8'], ['ohp', 2, '8–10'], ['fly', 2, '12–15']]; D = mkDraft('push'); D.ex[1].sets[0] = { w: '30', r: '8' }; saveDraft(); rPlan(); moved('push', [2, 1, 0]) });
    ok(await ids() === 'fly,ohp,bank' && await z.evaluate(() => D.ex[1].sets[0].w === '30'), 'Übungen nur einmal im Plan: Verschieben wie bisher');
    await z.click('#planCols button[data-rm="push"][data-i="0"]'); await z.waitForTimeout(80);
    ok(await z.evaluate(() => { rTraining(); return D.ex.map(e => e.id).join() === 'ohp,bank' && S.plan.push.map(r => r[0]).join() === 'ohp,bank' }), 'Übungen nur einmal im Plan: Löschen wie bisher');
    // anderer Trainingstag im Entwurf: Plan-Änderung lässt den Entwurf in Ruhe
    await z.evaluate(() => { D = mkDraft('pull'); D.skip = ['klimm']; saveDraft(); moved('push', [1, 0]) });
    ok(await z.evaluate(() => S.plan.push.map(r => r[0]).join() === 'bank,ohp' && D.type === 'pull' && D.skip.join() === 'klimm'), 'Plan eines anderen Tages geändert: Entwurf unverändert');
    await z.close();
  }

  console.log('Zahlen und Datum schnell formatieren');
  {
    const r = await t.evaluate(() => {
      const vals = [0, 1, 2.5, 82.5, 1234.56, 10000, -3.25, 0.05, 0.04, NaN, '7,5', '80', null, undefined, 1e6];
      const nOk = vals.every(v => fmt(v) === (+v || 0).toLocaleString('de-DE', { maximumFractionDigits: 1 }));
      const days = Array.from({ length: 400 }, (_, i) => new Date(2026, 0, 1 + i));
      const dOk = days.every(d => dShort(d) === d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }));
      return { nOk, dOk, s: fmt(1234.56) + '|' + dShort(new Date(2026, 11, 22)) };
    });
    ok(r.nOk, 'Zahlen sehen genauso aus wie vorher (' + r.s + ')');
    ok(r.dOk, 'Datum sieht genauso aus wie vorher');
    const big = { updated: 1000, settings: {}, plan: clone2(await t.evaluate(() => DEF.plan)), custom: {}, mig: { klimm: 1 }, workouts: [] };
    for (let i = 0; i < 450; i++) { const ty = ['push', 'pull', 'legs'][i % 3], d = new Date(2026, 11, 20 - 2 * i); big.workouts.push({ id: 'p' + i, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, type: ty, sets: big.plan[ty].flatMap(([id, n]) => Array.from({ length: n }, () => ({ ex: id, w: 50 + i % 20, r: 8 }))), note: '' }) }
    const z = await newPage(big);
    const ms = await z.evaluate(() => { const t0 = performance.now(); for (let i = 0; i < 3; i++) renderAll(); return (performance.now() - t0) / 3 });
    ok(ms < 150, `450 Trainings: alles neu zeichnen in ${ms.toFixed(0)} ms (vorher ca. 300 ms)`);
    await z.close();
  }

  console.log('Kaputter Trainings-Entwurf beim Start (A46)');
  for (const [name, draft, check] of [
    ['Übung ohne Sätze, Satz null, Zahlwerte', { type: 'push', date: '2026-12-01', note: 5, ex: [{ id: 'bank', sets: [null, { w: 80, r: 8 }, { w: null }] }, { id: 'schraeg' }, null, { sets: [] }] },
      () => D.ex[0].id === 'bank' && D.ex[0].sets.length === 2 && D.ex[0].sets[0].w === '80' && D.ex[0].sets[0].r === '8' && D.ex[0].sets[1].w === '' && D.note === '' && D.date === '2026-12-01' && D.ex.every(e => typeof e.id === 'string' && Array.isArray(e.sets)) && D.ex.some(e => e.id === 'schraeg')],
    ['unbekannter Typ', { type: 'Brust', ex: [] }, () => ['push', 'pull', 'legs'].includes(D.type) && D.ex.length > 0],
    ['ex kein Array', { type: 'pull', ex: {} }, () => D.type === 'pull' || D.ex.length > 0],
    ['kein Objekt', [1, 2], () => !!D && Array.isArray(D.ex)]]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(d => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gymlog-draft', d); sessionStorage.setItem('seeded', '1') } }, JSON.stringify(draft));
    const z = await ctx.newPage(); const errs = []; z.on('pageerror', e => errs.push(e.message));
    await z.goto(url + '#training'); await z.waitForTimeout(250);
    const r = await z.evaluate(c => { try { return (0, eval)('(' + c + ')')() && !!document.querySelector('#train [data-act="save"]') } catch (e) { return String(e) } }, check.toString());
    ok(r === true && errs.length === 0, `${name}: Training-Seite funktioniert, Werte erhalten` + (errs.length ? ' – ' + errs.join(' | ') : r === true ? '' : ' – ' + r));
    await ctx.close();
  }

  console.log('Neuer Tag bei offener App (A47)');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.clock.install({ time: new Date(2026, 11, 13, 23, 58) }); // Sonntag kurz vor Mitternacht
    const st = { plan: clone2({ push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }), workouts: [{ id: 'w1', date: '2026-12-11', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] }], water: { '2026-12-13': 2500 }, wst: { '2026-12-13': 1 }, updated: 1 };
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gymlog-state', s); sessionStorage.setItem('seeded', '1') } }, JSON.stringify(st));
    const z = await ctx.newPage(); const errs = []; z.on('pageerror', e => errs.push(e.message));
    await z.goto(url + '#start'); await z.waitForTimeout(200);
    const before = await z.evaluate(() => [document.querySelector('#waterMini').textContent, document.querySelector('#weekCard').textContent, D.date]);
    ok(/2,5 \//.test(before[0]) && /1 von/.test(before[1]) && before[2] === '2026-12-13', 'vor Mitternacht: 2,5 l und 1 Training diese Woche');
    await z.clock.runFor(3 * 60000); await z.waitForTimeout(100);
    const after = await z.evaluate(() => [document.querySelector('#waterMini').textContent, document.querySelector('#weekCard').textContent, D.date]);
    ok(/(^|[^\d,])0 \//.test(after[0]) && /0 von/.test(after[1]), 'nach Mitternacht (App offen): Wasser auf 0, neue Woche ohne Training');
    ok(after[2] === '2026-12-14', 'unberührter Trainings-Entwurf bekommt das neue Datum');
    // Eintippen im Plan wird nicht unterbrochen; danach neu gezeichnet
    await z.evaluate(() => { location.hash = '#plan' }); await z.waitForTimeout(100);
    await z.evaluate(() => { S.water['2026-12-14'] = 1000; store() });
    await z.click('[data-new="push"]'); await z.fill('[data-nx="name"]', 'Butterfly');
    await z.clock.runFor(24 * 3600000); await z.waitForTimeout(100);
    ok(await z.evaluate(() => document.querySelector('[data-nx="name"]')?.value === 'Butterfly'), 'Tagwechsel während Eingabe im Plan: Eingabe bleibt stehen');
    await z.evaluate(() => document.activeElement.blur()); await z.clock.runFor(61000); await z.waitForTimeout(100);
    ok(await z.evaluate(() => shownDay === '2026-12-15'), 'nach der Eingabe wird nachgeholt');
    // im Training mit eingetragenen Sätzen: Werte und Datum bleiben
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(100);
    await z.fill('input[data-f="w"][data-i="0"][data-j="0"]', '82,5'); await z.fill('input[data-f="r"][data-i="0"][data-j="0"]', '7');
    await z.clock.runFor(24 * 3600000); await z.waitForTimeout(100);
    ok(await z.evaluate(() => D.ex[0].sets[0].w === '82,5' && D.date === '2026-12-15' && document.querySelector('input[data-f="r"][data-i="0"][data-j="0"]').value === '7'), 'Training mit Eingaben: Werte und Datum bleiben über Mitternacht');
    ok(errs.length === 0, 'keine JS-Fehler beim Tagwechsel' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }

  console.log('Entwurf von einem früheren Tag speichern (A55)');
  {
    const z = await newPage({ ...clone2(legacy), workouts: [] });
    await z.evaluate(() => { S.plan = clone(DEF.plan) });
    const today = await z.evaluate(() => iso(new Date())), y = await z.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 2); return iso(d) });
    await z.evaluate(y => { location.hash = '#training'; D = mkDraft('push'); D.date = y; D.ex[0].sets[0] = { w: '80', r: '8' }; saveDraft(); rTraining() }, y); await z.waitForTimeout(150);
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(100);
    const m = await z.evaluate(() => [...document.querySelectorAll('#train .msg')].map(x => x.textContent).join('|'));
    ok(/nicht heute/.test(m) && await z.evaluate(() => S.workouts.length === 0 && !!document.querySelector('#train [data-act="csave"]')), 'altes, nicht gewähltes Datum: Rückfrage, nichts gespeichert');
    await z.click('#train [data-act="nsave"]'); await z.waitForTimeout(60);
    await z.fill('#tDate', today); await z.dispatchEvent('#tDate', 'change'); await z.waitForTimeout(60);
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(150);
    ok(await z.evaluate(t => S.workouts.length === 1 && S.workouts[0].date === t, today), 'Datum auf heute geändert: speichert ohne Rückfrage mit heute');
    await z.evaluate(y => { location.hash = '#training'; D = mkDraft('pull'); D.date = y; D.ex[0].sets[0] = { w: '0', r: '8' }; D.ex[1].sets[0] = { w: '60', r: '' }; saveDraft(); rTraining() }, y); await z.waitForTimeout(150);
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(100);
    const m2 = await z.evaluate(() => [...document.querySelectorAll('#train .msg')].map(x => x.textContent).join('|'));
    ok(/keine Wdh\./.test(m2) && /nicht heute/.test(m2), 'Gewicht ohne Wdh. und altes Datum: eine gemeinsame Rückfrage');
    await z.click('#train [data-act="csave"]'); await z.waitForTimeout(150);
    ok(await z.evaluate(y => S.workouts.length === 2 && S.workouts.some(w => w.type === 'pull' && w.date === y), y), '„Trotzdem speichern“ behält das alte Datum');
    await z.evaluate(y => { location.hash = '#training'; D = mkDraft('legs'); D.date = y; D.dateSet = 1; D.ex[0].sets[0] = { w: '100', r: '6' }; saveDraft(); rTraining() }, y); await z.waitForTimeout(150);
    await z.click('#train button[data-act="save"]'); await z.waitForTimeout(150);
    ok(await z.evaluate(() => S.workouts.length === 3), 'bewusst gewähltes Datum (nachtragen): keine Rückfrage');
    await z.close();
  }

  console.log('Verlauf: doppelte Übung als eigene Zeile (A56)');
  {
    const z = await newPage({ ...clone2(legacy), workouts: [{ id: 'mh1', date: '2026-12-01', type: 'push', sets: [{ ex: 'seit', w: 10, r: 15 }, { ex: 'seit', w: 10, r: 14 }, { ex: 'bank', w: 80, r: 8 }, { ex: 'seit', w: 6, r: 20 }] }] });
    const rows = await z.evaluate(() => [...document.querySelectorAll('#hist table tr')].map(r => r.textContent));
    ok(rows.length === 3 && /Seitheben10×15 · 10×14$/.test(rows[0]) && /^Bankdrücken/.test(rows[1]) && /Seitheben6×20$/.test(rows[2]), 'Finisher steht als eigene Zeile an seiner Stelle');
    ok(await z.evaluate(() => /4 Sätze/.test(document.querySelector('#hist summary').textContent) && /1\.050/.test(document.querySelector('#hist summary').textContent)), 'Satzanzahl und Volumen unverändert');
    await z.close();
  }

  console.log('Synchronisierung: hängende Verbindung');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gymlog-state', JSON.stringify({ updated: 1000, settings: {}, plan: { push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 }, workouts: [] })); sessionStorage.setItem('seeded', '1') }
      window.__remote = null; window.__hang = false; window.__sig = null;
      const q = (t) => { const b = { select() { return b }, eq() { return b }, order() { return b }, limit() { return b }, delete() { return b },
        abortSignal(sg) { window.__sig = sg; return b },
        maybeSingle() { if (window.__hang && t === 'gymlog_state') { const h = { abortSignal(sg) { window.__sig = sg; return h }, then() { /* hängt für immer */ } }; return h } return Promise.resolve({ data: window.__remote ? { data: JSON.parse(JSON.stringify(window.__remote)) } : null, error: null }) },
        upsert(row) { if (t === 'gymlog_state') window.__remote = JSON.parse(JSON.stringify(row.data)); return Promise.resolve({ error: null }) },
        then(res) { return Promise.resolve({ data: [], error: null }).then(res) } }; return b };
      window.supabase = { createClient: () => ({ from: q, functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
        auth: { onAuthStateChange(cb) { setTimeout(() => cb('SIGNED_IN', { user: { id: 'u1', email: 'test@example.com' } }), 0); return { data: { subscription: { unsubscribe() {} } } } }, signOut: () => Promise.resolve({}) } }) };
    });
    const hp = await ctx.newPage(); hp.on('pageerror', e => errors.push(e.message));
    await hp.goto(url); await hp.waitForTimeout(400);
    ok(await hp.evaluate(() => !!window.__remote && localStorage.getItem('gymlog-dirty') === null), 'Ausgangslage: synchronisiert');
    const h1 = await hp.evaluate(async () => { SYNC_TO = 250; clearTimeout(syncRetry); window.__hang = true;
      S.workouts.push({ id: 'hang1', date: '2026-12-01', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] }); save(); clearTimeout(syncT);
      const p = sync(); const during = syncing; await p; return { during, after: syncing, err: syncErr && syncErr.m, dirty: localStorage.getItem('gymlog-dirty'), aborted: !!(window.__sig && window.__sig.aborted), retry: !!syncRetry } });
    ok(h1.during && !h1.after, 'hängende Verbindung blockiert die Synchronisierung nicht dauerhaft');
    ok(h1.err === 'Keine Verbindung zum Server' && h1.dirty === '1' && h1.retry, 'Zeitüberschreitung: als Verbindungsfehler gemeldet, Änderung bleibt offen, neuer Versuch geplant');
    ok(h1.aborted, 'hängende Anfrage wird abgebrochen');
    const h2 = await hp.evaluate(async () => { window.__hang = false; clearTimeout(syncRetry); await sync(); return { dirty: localStorage.getItem('gymlog-dirty'), up: window.__remote.workouts.some(w => w.id === 'hang1'), err: syncErr } });
    ok(h2.dirty === null && h2.up && h2.err === null, 'danach klappt die Synchronisierung wieder, Training ist auf dem Server');
    await ctx.close();
  }

  console.log('Service Worker: Fehlerseite und schlechter Empfang');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'allow' });
    const wp = await ctx.newPage(); wp.on('pageerror', e => errors.push(e.message));
    await wp.goto(url); await wp.evaluate(() => navigator.serviceWorker.ready); await wp.waitForTimeout(300);
    await wp.reload(); await wp.waitForTimeout(300);
    ok(await wp.evaluate(() => !!navigator.serviceWorker.controller), 'Service Worker steuert die App');
    navMode = '500'; await wp.reload(); await wp.waitForTimeout(300);
    ok(await wp.evaluate(() => !!document.querySelector('#v-start')), 'Server liefert Fehlerseite: App startet trotzdem (aus dem Cache)');
    ok(await wp.evaluate(async () => { const r = await caches.match('./index.html'); return !!r && (await r.text()).includes('id="v-start"') }), 'Fehlerseite überschreibt die gespeicherte App nicht');
    navMode = 'slow'; const t0 = Date.now(); await wp.reload(); const dt = Date.now() - t0; await wp.waitForTimeout(200);
    ok(dt < 5500 && await wp.evaluate(() => !!document.querySelector('#v-start')), `schlechter Empfang: App startet nach ${(dt / 1000).toFixed(1)} s aus dem Cache statt zu warten`);
    await wp.waitForTimeout(6500);
    ok(await wp.evaluate(async () => { const r = await caches.match('./index.html'); return !!r && (await r.text()).includes('langsam') }), 'späte Antwort wird trotzdem für den nächsten Start gespeichert');
    navMode = 'ok'; await wp.reload(); await wp.waitForTimeout(300);
    ok(await wp.evaluate(() => !!document.querySelector('#v-start')), 'wieder normal: App lädt aus dem Netz');
    await ctx.close();
  }

  console.log('Gewichte mit 2 Nachkommastellen (A57)');
  {
    const st = { updated: 1000, settings: { restBig: 0, restIso: 0, weight: 75.35 }, plan: { push: [['pushd', 2, '10–12'], ['bank', 2, '6–8'], ['dips', 2, '8–12']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }, custom: {}, mig: { klimm: 1 },
      workouts: [{ id: 'k1', date: '2026-11-20', type: 'push', sets: [{ ex: 'pushd', w: 22.25, r: 10 }, { ex: 'pushd', w: 22.25, r: 9 }, { ex: 'bank', w: 82.5, r: 8 }, { ex: 'bank', w: 82.5, r: 8 }, { ex: 'dips', w: 75.35 - 11.25, x: -11.25, bw: 1, r: 12 }, { ex: 'dips', w: 75.35 - 11.25, x: -11.25, bw: 1, r: 12 }] },
        { id: 'k2', date: '2026-11-24', type: 'push', sets: [{ ex: 'pushd', w: 26.25, r: 12 }, { ex: 'pushd', w: 26.25, r: 12 }, { ex: 'bank', w: 82.5, r: 8 }, { ex: 'bank', w: 82.5, r: 8 }, { ex: 'dips', w: 75.35 - 11.25, x: -11.25, bw: 1, r: 12 }, { ex: 'dips', w: 75.35 - 11.25, x: -11.25, bw: 1, r: 12 }] }] };
    const z = await newPage(st);
    await z.evaluate(() => { D = mkDraft('push'); saveDraft(); location.hash = '#training' }); await z.waitForTimeout(150);
    const r = await z.evaluate(() => ({ L: [...document.querySelectorAll('#train .ex .last')].map(x => x.textContent),
      p0: [...document.querySelectorAll('#train input[data-i="0"][data-f="w"]')].map(x => x.placeholder), p2: [...document.querySelectorAll('#train input[data-i="2"][data-f="w"]')].map(x => x.placeholder) }));
    ok(/: 26,25×12 · 26,25×12 → heute 27,25 kg probieren$/.test(r.L[0]), 'Kabel 26,25 kg: „Letztes Mal“ und Steigerung exakt (' + r.L[0] + ')');
    ok(r.p0.length === 2 && r.p0.every(x => x === '26,25'), 'graues Vorschlagsgewicht 26,25 statt 26,3');
    ok(/: 82,5×8 · 82,5×8/.test(r.L[1]), 'ganze und ,5-Gewichte unverändert');
    ok(/KG−11,25×12/.test(r.L[2]) && r.p2.every(x => x === '-11,25') && /Körpergewicht \(75,35 kg\)/.test(r.L[3]), 'Körpergewicht/Unterstützung exakt (' + r.L[2] + ' | ' + r.p2.join('/') + ')');
    await z.evaluate(() => { location.hash = '#verlauf' }); await z.waitForTimeout(120);
    ok(await z.evaluate(() => /26,25×12/.test(document.querySelector('#hist').textContent) && !/26,3/.test(document.querySelector('#hist').textContent)), 'Verlauf zeigt 26,25');
    await z.evaluate(() => { PG = { ex: 'pushd', m: 'w', rg: 'all' }; location.hash = '#uebersicht' }); await z.waitForTimeout(150);
    const pg = await z.evaluate(() => ({ st: document.querySelector('#prog .stats').textContent, tip: document.querySelector('#pgTip').textContent }));
    ok(/26,25 kg/.test(pg.st) && /\+4 kg/.test(pg.st) && /→ 26,25 kg$/.test(pg.tip), 'Fortschritt (schwerster Satz) exakt (' + pg.st + ')');
    ok(await z.evaluate(() => fkg(0.1 + 0.2) === '0,3' && fkg(55.400000000000006) === '55,4' && fkg(80) === '80' && fkg('') === '0'), 'keine Rechen-Artefakte, leere Werte = 0');
    await z.close();
  }

  console.log('Wasserziel folgt Gewicht und Trainingstagen (A58), Training verlassen schließt Eingabe ab (A59)');
  {
    const z = await newPage({ updated: 1, settings: { weight: 80, days: [] }, plan: clone2({ push: [['bank', 3, '6–8'], ['seit', 3, '12–15']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }), custom: {}, mig: { klimm: 1 }, workouts: [] });
    const g = () => z.evaluate(() => ({ water: document.querySelector('#water b').textContent, mini: document.querySelector('#waterMini b').textContent, goal: lit(waterGoal(iso(new Date()))) }));
    await z.evaluate(() => { location.hash = '#essen' }); await z.waitForTimeout(120);
    const g0 = await g();
    ok(g0.water.endsWith(' / 2,8 l'), 'Ausgangslage 80 kg → 2,8 l (' + g0.water + ')');
    await z.fill('#f-weight', '90'); await z.press('#f-weight', 'Tab'); await z.waitForTimeout(100);
    const g1 = await g();
    ok(g1.water.endsWith(' / ' + g1.goal + ' l') && g1.goal === '3,3' && g1.mini === g1.water, 'Gewicht geändert → Wasser-Karte und Startseite sofort neu (' + g1.water + ' / ' + g1.mini + ')');
    // Heute als Trainingstag auf der Plan-Seite → +0,5 l, beim Öffnen von Ernährung/Start sichtbar
    await z.evaluate(() => { location.hash = '#plan' }); await z.waitForTimeout(100);
    await z.evaluate(() => document.querySelector(`[data-day="${new Date().getDay()}"]`).click()); await z.waitForTimeout(100);
    await z.evaluate(() => { location.hash = '#essen' }); await z.waitForTimeout(100);
    const g2 = await g();
    ok(g2.goal === '3,8' && g2.water.endsWith(' / 3,8 l'), 'Trainingstag geändert → Wasserziel beim Öffnen aktuell (' + g2.water + ')');
    await z.evaluate(() => { location.hash = '#start' }); await z.waitForTimeout(100);
    ok((await g()).mini.endsWith(' / 3,8 l'), 'Startseite zeigt aktuelles Wasserziel');
    // Körpergewicht-Hinweis im Training folgt dem neuen Gewicht
    await z.evaluate(() => { D = mkDraft('pull'); saveDraft(); location.hash = '#training' }); await z.waitForTimeout(120);
    ok(await z.evaluate(() => /Körpergewicht \(90 kg\)/.test(document.querySelector('#train').textContent)), 'Training zeigt neues Körpergewicht');
    // A59: Feld im Training hat noch den Fokus, Seite wird verlassen (Menü-Tipp ohne Fokuswechsel) → Eingabe abgeschlossen, Training wird später neu gezeichnet
    await z.evaluate(() => { location.hash = '#start' }); await z.waitForTimeout(80);
    await z.evaluate(() => { D = mkDraft('push'); saveDraft(); location.hash = '#training' }); await z.waitForTimeout(120);
    await z.fill('#train input[data-i="1"][data-j="0"][data-f="w"]', '10');
    await z.evaluate(() => { location.hash = '#plan' }); await z.waitForTimeout(50);
    ok(await z.evaluate(() => !document.querySelector('#train').contains(document.activeElement)), 'Training verlassen: Feld verliert den Fokus');
    // Plan-Zeile „Bankdrücken“ entfernen → Entwurf ändert sich; zurück im Training stimmen Anzeige und Entwurf überein
    await z.evaluate(() => document.querySelector('[data-rm="push"][data-i="0"]').click()); await z.waitForTimeout(80);
    await z.evaluate(() => { location.hash = '#training' }); await z.waitForTimeout(120);
    const tr = await z.evaluate(() => ({ dom: [...document.querySelectorAll('#train .exh b')].map(b => b.textContent), d: D.ex.map(e => exName(e.id)), v: document.querySelector('#train input[data-i="0"][data-j="0"][data-f="w"]').value }));
    ok(tr.dom.join() === tr.d.join() && tr.d[0] === 'Seitheben' && tr.v === '10', 'nach Plan-Änderung: Anzeige = Entwurf, Wert bleibt bei Seitheben (' + tr.dom.join() + ')');
    // veraltetes Feld (passt nicht mehr zum Entwurf) → kein Absturz, Seite wird neu gezeichnet
    const e0 = errors.length;
    await z.evaluate(() => { const i = document.querySelector('#train input[data-i="0"][data-j="0"][data-f="r"]'); D.ex = D.ex.slice(1); i.value = '8'; i.dispatchEvent(new Event('input', { bubbles: true })) }); await z.waitForTimeout(80);
    ok(errors.length === e0 && await z.evaluate(() => document.querySelectorAll('#train .ex').length === D.ex.length), 'veraltetes Eingabefeld: kein Fehler, Anzeige neu');
    await z.close();
  }

  console.log('Laufen: Pace und letzter Lauf (2026-12-26)');
  {
    const z = await newPage();
    const now = Date.now(), ago = d => new Date(now - d * 864e5).toISOString();
    const lr = await z.evaluate(([a1, a2, a3]) => {
      // 5 km in 29:58,5 → 5:59,7 /km (früher „5:60“); Laufband ohne Distanz (neuester); 10 km in 50 min
      GA = [{ id: 'g3', start_time: a3, data: { type: 'treadmill_running', duration: 1800 } },
        { id: 'g1', start_time: a1, data: { type: 'running', distance: 5000, duration: 1798.5, has_gps: false } },
        { id: 'g2', start_time: a2, data: { type: 'running', distance: 10000, duration: 3000, has_gps: false } }];
      rLaufen(); rStart();
      const st = document.querySelector('#runMini').textContent, ru = document.querySelector('#runs').textContent;
      return { p1: pace(GA[1]), p2: pace(GA[2]), p0: pace(GA[0]), avg: document.querySelector('#runs .stats div:nth-child(4) b').textContent, st, ru };
    }, [ago(2), ago(3), ago(1)]);
    ok(lr.p1 === '6:00 /km' && lr.p2 === '5:00 /km' && lr.p0 === '–', 'Pace rundet auf ganze Sekunden (' + lr.p1 + ')');
    ok(!/:60\b/.test(lr.st + lr.ru), 'nirgends „:60“ in Laufen/Startseite');
    // Ø-Pace nur aus Läufen mit Distanz: (1798,5 + 3000) s / 15 km = 5:19,9 → 5:20 (mit dem Laufband ohne km wären es 7:20)
    ok(lr.avg === '5:20', 'Ø-Pace ohne Läufe ohne Distanz (' + lr.avg + ')');
    ok(/30:00 min/.test(lr.st) && !/0 km/.test(lr.st) && !/–/.test(lr.st), 'Letzter Lauf ohne Distanz: Dauer statt „0 km“ (' + lr.st.replace(/\s+/g, ' ').trim() + ')');
    const lr2 = await z.evaluate(() => { GA = GA.slice(1); rStart(); return document.querySelector('#runMini').textContent.replace(/\s+/g, ' ') });
    ok(/5 km/.test(lr2) && /6:00 \/km/.test(lr2), 'Letzter Lauf mit Distanz wie bisher (' + lr2.trim() + ')');
    await z.close();
  }

  console.log('Laufen: Route nach Ladefehler erneut laden (A62, 2026-12-27)');
  {
    const z = await newPage();
    const r = await z.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      LP = Promise.reject(new Error('kein CDN im Test')); LP.catch(() => {});
      let calls = 0, mode = 'fail';
      fetchTrack = async id => { calls++; if (mode === 'fail') throw new Error('offline'); if (mode === 'none') return null; return [[47.0, 8.0], [47.01, 8.01], [47.02, 8.0]] };
      GA = [{ id: 'r1', start_time: new Date().toISOString(), data: { type: 'running', distance: 5000, duration: 1500 } },
        { id: 'r2', start_time: new Date(Date.now() - 864e5).toISOString(), data: { type: 'running', distance: 3000, duration: 900 } }];
      rLaufen();
      const d = () => document.querySelector('details.run[data-id="r1"]');
      const toggle = async () => { d().open = false; await wait(30); d().open = true; await wait(80) };
      d().open = true; await wait(80);
      const t1 = d().textContent, retry1 = !!d().querySelector('p[data-retry]'), map1 = !!d().querySelector('.map');
      mode = 'ok'; await toggle();
      const svg = !!d().querySelector('.map svg polyline'), retry2 = !!d().querySelector('p[data-retry]'), c2 = calls;
      await toggle(); const c3 = calls, svg3 = !!d().querySelector('.map svg polyline');
      // Lauf ohne Route (Server antwortet ohne Track): wie bisher endgültiger Hinweis
      mode = 'none'; const e = document.querySelector('details.run[data-id="r2"]'); e.open = true; await wait(80);
      const none = e.textContent, noneRetry = !!e.querySelector('p[data-retry]');
      return { t1, retry1, map1, svg, retry2, c2, c3, svg3, none, noneRetry };
    });
    ok(r.retry1 && !r.map1 && /nicht geladen werden/.test(r.t1) && !/Keine Route vorhanden/.test(r.t1), 'Ladefehler: Hinweis „erneut versuchen“ statt „Keine Route vorhanden“');
    ok(r.svg && !r.retry2 && r.c2 === 2, 'Erneut aufklappen lädt die Route und zeigt sie');
    ok(r.c3 === 2 && r.svg3, 'Geladene Route wird nicht erneut geholt');
    ok(/Keine Route vorhanden/.test(r.none) && !r.noneRetry, 'Lauf ohne Route: Hinweis wie bisher');
    await z.close();
  }

  console.log('Laufen: Liste ohne Empfang laden (A63, 2026-12-28)');
  {
    const z = await newPage();
    const r = await z.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const msg = () => { const m = document.querySelector('#runs .msg'); return m ? m.textContent : '' };
      const run = (id, d) => ({ id, start_time: new Date(Date.now() - d * 864e5).toISOString(), data: { type: 'running', distance: 5000, duration: 1500 } });
      user = { id: 'u-test' };
      let mode = 'net', calls = 0;
      gaFetch = async () => { calls++; if (mode === 'net') throw new Error('TypeError: Failed to fetch'); if (mode === 'net2') return { data: null, error: { message: 'TypeError: Failed to fetch' } };
        if (mode === 'perm') return { data: null, error: { message: 'permission denied for table garmin_activities' } }; return { data: [run('neu', 0), run('r1', 1)], error: null } };
      // 1) gespeicherte Läufe + Netzfehler: still, Liste bleibt
      GA = [run('r1', 1)]; gaMsg = ''; rLaufen(); await loadGarmin();
      const a = { msg: msg(), n: GA.length, retry: gaRetry, list: document.querySelectorAll('#runs details.run').length };
      // 2) wieder Empfang: online-Ereignis lädt nach
      mode = 'ok'; dispatchEvent(new Event('online')); await wait(50);
      const b = { n: GA.length, retry: gaRetry, calls };
      // 3) online ohne offenen Nachlade-Wunsch: kein weiterer Abruf
      dispatchEvent(new Event('online')); await wait(50); const c3 = calls;
      // 4) keine gespeicherten Läufe + Netzfehler (Fehler-Objekt statt Ausnahme): Hinweis, danach automatisch weg
      GA = []; mode = 'net2'; await loadGarmin(); const m4 = msg();
      mode = 'ok'; document.dispatchEvent(new Event('visibilitychange')); await wait(50); const m5 = msg(), n5 = GA.length;
      // 5) echter Serverfehler wird weiter angezeigt (auch mit Liste)
      mode = 'perm'; await loadGarmin(); const m6 = msg(), r6 = gaRetry;
      // 6) Meldung der Garmin-Synchronisierung wird von erfolgreichem Laden nicht gelöscht
      mode = 'ok'; await loadGarmin(); const m7 = msg(); gaMsg = 'Hole Aktivitäten von Garmin …'; await loadGarmin(); const m8 = gaMsg;
      // 7) langsamer älterer Abruf überschreibt neueren nicht
      gaFetch = async () => { await wait(120); return { data: [run('alt', 5)], error: null } }; const p1 = loadGarmin();
      gaFetch = async () => ({ data: [run('x', 0), run('y', 1), run('z', 2)], error: null }); await loadGarmin(); await p1; const n9 = GA.length;
      gaMsg = ''; user = null; gaFetch = null; rLaufen();
      return { a, b, c3, m4, m5, n5, m6, r6, m7, m8, n9 };
    });
    ok(r.a.msg === '' && r.a.n === 1 && r.a.list === 1 && r.a.retry, 'Netzfehler mit gespeicherten Läufen: keine Fehlermeldung, Liste bleibt');
    ok(r.b.n === 2 && !r.b.retry && r.b.calls === 2, 'Wieder online: Läufe werden still nachgeladen');
    ok(r.c3 === 2, 'Online ohne vorherigen Fehler: kein zusätzlicher Abruf');
    ok(/automatisch nachgeladen/.test(r.m4) && !/Failed to fetch/.test(r.m4), 'Ohne gespeicherte Läufe: verständlicher Hinweis statt „Failed to fetch“ (' + r.m4 + ')');
    ok(r.m5 === '' && r.n5 === 2, 'Zurück in die App: nachgeladen, Hinweis verschwindet');
    ok(/Laden fehlgeschlagen: permission denied/.test(r.m6) && !r.r6, 'Serverfehler wird weiter angezeigt');
    ok(r.m7 === '' && r.m8 === 'Hole Aktivitäten von Garmin …', 'Erfolg löscht nur die eigene Lade-Meldung');
    ok(r.n9 === 3, 'Älterer langsamer Abruf überschreibt neueren nicht');
    await z.close();
  }

  console.log('Laufen: Garmin-Synchronisierung ohne Empfang nachholen (A64, 2026-12-29)');
  {
    const z = await newPage();
    const r = await z.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const msg = () => { const m = document.querySelector('#runs .msg'); return m ? m.textContent : '' };
      const run = (id, d) => ({ id, start_time: new Date(Date.now() - d * 864e5).toISOString(), data: { type: 'running', distance: 5000, duration: 1500 } });
      user = { id: 'u-test' }; GA = [run('r1', 1)]; gaMsg = ''; gaLast = 0;
      let online = false, inv = 0, fail = null;
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
      gaInvoke = async () => { inv++; if (fail) return { data: null, error: fail }; return { data: { saved: 1, more: 0 }, error: null } };
      gaFetch = async () => ({ data: [run('neu', 0), run('r1', 1)], error: null });
      // 1) offline: Meldung, gemerkt, kein Aufruf
      await syncGarmin(); const a = { m: msg(), p: gaPending, inv };
      // 2) Zurückkehren in die App, noch offline: weiter gemerkt, kein Aufruf
      document.dispatchEvent(new Event('visibilitychange')); await wait(50); const b = { p: gaPending, inv, m: msg() };
      // 3) wieder online: wird nachgeholt, Meldung weg, Läufe geladen
      online = true; dispatchEvent(new Event('online')); await wait(80);
      const c = { p: gaPending, inv, m: msg(), n: GA.length, last: gaLast > 0 };
      // 4) online ohne offenen Wunsch: kein weiterer Aufruf
      dispatchEvent(new Event('online')); await wait(50); const d = inv;
      // 5) Verbindung bricht beim Aufruf ab (Edge Function nicht erreichbar): gemerkt statt Fehlermeldung
      fail = { name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function', context: {} };
      await syncGarmin(); const e = { m: msg(), p: gaPending };
      fail = null; document.dispatchEvent(new Event('visibilitychange')); await wait(80); const f = { m: msg(), p: gaPending, inv };
      // 6) echter Serverfehler wird weiter angezeigt und nicht automatisch wiederholt
      fail = { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ error: 'Garmin-Login fehlgeschlagen' }) } };
      await syncGarmin(); const g = { m: msg(), p: gaPending };
      fail = null; gaMsg = ''; gaInvoke = null; gaFetch = null; user = null; delete navigator.onLine; rLaufen();
      return { a, b, c, d, e, f, g };
    });
    ok(/automatisch nachgeholt/.test(r.a.m) && r.a.p && r.a.inv === 0, 'Offline: Synchronisierung wird gemerkt, verständlicher Hinweis');
    ok(r.b.p && r.b.inv === 0 && /automatisch nachgeholt/.test(r.b.m), 'Zurück in die App, noch offline: bleibt gemerkt, kein Aufruf');
    ok(!r.c.p && r.c.inv === 1 && r.c.m === '' && r.c.n === 2 && r.c.last, 'Wieder online: Synchronisierung läuft von selbst, Hinweis verschwindet');
    ok(r.d === 1, 'Online ohne offene Synchronisierung: kein zusätzlicher Aufruf');
    ok(/automatisch nachgeholt/.test(r.e.m) && r.e.p, 'Verbindungsabbruch zur Edge Function: gemerkt statt „fehlgeschlagen“');
    ok(r.f.m === '' && !r.f.p && r.f.inv === 3, 'Nach Verbindungsabbruch: beim Zurückkehren nachgeholt');
    ok(/fehlgeschlagen: Garmin-Login fehlgeschlagen/.test(r.g.m) && !r.g.p, 'Serverfehler wird angezeigt und nicht endlos wiederholt');
    await z.close();
  }

  console.log('Laufen: hängende Garmin-Synchronisierung mit Zeitlimit (A65, 2026-12-30)');
  {
    const z = await newPage();
    const r = await z.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const msg = () => { const m = document.querySelector('#runs .msg'); return m ? m.textContent : '' };
      const btn = () => { const b = document.querySelector('#gaSync'); return b ? { dis: b.disabled, t: b.textContent } : null };
      const run = (id, d) => ({ id, start_time: new Date(Date.now() - d * 864e5).toISOString(), data: { type: 'running', distance: 5000, duration: 1500 } });
      user = { id: 'u-test' }; GA = [run('r1', 1)]; gaMsg = ''; gaLast = 0; gaPending = false;
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
      let inv = 0, mode = 'hang';
      gaTO = 150;
      gaInvoke = () => { inv++; if (mode === 'hang') return new Promise(() => {}); if (mode === 'hang2' && inv === 3) return new Promise(() => {}); return Promise.resolve({ data: { saved: 1, more: inv === 2 && mode === 'hang2' ? 2 : 0 }, error: null }) };
      gaFetch = async () => ({ data: [run('neu', 0), run('r1', 1)], error: null });
      // 1) Aufruf hängt: nach Zeitlimit nicht mehr gesperrt, gemerkt, verständlicher Hinweis
      const p1 = syncGarmin(); await wait(30); const a = { busy: gaBusy, b: btn() };
      await p1; const b = { busy: gaBusy, p: gaPending, m: msg(), b: btn(), inv };
      // 2) zurück in die App, Antwort kommt jetzt: nachgeholt, Hinweis weg
      mode = 'ok'; document.dispatchEvent(new Event('visibilitychange')); await wait(80);
      const c = { p: gaPending, m: msg(), inv, n: GA.length, last: gaLast > 0 };
      // 3) Hänger mitten im Routen-Laden (2. Portion): ebenfalls Zeitlimit
      mode = 'hang2'; inv = 1; await syncGarmin(); const d = { p: gaPending, m: msg(), busy: gaBusy, inv };
      // 4) schnelle Antwort: kein Zeitlimit-Fehler, Timer räumt auf
      mode = 'ok'; gaPending = false; gaMsg = ''; await syncGarmin(); await wait(200); const e = { m: msg(), p: gaPending };
      gaTO = 90000; gaMsg = ''; gaInvoke = null; gaFetch = null; user = null; gaPending = false; delete navigator.onLine; rLaufen();
      return { a, b, c, d, e };
    });
    ok(r.a.busy && r.a.b && r.a.b.dis, 'Während des Aufrufs: Knopf gesperrt (wie bisher)');
    ok(!r.b.busy && r.b.p && r.b.b && !r.b.b.dis && /Keine Antwort.*automatisch nachgeholt/.test(r.b.m), 'Hängender Aufruf: nach Zeitlimit Knopf frei, gemerkt, Hinweis');
    ok(!r.c.p && r.c.m === '' && r.c.inv === 2 && r.c.n === 2 && r.c.last, 'Nach Hänger: beim Zurückkehren nachgeholt, Läufe geladen');
    ok(r.d.p && !r.d.busy && /automatisch nachgeholt/.test(r.d.m) && r.d.inv === 3, 'Hänger beim Routen-Laden: ebenfalls Zeitlimit und gemerkt');
    ok(r.e.m === '' && !r.e.p, 'Schnelle Antwort: kein falscher Zeitlimit-Hinweis');
    await z.close();
  }

  console.log('Anmelden mit Zeitlimit, Abmelden ohne Empfang (A67, 2027-01-01)');
  {
    // echte Supabase-Bibliothek, Server-Aufrufe abgefangen: hängend, offline oder normal
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript({ content: fs.readFileSync(path.join(ROOT, 'vendor', 'supabase.js'), 'utf8') + ';window.supabase=supabase;' });
    const sbMode = { token: 'ok', logout: 'ok' }, calls = [];
    const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    await ctx.route('https://vnshuumevvdcyukwswgd.supabase.co/**', route => {
      const u = new URL(route.request().url()), p = u.pathname; calls.push(route.request().method() + ' ' + p + u.search);
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (p === '/auth/v1/token') {
        if (sbMode.token === 'hang') return; // Antwort kommt nie
        const exp = Math.floor(Date.now() / 1000) + 3600, jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
        return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user: { id: 'u1', email: 'a@b.de', aud: 'authenticated', role: 'authenticated' } }) });
      }
      if (p === '/auth/v1/logout') { if (sbMode.logout === 'hang') return; if (sbMode.logout === 'fail') return route.abort('internetdisconnected'); return route.fulfill({ status: 204, headers: cors }) }
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
    });
    const a = await ctx.newPage(); a.on('pageerror', e => errors.push(e.message));
    await a.goto(url); await a.waitForTimeout(400);
    const st = () => a.evaluate(() => ({ auth: !$('#auth').hidden, dis: $('#aBtn').disabled, msg: $('#aMsg').textContent, user: user && user.id, sess: Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)) }));
    const login = async () => { await a.evaluate(() => showAuth('login')); await a.fill('#aEmail', 'a@b.de'); await a.fill('#aPw', 'geheim123'); await a.click('#aBtn') };
    const logout = () => a.evaluate(() => { location.hash = '#konto'; document.querySelector('#logout').click() });
    await a.evaluate(() => { AUTH_TO = 600 });
    sbMode.token = 'hang'; await login(); await a.waitForTimeout(150); const s1 = await st();
    await a.waitForTimeout(700); const s2 = await st();
    ok(s1.dis && !s2.dis && /Keine Antwort vom Server/.test(s2.msg) && !s2.user, 'Anmelden hängt: nach Zeitlimit Knopf frei, verständlicher Hinweis');
    sbMode.token = 'ok'; await login(); await a.waitForTimeout(800); const s3 = await st();
    ok(!s3.auth && s3.user === 'u1' && s3.sess, 'Erneuter Versuch mit Empfang: angemeldet');
    sbMode.logout = 'hang'; await a.evaluate(() => { S.workouts.push({ id: 'lo1', date: '2026-12-30', type: 'push', sets: [{ ex: 'bank', w: 80, r: 8 }] }); save() }); await a.waitForTimeout(500);
    await logout(); await a.waitForTimeout(1500); const s4 = await st();
    ok(s4.auth && !s4.user && !s4.sess && await a.evaluate(() => S.workouts.length === 0), 'Abmelden bei hängendem Server: trotzdem abgemeldet, Anmeldung auf dem Gerät gelöscht');
    ok(calls.includes('POST /auth/v1/logout?scope=local'), 'Abmelden nur für dieses Gerät (andere Geräte bleiben angemeldet)');
    sbMode.logout = 'fail'; await login(); await a.waitForTimeout(800); const s5 = await st();
    await ctx.setOffline(true); await logout(); await a.waitForTimeout(1200); const s6 = await st();
    await ctx.setOffline(false); await a.reload(); await a.waitForTimeout(600); const s7 = await st();
    ok(s5.user === 'u1' && s6.auth && !s6.user && !s6.sess && s7.auth && !s7.user, 'Abmelden ohne Empfang: abgemeldet, auch nach Neustart');
    await ctx.close();
  }

  console.log('Tippfehler im Ernährungsrechner und beim Wasserziel (A69)');
  {
    const z = await newPage({ updated: 1, settings: { weight: 80, age: 25, height: 180, days: [] }, plan: clone2({ push: [['bank', 3, '6–8']], pull: [['klimm', 3, '6–10']], legs: [['squat', 3, '6–8']] }), custom: {}, mig: { klimm: 1 }, workouts: [] });
    await z.evaluate(() => { location.hash = '#essen' }); await z.waitForTimeout(120);
    const set = async (sel, v) => { await z.fill(sel, v); await z.press(sel, 'Tab'); await z.waitForTimeout(100) };
    const st = () => z.evaluate(() => ({ w: S.settings.weight, a: S.settings.age, h: S.settings.height, wc: S.settings.waterCustom, msg: (document.querySelector('#calc .msg') || {}).textContent || '', wmsg: (document.querySelector('#water .msg') || {}).textContent || '', inp: document.querySelector('#f-weight').value, water: document.querySelector('#water b').textContent }));
    await set('#f-weight', '800'); const a1 = await st();
    ok(a1.w === 80 && /Gewicht „800“ sieht nach Tippfehler aus/.test(a1.msg) && /Es gilt weiter 80 kg/.test(a1.msg) && a1.inp === '80' && a1.water.endsWith(' / 2,8 l'), 'Gewicht 800 kg: nicht übernommen, Hinweis, Feld zeigt wieder 80 (' + a1.msg + ')');
    await set('#f-weight', ''); const a2 = await st();
    ok(a2.w === 80 && /Gewicht fehlt/.test(a2.msg), 'Gewicht leer: bleibt 80 statt still 75 kg');
    await set('#f-weight', '-80'); ok((await st()).w === 80, 'negatives Gewicht nicht übernommen');
    await set('#f-weight', '82,5'); const a3 = await st();
    ok(a3.w === 82.5 && a3.msg === '', 'gültiges Gewicht 82,5 übernommen, Hinweis weg');
    await set('#f-age', '250'); await set('#f-height', '18'); const a4 = await st();
    ok(a4.a === 25 && a4.h === 180 && /Größe „18“/.test(a4.msg), 'Alter 250 / Größe 18 nicht übernommen');
    await set('#f-height', '185'); ok((await st()).h === 185, 'gültige Größe übernommen');
    // Körpergewichtsübung speichert weiter das gültige Gewicht
    await z.evaluate(() => { D = mkDraft('pull'); D.ex[0].sets[0] = { w: '', r: '8' }; saveDraft(); location.hash = '#training' }); await z.waitForTimeout(120);
    await z.evaluate(() => document.querySelector('[data-act="save"]').click()); await z.waitForTimeout(150);
    ok(await z.evaluate(() => S.workouts.length === 1 && S.workouts[0].sets[0].w === 82.5), 'Klimmzug-Satz mit gültigem Körpergewicht gespeichert');
    await z.evaluate(() => { location.hash = '#essen' }); await z.waitForTimeout(120);
    await set('#wCustom', '2500'); const b1 = await st();
    ok(!(b1.wc > 0) && /Ziel „2500 l“ sieht nach Tippfehler aus/.test(b1.wmsg) && !/2\.500|2500 l/.test(b1.water), 'Wasserziel 2500 l: nicht übernommen, Hinweis (' + b1.water + ')');
    await set('#wCustom', '3,5'); const b2 = await st();
    ok(b2.wc === 3.5 && b2.wmsg === '' && b2.water.endsWith(' / 3,5 l'), 'Wasserziel 3,5 l übernommen');
    await set('#wCustom', '-2'); ok((await st()).wc === 3.5, 'negatives Wasserziel nicht übernommen');
    await set('#wCustom', ''); ok(!((await st()).wc > 0), 'leeres Wasserziel = automatisch (wie bisher)');
    await z.close();
  }

  console.log('Alle Seiten rendern');
  for (const h of ['start', 'uebersicht', 'training', 'verlauf', 'plan', 'essen', 'laufen']) {
    await t.evaluate(h => { location.hash = '#' + h }, h); await t.waitForTimeout(120);
  }
  ok(true, 'Seitenwechsel durchgeführt');
  if (process.env.SHOT) await t.screenshot({ path: process.env.SHOT, fullPage: false });

  ok(errors.length === 0, 'keine JS-Fehler' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close(); server.close();
  console.log(`\n${passes} bestanden, ${fails} fehlgeschlagen`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
