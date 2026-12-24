// Tekst-, datum- en URL-hulpfuncties. Puur en zonder afhankelijkheden, dus goed te testen.
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', euml: 'ë', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', iuml: 'ï', egrave: 'è' };
export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}
/** Verwijdert opmaak en geeft platte tekst terug. */
export function plain(html: string, max = 100000): string {
  let s = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  if (/&lt;\/?[a-z]/i.test(s)) s = decode(s);
  s = s.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');
  return decode(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const norm = (s: string) => fold(s).replace(/ß/g, 'ss').replace(/[^a-z0-9.]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

const STOP = new Set(('de het een en van in op te met voor is zijn dat die dit aan om bij uit naar over ook als maar nog wel niet er was wordt worden heeft hebben door tot nu al meer dan of ' +
  'the a an and of in on to with for is are be that this it at by from as but not was were has have will its new after more than or you your how why what ' +
  'der die das ein eine einen und von im auf zu mit fur ist sind dass den dem des an um bei aus nach uber auch als aber noch nicht war wird werden hat haben durch bis neue neuer neues nieuw nieuwe ' +
  'volkswagen vw volkswagens auto auto s car cars autos').split(' '));
export function tokens(s: string): string[] {
  return [...new Set(norm(s).split(' ').filter((w) => (w.length > 2 || /\d/.test(w)) && !STOP.has(w)).map(stem))];
}
const stem = (w: string) => (w.length > 5 ? w.replace(/(ungen|heden|ingen|en|er|es|s|e)$/, '') : w);
export function overlap(a: string[], b: string[]): { jaccard: number; containment: number; shared: number } {
  const B = new Set(b);
  const shared = a.filter((x) => B.has(x)).length;
  const u = a.length + b.length - shared;
  const m = Math.min(a.length, b.length);
  return { jaccard: u ? shared / u : 0, containment: m ? shared / m : 0, shared };
}
export function numbers(s: string): string[] {
  return [...new Set((s.match(/\d+(?:[.,]\d+)*/g) || []).map((n) => n.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')))];
}

const TRACK = /^(utm_|fbclid|gclid|dclid|msclkid|mc_|cmp|cmpid|ref$|referrer|source$|src$|ns_|wt_|ocid|smid|share|igsh|yclid|_ga|at_|xtor|campaign|partner|feed$|rss$|traffic_source|taid|ito$)/i;
/** Canonieke vorm van een URL: zonder tracking, www, amp of slotschuine streep. Geeft null bij ongeldige of onveilige URL. */
export function normUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  for (const k of [...u.searchParams.keys()]) if (TRACK.test(k)) u.searchParams.delete(k);
  u.searchParams.sort();
  const host = u.hostname.toLowerCase().replace(/^(www|m|amp|mobile)\./, '');
  const path = u.pathname.replace(/\/amp\/?$/i, '/').replace(/\/index\.(html?|php)$/i, '/').replace(/\/{2,}/g, '/').replace(/\/$/, '');
  const q = u.searchParams.toString();
  return host + path + (q ? '?' + q : '');
}
export const domainOf = (raw: string): string => { try { return new URL(raw).hostname.toLowerCase().replace(/^(www|m|amp|mobile)\./, ''); } catch { return ''; } };
/** Alleen openbare https-adressen: bescherming tegen verzoeken naar interne systemen (SSRF). */
export function safeUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  if (!h.includes('.') || h.includes(':') || h.startsWith('[') || /^[\d.]+$/.test(h) || /^0x/.test(h)) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|invalid|onion|arpa)$/.test(h)) return null;
  return u;
}
export async function sha(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---- Datums: alles in Europe/Amsterdam, weken volgens ISO 8601 ----
const F = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });
const H = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hour12: false });
export const localDay = (ms: number) => F.format(ms);
export const localHour = (ms: number) => Number(H.format(ms)) % 24;
export const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const mondayOf = (d: string) => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
export function isoWeek(d: string): string {
  const thu = addDays(mondayOf(d), 3);
  const y = thu.slice(0, 4);
  const n = 1 + Math.round((Date.parse(mondayOf(d)) - Date.parse(mondayOf(y + '-01-04'))) / 6048e5);
  return `${y}-W${String(n).padStart(2, '0')}`;
}
export function weekStart(w: string): string | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(w);
  if (!m) return null;
  const s = addDays(mondayOf(m[1] + '-01-04'), (Number(m[2]) - 1) * 7);
  return isoWeek(s) === w ? s : null;
}
