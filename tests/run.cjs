// Automatische Tests für Gymlog (A2). Aufruf: node tests/run.cjs
// Lädt die App ohne Supabase (Login blockiert sonst) in headless Chromium und prüft Kernabläufe.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(f);
  // ohne Supabase; Block-Klammer um das App-Skript entfernen, damit die Tests auf S, merge() usw. zugreifen können
  if (p === '/index.html') body = body.toString().replace(/<script src="vendor\/supabase\.js"><\/script>/, '').replace('<script>\n{\n', '<script>\n').replace(/\n\}\n<\/script>/, '\n</script>');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(body);
});

let fails = 0, passes = 0;
const ok = (cond, name) => { if (cond) { passes++; console.log('  ✓ ' + name) } else { fails++; console.log('  ✗ ' + name) } };

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (state) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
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
      const q = (t) => { const b = { _t: t, select() { return b }, eq() { return b }, order() { return b }, limit() { return b }, gte() { return b }, lte() { return b }, delete() { return b },
        maybeSingle() { return Promise.resolve({ data: t === 'gymlog_state' && window.__remote ? { data: JSON.parse(JSON.stringify(window.__remote)) } : null, error: null }) },
        upsert(row) { if (t === 'gymlog_state') { window.__remote = JSON.parse(JSON.stringify(row.data)); window.__uploads++ } return Promise.resolve({ error: null }) },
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
    await ctx.close();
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
