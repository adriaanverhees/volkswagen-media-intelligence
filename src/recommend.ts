// Persoonlijke aanbevelingen: alleen rekenwerk, geen AI-kosten.
import { cosine } from './cluster.ts';

export const SIGNAL: Record<string, number> = { open: 1, click: 2, filter: 1, seen: -0.04, relevant: 4, meer: 6, opslaan: 5, belangrijk: 4, minder: -6, nietrelevant: -5 };
const HALF_LIFE = 45 * 864e5;
export const decay = (at: number, now: number) => Math.pow(0.5, Math.max(0, now - at) / HALF_LIFE);
export interface Signal { type: string; at: number; keys: string[]; w?: number } // w: eigen gewicht; keys: 'cat:ev', 'model:golf', 'src:autoweek.nl'
/** Geleerde verschuiving per onderwerp, begrensd op ±30 punten zodat één klik nooit doorslaat. */
export function learn(signals: Signal[], now: number): Map<string, number> {
  const sum = new Map<string, number>();
  for (const s of signals) for (const k of new Set(s.keys)) sum.set(k, (sum.get(k) ?? 0) + (s.w ?? SIGNAL[s.type] ?? 0) * decay(s.at, now));
  return new Map([...sum].map(([k, v]) => [k, Math.round(30 * Math.tanh(v / 14) * 10) / 10]));
}
export interface Candidate { id: number; category: string; tags: string[]; models: string[]; domains: string[]; importance: number; quality: number; at: number; vec: Int8Array | null; commercial: boolean }
export interface Weights { interest: number; similar: number; importance: number; recency: number; quality: number }
export const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));

export function interestOf(c: Candidate, prefs: Map<string, number>, learned: Map<string, number>): number {
  const val = (k: string, d: number) => clamp((prefs.get(k) ?? d) + (learned.get(k) ?? 0));
  const main = val('cat:' + c.category, 50);
  const side = c.tags.length ? Math.max(...c.tags.map((t) => val('cat:' + t, 50))) : main;
  let s = 0.75 * main + 0.25 * side;
  if (c.models.length) s += (Math.max(...c.models.map((m) => val('model:' + m, 50))) - 50) * 0.4;
  if (c.domains.length) s += Math.max(...c.domains.map((d) => learned.get('src:' + d) ?? 0)) * 0.3;
  if (c.commercial) s = Math.min(s, val('cat:bedrijfswagens', 15) + 10);
  return clamp(s) / 100;
}
export interface Taste { vec: Int8Array | null; keys: string[]; weight: number }
export function similarity(c: Candidate, taste: Taste[]): number {
  if (!taste.length) return 0.5;
  let pos = 0, neg = 0;
  const keys = ['cat:' + c.category, ...c.tags.map((t) => 'cat:' + t), ...c.models.map((m) => 'model:' + m)];
  for (const t of taste) {
    const s = c.vec && t.vec && c.vec.length === t.vec.length ? clamp((cosine(c.vec, t.vec) - 0.45) / 0.45, 0, 1) : keys.filter((k) => t.keys.includes(k)).length / Math.max(1, Math.min(keys.length, t.keys.length));
    if (t.weight > 0) pos = Math.max(pos, s * Math.min(1, t.weight / 4)); else neg = Math.max(neg, s * Math.min(1, -t.weight / 5));
  }
  return clamp(0.5 + pos / 2 - neg / 2, 0, 1);
}
export function rank(cands: Candidate[], prefs: Map<string, number>, learned: Map<string, number>, taste: Taste[], w: Weights, now: number, exploreEvery: number) {
  const tot = w.interest + w.similar + w.importance + w.recency + w.quality || 1;
  const scored = cands.map((c) => {
    const p = { interest: interestOf(c, prefs, learned), similar: similarity(c, taste), importance: c.importance / 100, recency: Math.pow(0.5, Math.max(0, now - c.at) / (3 * 864e5)), quality: c.quality };
    return { id: c.id, score: (p.interest * w.interest + p.similar * w.similar + p.importance * w.importance + p.recency * w.recency + p.quality * w.quality) / tot, parts: p, why: 'interesse', c };
  }).sort((a, b) => b.score - a.score);
  // Altijd zichtbaar: terugroepacties en grote strategische ontwikkelingen.
  const must = scored.filter((s) => s.c.importance >= 70 && ['veiligheid', 'strategie'].includes(s.c.category) && now - s.c.at < 7 * 864e5).slice(0, 5);
  must.forEach((m) => (m.why = 'belangrijk'));
  const rest = scored.filter((s) => !must.includes(s));
  // Ontdekking: elke zoveelste plek een belangrijk onderwerp buiten de vaste interesses.
  const fresh = rest.filter((s) => s.parts.interest < 0.6 && s.c.importance >= 45).sort((a, b) => b.c.importance * b.parts.recency - a.c.importance * a.parts.recency);
  const out = [...must], used = new Set(must.map((m) => m.id));
  let i = 0;
  for (const s of rest) {
    if (used.has(s.id)) continue;
    if (exploreEvery > 1 && ++i % exploreEvery === 0) { const f = fresh.find((x) => !used.has(x.id)); if (f) { f.why = 'ontdekking'; out.push(f); used.add(f.id); } }
    if (!used.has(s.id)) { out.push(s); used.add(s.id); }
  }
  return out.map(({ c, ...r }) => r);
}
/** Eenvoudige omzetting van "meer X, minder Y" als er geen AI beschikbaar is. */
export function readInstruction(text: string, dict: { key: string; words: RegExp }[]): Record<string, number> {
  const out: Record<string, number> = {};
  let dir = 0;
  for (const part of text.toLowerCase().split(/\b(?=meer\b|minder\b|geen\b|vaker\b|niet\b)/)) {
    if (/^(meer|vaker)/.test(part)) dir = 15; else if (/^minder/.test(part)) dir = -15; else if (/^(geen|niet)/.test(part)) dir = -25;
    if (dir) for (const d of dict) if (d.words.test(part)) out[d.key] = dir;
  }
  return out;
}
