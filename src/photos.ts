// Modelfoto's met een vrije licentie: de hoofdfoto van het Wikipedia-artikel, opgeslagen in de eigen database.
import { fold, plain } from './text.ts';

const AGENT = 'VWMediaIntelligence/1.0 (https://vw-media-intelligence.dutchlanguage.workers.dev/; persoonlijke nieuwsmonitor)';
const TITLES: Record<string, string[]> = {
  golf: ['Volkswagen Golf Mk8', 'Volkswagen Golf'], polo: ['Volkswagen Polo'], troc: ['Volkswagen T-Roc'], tcross: ['Volkswagen T-Cross'], id1: ['Volkswagen ID. Every1', 'Volkswagen ID.1'], idpolo: ['Volkswagen ID. Polo'], idcross: ['Volkswagen ID. Cross'], idtiguan: ['Volkswagen ID. Tiguan'],
  up: ['Volkswagen up!', 'Volkswagen Up'], transporter: ['Volkswagen Transporter (T7)', 'Volkswagen Transporter'], idbuzz: ['Volkswagen ID. Buzz'],
};
export interface Photo { data: ArrayBuffer; mime: string; author: string; license: string; licenseUrl: string; page: string }
const key = (s: string) => fold(s).replace(/[^a-z0-9]/g, '');
/** Alleen licenties die hergebruik met naamsvermelding toestaan. */
export const freeLicense = (s: string) => /^(cc0|public domain|cc[ -]by(-sa)?[ -]\d)/i.test(s.trim());
/** Het artikel moet echt over dit model gaan; een doorverwijzing naar een verzamelpagina telt niet. */
export const rightPage = (title: string, wanted: string) => key(title).includes(key(wanted).replace(/^volkswagen/, '')) || key(wanted).startsWith(key(title)) && key(title).length > 'volkswagen'.length + 3;

async function get(url: string, host: string): Promise<Response> {
  const r = await fetch(url, { headers: { 'User-Agent': AGENT, 'Api-User-Agent': AGENT }, redirect: 'manual', signal: AbortSignal.timeout(12000) });
  if (new URL(url).hostname !== host || !r.ok) { await r.body?.cancel(); throw new Error(`Wikimedia gaf code ${r.status}`); }
  return r;
}
const api = (host: string, q: Record<string, string>) => get(`https://${host}/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...q }), host).then((r) => r.json() as Promise<any>);

export async function findPhoto(id: string, name: string): Promise<Photo | null> {
  for (const wanted of TITLES[id] ?? ['Volkswagen ' + name.split('/')[0].trim()]) {
    const p = (await api('en.wikipedia.org', { titles: wanted, redirects: '1', prop: 'pageimages', piprop: 'name', pilicense: 'free' })).query?.pages?.[0];
    if (!p || p.missing || !p.pageimage || !rightPage(p.title, wanted)) continue;
    const f = (await api('commons.wikimedia.org', { titles: 'File:' + p.pageimage, prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '500' })).query?.pages?.[0]?.imageinfo?.[0];
    const m = f?.extmetadata, license = plain(String(m?.LicenseShortName?.value ?? ''), 60);
    if (!f || !freeLicense(license) || !/^image\/(jpeg|png|webp)$/.test(f.mime)) continue;
    const u = new URL(f.thumburl || '');
    if (u.protocol !== 'https:' || u.hostname !== 'upload.wikimedia.org') continue;
    const r = await get(u.toString(), 'upload.wikimedia.org'), mime = (r.headers.get('content-type') || '').split(';')[0];
    if (!/^image\/(jpeg|png|webp)$/.test(mime) || Number(r.headers.get('content-length') || 0) > 1_200_000) { await r.body?.cancel(); continue; }
    const data = await r.arrayBuffer();
    if (data.byteLength < 1000 || data.byteLength > 1_200_000) continue;
    const https = (x: unknown) => (/^https:\/\//.test(String(x ?? '')) ? String(x) : '');
    return { data, mime, author: plain(String(m?.Artist?.value ?? ''), 120) || 'onbekende maker', license, licenseUrl: https(m?.LicenseUrl?.value), page: https(f.descriptionurl) };
  }
  return null;
}
