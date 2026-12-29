// API: openbaar alleen-lezen, plus afgeschermd beheer.
import type { NewsHub } from './hub.ts';
import { DEFAULTS, KNOWN, marks, type Row } from './db.ts';
import { addDays, domainOf, fold, isDay, isoWeek, localDay, mondayOf, plain, safeUrl, sha, tokens, weekStart } from './text.ts';
import { compare, type Item } from './cluster.ts';
import { isLand, lands, LAND_SQL } from './region.ts';
import { aiReady, isTest, js, mergeStories, refresh, setTags, weekData } from './pipeline.ts';
import { clamp, learn, rank, readInstruction, SIGNAL, decay, type Candidate, type Signal, type Taste } from './recommend.ts';
import { chat, instructionPrompt, parseJson } from './ai.ts';

class Bad extends Error { status: number; constructor(m: string, s = 400) { super(m); this.status = s; } }
const HEAD = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (o: any, status = 200, h: Record<string, string> = {}) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers: { ...HEAD, ...h } });
const DAY = 864e5;

export async function handle(c: NewsHub, req: Request): Promise<Response> {
  const u = new URL(req.url), p = u.pathname.slice(5);
  try {
    c.use('requests', 1);
    if (p === 'login') return await login(c, req);
    const locked = isPrivate(c);
    if (p === 'enter') return await enter(c, req, u);
    if (p === 'me') { const g = await guestOf(c, req); return json({ admin: await isAdmin(c, req), configured: c.password.length >= 12, private: locked, guest: !!g }); }
    // Op slot: alles wat hierna komt is alleen voor de beheerder en mensen met de toegangscode.
    if (locked && !p.startsWith('admin/') && p !== 'logout' && !(await guestOf(c, req)) && !(await isAdmin(c, req))) throw new Bad('Vul eerst de toegangscode in', 401);
    if (p === 'photo') {
      if (req.method !== 'GET') throw new Bad('Alleen lezen', 405);
      const f = c.one('SELECT data,mime FROM photos WHERE ok=1 AND model=?', (u.searchParams.get('m') || '').slice(0, 30));
      if (!f) throw new Bad('Geen foto', 404);
      return new Response(f.data, { headers: { ...HEAD, 'Content-Type': f.mime, 'Cache-Control': 'private, max-age=604800' } });
    }
    if (p === 'votes' || p === 'vote') return await votes(c, req, u, p);
    if (p === 'visit') return await visit(c, req, u);
    if (p.startsWith('admin/') || p === 'logout') {
      if (!(await isAdmin(c, req))) throw new Bad('Niet ingelogd', 401);
      if (req.method === 'POST') sameOrigin(req, u);
      if (p === 'logout') { c.all('DELETE FROM sessions WHERE hash=?', await sha(cookie(req) + c.password)); return json({ ok: true }, 200, { 'Set-Cookie': cook('', 0) }); }
      return await admin(c, req, u, p.slice(6));
    }
    if (req.method !== 'GET') throw new Bad('Alleen lezen', 405);
    const key = u.pathname + u.search, hit = c.cache.get(key), now = Date.now();
    const extra: Record<string, string> = locked ? { 'X-VMI-Private': '1' } : {};
    const heavy = /^(model|analytics)$/.test(p) || u.searchParams.has('q');
    if (hit && ((hit.v === c.version && now - hit.t < 600000) || (heavy && now - hit.t < 900000))) return json(hit.body, 200, extra);
    const body = JSON.stringify(open(c, u.searchParams, p));
    c.cache.set(key, { v: c.version, t: now, body });
    return json(body, 200, extra);
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status);
    c.error('api ' + p.slice(0, 40), e);
    return json({ error: 'Er ging iets mis. Probeer het later opnieuw.' }, 500);
  }
}

// ---------- Inloggen ----------
const cookie = (r: Request) => /(?:^|;\s*)vmi=([a-f0-9]{64})/.exec(r.headers.get('Cookie') || '')?.[1] ?? '';
const cook = (v: string, age: number) => `vmi=${v}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
async function isAdmin(c: NewsHub, r: Request): Promise<boolean> {
  const t = cookie(r);
  return !!t && !!c.password && !!c.one('SELECT 1 x FROM sessions WHERE hash=? AND expires>?', await sha(t + c.password), Date.now());
}
function sameOrigin(req: Request, u: URL): void {
  const o = req.headers.get('Origin');
  if (req.headers.get('X-VMI') !== '1' || (o && o !== u.origin && !o.endsWith('://' + u.host))) throw new Bad('Verzoek geweigerd', 403);
}
async function body(req: Request): Promise<any> {
  const t = await req.text();
  if (t.length > 50000) throw new Bad('Te veel gegevens', 413);
  try { const j = JSON.parse(t || '{}'); if (j && typeof j === 'object') return j; } catch { /* hieronder */ }
  throw new Bad('Ongeldige gegevens');
}
async function login(c: NewsHub, req: Request): Promise<Response> {
  if (req.method !== 'POST') throw new Bad('Alleen POST', 405);
  sameOrigin(req, new URL(req.url));
  if (c.password.length < 12) throw new Bad('Beheer staat uit: stel in Cloudflare eerst het geheim ADMIN_PASSWORD in (minstens 12 tekens).', 503);
  const now = Date.now(), ip = (await sha('ip' + (req.headers.get('CF-Connecting-IP') || ''))).slice(0, 16);
  c.all('DELETE FROM login_fails WHERE at<?', now - 15 * 60000);
  const f = c.one('SELECT COUNT(*) total, SUM(ip=?) mine FROM login_fails', ip)!;
  if (f.mine >= 5 || f.total >= 40) throw new Bad('Te veel pogingen. Wacht een kwartier.', 429);
  const { password } = await body(req);
  const [a, b] = await Promise.all([sha('pw' + String(password ?? '')), sha('pw' + c.password)]);
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (diff) { c.all('INSERT INTO login_fails VALUES (?,?)', ip, now); throw new Bad('Onjuist wachtwoord', 401); }
  const t = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
  c.all('DELETE FROM sessions WHERE expires<?', now);
  c.all('INSERT INTO sessions VALUES (?,?)', await sha(t + c.password), now + 30 * DAY);
  return json({ ok: true }, 200, { 'Set-Cookie': cook(t, 30 * 86400) });
}

// ---------- Gedeelde toegangscode en stemmen ----------
const codeOf = (c: NewsHub) => c.get('access_code');
const isPrivate = (c: NewsHub) => codeOf(c).length > 0;
const plainCode = (x: unknown) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, '');
/** Anoniem kenmerk van een browser met geldige code. Een nieuwe code maakt alle oude kenmerken ongeldig. */
async function guestOf(c: NewsHub, r: Request): Promise<string | null> {
  const t = /(?:^|;\s*)vmig=([a-f0-9]{64})/.exec(r.headers.get('Cookie') || '')?.[1];
  if (!t || !codeOf(c)) return null;
  const h = await sha('gast' + t);
  return c.one('SELECT 1 x FROM guests WHERE hash=? AND code=?', h, (await sha('code' + codeOf(c))).slice(0, 32)) ? h.slice(0, 24) : null;
}
async function enter(c: NewsHub, req: Request, u: URL): Promise<Response> {
  if (req.method !== 'POST') throw new Bad('Alleen POST', 405);
  sameOrigin(req, u);
  if (!isPrivate(c)) throw new Bad('Er is geen toegangscode ingesteld', 400);
  const now = Date.now(), ip = (await sha('code-ip' + (req.headers.get('CF-Connecting-IP') || ''))).slice(0, 16);
  c.all('DELETE FROM login_fails WHERE at<?', now - 15 * 60000);
  if (c.one('SELECT COUNT(*) n FROM login_fails WHERE ip=?', ip)!.n >= 15) throw new Bad('Te veel pogingen. Wacht een kwartier.', 429);
  const [a, b] = await Promise.all([sha('c' + plainCode((await body(req)).code)), sha('c' + codeOf(c))]);
  if (a !== b) { c.all('INSERT INTO login_fails VALUES (?,?)', ip, now); throw new Bad('Deze code klopt niet', 401); }
  const t = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
  c.all('DELETE FROM guests WHERE at<?', now - 365 * DAY);
  c.all('INSERT INTO guests VALUES (?,?,?)', await sha('gast' + t), (await sha('code' + codeOf(c))).slice(0, 32), now);
  return json({ ok: true }, 200, { 'Set-Cookie': `vmig=${t}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${365 * 86400}` });
}
async function votes(c: NewsHub, req: Request, u: URL, p: string): Promise<Response> {
  const me = (await guestOf(c, req)) ?? ((await isAdmin(c, req)) ? 'beheerder' : null);
  if (p === 'vote') {
    if (req.method !== 'POST') throw new Bad('Alleen POST', 405);
    sameOrigin(req, u);
    if (!me) throw new Bad('Stemmen kan alleen met de toegangscode', 401);
    const b = await body(req), id = Number(b.id) || 0;
    if (![1, -1, 0].includes(b.v) || !c.one('SELECT 1 x FROM stories WHERE id=? AND hidden=0', id)) throw new Bad('Ongeldige stem');
    if (b.v === 0) c.all('DELETE FROM team_votes WHERE story_id=? AND guest=?', id, me);
    else c.all('INSERT INTO team_votes VALUES (?,?,?,?) ON CONFLICT(story_id,guest) DO UPDATE SET v=excluded.v, at=excluded.at', id, me, b.v, Date.now());
    for (const k of c.cache.keys()) if (k.startsWith('/api/team')) c.cache.delete(k);
    const n = c.one('SELECT COALESCE(SUM(v=1),0) up, COALESCE(SUM(v=-1),0) down FROM team_votes WHERE story_id=?', id)!;
    return json({ ok: true, v: b.v, up: n.up, down: n.down });
  }
  const counts: Record<number, [number, number]> = {}, mine: Record<number, number> = {};
  for (const r of c.all('SELECT story_id s, SUM(v=1) up, SUM(v=-1) down FROM team_votes WHERE at>? GROUP BY story_id', Date.now() - 90 * DAY)) counts[r.s] = [r.up, r.down];
  if (me) for (const r of c.all('SELECT story_id s, v FROM team_votes WHERE guest=? AND at>?', me, Date.now() - 90 * DAY)) mine[r.s] = r.v;
  return json({ can: !!me, counts, mine });
}
/** Wat het hele team samen interessant vindt. Meer stemmers betekent niet dat het sneller doorslaat. */
function teamProfile(c: NewsHub) {
  const now = Date.now(), rows = c.all('SELECT story_id s, guest g, v, at FROM team_votes WHERE at>? ORDER BY at DESC LIMIT 5000', now - 365 * DAY);
  const scale = Math.sqrt(Math.max(1, new Set(rows.map((r) => r.g)).size)), keys = new Map<number, string[]>();
  const put = (l: Row[]) => { for (const x of l) { const a = keys.get(x.s); if (a) a.push(x.k); else keys.set(x.s, [x.k]); } };
  const src = 'SELECT story_id FROM team_votes';
  put(c.all(`SELECT id s, 'cat:'||category k FROM stories WHERE id IN (${src})`)); put(c.all(`SELECT story_id s, 'cat:'||tag k FROM story_tags WHERE story_id IN (${src})`)); put(c.all(`SELECT story_id s, 'model:'||model k FROM story_models WHERE story_id IN (${src})`));
  const learned = learn(rows.map((r) => ({ type: 'stem', at: r.at, keys: keys.get(r.s) || [], w: (r.v * 4) / scale })), now), net = new Map<number, number>();
  for (const r of rows) net.set(r.s, (net.get(r.s) || 0) + r.v * decay(r.at, now));
  const top = [...net].filter(([, v]) => Math.abs(v) >= 0.4).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 80);
  const vecs = new Map<number, any>(top.length ? c.all(`SELECT id,vec FROM stories WHERE id IN (${marks(top.length)})`, ...top.map((t) => t[0])).map((r) => [r.id, r.vec]) : []);
  const taste: Taste[] = top.map(([id, v]) => ({ vec: vecs.get(id) ? new Int8Array(vecs.get(id)) : null, keys: keys.get(id) || [], weight: v * 4 }));
  return { learned, taste, net, votes: rows.length, voters: new Set(rows.map((r) => r.g)).size };
}
function candidates(c: NewsHub, since: number): Candidate[] {
  const comm = new Set(c.models().filter((m) => m.commercial).map((m) => m.id));
  const rows = c.all('SELECT id,category,importance,quality,first_at,vec FROM stories WHERE hidden=0 AND first_at>? ORDER BY first_at DESC LIMIT 700', since);
  const by = (sql: string) => { const m = new Map<number, string[]>(); for (const r of c.all(sql, since)) m.set(r.s, [...(m.get(r.s) || []), r.k]); return m; };
  const tags = by('SELECT x.story_id s,x.tag k FROM stories t JOIN story_tags x ON x.story_id=t.id WHERE t.first_at>?'), mods = by('SELECT x.story_id s,x.model k FROM stories t JOIN story_models x ON x.story_id=t.id WHERE t.first_at>?'), doms = by('SELECT x.story_id s,x.domain k FROM stories t JOIN publications x ON x.story_id=t.id WHERE t.first_at>?');
  return rows.map((r) => { const m = mods.get(r.id) || []; return { id: r.id, category: r.category, tags: tags.get(r.id) || [], models: m, domains: doms.get(r.id) || [], importance: r.importance, quality: r.quality, at: r.first_at, vec: r.vec ? new Int8Array(r.vec) : null, commercial: m.length > 0 && m.every((x) => comm.has(x)) }; });
}
const weights = (c: NewsHub) => ({ interest: c.num('w_interest'), similar: c.num('w_similar'), importance: c.num('w_importance'), recency: c.num('w_recency'), quality: c.num('w_quality') });

// ---------- Anonieme bezoekteller: alleen aantallen per dag en onderdeel, niets over de bezoeker ----------
const PAGES = ['dag', 'week', 'alles', 'zoek', 'reviews', 'modellen', 'model', 'rapporten', 'archief', 'analytics', 'verhaal'];
async function visit(c: NewsHub, req: Request, u: URL): Promise<Response> {
  if (req.method !== 'POST') throw new Bad('Alleen POST', 405);
  sameOrigin(req, u);
  const b = await body(req);
  if (!PAGES.includes(b.page)) throw new Bad('Onbekend onderdeel');
  // De beheerder telt zichzelf niet mee.
  if (await isAdmin(c, req)) return json({ ok: true, skipped: true });
  const add = (m: string) => c.all('INSERT INTO usage VALUES (?,?,1) ON CONFLICT(day,metric) DO UPDATE SET value=value+1', c.today(), 'bezoek:' + m);
  add(b.page);
  if (b.first === true) add('totaal');
  return json({ ok: true });
}

// ---------- Openbaar ----------
const COLS = 'id,title,title_src,summary,facts,why,note,category,region,kind,official,independent_review,importance,sentiment,sentiment_why,basis,day,first_at,last_at,pubs,parent_id,ai_status,ai_model';
function hydrate(c: NewsHub, rows: Row[]): any[] {
  const out: any[] = [];
  for (let i = 0; i < rows.length; i += 90) {
    const part = rows.slice(i, i + 90), ids = part.map((r) => r.id), m = marks(ids.length);
    const group = (q: string) => { const g = new Map<number, Row[]>(); for (const r of c.all(q, ...ids)) { const a = g.get(r.story_id); if (a) a.push(r); else g.set(r.story_id, [r]); } return g; };
    const pubs = group(`SELECT id,story_id,url,title,publisher,domain,lang,region,published_at,date_known,official FROM publications WHERE story_id IN (${m}) ORDER BY quality DESC, published_at`);
    const tags = group(`SELECT story_id,tag FROM story_tags WHERE story_id IN (${m})`), mods = group(`SELECT story_id,model FROM story_models WHERE story_id IN (${m})`), revs = group(`SELECT * FROM reviews WHERE story_id IN (${m})`);
    for (const r of part) {
      const rv = revs.get(r.id)?.[0];
      out.push({ ...r, lands: [...new Set((pubs.get(r.id) || []).flatMap((x) => lands(x.domain, x.lang)))], facts: js(r.facts), publications: (pubs.get(r.id) || []).map(({ story_id, ...x }) => x), tags: (tags.get(r.id) || []).map((t) => t.tag), models: (mods.get(r.id) || []).map((t) => t.model), review: rv && r.independent_review ? { ...rv, pros: js(rv.pros), cons: js(rv.cons), aspects: js(rv.aspects, {}) } : null });
    }
  }
  return out;
}
function filters(c: NewsHub, q: URLSearchParams): { sql: string; bind: any[] } {
  const w = ['s.hidden=0'], b: any[] = [], g = (k: string) => (q.get(k) || '').slice(0, 80);
  if (g('cat')) { w.push('(s.category=? OR s.id IN (SELECT story_id FROM story_tags WHERE tag=?))'); b.push(g('cat'), g('cat')); }
  if (g('model')) { w.push('s.id IN (SELECT story_id FROM story_models WHERE model=?)'); b.push(g('model')); }
  if (g('source')) { w.push('EXISTS (SELECT 1 FROM publications p WHERE p.story_id=s.id AND p.domain=?)'); b.push(g('source')); }
  const land = q.get('land');
  if (isLand(land)) w.push(`EXISTS (SELECT 1 FROM publications p WHERE p.story_id=s.id AND ${LAND_SQL[land]})`);
  if (g('sentiment')) { w.push('s.sentiment=?'); b.push(g('sentiment')); }
  if (g('review') === '1') w.push('s.independent_review=1');
  if (g('powertrain')) { w.push('s.id IN (SELECT story_id FROM reviews WHERE powertrain=?)'); b.push(g('powertrain')); }
  if (g('q')) {
    const words = fold(g('q')).split(/[^a-z0-9]+/).filter(Boolean).slice(0, 8);
    if (!words.length) w.push('0'); else { w.push('s.id IN (SELECT rowid FROM search WHERE search MATCH ?)'); b.push(words.map((x) => `"${x}"*`).join(' ')); }
  }
  for (const [k, op] of [['from', '>='], ['to', '<=']]) if (q.get(k)) { if (!isDay(q.get(k))) throw new Bad('Ongeldige datum'); w.push(`s.day${op}?`); b.push(q.get(k)); }
  return { sql: w.join(' AND '), bind: b };
}
function open(c: NewsHub, q: URLSearchParams, p: string): any {
  const today = c.today();
  if (p === 'status') {
    const photos = new Map(c.all('SELECT model,at,author,license,license_url,page FROM photos WHERE ok=1').map(({ model, ...x }) => [model, x]));
    const first = c.one('SELECT MIN(day) d FROM stories WHERE hidden=0')?.d ?? null, tot = c.agg('totals', () => {
      const n = c.one('SELECT COUNT(*) s, COALESCE(SUM(pubs),0) p FROM stories WHERE hidden=0')!;
      c.set('agg_n', n.s);
      return { s: n.s as number, p: n.p as number, sources: c.all('SELECT domain, MAX(publisher) name, COUNT(*) n FROM publications GROUP BY domain ORDER BY n DESC LIMIT 80') };
    });
    return { today, week: isoWeek(today), lastUpdate: c.num('last_update') || null, startedAt: c.num('started_at'), firstDay: first, stories: tot.s, publications: tot.p, defaultView: c.get('default_view'), pending: c.one("SELECT COUNT(*) n FROM stories INDEXED BY stories_ai WHERE ai_status='pending' AND hidden=0")!.n,
      busy: !!c.one("SELECT 1 x FROM jobs WHERE status='bezig'"), categories: c.all('SELECT id,name FROM categories WHERE active=1 ORDER BY sort'), models: c.models().map((m) => ({ id: m.id, name: m.name, commercial: m.commercial, photo: photos.get(m.id) ?? null })),
      sources: tot.sources };
  }
  if (p === 'days') {
    const from = q.get('from'), to = q.get('to');
    if (!isDay(from) || !isDay(to) || Date.parse(to) - Date.parse(from) > 62 * DAY) throw new Bad('Ongeldige periode');
    return { days: Object.fromEntries(c.all(`SELECT day, COUNT(*) n FROM stories s WHERE hidden=0 AND day BETWEEN ? AND ?${isLand(q.get('land')) ? ` AND EXISTS (SELECT 1 FROM publications p WHERE p.story_id=s.id AND ${LAND_SQL[q.get('land') as 'nl']})` : ''} GROUP BY day`, from, to).map((r) => [r.day, r.n])) };
  }
  if (p === 'stories') {
    const f = filters(c, q), day = q.get('day'), sort = q.get('sort') === 'waarde';
    if (day) {
      if (!isDay(day)) throw new Bad('Ongeldige datum');
      const rows = c.all(`SELECT ${COLS} FROM stories s WHERE ${f.sql} AND s.day=? ORDER BY ${sort ? 'importance DESC,' : ''} first_at DESC, id DESC LIMIT 400`, ...f.bind, day);
      return { stories: hydrate(c, rows), next: null };
    }
    const cur = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(q.get('cursor') || ''), n = 40;
    let rows: Row[], next: string | null = null;
    if (sort) {
      const off = cur ? Number(cur[1]) : 0;
      rows = c.all(`SELECT ${COLS} FROM stories s WHERE ${f.sql} ORDER BY importance DESC, first_at DESC, id DESC LIMIT ? OFFSET ?`, ...f.bind, n + 1, Math.min(off, 5000));
      if (rows.length > n) next = `${off + n}.0`;
    } else {
      rows = c.all(`SELECT ${COLS} FROM stories s WHERE ${f.sql}${cur ? ' AND (first_at<? OR (first_at=? AND id<?))' : ''} ORDER BY first_at DESC, id DESC LIMIT ?`, ...f.bind, ...(cur ? [+cur[1], +cur[1], +cur[2]] : []), n + 1);
      if (rows.length > n) next = `${rows[n - 1].first_at}.${rows[n - 1].id}`;
    }
    return { stories: hydrate(c, rows.slice(0, n)), next };
  }
  if (p === 'story') { const r = c.all(`SELECT ${COLS} FROM stories WHERE hidden=0 AND id=?`, Number(q.get('id')) || 0); if (!r.length) throw new Bad('Verhaal niet gevonden', 404); return { story: hydrate(c, r)[0] }; }
  if (p === 'report') {
    const w = q.get('week') || isoWeek(today), start = weekStart(w);
    if (!start) throw new Bad('Ongeldige week');
    const live = weekData(c, w), rep = c.one('SELECT data,final,at FROM reports WHERE week=?', w), saved = rep ? js(rep.data, {}) : {};
    const { st, ...d } = rep?.final ? { ...live, top: saved.top, sections: saved.sections } : live;
    const rows = c.all(`SELECT ${COLS} FROM stories s WHERE day BETWEEN ? AND ? AND hidden=0 ORDER BY first_at DESC, id DESC LIMIT 800`, d.from, d.to);
    return { ...d, exec: saved.exec ?? '', by: saved.by ?? '', at: rep?.at ?? null, final: !!rep?.final, ongoing: w === isoWeek(today), stories: hydrate(c, rows) };
  }
  if (p === 'reports') return c.agg('reports', () => {
    const first = c.one('SELECT MIN(day) d FROM stories WHERE hidden=0')?.d;
    const by = new Map<string, any>();
    for (const r of c.all('SELECT day, COUNT(*) n, SUM(pubs) p, SUM(independent_review) r FROM stories WHERE hidden=0 GROUP BY day')) { const w = isoWeek(r.day), x = by.get(w) || { week: w, from: mondayOf(r.day), to: addDays(mondayOf(r.day), 6), stories: 0, publications: 0, reviews: 0 }; x.stories += r.n; x.publications += r.p; x.reviews += r.r; by.set(w, x); }
    const fin = new Map(c.all('SELECT week,final FROM reports').map((r) => [r.week, r.final]));
    return { first, startedDay: localDay(c.num('started_at')), weeks: [...by.values()].map((x) => ({ ...x, final: !!fin.get(x.week), ongoing: x.week === isoWeek(today) })).sort((a, b) => (a.week < b.week ? 1 : -1)) };
  });
  if (p === 'team') {
    const now = Date.now(), t = teamProfile(c);
    if (!t.votes) return { votes: 0, voters: 0, stories: [] };
    const l = rank(candidates(c, now - 21 * DAY), new Map([['cat:bedrijfswagens', 50]]), t.learned, t.taste, weights(c), now, c.num('explore_every')).slice(0, 40);
    const st = new Map(l.length ? hydrate(c, c.all(`SELECT ${COLS} FROM stories WHERE id IN (${marks(l.length)})`, ...l.map((x) => x.id))).map((x) => [x.id, x]) : []);
    return { votes: t.votes, voters: t.voters, stories: l.map((x) => ({ ...st.get(x.id), pick: x.why })) };
  }
  if (p === 'models') return c.agg('models', () => ({ models: c.all('SELECT m.id,m.name,m.commercial,COUNT(s.id) stories,COALESCE(SUM(s.independent_review),0) reviews,MAX(s.day) latest FROM models m LEFT JOIN story_models x ON x.model=m.id LEFT JOIN stories s ON s.id=x.story_id AND s.hidden=0 WHERE m.active=1 GROUP BY m.id ORDER BY m.sort') }));
  if (p === 'model') {
    const m = c.models().find((x) => x.id === q.get('id'));
    if (!m) throw new Bad('Model niet gevonden', 404);
    const rows = c.all(`SELECT ${COLS} FROM stories s WHERE hidden=0 AND id IN (SELECT story_id FROM story_models WHERE model=?) ORDER BY first_at DESC LIMIT 150`, m.id), o = c.one('SELECT data,reviews,at FROM model_overviews WHERE model=?', m.id);
    return { id: m.id, name: m.name, stories: hydrate(c, rows), overview: o ? { ...js(o.data, {}), reviews: o.reviews, at: o.at } : null };
  }
  if (p === 'analytics') {
    const from = addDays(today, -83);
    const count = (sql: string) => c.all(sql, from);
    return { from, to: today, startedDay: localDay(c.num('started_at')),
      days: count('SELECT day, COUNT(*) stories, SUM(pubs) publications, SUM(independent_review) reviews FROM stories WHERE hidden=0 AND day>=? GROUP BY day ORDER BY day'),
      sentiment: count("SELECT sentiment k, COUNT(*) n FROM stories WHERE hidden=0 AND official=0 AND ai_status='klaar' AND day>=? GROUP BY sentiment ORDER BY n DESC"),
      models: count('SELECT x.model k, COUNT(*) n FROM stories s JOIN story_models x ON x.story_id=s.id WHERE s.hidden=0 AND s.day>=? GROUP BY x.model ORDER BY n DESC LIMIT 12'),
      topics: count('SELECT category k, COUNT(*) n FROM stories WHERE hidden=0 AND day>=? GROUP BY category ORDER BY n DESC LIMIT 12'),
      sources: count('SELECT MAX(p.publisher) k, COUNT(*) n FROM stories s JOIN publications p ON p.story_id=s.id WHERE s.hidden=0 AND s.day>=? GROUP BY p.domain ORDER BY n DESC LIMIT 15'),
      regions: count('SELECT p.region k, COUNT(*) n FROM stories s JOIN publications p ON p.story_id=s.id WHERE s.hidden=0 AND s.day>=? GROUP BY p.region') };
  }
  throw new Bad('Niet gevonden', 404);
}

// ---------- Persoonlijk profiel (alleen beheerder) ----------
function profile(c: NewsHub) {
  const now = Date.now();
  const prefs = new Map<string, number>(c.all('SELECT kind,key,value FROM prefs').map((r) => [r.kind + ':' + r.key, r.value]));
  const keysOf = new Map<number, string[]>();
  const add = (rows: Row[]) => { for (const r of rows) { const a = keysOf.get(r.s); if (a) a.push(r.k); else keysOf.set(r.s, [r.k]); } };
  const src = 'SELECT story_id FROM interactions WHERE story_id IS NOT NULL UNION SELECT story_id FROM feedback';
  add(c.all(`SELECT id s, 'cat:'||category k FROM stories WHERE id IN (${src})`));
  add(c.all(`SELECT story_id s, 'model:'||model k FROM story_models WHERE story_id IN (${src})`));
  const raw = [...c.all('SELECT type,story_id,ref,at FROM interactions WHERE at>? ORDER BY at DESC LIMIT 5000', now - 365 * DAY), ...c.all('SELECT type,story_id,\'\' ref,at FROM feedback')];
  const signals: Signal[] = raw.map((r) => ({ type: r.type, at: r.at, keys: r.story_id ? [...(keysOf.get(r.story_id) || []), ...(r.type === 'click' && r.ref ? ['src:' + r.ref] : [])] : r.ref ? [r.ref] : [] }));
  const learned = c.get('personalisation') === '1' ? learn(signals, now) : new Map<string, number>();
  // Smaak: per verhaal de som van alle signalen, sterkste eerst.
  const w = new Map<number, number>();
  for (const r of raw) if (r.story_id) w.set(r.story_id, (w.get(r.story_id) || 0) + (SIGNAL[r.type] || 0) * decay(r.at, now));
  const top = [...w].filter(([, v]) => Math.abs(v) >= 1.5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 80);
  const vecs = new Map<number, any>(top.length ? c.all(`SELECT id,vec FROM stories WHERE id IN (${marks(top.length)})`, ...top.map((t) => t[0])).map((r) => [r.id, r.vec]) : []);
  const taste: Taste[] = c.get('personalisation') === '1' ? top.map(([id, weight]) => ({ vec: vecs.get(id) ? new Int8Array(vecs.get(id)) : null, keys: keysOf.get(id) || [], weight })) : [];
  return { prefs, learned, taste };
}
function logInterest(c: NewsHub): void {
  const { prefs, learned } = profile(c), day = c.today();
  for (const [k, v] of prefs) if (k.startsWith('cat:')) c.all('INSERT INTO interest_log VALUES (?,?,?) ON CONFLICT(day,key) DO UPDATE SET value=excluded.value', day, k, clamp(v + (learned.get(k) ?? 0)));
}
const withFeedback = (c: NewsHub, st: any[]) => { const f = new Map<number, string[]>(); for (const r of c.all('SELECT story_id,type FROM feedback')) f.set(r.story_id, [...(f.get(r.story_id) || []), r.type]); return st.map((s) => ({ ...s, feedback: f.get(s.id) || [] })); };

// ---------- Beheer ----------
async function admin(c: NewsHub, req: Request, u: URL, p: string): Promise<Response> {
  const q = u.searchParams, now = Date.now();
  if (req.method === 'GET') {
    if (p === 'foryou') {
      const { prefs, learned, taste } = profile(c), cand = candidates(c, now - 21 * DAY);
      const no = new Set(c.all("SELECT story_id FROM feedback WHERE type='nietrelevant'").map((r) => r.story_id));
      const r = rank(cand.filter((x) => !no.has(x.id)), prefs, learned, taste, weights(c), now, c.num('explore_every')).slice(0, 60);
      if (!r.length) return json({ stories: [], enabled: c.get('personalisation') === '1' });
      const st = new Map(hydrate(c, c.all(`SELECT ${COLS} FROM stories WHERE id IN (${marks(r.length)})`, ...r.map((x) => x.id))).map((s) => [s.id, s]));
      return json({ enabled: c.get('personalisation') === '1', stories: withFeedback(c, r.map((x) => ({ ...st.get(x.id), score: Math.round(x.score * 100), pick: x.why, parts: x.parts }))) });
    }
    if (p === 'favorites') return json({ stories: withFeedback(c, hydrate(c, c.all(`SELECT ${COLS} FROM stories WHERE id IN (SELECT story_id FROM feedback WHERE type='opslaan') ORDER BY first_at DESC LIMIT 300`))) });
    if (p === 'feedback') { const f: Record<number, string[]> = {}; for (const r of c.all('SELECT story_id,type FROM feedback')) (f[r.story_id] ??= []).push(r.type); return json({ feedback: f }); }
    if (p === 'interests') {
      const { prefs, learned } = profile(c);
      const item = (kind: string, id: string, name: string, d: number) => { const k = kind + ':' + id, b = prefs.get(k) ?? d, l = learned.get(k) ?? 0; return { id, name, base: b, learned: l, score: Math.round(clamp(b + l)) }; };
      return json({ enabled: c.get('personalisation') === '1', categories: c.all('SELECT id,name FROM categories WHERE active=1 ORDER BY sort').map((x) => item('cat', x.id, x.name, 50)), models: c.models().map((m) => item('model', m.id, m.name, 50)),
        sources: c.all("SELECT ref domain, COUNT(*) n FROM interactions WHERE type='click' GROUP BY ref ORDER BY n DESC LIMIT 10").map((s) => ({ name: KNOWN[s.domain]?.[0] ?? s.domain, n: s.n })),
        recent: c.all('SELECT f.type,f.at,s.title,s.id FROM feedback f JOIN stories s ON s.id=f.story_id ORDER BY f.at DESC LIMIT 20'), log: c.all("SELECT day,key,value FROM interest_log WHERE day>=? ORDER BY day", addDays(c.today(), -90)),
        signals: c.one('SELECT COUNT(*) n FROM interactions')!.n, instruction: c.get('instruction') });
    }
    if (p === 'sources') return json({ sources: c.all('SELECT * FROM sources WHERE once=0 ORDER BY kind=\'rss\' DESC, region DESC, name'), backfill: c.one('SELECT COUNT(*) total, SUM(last_success IS NOT NULL) ok, SUM(active) open FROM sources WHERE once=1'), models: c.all('SELECT * FROM models ORDER BY sort') });
    if (p === 'duplicates') {
      const rows = c.all('SELECT id,title,title_src,category,first_at,kind,vec,pubs FROM stories WHERE hidden=0 AND first_at>? ORDER BY first_at DESC LIMIT 400', now - 10 * DAY), mods = new Map<number, string[]>();
      for (const r of c.all('SELECT x.story_id s,x.model m FROM stories t JOIN story_models x ON x.story_id=t.id WHERE t.first_at>?', now - 10 * DAY)) mods.set(r.s, [...(mods.get(r.s) || []), r.m]);
      const it: Item[] = rows.map((r) => ({ tokens: tokens(r.title_src), nums: [], models: mods.get(r.id) || [], category: r.category, vec: r.vec ? new Int8Array(r.vec) : null, at: r.first_at, unique: isTest(r.kind) || r.kind === 'opinie' || r.kind === 'interview' }));
      const pairs: any[] = [];
      for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) { if (it[i].unique || it[j].unique) continue; const v = compare(it[i], it[j]); if (v.score >= (it[i].vec && it[j].vec ? 0.72 : 0.4)) pairs.push({ score: Math.round(v.score * 100), a: { id: rows[i].id, title: rows[i].title, pubs: rows[i].pubs }, b: { id: rows[j].id, title: rows[j].title, pubs: rows[j].pubs } }); }
      return json({ pairs: pairs.sort((a, b) => b.score - a.score).slice(0, 40), hidden: c.all('SELECT id,title,title_src,hidden_why,day FROM stories WHERE hidden=1 ORDER BY first_at DESC LIMIT 100'), corrections: c.all('SELECT type,a,b,at FROM corrections ORDER BY id DESC LIMIT 20'), bias: c.num('cluster_bias') });
    }
    if (p === 'system') return json({ jobs: c.all('SELECT id,trigger,started,finished,status,total,found,added,dups,errors,json_array_length(queue) open FROM jobs ORDER BY id DESC LIMIT 25'), errors: c.all('SELECT at,scope,message FROM errors ORDER BY id DESC LIMIT 60'), queue: ['pending', 'mislukt'].map((k) => ({ k, n: c.one('SELECT COUNT(*) n FROM stories INDEXED BY stories_ai WHERE ai_status=? AND hidden=0', k)!.n })).concat({ k: 'klaar', n: c.agg('done', () => c.one("SELECT COUNT(*) n FROM stories WHERE ai_status='klaar' AND hidden=0")!.n as number) }).filter((x) => x.n), lastUpdate: c.num('last_update'), gnewsPause: c.num('gnews_pause'), aiPause: c.num('ai_pause'), aiAvailable: !!c.ai });
    if (p === 'access') {
      const t = teamProfile(c), names = new Map<string, string>([...c.all('SELECT id,name FROM categories').map((x) => ['cat:' + x.id, x.name] as [string, string]), ...c.models().map((x) => ['model:' + x.id, x.name] as [string, string])]);
      return json({ code: codeOf(c), entered: codeOf(c) ? c.one('SELECT COUNT(*) n FROM guests WHERE code=?', (await sha('code' + codeOf(c))).slice(0, 32))!.n : 0, votes: t.votes, voters: t.voters, learned: [...t.learned].filter(([k, v]) => names.has(k) && Math.abs(v) >= 0.5).map(([k, v]) => ({ name: names.get(k), v })).sort((a, b) => b.v - a.v),
        top: c.all('SELECT s.id, s.title, SUM(v=1) up, SUM(v=-1) down FROM team_votes t JOIN stories s ON s.id=t.story_id GROUP BY s.id ORDER BY MAX(t.at) DESC LIMIT 25') });
    }
    if (p === 'visits') return json({ today: c.today(), rows: c.all("SELECT day, substr(metric,8) page, value n FROM usage WHERE day>=? AND metric LIKE 'bezoek:%' ORDER BY day", addDays(c.today(), -83)) });
    if (p === 'usage') {
      const today = new Date().toISOString().slice(0, 10), t = Object.fromEntries(c.all('SELECT metric,value FROM usage WHERE day=?', today).map((r) => [r.metric, r.value]));
      return json({ cost: 0, today: t, history: c.all('SELECT day,metric,value FROM usage WHERE day>=? ORDER BY day', addDays(today, -30)), storage: c.size(), pending: c.one("SELECT COUNT(*) n FROM stories INDEXED BY stories_ai WHERE ai_status='pending' AND hidden=0")!.n, publications: c.one('SELECT COUNT(*) n FROM publications')!.n, stories: c.one('SELECT COUNT(*) n FROM stories')!.n,
        limits: { neurons: 10000, budget: c.num('ai_daily_neurons'), requests: 100000, rows_read: 5e6, rows_written: 1e5, storage: 1e9, active_ms: 13000 / 0.128 * 1000 } });
    }
    if (p === 'settings') return json({ settings: Object.fromEntries(Object.keys(DEFAULTS).filter((k) => k !== 'access_code').map((k) => [k, c.get(k)])), categories: c.all('SELECT * FROM categories ORDER BY sort') });
    if (p === 'export') {
      const after = Number(q.get('after')) || 0, rows = c.all(`SELECT ${COLS} FROM stories WHERE id>? ORDER BY id LIMIT 500`, after);
      return json({ stories: hydrate(c, rows), next: rows.length === 500 ? rows[499].id : null });
    }
    throw new Bad('Niet gevonden', 404);
  }
  if (req.method !== 'POST') throw new Bad('Niet toegestaan', 405);
  const b = await body(req), id = Number(b.id) || 0, ok = (x: any = {}) => { c.changed(); return json({ ok: true, ...x }); };
  const need = (sid: number) => { const s = c.one('SELECT * FROM stories WHERE id=?', sid); if (!s) throw new Bad('Verhaal niet gevonden', 404); return s; };
  switch (p) {
    case 'refresh': return json({ ok: true, result: await c.tick(true) });
    case 'track': {
      if (c.get('personalisation') !== '1') return json({ ok: true, skipped: true });
      const day = c.today();
      for (const e of (Array.isArray(b.events) ? b.events : []).slice(0, 100)) {
        const t = String(e.type), sid = Number(e.id) || null, ref = String(e.ref ?? '').slice(0, 80);
        if (!['seen', 'open', 'click', 'filter'].includes(t) || (t !== 'filter' && !sid) || (t === 'filter' && !/^(cat|model):[a-z0-9]+$/.test(ref))) continue;
        // Uniek per dag: herhaald klikken telt niet dubbel. Een lege waarde telt in SQLite nooit als gelijk, dus filters krijgen verhaal 0.
        c.all('INSERT OR IGNORE INTO interactions(type,story_id,ref,day,at) VALUES (?,?,?,?,?)', t, sid ?? 0, t === 'seen' || t === 'open' ? '' : ref, day, now);
      }
      return json({ ok: true });
    }
    case 'feedback': {
      const t = String(b.type), opp: Record<string, string> = { relevant: 'nietrelevant', nietrelevant: 'relevant', meer: 'minder', minder: 'meer' };
      if (!['relevant', 'nietrelevant', 'meer', 'minder', 'opslaan', 'belangrijk'].includes(t)) throw new Bad('Onbekende feedback');
      need(id);
      if (b.on === false) c.all('DELETE FROM feedback WHERE story_id=? AND type=?', id, t);
      else { if (opp[t]) c.all('DELETE FROM feedback WHERE story_id=? AND type=?', id, opp[t]); c.all('INSERT INTO feedback VALUES (?,?,?) ON CONFLICT(story_id,type) DO UPDATE SET at=excluded.at', id, t, now); }
      logInterest(c);
      return json({ ok: true, feedback: c.all('SELECT type FROM feedback WHERE story_id=?', id).map((r) => r.type) });
    }
    case 'pref': {
      const v = Number(b.value);
      if (!['cat', 'model'].includes(b.kind) || !/^[a-z0-9]{1,30}$/.test(b.key) || !(v >= 0 && v <= 100)) throw new Bad('Ongeldige voorkeur');
      c.all('INSERT INTO prefs VALUES (?,?,?) ON CONFLICT(kind,key) DO UPDATE SET value=excluded.value', b.kind, b.key, Math.round(v));
      logInterest(c); return json({ ok: true });
    }
    case 'instruction': {
      const text = plain(String(b.text ?? ''), 600), cats = c.all('SELECT id,name FROM categories WHERE active=1') as any[], mods = c.models();
      if (text.length < 5) throw new Bad('Schrijf een korte instructie');
      let change: Record<string, number> = {}, by = 'regels';
      if (aiReady(c)) try {
        const r = await chat(c.ai, c.get('ai_model'), instructionPrompt(cats, mods), text, 400); c.use('neurons', r.neurons); c.use('ai_calls', 1);
        const j = parseJson(r.text);
        for (const [k, set] of [['cat', cats], ['model', mods]] as [string, any[]][]) for (const [i, v] of Object.entries(j?.[k] || {})) if (set.some((x) => x.id === i) && Number.isFinite(Number(v)) && Number(v)) change[`${k}:${i}`] = clamp(Math.round(Number(v)), -30, 30);
        if (Object.keys(change).length) by = 'ai';
      } catch (e) { c.error('AI: instructie', e); }
      if (!Object.keys(change).length) {
        const W: Record<string, string> = { rijtest: 'rijtest|review|autotest', vergelijk: 'vergelijk', marketing: 'marketing|campagne|reclame', merk: 'merkpos|merknieuws|branding', nieuwmodel: 'nieuwe model|nieuwe auto', concurrentie: 'concurren', verkoop: 'verkoop|marktaandeel', reputatie: 'reputatie|\\bpr\\b|imago', ev: 'elektr|\\bev', innovatie: 'innovatie|technolog|software', productupdate: 'productupdate|facelift', veiligheid: 'veiligheid|terugroep', group: 'group|concern', financieel: 'financ|winst|cijfers', strategie: 'strategie', duurzaamheid: 'duurza', productie: 'productie|fabriek', bedrijfswagens: 'bedrijfswagen|bestel' };
        change = readInstruction(text, [...Object.entries(W).map(([k, w]) => ({ key: 'cat:' + k, words: new RegExp(w) })), ...mods.map((m) => ({ key: 'model:' + m.id, words: new RegExp('\\b' + m.name.toLowerCase().replace(/[.+?^${}()|[\]\\/]/g, '\\$&')) }))]);
      }
      const applied: any[] = [];
      for (const [k, d] of Object.entries(change)) {
        const [kind, key] = k.split(':'), old = c.one('SELECT value FROM prefs WHERE kind=? AND key=?', kind, key)?.value ?? 50, v = clamp(old + d);
        c.all('INSERT INTO prefs VALUES (?,?,?) ON CONFLICT(kind,key) DO UPDATE SET value=excluded.value', kind, key, v);
        applied.push({ name: (kind === 'cat' ? cats : mods).find((x: any) => x.id === key)?.name, from: old, to: v });
      }
      c.set('instruction', text); logInterest(c);
      return json({ ok: true, by, applied });
    }
    case 'reset': {
      if (b.confirm !== true) throw new Bad('Bevestiging ontbreekt');
      c.tx(() => { c.all('DELETE FROM interactions'); c.all("DELETE FROM feedback WHERE type NOT IN ('opslaan')"); c.all('DELETE FROM interest_log'); c.all("DELETE FROM prefs WHERE kind='model'"); });
      return json({ ok: true });
    }
    case 'access': {
      const code = plainCode(b.code);
      if (code && !/^[a-z0-9-]{8,40}$/.test(code)) throw new Bad('Kies een code van 8 tot 40 letters, cijfers of streepjes');
      c.set('access_code', code);
      c.all('DELETE FROM guests'); // iedereen vult de nieuwe code één keer in
      return ok({ code });
    }
    case 'teamreset': if (b.confirm !== true) throw new Bad('Bevestiging ontbreekt'); c.all('DELETE FROM team_votes'); return ok();
    case 'merge': {
      const other = Number(b.other) || 0, s = need(id), o = need(other);
      if (id === other) throw new Bad('Kies twee verschillende verhalen');
      c.all("INSERT INTO corrections(type,a,b,at) VALUES ('merge',?,?,?)", s.title_src, o.title_src, now);
      c.set('cluster_bias', clamp(c.num('cluster_bias') - 0.005, -0.05, 0.05));
      mergeStories(c, id, other);
      return ok();
    }
    case 'split': {
      const pub = c.one('SELECT * FROM publications WHERE id=?', Number(b.publication) || 0);
      if (!pub) throw new Bad('Publicatie niet gevonden', 404);
      const s = need(pub.story_id);
      if (s.pubs < 2) throw new Bad('Dit verhaal heeft maar één publicatie');
      const r = c.tx(() => {
        const n = c.one(`INSERT INTO stories(title,title_src,category,region,kind,official,independent_review,day,first_at,last_at,quality,locked,basis) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?) RETURNING id`, pub.title, pub.title, s.category, s.region, s.kind, pub.official, s.independent_review, localDay(pub.published_at), pub.published_at, pub.published_at, pub.quality, pub.excerpt ? 'rss' : 'kop')!;
        c.all('UPDATE publications SET story_id=?, content_hash=NULL WHERE id=?', n.id, pub.id);
        setTags(c, n.id, [], c.all('SELECT model FROM story_models WHERE story_id=?', s.id).map((x) => x.model));
        const left = c.one('SELECT title FROM publications WHERE story_id=? ORDER BY quality DESC LIMIT 1', s.id)!;
        c.all("UPDATE stories SET locked=1, title_src=?, title=CASE WHEN title=title_src THEN ? ELSE title END, ai_status='pending', ai_tries=0 WHERE id=?", s.title_src === pub.title ? left.title : s.title_src, s.title_src === pub.title ? left.title : s.title, s.id);
        refresh(c, n.id); refresh(c, s.id);
        if (pub.title !== left.title) c.all("INSERT INTO corrections(type,a,b,at) VALUES ('split',?,?,?)", pub.title, left.title, now);
        c.set('cluster_bias', clamp(c.num('cluster_bias') + 0.005, -0.05, 0.05));
        return n.id;
      });
      await c.wake(500);
      return ok({ id: r });
    }
    case 'hide': need(id); c.all('UPDATE stories SET hidden=?, hidden_why=?, locked=1 WHERE id=?', b.on === false ? 0 : 1, b.on === false ? '' : 'Door beheerder verborgen', id); return ok();
    case 'reanalyse': need(id); c.all("UPDATE stories SET ai_status='pending', ai_tries=0 WHERE id=?", id); await c.wake(500); return ok();
    case 'source': {
      if (b.remove) { c.all('DELETE FROM sources WHERE id=?', id); return ok(); }
      if (id && b.active !== undefined && b.url === undefined) { c.all('UPDATE sources SET active=?, fails=0 WHERE id=?', b.active ? 1 : 0, id); return ok(); }
      const kind = String(b.kind || 'rss'), url = String(b.url || '').trim().slice(0, 400), lang = ['nl', 'en', 'de'].includes(b.lang) ? b.lang : 'nl', iv = clamp(Number(b.interval_min) || 60, 30, 1440);
      if (!['rss', 'gnews', 'bing', 'gdelt'].includes(kind) || url.length < 2) throw new Bad('Vul een adres of zoekterm in');
      if (kind === 'rss' && !safeUrl(url)) throw new Bad('Gebruik een volledig openbaar https-adres');
      const name = plain(String(b.name || (kind === 'rss' ? domainOf(url) : url)), 120);
      if (id) c.all('UPDATE OR IGNORE sources SET name=?,url=?,lang=?,interval_min=?,fails=0,etag=NULL,last_modified=NULL,last_attempt=NULL WHERE id=?', name, url, lang, iv, id);
      else c.all('INSERT OR IGNORE INTO sources(kind,name,url,homepage,lang,region,type,interval_min,quality) VALUES (?,?,?,?,?,?,?,?,?)', kind, name, url, kind === 'rss' ? new URL(url).origin + '/' : '', lang, kind === 'rss' && /\.nl$/.test(new URL(url).hostname) ? 'NL' : 'INT', kind === 'rss' ? 'auto' : 'zoek', iv, 0.6);
      return ok();
    }
    case 'model': {
      const key = String(b.key || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20), name = plain(String(b.name || ''), 40);
      if (b.remove) { c.all('UPDATE models SET active=0 WHERE id=?', key); return ok(); }
      if (!key || !name) throw new Bad('Vul een modelnaam in');
      // Zoekwoorden worden letterlijk genomen, zodat een tikfout nooit het systeem kan vertragen.
      const words = String(b.words || name).split(',').map((w) => fold(w).trim().replace(/[^a-z0-9 .!-]/g, '').slice(0, 40)).filter((w) => w.length > 1);
      if (!words.length) throw new Bad('Vul minstens één zoekwoord in');
      const pat = words.map((w) => w.replace(/[.!-]/g, '\\$&').replace(/ /g, ' ?')).join('|');
      c.all('INSERT INTO models(id,name,pattern,commercial,generic,sort) VALUES (?,?,?,?,1,99) ON CONFLICT(id) DO UPDATE SET name=excluded.name, pattern=excluded.pattern, commercial=excluded.commercial, active=1', key, name, pat, b.commercial ? 1 : 0);
      return ok();
    }
    case 'category': {
      const key = String(b.key || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20), name = plain(String(b.name || ''), 60);
      if (!key || (!name && b.active === undefined)) throw new Bad('Vul een naam in');
      if (b.active !== undefined && !name) c.all("UPDATE categories SET active=? WHERE id=? AND id<>'algemeen'", b.active ? 1 : 0, key);
      else c.all('INSERT INTO categories(id,name,sort) VALUES (?,?,99) ON CONFLICT(id) DO UPDATE SET name=excluded.name', key, name);
      return ok();
    }
    case 'settings': {
      const num: Record<string, [number, number]> = { interval_min: [30, 1440], ai_daily_neurons: [0, 9800], w_interest: [0, 100], w_similar: [0, 100], w_importance: [0, 100], w_recency: [0, 100], w_quality: [0, 100], explore_every: [0, 20], cluster_bias: [-0.05, 0.05] };
      for (const [k, v] of Object.entries(b)) {
        if (num[k]) { const n = Number(v); if (!Number.isFinite(n)) throw new Bad('Ongeldig getal'); c.set(k, clamp(n, ...num[k])); }
        else if (k === 'default_view' && ['dag', 'week', 'alles'].includes(String(v))) c.set(k, String(v));
        else if (['personalisation', 'read_articles'].includes(k)) c.set(k, v === '1' || v === true ? '1' : '0');
        else if (['ai_model', 'ai_fallback'].includes(k) && /^@cf\/[\w.\/-]{3,80}$/.test(String(v))) c.set(k, String(v));
        else throw new Bad('Onbekende of ongeldige instelling: ' + k.slice(0, 30));
      }
      return ok();
    }
  }
  throw new Bad('Niet gevonden', 404);
}
