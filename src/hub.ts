// NewsHub: één object met de database en alle achtergrondtaken. Er bestaat er maar één, dus taken kunnen elkaar niet kruisen.
import { DurableObject } from 'cloudflare:workers';
import { all, one, meter, migrate, type Row, type Sql } from './db.ts';
import { localDay } from './text.ts';
import type { Model } from './classify.ts';
import { startJob, step, type Ctx } from './pipeline.ts';
import { handle } from './api.ts';
import type { Env } from './index.ts';

export class NewsHub extends DurableObject<Env> implements Ctx {
  sql: Sql; ai: any; version = 1; cache = new Map<string, { v: number; t: number; body: string }>();
  private settings: Map<string, string> | null = null; private modelCache: Model[] | null = null;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql; this.ai = env.AI ?? null;
    ctx.blockConcurrencyWhile(async () => { ctx.storage.transactionSync(() => migrate(this.sql, Date.now())); });
  }
  get password(): string { return this.env.ADMIN_PASSWORD ?? ''; }
  tx<T>(f: () => T): T { return this.ctx.storage.transactionSync(f); }
  all(q: string, ...b: any[]): Row[] { return all(this.sql, q, ...b); }
  one(q: string, ...b: any[]): Row | undefined { return one(this.sql, q, ...b); }
  get(k: string): string { this.settings ??= new Map(this.all('SELECT key,value FROM settings').map((r) => [r.key, r.value])); return this.settings.get(k) ?? ''; }
  num(k: string): number { return Number(this.get(k)) || 0; }
  set(k: string, v: string | number): void { this.all('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v)); this.settings = null; }
  models(): Model[] { return (this.modelCache ??= this.all('SELECT * FROM models WHERE active=1 ORDER BY sort') as unknown as Model[]); }
  changed(): void { this.version++; this.modelCache = null; if (this.cache.size > 300) this.cache.clear(); }
  /** Gebruik per UTC-dag, want dan zet Cloudflare de tellers terug. */
  use(metric: string, n: number): void { if (n) this.all('INSERT INTO usage VALUES (?,?,?) ON CONFLICT(day,metric) DO UPDATE SET value=value+excluded.value', new Date().toISOString().slice(0, 10), metric, n); }
  used(metric: string): number { return Number(this.one('SELECT value FROM usage WHERE day=? AND metric=?', new Date().toISOString().slice(0, 10), metric)?.value ?? 0); }
  flush(): void { const { read, written } = meter; meter.read = meter.written = 0; this.use('rows_read', read); this.use('rows_written', written); }
  error(scope: string, e: unknown): void {
    const m = String((e as any)?.message ?? e).slice(0, 300);
    console.error(scope, m);
    this.all('INSERT INTO errors(at,scope,message) VALUES (?,?,?)', Date.now(), scope, m);
    this.all('DELETE FROM errors WHERE id <= (SELECT MAX(id)-500 FROM errors)');
  }
  /** Bewaarde telling over het hele archief. Hoe groter het archief, hoe minder vaak opnieuw geteld (30 minuten tot 24 uur). */
  agg<T>(key: string, make: () => T): T {
    const r = this.one('SELECT data,at FROM agg WHERE key=?', key), n = this.num('agg_n'), now = Date.now();
    if (r && n >= 50 && now - r.at < Math.max(30 * 60000, Math.min(24, (n / 20000) * 8) * 36e5)) return JSON.parse(r.data);
    const v = make();
    this.all('INSERT INTO agg VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data, at=excluded.at', key, JSON.stringify(v), now);
    return v;
  }
  size(): number { return this.sql.databaseSize; }
  async wake(ms: number): Promise<void> { await this.ctx.storage.setAlarm(Date.now() + ms); }

  /** Elke 10 minuten aangeroepen door de klok van Cloudflare. */
  async tick(force = false): Promise<string> {
    const r = startJob(this, force ? 'handmatig' : 'automatisch', force);
    if ((await this.ctx.storage.getAlarm()) === null) await this.wake(100);
    return r;
  }
  async alarm(): Promise<void> {
    const t = Date.now();
    let next: number | null = null;
    try { next = await step(this); } catch (e) { this.error('pijplijn', e); next = 60000; }
    this.use('active_ms', Date.now() - t);
    this.flush();
    if (next !== null) await this.wake(next);
  }
  async fetch(req: Request): Promise<Response> { return handle(this, req); }
  today(): string { return localDay(Date.now()); }
}
