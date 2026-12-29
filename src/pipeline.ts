// Achtergrondwerk: verzamelen, ontdubbelen, analyseren en weekrapporten.
import { DEFAULTS, KNOWN, marks, type Row } from './db.ts';
import { addDays, domainOf, isoWeek, localDay, localHour, mondayOf, norm, normUrl, numbers, overlap, plain, sha, tokens, weekStart } from './text.ts';
import { categorise, findModels, importance, isOpinion, isSponsored, relevance, reviewKind, type Model } from './classify.ts';
import { compare, quantise, type Item } from './cluster.ts';
import { findPhoto } from './photos.ts';
import { pubLang } from './region.ts';
import { discoverFeed, extractArticle, FetchError, isFeed, queryUrl, readItems, robotsAllows, safeFetch, type RawItem } from './feeds.ts';
import { chat, embed, overviewPrompt, parseJson, QuotaError, readAnalysis, reportPrompt, storyPrompt } from './ai.ts';

export interface Ctx {
  ai: any; version: number;
  all(q: string, ...b: any[]): Row[]; one(q: string, ...b: any[]): Row | undefined; tx<T>(f: () => T): T;
  get(k: string): string; num(k: string): number; set(k: string, v: string | number): void; models(): Model[]; changed(): void;
  use(m: string, n: number): void; used(m: string): number; error(s: string, e: unknown): void; size(): number;
}
const MIN = 60000, DAY = 864e5, SIZE_STOP = 0.95e9;
export const js = (s: string, d: any = []) => { try { return JSON.parse(s); } catch { return d; } };

// ---------- Verzamelen ----------
export function startJob(c: Ctx, trigger: string, force: boolean): string {
  const now = Date.now();
  const run = c.one("SELECT id,touched FROM jobs WHERE status='bezig'");
  if (run) {
    if (now - run.touched < 15 * MIN) return 'loopt al';
    c.all("UPDATE jobs SET status='afgebroken', finished=? WHERE id=?", now, run.id);
    c.error('taak', `Taak ${run.id} liep vast en is opnieuw gestart`);
  }
  const last = c.one('SELECT started FROM jobs ORDER BY id DESC LIMIT 1');
  if (!force && last && now - last.started < Math.max(20, c.num('interval_min')) * MIN - 2 * MIN) return 'nog niet nodig';
  if (!last) backfill(c, now);
  const due = c.all('SELECT id,interval_min,fails,last_attempt,once FROM sources WHERE active=1 ORDER BY once, kind=\'rss\' DESC, id')
    .filter((s) => force || !s.last_attempt || now - s.last_attempt >= s.interval_min * MIN * Math.min(24, 2 ** s.fails) - 5 * MIN).map((s) => s.id);
  c.all("INSERT INTO jobs(trigger,started,touched,status,queue,total) VALUES (?,?,?,'bezig',?,?)", trigger, now, now, JSON.stringify(due), due.length);
  c.all('DELETE FROM jobs WHERE id <= (SELECT MAX(id)-1000 FROM jobs)');
  return 'gestart';
}
/** Eenmalig: haal eerdere weken op via de datumfilters van Google News. */
function backfill(c: Ctx, now: number): void {
  const mon = mondayOf(localDay(now));
  for (let w = 0; w < c.num('backfill_weeks'); w++)
    for (const l of ['nl', 'en', 'de'])
      c.all("INSERT OR IGNORE INTO sources(kind,name,url,lang,type,window,once,interval_min) VALUES ('gnews',?,'Volkswagen',?,'zoek',?,1,60)", `Terugblik week ${isoWeek(addDays(mon, -7 * w)).slice(6)}`, l, `after:${addDays(mon, -7 * w - 1)} before:${addDays(mon, -7 * w + 7)}`);
}

/** Eén stap van de pijplijn. Geeft terug na hoeveel ms de volgende stap mag, of null als alles klaar is. */
export async function step(c: Ctx): Promise<number | null> {
  const job = c.one("SELECT * FROM jobs WHERE status='bezig'");
  if (job) {
    const queue: number[] = js(job.queue);
    const now = Date.now(), units: Row[] = [];
    let gn = 0;
    while (queue.length && units.length < 5) {
      const s = c.one('SELECT * FROM sources WHERE id=?', queue.shift());
      if (!s || !s.active) continue;
      if (s.kind === 'gnews') { if (c.num('gnews_pause') > now) continue; if (++gn > 2) { queue.unshift(s.id); break; } }
      units.push(s);
    }
    // Eerst vastleggen wat eruit is, zodat een mislukte stap niet eindeloos herhaald wordt.
    c.all('UPDATE jobs SET queue=?, touched=? WHERE id=?', JSON.stringify(queue), now, job.id);
    if (units.length) await collect(c, job.id, units);
    if (queue.length) return 2000;
    c.all("UPDATE jobs SET status='klaar', finished=? WHERE id=?", Date.now(), job.id);
    if (c.one('SELECT 1 x FROM sources WHERE last_success >= ?', job.started)) c.set('last_update', Date.now());
    c.changed();
    return 500;
  }
  if (await photoStep(c)) return 700;
  if (await embedMissing(c)) return 500;
  if (await analyseBatch(c)) return 1000;
  if (await reports(c)) return 1000;
  if (await overview(c)) return 1000;
  return null;
}

async function collect(c: Ctx, job: number, units: Row[]): Promise<void> {
  let discover = 1;
  const batches = await Promise.all(units.map(async (s) => {
    const now = Date.now();
    try {
      const url = s.kind === 'rss' ? s.url : queryUrl(s.kind, s.url, s.lang, s.window || 'when:3d');
      const h: Record<string, string> = {};
      if (s.kind === 'rss' && s.etag) h['If-None-Match'] = s.etag;
      if (s.kind === 'rss' && s.last_modified) h['If-Modified-Since'] = s.last_modified;
      let r = await safeFetch(url, { headers: h }).catch(async (e) => {
        if (s.kind === 'rss' && [404, 410, 0].includes((e as FetchError).status) && canDiscover(s) && discover-- > 0) return rediscover(c, s, e);
        throw e;
      });
      if (r.status !== 304 && s.kind === 'rss' && !isFeed(r.text)) { if (canDiscover(s) && discover-- > 0) r = await rediscover(c, s, new FetchError('Antwoord is geen nieuwsfeed')); }
      const items = r.status === 304 ? [] : readItems(s.kind, r.text);
      c.all('UPDATE sources SET last_attempt=?, last_success=?, last_error=NULL, fails=0, found=found+?, etag=?, last_modified=?, active=CASE WHEN once=1 THEN 0 ELSE active END WHERE id=?', now, now, items.length, r.headers.get('etag') ?? s.etag, r.headers.get('last-modified') ?? s.last_modified, s.id);
      return { s, items };
    } catch (e) {
      const m = String((e as Error).message ?? e).slice(0, 200), st = (e as FetchError).status;
      c.all('UPDATE sources SET last_attempt=?, last_error=?, fails=fails+1, active=CASE WHEN once=1 AND fails>=6 THEN 0 ELSE active END WHERE id=?', now, m, s.id);
      if (s.kind === 'gnews' && (st === 503 || st === 429)) c.set('gnews_pause', now + 90 * MIN);
      c.error(`bron: ${s.name}`, m);
      c.all('UPDATE jobs SET errors=errors+1 WHERE id=?', job);
      return { s, items: [] as RawItem[] };
    }
  }));
  const res = await ingest(c, batches);
  c.all('UPDATE jobs SET found=found+?, added=added+?, dups=dups+?, touched=? WHERE id=?', res.found, res.added, res.dups, Date.now(), job);
  c.use('found', res.found); c.use('added', res.added); c.use('duplicates', res.dups);
  if (res.added) c.changed();
}
const canDiscover = (s: Row) => s.homepage && (!s.discovered_at || Date.now() - s.discovered_at > 7 * DAY);
async function rediscover(c: Ctx, s: Row, e: unknown) {
  c.all('UPDATE sources SET discovered_at=? WHERE id=?', Date.now(), s.id);
  const f = await discoverFeed(s.homepage);
  if (!f) throw e;
  c.all('UPDATE OR IGNORE sources SET url=?, etag=NULL, last_modified=NULL WHERE id=?', f.url, s.id);
  return { status: 200, text: f.text, url: f.url, headers: new Headers() };
}

function publisherOf(domain: string, name?: string): { name: string; region: string; quality: number; official: number } {
  let d = domain;
  while (d.includes('.')) { const k = KNOWN[d]; if (k) return { name: k[0], region: k[1], quality: k[2], official: k[3] }; d = d.slice(d.indexOf('.') + 1); }
  const official = /(^|\.)(volkswagen|vw)[\w-]*\./.test(domain) ? 1 : 0;
  return { name: name || domain, region: /\.nl$/.test(domain) ? 'NL' : 'INT', quality: 0.5, official };
}
/** Bij doorplaatsingen op MSN telt de oorspronkelijke uitgever. */
const domainByName = (n: string) => Object.entries(KNOWN).find(([, k]) => k[0].toLowerCase() === n.toLowerCase())?.[0] ?? (norm(n).replace(/ /g, '-') || 'msn.com');
interface Pending { raw: RawItem; s: Row; urlNorm: string; titleNorm: string; domain: string; pub: ReturnType<typeof publisherOf>; at: number; dateKnown: number; hash: string | null; models: string[]; review: string | null; vec: Int8Array | null }

export async function ingest(c: Ctx, batches: { s: Row; items: RawItem[] }[]): Promise<{ found: number; added: number; dups: number }> {
  const now = Date.now(), models = c.models(), list: Pending[] = [], seen = new Set<string>();
  let found = 0, dups = 0, added = 0;
  const full = c.size() > SIZE_STOP;
  if (full) { c.error('opslag', 'Opslag bijna vol: nieuwe artikelen worden niet meer bewaard. Exporteer of schoon op via Gebruikslimieten.'); return { found, added, dups }; }
  for (const { s, items } of batches) for (const raw of items) {
    const urlNorm = normUrl(raw.url);
    if (!urlNorm) continue;
    if (raw.at !== null && now - raw.at > 120 * DAY) continue;
    if (isSponsored(raw.title) || !relevance(raw.title, s.type === 'zoek' ? raw.excerpt : raw.excerpt.slice(0, 500), models).ok) continue;
    if (/^youtube/i.test(raw.publisher || '')) continue; // video's zonder journalistieke tekst
    found++;
    if (seen.has(urlNorm)) { dups++; continue; }
    seen.add(urlNorm);
    if (c.one('SELECT 1 x FROM publications WHERE url_norm=? UNION ALL SELECT 1 FROM url_alias WHERE url_norm=?', urlNorm, urlNorm)) { dups++; continue; }
    const direct = domainOf(raw.url), via = direct === 'news.google.com';
    const domain = via ? domainOf(raw.publisherUrl || '') || norm(raw.publisher || '') || 'onbekend' : direct === 'msn.com' && raw.publisher ? domainByName(raw.publisher) : direct;
    const titleNorm = norm(raw.title).slice(0, 300);
    if (seen.has(domain + '|' + titleNorm)) { dups++; continue; }
    seen.add(domain + '|' + titleNorm);
    const same = c.one('SELECT id,url,excerpt,story_id FROM publications WHERE domain=? AND title_norm=?', domain, titleNorm);
    if (same) {
      dups++;
      c.all('INSERT OR IGNORE INTO url_alias VALUES (?,?)', urlNorm, same.id);
      // Een directe link of betere omschrijving vervangt de omweg via Google News.
      if (!via && domainOf(same.url) === 'news.google.com') c.all('UPDATE publications SET url=? WHERE id=?', raw.url, same.id);
      if (raw.excerpt.length > same.excerpt.length + 60) { c.all('UPDATE publications SET excerpt=? WHERE id=?', raw.excerpt.slice(0, 700), same.id); c.all("UPDATE stories SET ai_status='pending', ai_tries=0 WHERE id=? AND basis='kop' AND ai_status='klaar'", same.story_id); }
      continue;
    }
    const at = raw.at === null || raw.at > now + 10 * MIN ? now : raw.at;
    list.push({ raw, s, urlNorm, titleNorm, domain, pub: publisherOf(domain, raw.publisher || (s.kind === 'rss' ? s.name : '')), at, dateKnown: raw.at === null ? 0 : 1, hash: raw.excerpt.length > 140 ? (await sha(norm(raw.excerpt))).slice(0, 24) : null, models: findModels(raw.title + ' ' + raw.excerpt.slice(0, 300), models), review: ['titel', 'model'].includes(relevance(raw.title, '', models).reason) ? reviewKind(raw.title) : null, vec: null });
  }
  if (!list.length) return { found, added, dups };
  list.sort((a, b) => a.at - b.at);
  await vectors(c, list.map((p) => p.raw.title + (p.raw.excerpt ? '. ' + p.raw.excerpt.slice(0, 160) : '')), (i, v) => (list[i].vec = v));
  const index = loadIndex(c, list[0].at - 10 * DAY, list[list.length - 1].at + 10 * DAY);
  c.tx(() => { for (const p of list) if (store(c, p, index, now)) added++; });
  return { found, added, dups };
}
async function vectors(c: Ctx, texts: string[], put: (i: number, v: Int8Array) => void): Promise<boolean> {
  if (!c.ai || c.num('ai_pause') > Date.now()) return false;
  for (let i = 0; i < texts.length; i += 50) {
    try {
      const r = await embed(c.ai, c.get('embed_model'), texts.slice(i, i + 50));
      r.vecs.forEach((v, k) => put(i + k, quantise(v)));
      c.use('neurons', r.neurons); c.use('ai_calls', 1);
    } catch (e) { pause(c, e, 'taalvergelijking'); return false; }
  }
  return true;
}
function pause(c: Ctx, e: unknown, scope: string): void {
  const quota = e instanceof QuotaError;
  if (quota) c.set('ai_pause', Date.parse(new Date(Date.now() + DAY).toISOString().slice(0, 10) + 'T00:05:00Z'));
  c.error('AI: ' + scope, quota ? 'Gratis AI-dagtegoed is op. Samenvattingen wachten en gaan na 01:00 à 02:00 uur vanzelf verder.' : e);
}

interface Entry { id: number; item: Item }
const vecOf = (b: any): Int8Array | null => (b ? new Int8Array(b instanceof ArrayBuffer ? b : b.buffer) : null);
function loadIndex(c: Ctx, from: number, to: number): Entry[] {
  const rows = c.all('SELECT id,title_src,category,last_at,first_at,vec,kind,independent_review FROM stories WHERE hidden=0 AND first_at BETWEEN ? AND ?', from, to);
  const mods = new Map<number, string[]>();
  for (const m of c.all('SELECT m.story_id s, m.model m FROM stories t JOIN story_models m ON m.story_id=t.id WHERE t.hidden=0 AND t.first_at BETWEEN ? AND ?', from, to)) mods.set(m.s, [...(mods.get(m.s) || []), m.m]);
  return rows.map((r) => ({ id: r.id, item: { tokens: tokens(r.title_src), nums: numbers(r.title_src), models: mods.get(r.id) || [], category: r.category, vec: vecOf(r.vec), at: r.first_at, unique: isUnique(r.kind) } }));
}
const isUnique = (k: string) => ['rijtest', 'vergelijkende test', 'interview', 'opinie'].includes(k);

function store(c: Ctx, p: Pending, index: Entry[], now: number): boolean {
  const cat = categorise(p.raw.title, p.raw.excerpt, p.pub.official ? null : p.review);
  const kind = p.pub.official ? 'persbericht' : p.review === 'vergelijk' ? 'vergelijkende test' : p.review ? 'rijtest' : isOpinion(p.raw.title) ? 'opinie' : 'nieuws';
  const it: Item = { tokens: tokens(p.raw.title), nums: numbers(p.raw.title), models: p.models, category: cat.category, vec: p.vec, at: p.at, unique: isUnique(kind) };
  let target: number | null = null, parent: number | null = null;
  if (p.hash) { const h = c.one('SELECT story_id FROM publications WHERE content_hash=? AND published_at BETWEEN ? AND ?', p.hash, p.at - 10 * DAY, p.at + 10 * DAY); if (h) target = h.story_id; }
  if (target === null) {
    const bias = c.num('cluster_bias'), fixes = c.all('SELECT type,a,b FROM corrections ORDER BY id DESC LIMIT 60').map((f) => ({ type: f.type, a: tokens(f.a), b: tokens(f.b) }));
    let best = 0, follow = 0;
    for (const e of index) {
      if (Math.abs(e.item.at - p.at) > 10 * DAY) continue;
      let v = compare(it, e.item, bias);
      const like = (x: string[], y: string[]) => overlap(x, y).containment >= 0.7 && overlap(x, y).shared >= 2;
      const fix = fixes.length ? fixes.find((f) => (like(it.tokens, f.a) && like(e.item.tokens, f.b)) || (like(it.tokens, f.b) && like(e.item.tokens, f.a))) : undefined;
      if (fix) v = { action: fix.type === 'merge' ? 'merge' : 'separate', score: v.score };
      if (v.action === 'merge' && v.score > best) { best = v.score; target = e.id; }
      if (v.action === 'followup' && v.score > follow) { follow = v.score; parent = e.id; }
    }
    if (target !== null) parent = null;
  }
  if (target === null) {
    const r = c.one(`INSERT INTO stories(title,title_src,category,region,kind,official,independent_review,importance,day,first_at,last_at,quality,parent_id,basis,vec) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
      p.raw.title, p.raw.title, cat.category, p.pub.region === 'NL' ? 'Nederland' : 'Overig', kind, p.pub.official, isTest(kind) && !p.pub.official ? 1 : 0, importance(cat.category, 1, p.pub.quality, null), localDay(p.at), p.at, p.at, p.pub.quality, parent, p.raw.excerpt ? 'rss' : 'kop', p.vec ? p.vec.slice().buffer : null)!;
    target = r.id as number;
    setTags(c, target, cat.tags, p.models);
    index.push({ id: target, item: it });
  }
  const ins = c.all(`INSERT OR IGNORE INTO publications(story_id,url,url_norm,title,title_norm,excerpt,publisher,domain,lang,region,quality,official,published_at,date_known,found_at,source_id,content_hash,via) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
    target, p.raw.url, p.urlNorm, p.raw.title, p.titleNorm, p.raw.excerpt.slice(0, 700), p.pub.name, p.domain, pubLang(p.s.kind, p.s.lang, p.raw.title, p.raw.excerpt), p.pub.region, p.pub.quality, p.pub.official, p.at, p.dateKnown, now, p.s.id, p.hash, p.s.kind);
  if (!ins.length) return false;
  c.all('UPDATE sources SET added=added+1 WHERE id=?', p.s.id);
  refresh(c, target);
  return true;
}
export const isTest = (k: string) => k === 'rijtest' || k === 'vergelijkende test';
export function setTags(c: Ctx, id: number, tags: string[], models: string[] | null): void {
  c.all('DELETE FROM story_tags WHERE story_id=?', id);
  for (const t of new Set(tags)) c.all('INSERT OR IGNORE INTO story_tags VALUES (?,?)', id, t);
  if (models) { c.all('DELETE FROM story_models WHERE story_id=?', id); for (const m of new Set(models)) c.all('INSERT OR IGNORE INTO story_models VALUES (?,?)', id, m); }
}
/** Werkt tellingen, nieuwswaarde en zoekindex van een verhaal bij na elke wijziging in de publicaties. */
export function refresh(c: Ctx, id: number): void {
  const s = c.one('SELECT * FROM stories WHERE id=?', id), pubs = c.all('SELECT title,publisher,published_at,quality,official,excerpt,domain FROM publications WHERE story_id=? ORDER BY published_at', id);
  if (!s) return;
  if (!pubs.length) { c.all('DELETE FROM search WHERE rowid=?', id); for (const t of ['story_tags', 'story_models', 'reviews', 'feedback', 'team_votes']) c.all(`DELETE FROM ${t} WHERE story_id=?`, id); c.all('DELETE FROM stories WHERE id=?', id); return; }
  const n = new Set(pubs.map((p) => p.domain)).size, q = Math.max(...pubs.map((p) => p.quality)), off = pubs.every((p) => p.official) ? 1 : 0;
  // Opnieuw samenvatten als er duidelijk meer bronmateriaal is.
  const again = s.ai_status === 'klaar' && s.ai_tries < 4 && (pubs.length >= Math.max(s.ai_pubs * 2, s.ai_pubs + 2) || (s.basis === 'kop' && pubs.some((p) => p.excerpt.length > 80)));
  c.all('UPDATE stories SET pubs=?, first_at=?, last_at=?, day=?, quality=?, official=?, importance=?, ai_status=? WHERE id=?', pubs.length, pubs[0].published_at, pubs[pubs.length - 1].published_at, localDay(pubs[0].published_at), q, off, importance(s.category, n, q, s.ai_importance), again ? 'pending' : s.ai_status, id);
  c.all('DELETE FROM search WHERE rowid=?', id);
  c.all('INSERT INTO search(rowid,title,summary,sources) VALUES (?,?,?,?)', id, s.title, s.summary, pubs.map((p) => p.title + ' ' + p.publisher).join(' ').slice(0, 3000));
}
/** Voegt verhaal b samen met verhaal a. */
export function mergeStories(c: Ctx, a: number, b: number): void {
  c.tx(() => {
    c.all('UPDATE publications SET story_id=? WHERE story_id=?', a, b);
    c.all('INSERT OR IGNORE INTO story_tags SELECT ?, tag FROM story_tags WHERE story_id=?', a, b);
    c.all('INSERT OR IGNORE INTO story_models SELECT ?, model FROM story_models WHERE story_id=?', a, b);
    c.all('INSERT OR IGNORE INTO feedback SELECT ?, type, at FROM feedback WHERE story_id=?', a, b);
    c.all('INSERT OR IGNORE INTO team_votes SELECT ?, guest, v, at FROM team_votes WHERE story_id=?', a, b);
    c.all('UPDATE OR IGNORE interactions SET story_id=? WHERE story_id=?', a, b);
    c.all('UPDATE stories SET parent_id=? WHERE parent_id=? AND id<>?', a, b, a);
    c.all('UPDATE stories SET parent_id=NULL WHERE id=? AND parent_id=?', a, b);
    refresh(c, b); refresh(c, a);
  });
  c.changed();
}
/** Verhalen die zonder taalvergelijking zijn opgeslagen alsnog vergelijken. */
async function embedMissing(c: Ctx): Promise<boolean> {
  if (!c.ai || c.num('ai_pause') > Date.now() || c.num('embed_retry') > Date.now()) return false;
  const rows = c.all('SELECT id,title_src FROM stories WHERE vec IS NULL AND hidden=0 AND first_at>? ORDER BY first_at DESC LIMIT 50', Date.now() - 14 * DAY);
  if (!rows.length) return false;
  const vecs: Int8Array[] = [];
  if (!(await vectors(c, rows.map((r) => r.title_src), (i, v) => (vecs[i] = v)))) { c.set('embed_retry', Date.now() + 30 * MIN); return false; }
  rows.forEach((r, i) => c.all('UPDATE stories SET vec=? WHERE id=?', vecs[i].slice().buffer, r.id));
  const gone = new Set<number>(), index = loadIndex(c, Date.now() - 24 * DAY, Date.now() + DAY), bias = c.num('cluster_bias');
  for (const r of rows) {
    const me = index.find((e) => e.id === r.id);
    if (!me || gone.has(r.id) || c.one('SELECT locked FROM stories WHERE id=?', r.id)?.locked) continue;
    const hit = index.filter((e) => e.id !== r.id && !gone.has(e.id) && e.item.at <= me.item.at).map((e) => ({ e, v: compare(me.item, e.item, bias) })).filter((x) => x.v.action === 'merge').sort((x, y) => y.v.score - x.v.score)[0];
    if (hit && !c.one('SELECT locked FROM stories WHERE id=?', hit.e.id)?.locked) { mergeStories(c, hit.e.id, r.id); gone.add(r.id); }
  }
  return true;
}

// ---------- Modelfoto's ----------
/** Eén model per stap. Gevonden foto's worden na 60 dagen vernieuwd, ontbrekende na een week opnieuw gezocht. */
async function photoStep(c: Ctx): Promise<boolean> {
  const now = Date.now(), m = c.one('SELECT m.id, m.name, p.ok had FROM models m LEFT JOIN photos p ON p.model=m.id WHERE m.active=1 AND (p.at IS NULL OR p.at < CASE WHEN p.ok=1 THEN ? ELSE ? END) ORDER BY p.at IS NOT NULL, m.sort LIMIT 1', now - 60 * DAY, now - 7 * DAY);
  if (!m) return false;
  try {
    const f = await findPhoto(m.id, m.name);
    if (f) { c.all('INSERT INTO photos VALUES (?,?,1,?,?,?,?,?,?) ON CONFLICT(model) DO UPDATE SET at=excluded.at, ok=1, data=excluded.data, mime=excluded.mime, author=excluded.author, license=excluded.license, license_url=excluded.license_url, page=excluded.page', m.id, now, f.data, f.mime, f.author, f.license, f.licenseUrl, f.page); c.changed(); return true; }
  } catch (e) { c.error('modelfoto: ' + m.name, e); }
  // Niets gevonden: een eerdere foto blijft staan.
  c.all('INSERT INTO photos(model,at,ok) VALUES (?,?,0) ON CONFLICT(model) DO UPDATE SET at=excluded.at', m.id, now);
  return true;
}

// ---------- Analyse ----------
export const aiReady = (c: Ctx) => !!c.ai && c.num('ai_pause') <= Date.now() && c.used('neurons') < Math.min(9800, c.num('ai_daily_neurons'));
let lastModel = '';
async function ask(c: Ctx, system: string, user: string, max: number): Promise<string> {
  let err: unknown;
  for (const m of [c.get('ai_model'), c.get('ai_fallback')]) {
    try { const r = await chat(c.ai, m, system, user, max); c.use('neurons', r.neurons); c.use('ai_calls', 1); if (r.text.trim()) { lastModel = m; return r.text; } err = new Error('Leeg antwoord van ' + m); }
    catch (e) { err = e; if (e instanceof QuotaError) throw e; }
    if (!c.one('SELECT 1 x FROM errors WHERE scope=? AND at>?', 'AI-model ' + m, Date.now() - 60 * MIN)) c.error('AI-model ' + m, err);
  }
  throw err;
}
async function analyseBatch(c: Ctx): Promise<boolean> {
  if (!aiReady(c) || c.num('ai_retry') > Date.now()) return false;
  // Nieuwste dagen eerst, binnen een dag het belangrijkste eerst.
  const rows = c.all("SELECT * FROM stories WHERE ai_status='pending' AND hidden=0 AND ai_tries<5 ORDER BY first_at DESC LIMIT 60").sort((a, b) => (a.day === b.day ? b.importance - a.importance : a.day < b.day ? 1 : -1)).slice(0, 3);
  if (!rows.length) return false;
  const ok = await Promise.all(rows.map((s) => analyse(c, s).then(() => true).catch((e) => {
    // Een opgebruikt dagtegoed is geen mislukte poging van dit verhaal.
    if (!(e instanceof QuotaError)) c.all("UPDATE stories SET ai_tries=ai_tries+1, ai_status=CASE WHEN ai_tries>=4 THEN 'mislukt' ELSE ai_status END WHERE id=?", s.id);
    pause(c, e, 'samenvatting'); return false;
  })));
  if (!ok.some(Boolean)) c.set('ai_retry', Date.now() + 10 * MIN);
  c.changed();
  return true;
}
async function readArticle(c: Ctx, url: string): Promise<{ text: string; full: boolean }> {
  const none = { text: '', full: false };
  try {
    const u = new URL(url);
    let rb = c.one('SELECT body,at FROM robots WHERE host=?', u.hostname);
    if (!rb || Date.now() - rb.at > 2 * DAY) {
      let body = '';
      try { body = (await safeFetch(u.origin + '/robots.txt', { max: 100_000, timeout: 8000 })).text; } catch (e) { const st = (e as FetchError).status; if (!(st >= 400 && st < 500)) return none; }
      c.all('INSERT INTO robots VALUES (?,?,?) ON CONFLICT(host) DO UPDATE SET body=excluded.body, at=excluded.at', u.hostname, body.slice(0, 40000), Date.now());
      rb = { body, at: 0 };
    }
    if (!robotsAllows(rb.body, u.pathname + u.search)) return none;
    const r = await safeFetch(url, { max: 1_500_000, timeout: 10000 });
    if (r.headers.get('tdm-reservation') === '1') return none;
    return extractArticle(r.text);
  } catch { return none; }
}
async function analyse(c: Ctx, s: Row): Promise<void> {
  const pubs = c.all('SELECT * FROM publications WHERE story_id=? ORDER BY quality DESC, length(excerpt) DESC LIMIT 6', s.id);
  const cats = c.all('SELECT id,name FROM categories WHERE active=1 ORDER BY sort') as { id: string; name: string }[];
  const test = isTest(s.kind);
  let basis = 'kop', read = 0;
  const parts: string[] = [];
  for (const p of pubs) {
    let text = p.excerpt as string;
    if (text.length > 60 && basis === 'kop') basis = p.via === 'rss' ? 'rss' : 'zoek';
    if (read < 2 && basis !== 'artikel' && c.get('read_articles') === '1' && domainOf(p.url) !== 'news.google.com') {
      read++;
      const a = await readArticle(c, p.url);
      if (a.full) { basis = 'artikel'; text = a.text.slice(0, test ? 5000 : 3000); } else if (a.text.length > text.length) { text = a.text; if (basis === 'kop') basis = 'rss'; }
    }
    parts.push(`[${p.publisher}, ${localDay(p.published_at)}] ${p.title}${text ? '\n' + text : ''}`);
  }
  // Tekens die de afbakening zouden kunnen doorbreken worden verwijderd.
  const source = parts.join('\n\n').replace(/[<>]/g, ' ').slice(0, 7000);
  const extra = basis === 'kop' ? '\nLet op: alleen koppen beschikbaar. Geef geen feiten die niet in de kop staan.' : '';
  let a = readAnalysis(await ask(c, storyPrompt(cats, test), `<bron>\n${source}\n</bron>${extra}`, test ? 1500 : 900), source, cats.map((x) => x.id));
  const usedModel = lastModel;
  if (!a) throw new Error('Antwoord van AI was onbruikbaar');
  const ruleRelevant = relevance(s.title_src, '', c.models()).ok;
  const official = !!s.official;
  let kind = s.kind as string;
  if (!official && a.kind && a.kind !== 'persbericht' && !(isTest(kind) && a.kind === 'nieuws' && basis === 'kop')) kind = a.kind;
  // Een test van een ander merk is concurrentienieuws, geen Volkswagen-rijtest.
  const other = isTest(kind) && !a.vwTested;
  if (other) kind = 'nieuws';
  let category = other ? 'concurrentie' : a.category ?? s.category;
  if (isTest(kind)) category = kind === 'rijtest' ? 'rijtest' : 'vergelijk'; else if (category === 'rijtest' || category === 'vergelijk') category = s.category === 'rijtest' || s.category === 'vergelijk' ? 'algemeen' : s.category;
  const hidden = !a.relevant && !ruleRelevant ? 1 : 0;
  const summary = a.summary || 'Er is te weinig openbare informatie voor een betrouwbare samenvatting. Open de originele bron voor het volledige bericht.';
  const tags = a.tags.length ? a.tags : c.all('SELECT tag FROM story_tags WHERE story_id=?', s.id).map((t) => t.tag);
  c.tx(() => {
    c.all(`UPDATE stories SET title=?, summary=?, facts=?, why=?, note=?, category=?, region=COALESCE(?,region), kind=?, independent_review=?, ai_importance=?, sentiment=?, sentiment_why=?, basis=?, hidden=CASE WHEN locked=1 THEN hidden ELSE ? END, hidden_why=?, ai_status='klaar', ai_tries=ai_tries+1, ai_pubs=pubs, ai_model=?, ai_at=? WHERE id=?`,
      a!.title || s.title_src, summary, JSON.stringify(basis === 'kop' ? [] : a!.facts), basis === 'kop' ? '' : a!.why, a!.dropped ? 'Niet te controleren cijfers zijn automatisch weggelaten.' : '', category, a!.region, kind, isTest(kind) && !official ? 1 : 0, a!.importance, a!.sentiment, a!.sentimentWhy, basis, hidden, hidden ? 'AI: gaat niet over Volkswagen' : '', usedModel, Date.now(), s.id);
    setTags(c, s.id, tags.filter((t) => t !== category), findModels(source, c.models()).slice(0, 6));
    if (isTest(kind) && !official && a!.review) {
      const r = a!.review;
      c.all('INSERT INTO reviews VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(story_id) DO UPDATE SET version=excluded.version, powertrain=excluded.powertrain, conclusion=excluded.conclusion, score=excluded.score, pros=excluded.pros, cons=excluded.cons, aspects=excluded.aspects', s.id, r.version, r.powertrain, r.conclusion, r.score, JSON.stringify(r.pros), JSON.stringify(r.cons), JSON.stringify(r.aspects));
    }
    refresh(c, s.id);
  });
  // Pas na de analyse blijkt soms dat het een test is: dan nog één keer met de testvragen.
  if (isTest(kind) && !test && !official && basis !== 'kop' && s.ai_tries < 2) c.all("UPDATE stories SET ai_status='pending' WHERE id=?", s.id);
  c.use('summaries', 1);
}

// ---------- Weekrapporten ----------
const SECTIONS: [string, string[]][] = [['reviews', ['rijtest', 'vergelijk']], ['marketing', ['marketing', 'merk']], ['modellen', ['nieuwmodel', 'productupdate']], ['concurrentie', ['concurrentie']], ['verkoop', ['verkoop']], ['reputatie', []]];
export function weekData(c: Ctx, week: string) {
  const from = weekStart(week)!, to = addDays(from, 6);
  const st = c.all('SELECT id,title,summary,category,importance,sentiment,independent_review,official,pubs,ai_status FROM stories WHERE day BETWEEN ? AND ? AND hidden=0 ORDER BY importance DESC, first_at DESC', from, to);
  const tags = new Map<number, string[]>();
  for (const t of c.all('SELECT t.story_id s, t.tag FROM stories x JOIN story_tags t ON t.story_id=x.id WHERE x.day BETWEEN ? AND ?', from, to)) tags.set(t.s, [...(tags.get(t.s) || []), t.tag]);
  const src = c.one('SELECT COUNT(DISTINCT p.domain) n FROM stories s JOIN publications p ON p.story_id=s.id WHERE s.day BETWEEN ? AND ? AND s.hidden=0', from, to)!.n;
  const sections: Record<string, number[]> = {};
  for (const [k, cats] of SECTIONS) sections[k] = st.filter((s) => k === 'reviews' ? s.independent_review : k === 'reputatie' ? s.category === 'reputatie' || (!s.official && ['positief', 'negatief', 'gemengd'].includes(s.sentiment) && s.importance >= 50) : cats.includes(s.category) || (s.importance >= 45 && (tags.get(s.id) || []).some((t) => cats.includes(t)))).slice(0, k === 'reviews' ? 10 : 6).map((s) => s.id);
  return { week, from, to, stats: { stories: st.length, publications: st.reduce((a, s) => a + s.pubs, 0), reviews: st.filter((s) => s.independent_review).length, sources: src }, top: st.filter((s) => s.importance >= 45).slice(0, 10).map((s) => s.id as number), sections, st };
}
function plainSummary(d: ReturnType<typeof weekData>): string {
  if (!d.st.length) return 'Voor deze week zijn geen berichten verzameld.';
  return `In week ${Number(d.week.slice(6))} zijn ${d.stats.stories} unieke verhalen verzameld uit ${d.stats.publications} publicaties van ${d.stats.sources} bronnen. De belangrijkste koppen: ${d.st.slice(0, 5).map((s) => s.title.replace(/[.;]$/, '')).join('; ')}.`;
}
async function buildReport(c: Ctx, week: string, final: boolean, useAi: boolean): Promise<void> {
  const d = weekData(c, week);
  const old = c.one('SELECT data,hash FROM reports WHERE week=?', week);
  const hash = (await sha(d.st.slice(0, 12).map((s) => s.id + s.title).join('|'))).slice(0, 16);
  let exec = plainSummary(d), by = 'regels';
  const prev = old ? js(old.data, {}) : {};
  if (prev.by === 'ai' && old!.hash === hash) { exec = prev.exec; by = 'ai'; }
  else if (useAi && d.st.length >= 3) {
    const src = d.st.slice(0, 14).map((s, i) => `${i + 1}. ${s.title}. ${s.ai_status === 'klaar' ? s.summary : ''}`).join('\n').replace(/[<>]/g, ' ');
    const known = new Set(numbers(src));
    const text = (await ask(c, reportPrompt, `<bron>\n${src}\n</bron>`, 700)).replace(/<think>[\s\S]*?<\/think>/g, '');
    const paras = text.split(/\n\s*\n/).map((p) => plain(p).split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý])/).filter((x) => numbers(x).every((n) => known.has(n))).join(' ')).filter((p) => p.length > 30);
    if (paras.join(' ').length > 150) { exec = paras.join('\n\n'); by = 'ai'; }
  }
  const { st, ...rest } = d;
  c.all('INSERT INTO reports VALUES (?,?,?,?,?) ON CONFLICT(week) DO UPDATE SET data=excluded.data, final=excluded.final, hash=excluded.hash, at=excluded.at', week, JSON.stringify({ ...rest, exec, by }), final ? 1 : 0, hash, Date.now());
  c.changed();
}
async function reports(c: Ctx): Promise<boolean> {
  const now = Date.now(), today = localDay(now), cur = isoWeek(today), ai = aiReady(c);
  // De vorige week wordt maandagochtend vanaf 06:00 uur definitief.
  const cutoff = localHour(now) >= 6 ? mondayOf(today) : addDays(mondayOf(today), today === mondayOf(today) ? -7 : 0);
  const first = c.one('SELECT MIN(day) d FROM stories WHERE hidden=0')?.d;
  if (!first) return false;
  try {
    const r = c.one('SELECT at,hash FROM reports WHERE week=?', cur);
    if (!r || now - r.at > 4 * 60 * MIN) { await buildReport(c, cur, false, ai); return true; }
    for (let m = addDays(mondayOf(today), -7), i = 0; m >= mondayOf(first) && i < 60; m = addDays(m, -7), i++) {
      const w = isoWeek(m), r = c.one('SELECT final,at FROM reports WHERE week=?', w);
      if (r?.final || addDays(m, 7) > cutoff) continue;
      const open = c.one("SELECT COUNT(*) n FROM stories WHERE day BETWEEN ? AND ? AND hidden=0 AND ai_status='pending'", m, addDays(m, 6))!.n;
      const age = Math.round((Date.parse(today) - Date.parse(m)) / DAY);
      if (r && open && age < 21 && now - r.at < 12 * 60 * MIN) continue;
      await buildReport(c, w, age >= 21 || !open || i === 0, ai);
      return true;
    }
  } catch (e) { pause(c, e, 'weekrapport'); }
  return false;
}
/** Terugkerende conclusies per model, alleen bij minstens drie onafhankelijke tests met inhoud. */
async function overview(c: Ctx): Promise<boolean> {
  if (!aiReady(c)) return false;
  for (const m of c.models()) {
    const rv = c.all("SELECT s.id,s.title,r.conclusion,r.pros,r.cons FROM story_models x JOIN stories s ON s.id=x.story_id JOIN reviews r ON r.story_id=s.id WHERE x.model=? AND s.independent_review=1 AND s.hidden=0 AND (r.pros<>'[]' OR r.cons<>'[]') ORDER BY s.first_at DESC LIMIT 20", m.id);
    const old = c.one('SELECT reviews,at FROM model_overviews WHERE model=?', m.id);
    if (rv.length < 3 || (old && (old.reviews === rv.length || Date.now() - old.at < DAY))) continue;
    try {
      const src = rv.map((r, i) => `${i + 1}. ${r.title} | plus: ${js(r.pros).join('; ')} | min: ${js(r.cons).join('; ')} | conclusie: ${r.conclusion}`).join('\n').replace(/[<>]/g, ' ');
      const j = parseJson(await ask(c, overviewPrompt, `Model: ${m.name}\n<bron>\n${src}\n</bron>`, 900)) || {};
      const known = new Set(numbers(src)), out: any = {};
      for (const k of ['geprezen', 'bekritiseerd', 'verschillen', 'kansen']) out[k] = (Array.isArray(j[k]) ? j[k] : []).map((x: any) => ({ punt: plain(String(x?.punt ?? ''), 220), ids: [...new Set((Array.isArray(x?.tests) ? x.tests : []).map((n: any) => rv[Number(n) - 1]?.id).filter(Boolean))] })).filter((x: any) => x.punt && x.ids.length >= 2 && numbers(x.punt).every((n) => known.has(n))).slice(0, 6);
      c.all('INSERT INTO model_overviews VALUES (?,?,?,?) ON CONFLICT(model) DO UPDATE SET data=excluded.data, reviews=excluded.reviews, at=excluded.at', m.id, JSON.stringify(out), rv.length, Date.now());
      c.changed();
      return true;
    } catch (e) { pause(c, e, 'modeloverzicht'); return false; }
  }
  return false;
}
export { DEFAULTS, marks };
