// Uit welk land komt een nieuwsbron? Gebaseerd op het webadres, en anders op de taal van de bron.
export type Land = 'nl' | 'de' | 'eu';
const EU_TLD = ['be', 'uk', 'fr', 'it', 'es', 'at', 'ch', 'lu', 'ie', 'pt', 'dk', 'se', 'no', 'fi', 'pl', 'cz', 'sk', 'hu', 'ro', 'bg', 'gr', 'hr', 'si', 'ee', 'lv', 'lt', 'eu'];
// Europese uitgevers met een .com-adres
const EU_COM = ['topgear.com', 'thedrum.com', 'ft.com', 'reuters.com', 'theguardian.com', 'bbc.com', 'euronews.com', 'whatcar.com', 'carthrottle.com', 'pistonheads.com', 'just-auto.com', 'fleetnews.com', 'thecarexpert.co.uk', 'motoringresearch.com'];
const DE_COM = ['electrive.com', 'volkswagen-newsroom.com', 'volkswagen-group.com', 'dw.com'];
const OTHER = ['com', 'org', 'net', 'info', 'io', 'tv', 'co', 'news'];

export function lands(domain: string, lang: string): Land[] {
  const tld = domain.includes('.') ? domain.slice(domain.lastIndexOf('.') + 1) : '';
  if (tld === 'nl') return ['nl', 'eu'];
  if (tld === 'de' || DE_COM.includes(domain)) return ['de', 'eu'];
  if (EU_TLD.includes(tld) || EU_COM.includes(domain)) return ['eu'];
  if (!tld || OTHER.includes(tld)) return lang === 'nl' ? ['nl', 'eu'] : lang === 'de' ? ['de', 'eu'] : [];
  return [];
}
const q = (l: string[]) => l.map((x) => `'${x}'`).join(',');
const ends = (l: string[]) => l.map((x) => `p.domain LIKE '%.${x}'`).join(' OR ');
const open = `(p.domain NOT LIKE '%.%' OR ${ends(OTHER)})`;
/** Dezelfde regels als hierboven, maar als databasevoorwaarde op publicatie p. De eenheidstest bewaakt dat ze gelijk blijven. */
export const LAND_SQL: Record<Land, string> = {
  nl: `(p.domain LIKE '%.nl' OR (p.lang='nl' AND ${open} AND p.domain NOT IN (${q([...DE_COM, ...EU_COM])})))`,
  de: `(p.domain LIKE '%.de' OR p.domain IN (${q(DE_COM)}) OR (p.lang='de' AND ${open} AND p.domain NOT IN (${q(EU_COM)})))`,
  eu: `(${ends(['nl', 'de', ...EU_TLD])} OR p.domain IN (${q([...DE_COM, ...EU_COM])}) OR (p.lang IN ('nl','de') AND ${open}))`,
};
export const isLand = (s: string | null): s is Land => s === 'nl' || s === 'de' || s === 'eu';
