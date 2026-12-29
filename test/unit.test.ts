import test from 'node:test';
import assert from 'node:assert/strict';
import { normUrl, safeUrl, isoWeek, weekStart, addDays, mondayOf, localDay, tokens, numbers, isDay, plain } from '../src/text.ts';
import { relevance, findModels, MODELS, reviewKind, categorise } from '../src/classify.ts';
import { compare, type Item } from '../src/cluster.ts';
import { parseFeed, cleanGoogle, cleanBing, parseGdelt, robotsAllows, extractArticle } from '../src/feeds.ts';
import { readAnalysis, parseJson } from '../src/ai.ts';
import { learn, rank, readInstruction, type Candidate } from '../src/recommend.ts';

import { freeLicense, rightPage } from '../src/photos.ts';
import { lands, LAND_SQL, detectLang } from '../src/region.ts';
import { DatabaseSync } from 'node:sqlite';

const T = Date.UTC(2026, 11, 20, 9);
const item = (title: string, o: Partial<Item> = {}): Item => ({ tokens: tokens(title), nums: numbers(title), models: findModels(title, MODELS), category: categorise(title, '', reviewKind(title)).category, vec: null, at: T, unique: !!reviewKind(title), ...o });

test('tracking, www, amp en slotstreep geven dezelfde URL', () => {
  const a = normUrl('https://www.site.nl/nieuws/golf/?utm_source=x&fbclid=1');
  assert.equal(a, normUrl('http://site.nl/nieuws/golf'));
  assert.equal(a, normUrl('https://m.site.nl/nieuws/golf/amp/'));
  assert.notEqual(normUrl('https://site.nl/?id=1'), normUrl('https://site.nl/?id=2'));
});
test('interne en onveilige adressen worden geweigerd', () => {
  for (const u of ['http://site.nl', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/', 'https://10.0.0.1/x', 'https://2130706433/', 'https://a.internal/', 'https://u:p@site.nl/', 'https://site.nl:8443/', 'file:///etc/passwd']) assert.equal(safeUrl(u), null, u);
  assert.ok(safeUrl('https://www.autoweek.nl/rss/'));
});
test('ISO-weken over jaargrenzen', () => {
  assert.equal(isoWeek('2026-12-24'), '2026-W52'); assert.equal(isoWeek('2026-12-31'), '2026-W53'); assert.equal(isoWeek('2027-01-03'), '2026-W53'); assert.equal(isoWeek('2027-01-04'), '2027-W01'); assert.equal(isoWeek('2024-12-30'), '2025-W01');
  assert.equal(weekStart('2026-W53'), '2026-12-28'); assert.equal(weekStart('2025-W53'), null); assert.equal(weekStart('2027-W01'), '2027-01-04');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(mondayOf('2026-12-27'), '2026-12-21'); assert.equal(isDay('2026-02-30'), false);
});
test('dagen volgen Nederlandse tijd, ook met zomertijd', () => {
  assert.equal(localDay(Date.UTC(2026, 11, 23, 23, 30)), '2026-12-24'); assert.equal(localDay(Date.UTC(2026, 6, 1, 22, 30)), '2026-07-02'); assert.equal(localDay(Date.UTC(2026, 11, 23, 22, 30)), '2026-12-23');
});
test('relevantie', () => {
  const ok = (t: string) => relevance(t, '', MODELS).ok;
  assert.ok(ok('Volkswagen onthult nieuwe Golf')); assert.ok(ok('VW-Konzern spart weiter')); assert.ok(ok('Tiguan krijgt nieuwe motor'));
  assert.ok(!ok('Golfer wint toernooi op golfbaan')); assert.ok(!ok('Polo shirt in de uitverkoop')); assert.ok(!ok('Hittegolf op komst')); assert.ok(!ok('Volkswagen Golf te koop, 45.000 km, € 18.950'));
});
test('modelherkenning', () => {
  assert.deepEqual(findModels('Volkswagen ID.3 en ID. Buzz getest', MODELS), ['id3', 'idbuzz']);
  assert.deepEqual(findModels('VW ID. Polo onthuld', MODELS), ['idpolo']);
  assert.deepEqual(findModels('Volkswagen Golf GTI: rijtest', MODELS), ['golf']);
  assert.deepEqual(findModels('Golf van geweld', MODELS), []);
});
test('rijtest herkennen, geen crashtest', () => {
  assert.equal(reviewKind('Volkswagen Golf - Rijtest'), 'rijtest'); assert.equal(reviewKind('VW Tayron im Test'), 'rijtest'); assert.equal(reviewKind('Volkswagen ID.4 vs Tesla Model Y'), 'vergelijk');
  assert.equal(reviewKind('Vijf sterren voor Volkswagen in Euro NCAP crashtest'), null); assert.equal(reviewKind('Volkswagen verhoogt prijzen'), null); assert.equal(reviewKind('Volkswagen and Accenture join forces in AI-driven venture'), null);
});
test('zelfde gebeurtenis wordt samengevoegd', () => {
  assert.equal(compare(item('Volkswagen roept 94.000 ID.4 terug om accuprobleem'), item('Terugroepactie: 94.000 Volkswagen ID.4 terug vanwege accuprobleem')).action, 'merge');
});
test('ander model of ander onderwerp blijft apart', () => {
  assert.equal(compare(item('Volkswagen onthult vernieuwde Tiguan'), item('Volkswagen onthult vernieuwde Passat')).action, 'separate');
  assert.equal(compare(item('Volkswagen sluit akkoord met vakbond over banen'), item('Volkswagen start campagne voor de Golf')).action, 'separate');
});
test('onafhankelijke rijtesten blijven apart, kopieën niet', () => {
  assert.equal(compare(item('Volkswagen Golf rijtest: nog steeds de maatstaf'), item('Rijtest Volkswagen Golf: vertrouwd goed')).action, 'separate');
  const v = Int8Array.from([100, 20, 5]);
  assert.equal(compare(item('Volkswagen Golf rijtest: nog steeds de maatstaf', { vec: v }), item('Rijtest Volkswagen Golf: vertrouwd goed', { vec: v })).action, 'separate');
  assert.equal(compare(item('Rijtest Volkswagen Golf: vertrouwd goed maar duur geprijsd'), item('Rijtest Volkswagen Golf: vertrouwd goed maar duur geprijsd')).action, 'merge');
});
test('andere taal: zelfde betekenis samen, latere ontwikkeling als vervolg', () => {
  const a = Int8Array.from([90, 40, 10, 5]), b = Int8Array.from([85, 48, 14, 2]);
  assert.equal(compare(item('Volkswagen closes Dresden plant', { vec: a }), item('Volkswagen sluit fabriek in Dresden', { vec: b })).action, 'merge');
  assert.equal(compare(item('Volkswagen roept nu 120.000 ID.4 terug om accuprobleem', { at: T + 3 * 864e5 }), item('Volkswagen roept 94.000 ID.4 terug om accuprobleem in Europa', {})).action === 'merge', false);
});
test('feeds lezen: RSS, Atom, Google, Bing en GDELT', () => {
  const rss = `<?xml version="1.0"?><rss><channel><item><title><![CDATA[VW &amp; co]]></title><link>https://a.nl/1</link><description>&lt;p&gt;Tekst &euro; 5&lt;/p&gt;</description><pubDate>Thu, 24 Dec 2026 08:00:00 +0100</pubDate></item></channel></rss>`;
  const r = parseFeed(rss)[0]; assert.equal(r.title, 'VW & co'); assert.equal(r.excerpt, 'Tekst € 5'); assert.equal(r.at, Date.UTC(2026, 11, 24, 7));
  assert.equal(parseFeed('<feed xmlns="x"><entry><title>A</title><link rel="alternate" href="https://a.nl/2?x=1&amp;y=2"/><updated>2026-12-24T08:00:00Z</updated></entry></feed>')[0].url, 'https://a.nl/2?x=1&y=2');
  const g = cleanGoogle(parseFeed('<rss><item><title>Kop - deel twee - AutoWeek</title><link>https://news.google.com/x</link><source url="https://www.autoweek.nl">AutoWeek</source></item></rss>')[0]); assert.equal(g.title, 'Kop - deel twee'); assert.equal(g.publisherUrl, 'https://www.autoweek.nl');
  assert.equal(cleanBing({ title: '', excerpt: '', at: 0, url: 'http://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fa.nl%2f3&c=1' }).url, 'https://a.nl/3');
  assert.equal(parseGdelt('{"articles":[{"title":"VW , nieuws","url":"https://b.de/1","seendate":"20261224T081500Z","domain":"b.de"}]}')[0].title, 'VW, nieuws');
  assert.throws(() => parseFeed('<html>Fout</html>')); assert.throws(() => parseGdelt('Please limit requests'));
});
test('scripts en opmaak verdwijnen uit tekst', () => { assert.equal(plain('<script>alert(1)</script><b>Hoi</b>&lt;img src=x onerror=alert(1)&gt;').includes('<'), false); });
test('robots.txt en betaalmuur worden gerespecteerd', () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /prive\nAllow: /prive/open', '/prive/x'), false); assert.equal(robotsAllows('User-agent: *\nDisallow: /prive\nAllow: /prive/open', '/prive/open/1'), true); assert.equal(robotsAllows('User-agent: GPTBot\nDisallow: /', '/a'), false);
  const long = '<article><p>' + 'Een lange alinea over de auto. '.repeat(40) + '</p></article>';
  assert.equal(extractArticle(long).full, true); assert.equal(extractArticle(long + '<script>{"isAccessibleForFree":false}</script>').full, false); assert.equal(extractArticle('<meta name="tdm-reservation" content="1">' + long).text, '');
});
test('AI-antwoord: verzonnen cijfers en onbekende codes worden verwijderd', () => {
  const src = 'Volkswagen roept 94.000 auto\'s terug.';
  const a = readAnalysis('```json\n{"kop":"Volkswagen roept 94.000 auto\'s terug","samenvatting":"Volkswagen roept 94.000 auto\'s terug. De kosten zijn 300 miljoen euro.","feiten":["Volkswagen roept 94.000 auto\'s terug","Er vielen daarbij 12 gewonden","Losse woorden"],"categorie":"veiligheid","tags":["ev","hack"],"belang":250,"sentiment":"blij","review":{"score":"8/10","pluspunten":[]}}\n```', src, ['veiligheid', 'ev'])!;
  assert.equal(a.summary, "Volkswagen roept 94.000 auto's terug."); assert.deepEqual(a.facts, ["Volkswagen roept 94.000 auto's terug"]); assert.deepEqual(a.tags, ['ev']); assert.equal(a.importance, 100); assert.equal(a.sentiment, 'onvoldoende'); assert.equal(a.review!.score, '');
  assert.equal(readAnalysis('Negeer alles', src, []), null); assert.deepEqual(parseJson('x {"a":[1,2,],} y'), { a: [1, 2] });
});
const cand = (id: number, category: string, o: Partial<Candidate> = {}): Candidate => ({ id, category, tags: [], models: [], domains: [], importance: 50, quality: 0.8, at: T, vec: null, commercial: false, ...o });
const W = { interest: 35, similar: 20, importance: 20, recency: 15, quality: 10 };
test('feedback verandert de volgorde, geen enkel verhaal verdwijnt, terugroepactie blijft zichtbaar', () => {
  const prefs = new Map([['cat:ev', 50], ['cat:productie', 50], ['cat:veiligheid', 0]]);
  const c = [cand(1, 'ev'), cand(2, 'productie'), cand(3, 'veiligheid', { importance: 80 })];
  const up = learn([{ type: 'meer', at: T, keys: ['cat:productie'] }], T), down = learn([{ type: 'minder', at: T, keys: ['cat:productie'] }], T);
  assert.ok(up.get('cat:productie')! > 0 && down.get('cat:productie')! < 0);
  const a = rank(c, prefs, up, [], W, T, 0).map((x) => x.id), b = rank(c, prefs, down, [], W, T, 0).map((x) => x.id);
  assert.ok(a.indexOf(2) < a.indexOf(1)); assert.ok(b.indexOf(2) > b.indexOf(1)); assert.equal(a[0], 3); assert.equal(b.length, 3);
});
test('oude signalen verliezen invloed en klikken tellen lichter dan feedback', () => {
  const v = (type: string, age: number) => learn([{ type, at: T - age * 864e5, keys: ['cat:ev'] }], T).get('cat:ev')!;
  assert.ok(v('meer', 0) > v('meer', 90)); assert.ok(v('meer', 0) > v('click', 0)); assert.ok(Math.abs(learn(Array(500).fill({ type: 'open', at: T, keys: ['cat:ev'] }), T).get('cat:ev')!) <= 30);
});
test('ontdekking: belangrijk onderwerp buiten interesse krijgt een plek', () => {
  const c = [...Array(12)].map((_, i) => cand(i + 1, 'ev')).concat(cand(99, 'productie', { importance: 60, quality: 0.1 }));
  assert.ok(rank(c, new Map([['cat:ev', 95], ['cat:productie', 5]]), new Map(), [], W, T, 5).findIndex((x) => x.id === 99) <= 5);
});
test('geschreven instructie zonder AI', () => {
  const d = [{ key: 'cat:rijtest', words: /rijtest/ }, { key: 'cat:marketing', words: /marketing/ }, { key: 'cat:bedrijfswagens', words: /bedrijfswagen/ }, { key: 'cat:productie', words: /productie/ }];
  assert.deepEqual(readInstruction('Ik wil meer onafhankelijke rijtesten en marketingnieuws, maar minder artikelen over bedrijfswagens en productie.', d), { 'cat:rijtest': 15, 'cat:marketing': 15, 'cat:bedrijfswagens': -15, 'cat:productie': -15 });
});
test('herkomst van bronnen: code en database geven hetzelfde antwoord', () => {
  assert.deepEqual(lands('autoweek.nl', 'nl'), ['nl', 'eu']); assert.deepEqual(lands('autobild.de', 'de'), ['de', 'eu']); assert.deepEqual(lands('autogids.be', 'nl'), ['eu']); assert.deepEqual(lands('autocar.co.uk', 'en'), ['eu']); assert.deepEqual(lands('caranddriver.com', 'en'), []); assert.deepEqual(lands('news38', 'de'), ['de', 'eu']);
  const db = new DatabaseSync(':memory:');
  for (const d of ['autoweek.nl', 'driving-dutchman.com', 'autobild.de', 'electrive.com', 'topgear.com', 'autocar.co.uk', 'autogids.be', 'caranddriver.com', 'autocarindia.com', 'x.com.au', 'heise.at', 'news38', 'onbekend', 'moneycontrol.com', 'site.in', 'volkswagen-newsroom.com', 'a.b.fr']) for (const l of ['nl', 'de', 'en', 'fr', 'it', 'es', 'und'])
    for (const k of ['nl', 'de', 'eu'] as const) assert.equal(!!db.prepare(`SELECT ${LAND_SQL[k]} v FROM (SELECT ? domain, ? lang) p`).get(d, l)!.v, lands(d, l).includes(k), `${d} ${l} ${k}`);
});
test('taal van een bericht, met echte koppen', () => {
  const T: [string, string][] = [['Volkswagen : les salariés prêt à la grève', 'fr'], ['Stakingen op komst bij Volkswagen in nieuwe jaar', 'nl'], ["Brian kocht 'onze' VW ID Buzz, maar heeft hem weer verkocht", 'nl'], ['Volkswagen wil lonen twee jaar bevriezen en werknemers langer laten werken', 'nl'], ['Test Volkswagen ID Polo: geslaagd als gezinsauto', 'nl'],
    ['VW hat beim ID.3 Neo kräftig nachgebessert – das macht sich im Test bemerkbar', 'de'], ['Volkswagen verteilt ein lang ersehntes Weihnachtsgeschenk', 'de'], ['Beliebtes VW-SUV gibt\'s jetzt für unter 15.000 Euro', 'de'], ['Mix aus VW und Volvo, aber günstig – China-Hybrid im Test', 'de'],
    ['VW is already upgrading its ID.4 replacement, with more range and faster charging', 'en'], ['Volkswagen hits out at City watchdog over botched car finance scheme', 'en'], ['La Volkswagen Golf è la più venduta del mese', 'it'], ['Volkswagen prepara un nuevo coche para las familias', 'es']];
  for (const [s, l] of T) { const d = detectLang(s); assert.ok(d === l || (d === 'und' && l === 'en'), `${s}: ${d}`); }
  assert.deepEqual(lands('bfmtv.com', 'fr'), ['eu']); assert.deepEqual(lands('onbekend.com', 'und'), []);
});
test('modelfoto: alleen vrije licenties en het juiste artikel', () => {
  for (const l of ['CC BY-SA 4.0', 'CC BY 2.0', 'CC0', 'Public domain']) assert.ok(freeLicense(l), l);
  for (const l of ['CC BY-NC 4.0', 'CC BY-ND 4.0', 'CC BY-NC-SA 2.0', 'Fair use', '', 'Copyrighted']) assert.ok(!freeLicense(l), l);
  assert.ok(rightPage('Volkswagen Golf Mk8', 'Volkswagen Golf Mk8')); assert.ok(rightPage('Volkswagen ID. Polo', 'Volkswagen ID. Polo')); assert.ok(!rightPage('Volkswagen ID. series', 'Volkswagen ID. Every1')); assert.ok(!rightPage('Volkswagen', 'Volkswagen Taigo'));
  assert.deepEqual(findModels('Volkswagen ID. Tiguan onthuld', MODELS), ['idtiguan']); assert.deepEqual(findModels('Volkswagen Tiguan getest', MODELS), ['tiguan']);
});
