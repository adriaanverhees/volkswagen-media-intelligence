// Ontdubbeling: horen twee berichten bij dezelfde gebeurtenis?
import { overlap } from './text.ts';

export interface Item { tokens: string[]; nums: string[]; models: string[]; category: string; vec: Int8Array | null; at: number; unique: boolean; domains?: Set<string>; domain?: string }
export interface Verdict { action: 'merge' | 'followup' | 'separate'; score: number }

export function cosine(a: Int8Array, b: Int8Array): number {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? d / Math.sqrt(x * y) : 0;
}
export function quantise(v: number[]): Int8Array {
  let m = 1e-9;
  for (const x of v) m = Math.max(m, Math.abs(x));
  return Int8Array.from(v, (x) => Math.round((x / m) * 127));
}
const DAY = 864e5;
/**
 * a = nieuw bericht, b = bestaand verhaal. `bias` verschuift de drempel op basis van handmatige correcties.
 * Zelfstandige journalistiek (rijtest, interview, opinie) wordt alleen samengevoegd als de tekst vrijwel identiek is.
 */
export function compare(a: Item, b: Item, bias = 0): Verdict {
  const gap = Math.abs(a.at - b.at);
  const { jaccard, containment, shared } = overlap(a.tokens, b.tokens);
  const cos = a.vec && b.vec && a.vec.length === b.vec.length ? cosine(a.vec, b.vec) : null;
  const sep: Verdict = { action: 'separate', score: cos ?? jaccard };
  if (gap > 10 * DAY) return sep;
  if (a.unique || b.unique) {
    const same = a.unique === b.unique && ((jaccard >= 0.85 && shared >= 4) || (cos !== null && cos >= 0.96 && jaccard >= 0.6));
    return same ? { action: 'merge', score: 1 } : sep;
  }
  const bothModels = a.models.length > 0 && b.models.length > 0;
  const sharedModel = a.models.some((m) => b.models.includes(m));
  if (bothModels && !sharedModel) return sep;
  // Een model op een kop zonder model: kan hetzelfde zijn, maar vraagt meer bewijs.
  const oneSided = a.models.length > 0 !== b.models.length > 0 ? 0.03 : 0;
  const sharedNum = a.nums.some((n) => n.length > 1 && b.nums.includes(n));
  const numClash = a.nums.some((n) => n.length > 2) && b.nums.some((n) => n.length > 2) && !sharedNum;
  let s = Math.max(jaccard * 1.15, shared >= 4 ? containment * 0.85 : 0);
  if (sharedNum) s += 0.12;
  if (sharedModel) s += 0.05;
  if (a.category === b.category) s += 0.04;
  if (numClash) s -= 0.12;
  let hit = s >= 0.6 + bias && shared >= 3;
  let score = s;
  if (cos !== null) {
    const c = cos + (sharedNum ? 0.03 : 0) + (a.category === b.category ? 0.015 : 0) + Math.min(0.05, shared * 0.012) - (numClash ? 0.05 : 0) - oneSided;
    hit = hit || c >= 0.8 + bias;
    score = Math.max(s, c);
  }
  if (!hit) return { ...sep, score };
  // Zelfde onderwerp, maar dagen later en met andere cijfers: nieuwe ontwikkeling.
  const nearCopy = jaccard >= 0.7 || (cos !== null && cos >= 0.93);
  if (a.at - b.at > 1.5 * DAY && !nearCopy && (numClash || a.at - b.at > 4 * DAY || (a.nums.length > 0 && !sharedNum))) return { action: 'followup', score };
  return { action: 'merge', score };
}
