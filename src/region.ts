// Uit welk land komt een nieuwsbron? Gebaseerd op het webadres, en anders op de taal van de bron.
export type Land = 'nl' | 'de' | 'eu';
const EU_TLD = ['be', 'uk', 'fr', 'it', 'es', 'at', 'ch', 'lu', 'ie', 'pt', 'dk', 'se', 'no', 'fi', 'pl', 'cz', 'sk', 'hu', 'ro', 'bg', 'gr', 'hr', 'si', 'ee', 'lv', 'lt', 'eu'];
// Europese uitgevers met een .com-adres
const EU_COM = ['topgear.com', 'thedrum.com', 'ft.com', 'reuters.com', 'theguardian.com', 'bbc.com', 'euronews.com', 'whatcar.com', 'carthrottle.com', 'pistonheads.com', 'just-auto.com', 'fleetnews.com', 'thecarexpert.co.uk', 'motoringresearch.com', 'bfmtv.com', 'france24.com', 'largus.fr', 'caradisiac.com', 'lefigaro.fr', 'motorsport-total.com', 'swissinfo.ch', 'thetimes.com', 'autofans.be'];
const DE_COM = ['electrive.com', 'volkswagen-newsroom.com', 'volkswagen-group.com', 'dw.com'];
const OTHER = ['com', 'org', 'net', 'info', 'io', 'tv', 'co', 'news'];

const WORDS: Record<string, string> = {
  nl: 'de het een van en voor met niet naar wordt worden zijn ook maar op bij uit deze dit nieuwe heeft geslaagd rijtest gezinsauto prijs prijzen elektrische bereik verkoop fabriek werknemers staking getest eerste tweedehands meer over geen wil krijgt die dat door om als aan tot nog wel waarom hoe onze jaar komt gaat moet kan zo nu te',
  de: 'der die das und für mit nicht ist auf den dem des ein eine einen einem von vom im zu zum zur wird werden bei beim auch nach sich neue neuer neues preis preise werk elektroauto fahrbericht reichweite verkauf streik erste gebrauchtwagen kommt jetzt so aus wie es noch mehr gibt hat sind wir über um vor als an am warum',
  en: 'the and of to for with is on at by from its new will are has this that after a an be as it how why your you more than we was were have not now what could',
  fr: 'le la les des et du une un en pour est sur dans au aux avec par ce qui plus que de à son ses sont pas se cette nouvelle nouveau prêt grève salariés',
  it: 'il lo la gli di che e per con del della dei delle una un nel sono è più da si come alla nuova nuovo anche',
  es: 'el la los las de que y en por con del una un para se su es más como al lo sus nuevo nueva sin',
  xx: 'og och på av af til till med som ikke inte för w na się jest oraz ve bir için dan yang ini untuk dengan',
};
const LEX = Object.entries(WORDS).map(([k, w]) => [k, new Set(w.split(' '))] as const);
/** Taal van een bericht op basis van veelvoorkomende woorden. 'und' = niet vast te stellen. */
export function detectLang(text: string): string {
  const w = text.toLowerCase().normalize('NFC').split(/[^\p{L}]+/u).filter(Boolean), sc: Record<string, number> = {};
  for (const [k, set] of LEX) sc[k] = w.filter((x) => set.has(x)).length;
  sc.de += w.filter((x) => /[ßäöü]/.test(x) && !/^(škoda|citroën)$/.test(x)).length * 0.6;
  sc.nl += w.filter((x) => /ij|[aeou]{2}[bcdfgklmnprst]en$|heid$|sch/.test(x) && !/^(sch|beijing)/.test(x)).length * 0.4;
  const top = Object.entries(sc).sort((a, b) => b[1] - a[1]);
  return top[0][1] >= 1 && top[0][1] > top[1][1] && top[0][0] !== 'xx' ? top[0][0] : 'und';
}
/** Taal van een eigen feed staat vast; bij zoekresultaten telt de tekst zelf, niet de zoekopdracht. */
export const pubLang = (via: string, feedLang: string, title: string, excerpt: string) => (via === 'rss' ? feedLang : detectLang(title + ' ' + excerpt));

export function lands(domain: string, lang: string): Land[] {
  const tld = domain.includes('.') ? domain.slice(domain.lastIndexOf('.') + 1) : '';
  if (tld === 'nl') return ['nl', 'eu'];
  if (tld === 'de' || DE_COM.includes(domain)) return ['de', 'eu'];
  if (EU_TLD.includes(tld) || EU_COM.includes(domain)) return ['eu'];
  if (!tld || OTHER.includes(tld)) return lang === 'nl' ? ['nl', 'eu'] : lang === 'de' ? ['de', 'eu'] : lang === 'fr' || lang === 'it' ? ['eu'] : [];
  return [];
}
const q = (l: string[]) => l.map((x) => `'${x}'`).join(',');
const ends = (l: string[]) => l.map((x) => `p.domain LIKE '%.${x}'`).join(' OR ');
const open = `(p.domain NOT LIKE '%.%' OR ${ends(OTHER)})`;
/** Dezelfde regels als hierboven, maar als databasevoorwaarde op publicatie p. De eenheidstest bewaakt dat ze gelijk blijven. */
export const LAND_SQL: Record<Land, string> = {
  nl: `(p.domain LIKE '%.nl' OR (p.lang='nl' AND ${open} AND p.domain NOT IN (${q([...DE_COM, ...EU_COM])})))`,
  de: `(p.domain LIKE '%.de' OR p.domain IN (${q(DE_COM)}) OR (p.lang='de' AND ${open} AND p.domain NOT IN (${q(EU_COM)})))`,
  eu: `(${ends(['nl', 'de', ...EU_TLD])} OR p.domain IN (${q([...DE_COM, ...EU_COM])}) OR (p.lang IN ('nl','de','fr','it') AND ${open}))`,
};
export const isLand = (s: string | null): s is Land => s === 'nl' || s === 'de' || s === 'eu';
