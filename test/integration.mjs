// Start de app lokaal met fictieve gegevens en loopt de acceptatietests na.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import assert from 'node:assert/strict';
const B = 'http://localhost:8799';
rmSync('.wrangler/state', { recursive: true, force: true });
const w = spawn('npx', ['wrangler', 'dev', '-c', 'wrangler.test.jsonc', '--port', '8799', '--test-scheduled'], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; w.stdout.on('data', (d) => (log += d)); w.stderr.on('data', (d) => (log += d));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0, bad = 0;
const t = async (n, f) => { try { await f(); ok++; console.log('ok   ', n); } catch (e) { bad++; console.log('FOUT ', n, '\n      ', String(e.message).split('\n').slice(0, 6).join(' ')); } };
let jar = '';
const get = async (p, auth) => { const r = await fetch(B + '/api/' + p, { headers: auth ? { Cookie: jar } : {} }); return { s: r.status, h: r.headers, j: await r.json() }; };
const post = async (p, b, o = {}) => { const r = await fetch(B + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-VMI': '1', Cookie: jar, ...o }, body: JSON.stringify(b) }); return { s: r.status, h: r.headers, j: await r.json() }; };
try {
  for (let i = 0; i < 90; i++) { try { if ((await fetch(B + '/')).ok) break; } catch {} await wait(500); }
  await fetch(B + '/__scheduled?cron=*/10+*+*+*+*').catch(() => {});
  await t('inloggen: fout wachtwoord geweigerd, goed wachtwoord werkt', async () => {
    assert.equal((await post('login', { password: 'x' })).s, 401);
    const r = await post('login', { password: 'lokaal-testwachtwoord' }); assert.equal(r.s, 200);
    const c = r.h.get('set-cookie'); assert.match(c, /HttpOnly; Secure; SameSite=Strict/); jar = c.split(';')[0];
  });
  let sys; for (let i = 0; i < 160; i++) { sys = (await get('admin/system', true)).j; if (sys.jobs[0]?.status === 'klaar' && !sys.queue.find((q) => q.k === 'pending')) break; await wait(1000); }
  for (let i = 0; i < 60; i++) { await wait(1000); if ((await get('model?id=golf&t=' + i)).j.overview) break; }
  const job = sys.jobs[0]; console.log('      taak:', JSON.stringify(job));
  let all = []; 
  await t('automatische klok start de verzameling en die komt klaar', () => { assert.equal(job.trigger, 'automatisch'); assert.equal(job.status, 'klaar'); });
  await t('kapotte bronnen stoppen de rest niet en worden gemeld', async () => { assert.ok(job.errors > 5); assert.ok(job.added > 100); assert.ok(sys.errors.length); });
  await t('oneindig scrollen: alle pagina’s, geen dubbele of ontbrekende verhalen', async () => {
    let c = '', n = 0; do { const r = (await get('stories?cursor=' + c)).j; all.push(...r.stories); c = r.next; n++; } while (c && n < 20);
    assert.ok(n >= 3); assert.equal(new Set(all.map((s) => s.id)).size, all.length); assert.ok(all.every((s, i) => !i || all[i - 1].first_at >= s.first_at));
    assert.equal(all.length, (await get('stories?sort=waarde&cat=')).j && (await get('admin/usage', true)).j.stories);
  });
  const rec = all.filter((s) => s.publications.some((p) => /ID\.4/.test(p.title)));
  await t('zelfde gebeurtenis, vier talen/koppen: één verhaal met alle bronnen', () => { assert.equal(rec.length, 1); assert.deepEqual(rec[0].publications.map((p) => p.domain).sort(), ['autoblog.nl', 'autoweek.nl', 'testblatt.de', 'testwire.com']); assert.ok(rec[0].publications.every((p) => p.url.startsWith('https://'))); });
  await t('directe link gaat voor Google-omweg', () => assert.match(rec[0].publications.find((p) => p.domain === 'autoweek.nl').url, /^https:\/\/www\.autoweek\.nl/));
  await t('onafhankelijke rijtesten blijven apart', () => assert.equal(all.filter((s) => s.independent_review && s.models.includes('golf')).length, 3));
  await t('niet-relevant bericht wordt niet opgenomen', () => assert.ok(!all.some((s) => /Peugeot/.test(s.title_src))));
  await t('Nederlandse samenvatting met basis; verzonnen getal en score verwijderd', () => { assert.match(rec[0].summary, /Testsamenvatting/); assert.ok(rec[0].facts.length === 2); const g = all.find((s) => s.review); assert.equal(g.review.score, ''); assert.equal(g.review.powertrain, 'benzine'); });
  await t('persbericht telt niet als onafhankelijk', () => { const p = all.find((s) => /ID\. Cross/.test(s.title_src)); assert.equal(p.official, 1); assert.equal(p.independent_review, 0); });
  await t('tweede verzameling maakt geen dubbele records', async () => {
    const a = (await get('admin/usage', true)).j; await post('admin/refresh', {}); for (let i = 0; i < 90; i++) { await wait(1000); sys = (await get('admin/system', true)).j; if (sys.jobs.length > 1 && sys.jobs[0].status === 'klaar') break; }
    const b = (await get('admin/usage', true)).j; assert.equal(b.publications, a.publications); assert.equal(b.stories, a.stories); assert.ok(sys.jobs[0].dups > 100);
  });
  await t('dag, filter, zoeken en ongeldige datum', async () => {
    const d = (await get('stories?day=' + rec[0].day)).j.stories; assert.ok(d.length && d.every((s) => s.day === rec[0].day));
    assert.ok((await get('stories?cat=marketing')).j.stories.length >= 1); assert.ok((await get('stories?model=golf&review=1&powertrain=benzine')).j.stories.length === 3);
    assert.equal((await get('stories?source=testblatt.de')).j.stories.length, 1); assert.equal((await get('stories?q=accuprobleem')).j.stories[0].id, rec[0].id); assert.equal((await get('stories?q=' + encodeURIComponent('" OR 1=1 --'))).s, 200);
    assert.equal((await get('stories?day=2026-02-31')).s, 400); assert.equal((await get('report?week=2025-W53')).s, 400);
  });
  await t('herkomst: Nederlands, Duits, Europees', async () => {
    const l = async (k) => (await get('stories?land=' + k)).j.stories; const de = await l('de'), nl = await l('nl'), eu = await l('eu');
    assert.ok(de.some((s) => s.id === rec[0].id) && nl.some((s) => s.id === rec[0].id)); assert.ok(de.every((s) => s.lands.includes('de')) && nl.every((s) => s.lands.includes('nl')) && eu.every((s) => s.lands.includes('eu')));
    const fr = all.find((s) => /ouvriers/.test(s.title_src)); assert.deepEqual(fr.lands, ['eu']); assert.ok(!nl.some((s) => s.id === fr.id) && eu.some((s) => s.id === fr.id));
    assert.ok(de.length < nl.length); const d = rec[0].day, n = (await get(`days?from=${d}&to=${d}&land=de`)).j.days[d]; assert.equal(n, de.filter((s) => s.day === d).length); assert.equal((await get("stories?land=' OR 1=1")).s, 200);
  });
  await t('weekrapport: samenvatting, top 10, rubrieken en volledig nieuws', async () => { const r = (await get('report')).j; assert.ok(r.ongoing && r.exec.length > 50 && r.top.length && r.top.length <= 10); assert.equal(r.stats.stories, r.stories.length); assert.ok(r.top.every((i) => r.stories.some((s) => s.id === i))); });
  await t('vorige week is afgerond en bewaard', async () => assert.ok((await get('reports')).j.weeks.some((x) => x.final)));
  await t('modeloverzicht met bronverwijzingen', async () => { const o = (await get('model?id=golf')).j.overview; assert.ok(o.geprezen[0].ids.length >= 2); });
  await t('modelfoto met naamsvermelding; verkeerde licentie, verkeerd artikel en ontbrekend worden overgeslagen', async () => {
    const m = Object.fromEntries((await get('status?p=1')).j.models.map((x) => [x.id, x.photo])); assert.equal(m.golf.author, 'Test Fotograaf'); assert.equal(m.golf.license, 'CC BY-SA 4.0'); assert.equal(m.passat, null); assert.equal(m.id1, null); assert.equal(m.taigo, null);
    const r = await fetch(B + '/api/photo?m=golf'), b = new Uint8Array(await r.arrayBuffer()); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.deepEqual([b[0], b[1]], [255, 216]); assert.equal((await get('photo?m=passat')).s, 404);
  });
  await t('bezoeker: niets te wijzigen, niets privé te zien', async () => {
    for (const p of ['admin/interests', 'admin/foryou', 'admin/system', 'admin/settings', 'admin/export', 'admin/feedback', 'admin/usage']) assert.equal((await get(p)).s, 401, p);
    const k = jar; jar = ''; for (const p of ['admin/track', 'admin/feedback', 'admin/settings', 'admin/merge', 'admin/refresh', 'logout']) assert.equal((await post(p, { id: 1 })).s, 401, p); assert.equal((await post('stories', {})).s, 405); jar = k;
    assert.ok(!/feedback|learned|"score":\d/.test(JSON.stringify((await get('stories')).j).replace(/"review":\{[^}]*\}/g, '')));
  });
  await t('verzoek vanaf andere website geweigerd', async () => { assert.equal((await post('admin/refresh', {}, { Origin: 'https://kwaad.example' })).s, 403); assert.equal((await post('admin/refresh', {}, { 'X-VMI': '' })).s, 403); });
  await t('feedback: positief omhoog, negatief omlaag, blijft bewaard, nieuws blijft compleet', async () => {
    const score = async (k) => (await get('admin/interests', true)).j.categories.find((x) => x.id === k); const s0 = await score('marketing'), a0 = await score('algemeen'); const mk = all.find((s) => s.category === 'marketing'), al = all.find((s) => s.category === 'algemeen');
    await post('admin/feedback', { id: mk.id, type: 'meer' }); await post('admin/feedback', { id: al.id, type: 'minder' });
    assert.ok((await score('marketing')).learned > s0.learned); assert.ok((await score('algemeen')).learned < a0.learned);
    for (let i = 0; i < 5; i++) await post('admin/track', { events: [{ type: 'open', id: mk.id }] }); assert.equal((await get('admin/interests', true)).j.signals, 1);
    const f = (await get('admin/foryou', true)).j.stories; assert.ok(f.length > 20 && f[0].id === rec[0].id); assert.equal((await get('admin/usage', true)).j.stories, all.length);
  });
  await t('personalisatie uitzetten en wissen', async () => {
    await post('admin/settings', { personalisation: '0' }); assert.ok((await get('admin/interests', true)).j.categories.every((x) => x.learned === 0)); await post('admin/settings', { personalisation: '1' });
    assert.equal((await post('admin/reset', {})).s, 400); await post('admin/reset', { confirm: true }); assert.equal((await get('admin/interests', true)).j.signals, 0);
  });
  await t('geschreven instructie past voorkeuren aan', async () => { const r = (await post('admin/instruction', { text: 'Ik wil minder artikelen over productie en meer over duurzaamheid' })).j; assert.equal(r.by, 'regels'); assert.ok(r.applied.find((x) => /Productie/.test(x.name)).to < 25); });
  await t('handmatig splitsen en samenvoegen', async () => {
    const p = rec[0].publications.find((x) => x.domain === 'testblatt.de'), r = await post('admin/split', { publication: p.id }); assert.equal(r.s, 200);
    let s = (await get('admin/export', true)).j.stories.filter((x) => x.publications.some((y) => /ID\.4/.test(y.title))); assert.equal(s.length, 2); assert.equal((await post('admin/merge', { id: rec[0].id, other: r.j.id })).s, 200);
    s = (await get('admin/export', true)).j.stories.filter((x) => x.publications.some((y) => /ID\.4/.test(y.title))); assert.equal(s.length, 1); assert.equal(s[0].publications.length, 4);
  });
  await t('instellingen en bronnen worden gecontroleerd', async () => { assert.equal((await post('admin/settings', { ADMIN: 1 })).s, 400); assert.equal((await post('admin/source', { kind: 'rss', url: 'https://127.0.0.1/rss' })).s, 400); assert.equal((await post('admin/model', { key: 'testx', name: 'Test X', words: '(a+)+$' })).s, 400); });
  await t('AI-verbruik en kosten zichtbaar', async () => { const j = (await get('admin/usage', true)).j; assert.equal(j.cost, 0); assert.ok(j.today.neurons > 0 && j.today.summaries > 0 && j.storage > 0); console.log('      verbruik:', JSON.stringify(j.today), 'opslag', j.storage); });
  await t('bezoekteller: anoniem, alleen beheerder ziet cijfers, beheerder telt niet mee', async () => {
    const k = jar; jar = ''; assert.equal((await post('visit', { page: 'week', first: true })).s, 200); await post('visit', { page: 'dag', first: false });
    assert.equal((await post('visit', { page: '<script>' })).s, 400); assert.equal((await post('visit', { page: 'dag' }, { Origin: 'https://kwaad.example' })).s, 403); assert.equal((await get('visit')).s, 405); assert.equal((await get('admin/visits')).s, 401);
    jar = k; await post('visit', { page: 'week', first: true }); const v = Object.fromEntries((await get('admin/visits', true)).j.rows.map((x) => [x.page, x.n])); assert.deepEqual(v, { dag: 1, totaal: 1, week: 1 });
  });
  await t('toegangscode: op slot, alleen met code of als beheerder, nieuwe code sluit oude uit', async () => {
    const adm = jar; jar = ''; assert.equal((await post('vote', { id: rec[0].id, v: 1 })).s, 401); assert.equal((await get('stories')).s, 200);
    assert.equal((await post('admin/access', { code: 'geheim-1234' })).s, 401); jar = adm; assert.equal((await post('admin/access', { code: 'kort' })).s, 400); assert.equal((await post('admin/access', { code: 'geheim-1234' })).s, 200);
    await get('status', true); // beheerder vult de tussenopslag; die mag niet lekken
    jar = ''; for (const p of ['stories', 'status', 'report', 'days?from=2026-12-21&to=2026-12-27', 'story?id=' + rec[0].id, 'team', 'votes', 'photo?m=golf', 'analytics', 'model?id=golf']) assert.equal((await get(p)).s, 401, p);
    const pub = (await get('me')).j; assert.deepEqual([pub.private, pub.guest, pub.admin], [true, false, false]); assert.ok(!JSON.stringify(pub).includes('geheim'));
    assert.equal((await post('enter', { code: 'fout-1234' })).s, 401); const gast = async (c) => (await post('enter', { code: c })).h.get('set-cookie').split(';')[0];
    const g1 = await gast(' Geheim-1234 '), g2 = await gast('geheim-1234'); jar = g1; const a = await fetch(B + '/api/stories', { headers: { Cookie: g1 } }); assert.equal(a.status, 200); assert.equal(a.headers.get('cache-control'), 'no-store');
    for (const p of ['admin/access', 'admin/interests', 'admin/visits']) assert.equal((await get(p, true)).s, 401, p); assert.equal((await post('admin/settings', { default_view: 'dag' })).s, 401);
    // stemmen: één per browser, wijzigbaar, en de aanbevelingen leren ervan
    const mk = all.find((s) => s.category === 'marketing'), test = all.filter((s) => s.category === 'rijtest');
    await post('vote', { id: mk.id, v: 1 }); assert.equal((await post('vote', { id: mk.id, v: 1 })).j.up, 1); jar = g2; assert.equal((await post('vote', { id: mk.id, v: 1 })).j.up, 2); await post('vote', { id: test[0].id, v: -1 });
    assert.equal((await post('vote', { id: mk.id, v: 5 })).s, 400); const tm = (await get('team', true)).j; assert.equal(tm.voters, 2); const pos = (id) => tm.stories.findIndex((s) => s.id === id); assert.ok(pos(mk.id) >= 0 && (pos(test[0].id) < 0 || pos(mk.id) < pos(test[0].id)));
    jar = adm; const ac = (await get('admin/access', true)).j; assert.equal(ac.entered, 2); assert.ok(ac.learned.find((x) => /Marketing/.test(x.name)).v > 0 && ac.learned.find((x) => /Rijtesten/.test(x.name)).v < 0);
    await post('admin/access', { code: 'nieuwe-code-1' }); assert.equal((await fetch(B + '/api/stories', { headers: { Cookie: g1 } })).status, 401); assert.equal((await get('stories', true)).s, 200);
    await post('admin/access', { code: '' }); jar = ''; assert.equal((await get('stories')).s, 200); jar = adm;
  });

  await t('AI-tegoed op: wachtrij blijft staan, site werkt door, daarna automatisch herstel', async () => {
    await fetch(B + '/__test/quota?a=1'); await post('admin/reanalyse', { id: rec[0].id }); let s; for (let i = 0; i < 20; i++) { await wait(1000); s = (await get('admin/system', true)).j; if (s.aiPause > Date.now()) break; }
    assert.ok(s.aiPause > Date.now()); assert.equal(s.queue.find((q) => q.k === 'pending').n, 1); assert.ok(s.errors.some((e) => /dagtegoed is op/.test(e.message))); assert.equal((await get('stories?q=accuprobleem')).s, 200);
    await fetch(B + '/__test/quota?a=0'); await post('admin/refresh', {}); for (let i = 0; i < 200; i++) { await wait(1000); s = (await get('admin/system', true)).j; if (!s.queue.find((q) => q.k === 'pending')) break; }
    assert.ok(!s.queue.find((q) => q.k === 'pending'));
  });
  await t('noindex en beveiligingskoppen', async () => { const r = await fetch(B + '/'); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.match(r.headers.get('content-security-policy'), /default-src 'self'/); assert.match((await get('status')).h.get('x-robots-tag'), /noindex/); });
  await t('snelheidslimiet', async () => { const r = await Promise.all([...Array(520)].map(() => fetch(B + '/api/status').then((x) => x.status))); assert.ok(r.includes(429)); });
} finally { console.log(`\n${ok} geslaagd, ${bad} mislukt`); if (bad) console.log(log.split('\n').filter((l) => !/ (GET|POST) /.test(l)).join('\n').slice(0, 5000)); if (!process.env.KEEP) try { process.kill(-w.pid); } catch {} process.exitCode = bad ? 1 : 0; if (process.env.KEEP) { w.unref(); w.stdout.destroy(); w.stderr.destroy(); } }
