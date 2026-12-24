// Ophalen en lezen van nieuwsfeeds.
import { decode, plain, safeUrl, domainOf } from './text.ts';

export interface RawItem { title: string; url: string; excerpt: string; at: number | null; publisher?: string; publisherUrl?: string }
export const UA = 'Mozilla/5.0 (compatible; VWMediaIntelligence/1.0; persoonlijke nieuwsmonitor)';

export class FetchError extends Error { status: number; constructor(m: string, status = 0) { super(m); this.status = status; } }
/** Veilig ophalen: alleen openbare https, elke doorverwijzing opnieuw gecontroleerd, met tijd- en groottelimiet. */
export async function safeFetch(url: string, opt: { headers?: Record<string, string>; max?: number; timeout?: number } = {}): Promise<{ status: number; text: string; url: string; headers: Headers }> {
  let cur = url;
  for (let hop = 0; hop < 5; hop++) {
    const u = safeUrl(cur);
    if (!u) throw new FetchError('Adres niet toegestaan');
    let r: Response;
    try {
      r = await fetch(u.toString(), { redirect: 'manual', headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, text/html;q=0.8', 'Accept-Language': 'nl,en;q=0.8,de;q=0.7', ...opt.headers }, signal: AbortSignal.timeout(opt.timeout ?? 15000) });
    } catch (e) { throw new FetchError(/time|abort/i.test(String(e)) ? 'Geen antwoord binnen de tijdslimiet' : 'Verbinding mislukt'); }
    if (r.status >= 300 && r.status < 400 && r.status !== 304) {
      const l = r.headers.get('location');
      await r.body?.cancel();
      if (!l) throw new FetchError('Onjuiste doorverwijzing', r.status);
      cur = new URL(l, u).toString().replace(/^http:/, 'https:');
      continue;
    }
    if (r.status === 304) return { status: 304, text: '', url: cur, headers: r.headers };
    if (!r.ok) { await r.body?.cancel(); throw new FetchError(r.status === 404 ? 'Feed niet gevonden (404)' : r.status === 403 || r.status === 401 ? `Toegang geweigerd (${r.status})` : r.status === 429 || r.status === 503 ? `Tijdelijk geblokkeerd of overbelast (${r.status})` : `Foutcode ${r.status}`, r.status); }
    return { status: r.status, text: await limited(r, opt.max ?? 3_000_000), url: cur, headers: r.headers };
  }
  throw new FetchError('Te veel doorverwijzingen');
}
async function limited(r: Response, max: number): Promise<string> {
  if (!r.body) return '';
  const cs = /charset=["']?([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1] || 'utf-8';
  let dec: TextDecoder;
  try { dec = new TextDecoder(cs); } catch { dec = new TextDecoder(); }
  const rd = r.body.getReader();
  let out = '', n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.byteLength;
    out += dec.decode(value, { stream: true });
    if (n > max) { await rd.cancel(); break; }
  }
  return out + dec.decode();
}

const tag = (x: string, n: string) => new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i').exec(x)?.[1] ?? '';
const attr = (x: string, a: string) => decode(new RegExp(`\\b${a}\\s*=\\s*["']([^"']*)["']`, 'i').exec(x)?.[1] ?? '');
export function parseDate(s: string): number | null {
  const t = Date.parse(plain(s).replace(/\b(CEST)\b/, '+0200').replace(/\b(CET)\b/, '+0100').replace(/\bBST\b/, '+0100'));
  return isNaN(t) ? null : t;
}
export const isFeed = (x: string) => /<(rss|feed|rdf:RDF)[\s>]/i.test(x.slice(0, 3000));
export function parseFeed(xml: string): RawItem[] {
  if (!isFeed(xml)) throw new FetchError('Antwoord is geen nieuwsfeed');
  const out: RawItem[] = [];
  for (const m of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const x = m[2];
    let url = plain(tag(x, 'link'));
    if (!/^https?:/.test(url)) {
      const links = x.match(/<link\s[^>]*>/gi) || [];
      const best = links.find((l) => /rel=["']alternate/i.test(l)) || links.find((l) => !/rel=/i.test(l)) || links[0];
      url = best ? attr(best, 'href') : '';
    }
    if (!/^https?:/.test(url)) { const g = plain(tag(x, 'guid')); if (/^https?:/.test(g)) url = g; }
    const title = plain(tag(x, 'title'), 400);
    if (!title || !url) continue;
    const src = /<source[^>]*>[\s\S]*?<\/source>/i.exec(x)?.[0];
    const bingSrc = plain(tag(x, 'News:Source'));
    out.push({
      title, url,
      excerpt: plain(tag(x, 'description') || tag(x, 'summary') || tag(x, 'content:encoded') || tag(x, 'content'), 1200),
      at: parseDate(tag(x, 'pubDate') || tag(x, 'published') || tag(x, 'dc:date') || tag(x, 'updated')),
      publisher: bingSrc || (src && !/<title/i.test(src) ? plain(src) : '') || undefined,
      publisherUrl: src ? attr(src, 'url') || undefined : undefined,
    });
    if (out.length >= 150) break;
  }
  return out;
}
export function cleanGoogle(i: RawItem): RawItem {
  const p = i.publisher;
  const title = p && i.title.toLowerCase().endsWith(' - ' + p.toLowerCase()) ? i.title.slice(0, -(p.length + 3)).trim() : i.title.replace(/ - [^-]{2,40}$/, '');
  return { ...i, title, excerpt: '' }; // omschrijving van Google herhaalt alleen de kop
}
export function cleanBing(i: RawItem): RawItem {
  // "AutoWeek on MSN" is een doorplaatsing van AutoWeek.
  if (i.publisher) i = { ...i, publisher: i.publisher.replace(/ (?:on|via|auf|op) MSN$/i, '').replace(/^\./, '') };
  try {
    const u = new URL(i.url);
    const real = /(^|\.)bing\.com$/.test(u.hostname) ? u.searchParams.get('url') : null;
    return real ? { ...i, url: real } : i;
  } catch { return i; }
}
export function parseGdelt(json: string): RawItem[] {
  let d: any;
  try { d = JSON.parse(json); } catch { throw new FetchError(plain(json, 120) || 'GDELT gaf geen geldig antwoord'); }
  return (d.articles || []).map((a: any) => {
    const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(a.seendate || '');
    return { title: plain(String(a.title || ''), 400).replace(/\s+([,.:;!?])/g, '$1'), url: String(a.url || ''), excerpt: '', at: m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null, publisherUrl: 'https://' + String(a.domain || '') };
  }).filter((a: RawItem) => a.title && a.url);
}
const ED: Record<string, string> = { nl: 'hl=nl&gl=NL&ceid=NL:nl', en: 'hl=en-GB&gl=GB&ceid=GB:en', de: 'hl=de&gl=DE&ceid=DE:de' };
export function queryUrl(kind: string, q: string, lang: string, window = 'when:3d'): string {
  if (kind === 'gnews') return `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' ' + window)}&${ED[lang] || ED.en}`;
  if (kind === 'bing') {
    // window: "<periode>:<eerste resultaat>", periode 8 = 7 dagen, 9 = 30 dagen
    const [iv, first] = window.includes('when') ? ['8', '1'] : window.split(':');
    return `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&first=${first || 1}&qft=${encodeURIComponent(`sortbydate="1" interval="${iv || 8}"`)}&format=rss&setmkt=${{ nl: 'nl-NL', de: 'de-DE' }[lang] ?? 'en-GB'}`;
  }
  return `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&maxrecords=150&format=json&sort=datedesc&timespan=2d`;
}
export function readItems(kind: string, body: string): RawItem[] {
  if (kind === 'gdelt') return parseGdelt(body);
  const items = parseFeed(body);
  return kind === 'gnews' ? items.map(cleanGoogle) : kind === 'bing' ? items.map(cleanBing) : items;
}
/** Zoekt op een website naar het juiste feedadres als het bekende adres niet (meer) werkt. */
export async function discoverFeed(homepage: string): Promise<{ url: string; text: string } | null> {
  const cand: string[] = [];
  try {
    const h = await safeFetch(homepage, { max: 400_000, timeout: 10000 });
    for (const l of h.text.match(/<link\s[^>]*>/gi) || []) if (/application\/(rss|atom)\+xml/i.test(l) && !/comment|reactie/i.test(l)) cand.push(new URL(attr(l, 'href'), h.url).toString());
  } catch { /* startpagina niet bereikbaar; standaardadressen proberen */ }
  for (const p of ['/feed/', '/rss', '/rss.xml']) cand.push(new URL(p, homepage).toString());
  for (const c of [...new Set(cand)].slice(0, 5)) {
    if (domainOf(c) !== domainOf(homepage) && !domainOf(c).endsWith('.' + domainOf(homepage))) continue;
    try { const r = await safeFetch(c, { timeout: 10000 }); if (isFeed(r.text) && parseFeed(r.text).length) return { url: c, text: r.text }; } catch { /* volgende */ }
  }
  return null;
}

// ---- Artikelpagina lezen, alleen waar de uitgever dat toestaat ----
export function robotsAllows(txt: string, path: string): boolean {
  let groups: { agents: string[]; rules: [boolean, string][] }[] = [], cur: any = null, lastAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(?:#.*)?$/i.exec(raw);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2];
    if (k === 'user-agent') { if (!lastAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastAgent = true; }
    else { lastAgent = false; if (cur && (k === 'allow' || k === 'disallow') && v) cur.rules.push([k === 'allow', v]); }
  }
  // Uitgevers die AI-robots bij naam weigeren, willen ook niet dat wij het hele artikel voor een AI-samenvatting lezen.
  if (groups.some((x) => x.agents.some((a) => /^(gptbot|ccbot|claudebot|anthropic-ai|google-extended)$/.test(a)) && x.rules.some(([allow, p]) => !allow && p === '/'))) return false;
  const g = groups.filter((x) => x.agents.some((a) => a !== '*' && 'vwmediaintelligence'.includes(a)));
  const rules = (g.length ? g : groups.filter((x) => x.agents.includes('*'))).flatMap((x) => x.rules);
  let best = -1, ok = true;
  for (const [allow, p] of rules) {
    const re = new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '$'));
    if (re.test(path) && (p.length > best || (p.length === best && allow))) { best = p.length; ok = allow; }
  }
  return ok;
}
export function extractArticle(html: string): { text: string; full: boolean } {
  const metas = html.match(/<meta\s[^>]*>/gi) || [];
  const meta = (n: string) => { const m = metas.find((x) => new RegExp(`(name|property)=["']${n}["']`, 'i').test(x)); return m ? plain(attr(m, 'content'), 600) : ''; };
  const desc = meta('og:description') || meta('description');
  if (/noai|nosnippet/i.test(meta('robots')) || meta('tdm-reservation') === '1') return { text: '', full: false };
  if (/"isAccessibleForFree"\s*:\s*"?false/i.test(html)) return { text: desc, full: false };
  const ld = /"articleBody"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(html);
  let body = '';
  if (ld) { try { body = plain(JSON.parse(`"${ld[1]}"`)); } catch { /* ongeldige json */ } }
  if (body.length < 400) {
    const scope = /<article[\s\S]*?<\/article>/i.exec(html)?.[0] || /<main[\s\S]*?<\/main>/i.exec(html)?.[0] || '';
    body = (scope.match(/<p(?:\s[^>]*)?>[\s\S]*?<\/p>/gi) || []).map((p) => plain(p)).filter((p) => p.length > 50 && !/cookie|nieuwsbrief|newsletter|subscribe/i.test(p)).join(' ');
  }
  return body.length >= 500 ? { text: (desc + ' ' + body).slice(0, 5000), full: true } : { text: desc, full: false };
}
