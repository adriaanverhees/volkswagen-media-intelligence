// Regels zonder AI: relevantie, modelherkenning, categorie, reviewherkenning en basisbelang.
import { fold } from './text.ts';

export interface Model { id: string; name: string; pattern: string; commercial: number; generic: number }
export const CATEGORIES: [string, string, number][] = [
  ['rijtest', 'Rijtesten & autoreviews', 100], ['vergelijk', 'Vergelijkende autotests', 90], ['marketing', 'Marketing & campagnes', 95],
  ['merk', 'Merkpositionering', 90], ['nieuwmodel', 'Nieuwe personenautomodellen', 90], ['concurrentie', 'Concurrentie', 85],
  ['verkoop', 'Verkoop & marktaandeel', 80], ['reputatie', 'PR & merkreputatie', 80], ['ev', 'Elektrificatie & EV', 75],
  ['innovatie', 'Innovatie & technologie', 70], ['productupdate', 'Productupdates', 70], ['veiligheid', 'Veiligheid & terugroepacties', 65],
  ['group', 'Volkswagen Group', 65], ['financieel', 'Financiële resultaten', 40], ['strategie', 'Bedrijfsstrategie', 60],
  ['duurzaamheid', 'Duurzaamheid', 50], ['productie', 'Productie & fabrieken', 25], ['bedrijfswagens', 'Bedrijfswagens & bestelwagens', 15],
  ['algemeen', 'Algemeen Volkswagen-nieuws', 50],
];
// generic = 1: naam heeft ook andere betekenissen, dus alleen tellen als Volkswagen in de tekst staat.
export const MODELS: Model[] = [
  ['golf', 'Golf', 'golf(?: ?(?:gti|r|gte|variant|[1-9]|viii|ix))?', 0, 1], ['polo', 'Polo', 'polo(?: gti)?', 0, 1], ['troc', 'T-Roc', 't-?roc', 0, 0],
  ['tcross', 'T-Cross', 't-?cross', 0, 0], ['tiguan', 'Tiguan', 'tiguan', 0, 0], ['tayron', 'Tayron', 'tayron', 0, 0], ['passat', 'Passat', 'passat', 0, 0],
  ['touareg', 'Touareg', 'touareg', 0, 0], ['taigo', 'Taigo', 'taigo', 0, 0], ['id1', 'ID.1 / ID. Every1', 'id\\.? ?(?:1|every ?1)', 0, 1], ['idpolo', 'ID. Polo', 'id\\.? ?(?:polo|2(?:all)?)', 0, 1],
  ['idtiguan', 'ID. Tiguan', 'id\\.? ?tiguan', 0, 1], ['idcross', 'ID. Cross', 'id\\.? ?cross', 0, 1], ['id3', 'ID.3', 'id\\.? ?3(?: neo)?', 0, 1], ['id4', 'ID.4', 'id\\.? ?4', 0, 1], ['id5', 'ID.5', 'id\\.? ?5', 0, 1],
  ['id7', 'ID.7', 'id\\.? ?7', 0, 1], ['idbuzz', 'ID. Buzz', 'id\\.? ?buzz', 0, 0], ['arteon', 'Arteon', 'arteon', 0, 0], ['up', 'up!', 'e-?up!?', 0, 1],
  ['transporter', 'Transporter / Multivan', 'transporter|multivan|california', 1, 1], ['caddy', 'Caddy', 'caddy', 1, 1], ['crafter', 'Crafter', 'crafter', 1, 1], ['amarok', 'Amarok', 'amarok', 1, 0],
].map(([id, name, pattern, commercial, generic]) => ({ id, name, pattern, commercial, generic }) as Model);

const VW = /\b(volkswagen|vw|volkswagens|vw's)\b/;
const GROUP = /\b(vw[- ]konzern|volkswagen[- ](group|konzern|groep|ag)|oliver blume|thomas schafer|wolfsburg|cariad|powerco)\b/;
const compiled = new Map<string, RegExp>();
export const rx = (p: string) => { let r = compiled.get(p); if (!r) { try { r = new RegExp(`(?<![a-z0-9])(?:${p})(?![a-z0-9])`); } catch { r = /$^/; } compiled.set(p, r); } return r; };

export function findModels(text: string, models: Model[]): string[] {
  const t = fold(text), vw = VW.test(t);
  let hit = models.filter((m) => (vw || !m.generic) && rx(m.pattern).test(t)).map((m) => m.id);
  if (hit.includes('idpolo') && !/(?<!id\.? ?)polo/.test(t)) hit = hit.filter((x) => x !== 'polo');
  if (hit.includes('idtiguan') && !/(?<!id\.? ?)tiguan/.test(t)) hit = hit.filter((x) => x !== 'tiguan');
  return hit;
}
const ADS = /\b(te koop|occasions?|tweedehands (?:auto|volkswagen|vw)s? kopen|private lease aanbieding|for sale|used cars? for sale|gebrauchtwagen(?:markt| kaufen| angebote)|jahreswagen kaufen|dealer inventory|voorraad(?:auto)?|proefrit aanvragen|bekijk ons aanbod|coupon|gutschein|kortingscode|leasing[- ]?deal|leasingangebot|lease deals?)\b|^gebrauchte?r?s? (?:vw|volkswagen)|\bkm-?stand\b|\b\d{2,3}[.,]\d{3} ?km\b.*€/;
const JUNK = /\b(horoscope|stock forecast 20|golfbaan|golf course|golf club|golfclub|golfer|pga tour|ryder cup|liv golf|water ?polo|polo shirt|poloshirt|golfkriel|golfstaaten|golfstaten|golf von|golf van)\b/;

/** Waarom iets wel of niet bij Volkswagen hoort. */
export function relevance(title: string, excerpt: string, models: Model[]): { ok: boolean; reason: string } {
  const t = fold(title), all = fold(title + ' ' + excerpt);
  if (ADS.test(t)) return { ok: false, reason: 'advertentie' };
  if (JUNK.test(t) && !VW.test(t)) return { ok: false, reason: 'andere betekenis' };
  if (VW.test(t) || GROUP.test(t)) return { ok: true, reason: 'titel' };
  if (findModels(title, models).length) return { ok: true, reason: 'model' };
  if (VW.test(all) || GROUP.test(all)) return { ok: true, reason: 'tekst' };
  return { ok: false, reason: 'geen Volkswagen' };
}

const COMPARE = /\b(vergelijkende test|dubbeltest|multitest|vergelijkingstest|comparison test|group test|twin test|vergleichstest|versus|vs\.?)\b/;
const REVIEW = /\b(rijtest|autotest|duurtest|rijimpressie|eerste kennismaking|eerste rit|wij reden|getest|gereden|review|road ?test|first drive|long[- ]term test|driven|fahrbericht|im test|einzeltest|dauertest|erste fahrt|testrit|test drive|testverslag|getestet)\b|^test\b|\btest:|:\s*test\b/;
const NOTREVIEW = /\b(crash ?test|euro ?ncap|software ?test|test ?fabriek|testfase|accutest|under review|strategic review|reviews? (?:its|plans|strategy)|review of (?:its|the) (?:strategy|plants)|wltp|elandtest|\w+-driven)\b|-driven\b/;
export function reviewKind(title: string): 'rijtest' | 'vergelijk' | null {
  const t = fold(title);
  if (NOTREVIEW.test(t)) return null;
  if (COMPARE.test(t) && !/\b(rechter|court|gericht|lawsuit|klage)\b/.test(t)) return 'vergelijk';
  return REVIEW.test(t) ? 'rijtest' : null;
}
export const isOpinion = (title: string) => /\b(interview|opinie|column|commentaar|opinion|kommentar|kolumne|in gesprek met|im gesprach)\b/.test(fold(title));
export const isSponsored = (s: string) => /\b(sponsored|gesponsord|advertorial|anzeige|partnercontent|branded content|in samenwerking met)\b/.test(fold(s));

const RULES: [string, RegExp][] = [
  ['veiligheid', /\b(recall|terugroep\w*|ruckruf\w*|safety|veiligheid|ncap|brandgevaar|crash ?test)\b/],
  ['marketing', /\b(campagne|campaign|kampagne|reclame|commercial|werbung|advert\w*|marketing|sponsor\w*|reclamebureau|ad agency|tv-spot|merkactivatie)\b/],
  ['financieel', /\b(winst\w*|profit|earnings|gewinn\w*|omzet|revenue|umsatz|kwartaal\w*|quarter\w*|quartal\w*|dividend|aandeel|aandelen|aktie\w*|shares?|marge|rendite|results)\b/],
  ['verkoop', /\b(verkoop\w*|verkocht\w*|sales|sold|absatz\w*|marktaandeel|market share|marktanteil|registraties|registrations|neuzulassungen|deliveries|auslieferungen|bestverkochte|best[- ]selling)\b/],
  ['bedrijfswagens', /\b(bestelwagen\w*|bestelbus\w*|bedrijfswagen\w*|nutzfahrzeuge|commercial vehicles?|vans?|transporter|crafter|caddy|amarok)\b/],
  ['productie', /\b(fabriek\w*|plants?|factory|factories|werk (?:in|zwickau|emden|osnabruck|dresden)|produktion|productie\w*|production|stellenabbau|job cuts|banen|ontslag\w*|layoffs|vakbond|ig metall|staking|strike)\b/],
  ['nieuwmodel', /\b(onthul\w*|unveil\w*|reveal\w*|debut\w*|premiere|vorgestellt|enthullt|nieuwe generatie|next[- ]gen\w*|new generation|neue generation|concept|spy shots?|spionage\w*|erlkonig\w*|dit is de nieuwe|world premiere|launch\w*)\b/],
  ['productupdate', /\b(facelift|update|vernieuwd\w*|modelljahr|model year|modeljaar|uitvoering\w*|edition|special edition|prijs|prijzen|pricing|preise?|motorisatie|refresh\w*)\b/],
  ['innovatie', /\b(software|autono\w*|self-driving|zelfrijdend\w*|ai|ki|technolog\w*|rivian|platform|solid[- ]state|patent|robotaxi\w*|chip\w*)\b/],
  ['ev', /\b(elektri\w*|electric|evs?|elektro\w*|accu\w*|battery|batter\w*|laad\w*|charging|laden|range|actieradius|reichweite|id\. ?\w+)\b/],
  ['duurzaamheid', /\b(duurza\w*|sustainab\w*|nachhaltig\w*|co2|klimaat|climate|emissie\w*|emissions)\b/],
  ['reputatie', /\b(dieselgate|rechtszaak|rechter|lawsuit|court|gericht\w*|klage|schandaal|scandal|skandal|boete|fine|kritiek|criticism|kritik|imago|reputati\w*|claim)\b/],
  ['merk', /\b(merk\w*|brand|marke|positioner\w*|design language|logo|slogan)\b/],
  ['strategie', /\b(strateg\w*|bezuinig\w*|sparprogramm|cost[- ]cutting|ceo|bestuur|board|vorstand|aufsichtsrat|joint venture|samenwerking|partnership|tariff\w*|zoll\w*|heffing\w*|china)\b/],
  ['concurrentie', /\b(byd|tesla|toyota|renault|stellantis|peugeot|hyundai|kia|ford|bmw|mercedes\w*|chinese merken|rivalen|rivals?|concurrent\w*|konkurrenz)\b/],
  ['group', GROUP],
];
export function categorise(title: string, excerpt: string, review: string | null): { category: string; tags: string[] } {
  const t = fold(title), e = fold(excerpt);
  const inTitle = RULES.filter(([, r]) => r.test(t)).map(([k]) => k);
  const inText = RULES.filter(([k, r]) => !inTitle.includes(k) && r.test(e)).map(([k]) => k);
  // Een los woord in de omschrijving is zwak bewijs: dan hooguit een neutrale hoofdcategorie, de rest wordt tag.
  const weak = inText.find((k) => ['ev', 'innovatie', 'verkoop', 'financieel'].includes(k));
  const category = review || inTitle[0] || weak || 'algemeen';
  return { category, tags: [...new Set([...inTitle, ...inText])].filter((k) => k !== category).slice(0, 5) };
}
const BASE: Record<string, number> = { veiligheid: 62, strategie: 55, nieuwmodel: 58, financieel: 52, verkoop: 50, rijtest: 48, vergelijk: 50, reputatie: 52, group: 45, marketing: 44, merk: 44, productie: 46, ev: 44, innovatie: 44, concurrentie: 42, productupdate: 40, duurzaamheid: 36, bedrijfswagens: 32, algemeen: 34 };
/** Algemene nieuwswaarde 0-100, los van persoonlijke voorkeur. */
export function importance(category: string, pubs: number, quality: number, aiScore: number | null): number {
  const base = aiScore === null ? BASE[category] ?? 34 : 0.6 * aiScore + 0.4 * (BASE[category] ?? 34);
  return Math.round(Math.min(100, base + Math.min(28, 9 * Math.log2(Math.max(1, pubs))) + (quality - 0.6) * 20));
}
