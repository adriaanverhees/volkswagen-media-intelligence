// Voordeur: statische site, snelheidslimiet en doorgeven van API-verzoeken aan de NewsHub.
import { NewsHub } from './hub.ts';
export { NewsHub };
export interface Env { HUB: DurableObjectNamespace<NewsHub>; ASSETS: Fetcher; AI?: any; ADMIN_PASSWORD?: string }

const hits = new Map<string, { n: number; t: number }>();
const memo = new Map<string, { body: string; t: number }>();
const LIMIT = 500; // verzoeken per minuut per IP-adres; collega's op één kantoornetwerk delen dat adres
const HEAD = { 'Content-Type': 'application/json; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const hub = (env: Env) => env.HUB.get(env.HUB.idFromName('main'), { locationHint: 'weur' });
const PRIVATE = /^\/api\/(admin\/|login$|logout$|me$|visit$|enter$|votes$|vote$|team$|photo$)/;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const now = Date.now(), ip = req.headers.get('CF-Connecting-IP') || 'lokaal';
    const h = hits.get(ip);
    if (!h || now - h.t > 60000) { if (hits.size > 5000) hits.clear(); hits.set(ip, { n: 1, t: now }); }
    else if (++h.n > LIMIT) return new Response('{"error":"Even rustig aan: te veel verzoeken. Probeer het over een minuut opnieuw."}', { status: 429, headers: { ...HEAD, 'Retry-After': '60' } });
    const pub = !PRIVATE.test(u.pathname);
    if (pub && req.method !== 'GET') return new Response('{"error":"Alleen lezen"}', { status: 405, headers: HEAD });
    if (u.search.length > 600) return new Response('{"error":"Te lang verzoek"}', { status: 414, headers: HEAD });
    const key = u.pathname + u.search;
    if (pub) { const m = memo.get(key); if (m && now - m.t < 60000) return new Response(m.body, { headers: { ...HEAD, 'Cache-Control': 'public, max-age=60' } }); }
    try {
      const r = await hub(env).fetch(req);
      if (!pub || r.status !== 200) return r;
      // Achter een toegangscode mag niets in een gedeelde tussenopslag komen.
      if (r.headers.get('X-VMI-Private')) { memo.clear(); return r; }
      const body = await r.text();
      if (memo.size > 200) memo.clear();
      memo.set(key, { body, t: now });
      return new Response(body, { headers: { ...HEAD, 'Cache-Control': 'public, max-age=60' } });
    } catch (e) {
      console.error('hub', String(e));
      return new Response('{"error":"De nieuwsdatabase is tijdelijk niet bereikbaar, mogelijk door een gratis daglimiet. Dit herstelt vanzelf."}', { status: 503, headers: HEAD });
    }
  },
  async scheduled(_c: ScheduledController, env: Env): Promise<void> { await hub(env).tick(); },
} satisfies ExportedHandler<Env>;
