// Databaseschema, migraties en startgegevens (SQLite in het Durable Object).
import { pubLang } from './region.ts';
import { CATEGORIES, MODELS } from './classify.ts';

export type Sql = SqlStorage;
export type Row = Record<string, any>;
/** Telt gelezen en geschreven rijen mee, voor de bewaking van de gratis daglimiet. */
export const meter = { read: 0, written: 0 };
export function all(sql: Sql, q: string, ...b: any[]): Row[] {
  const c = sql.exec(q, ...b);
  const r = c.toArray() as Row[];
  meter.read += c.rowsRead; meter.written += c.rowsWritten;
  return r;
}
export const one = (sql: Sql, q: string, ...b: any[]): Row | undefined => all(sql, q, ...b)[0];
export const marks = (n: number) => Array(n).fill('?').join(',');

/** Nieuwe wijzigingen altijd ACHTERAAN toevoegen; bestaande regels nooit aanpassen. */
export const MIGRATIONS: string[] = [`
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE models (id TEXT PRIMARY KEY, name TEXT NOT NULL, pattern TEXT NOT NULL, commercial INTEGER NOT NULL DEFAULT 0, generic INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sources (id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('rss','gnews','bing','gdelt')), name TEXT NOT NULL, url TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'nl',
  region TEXT NOT NULL DEFAULT 'INT', type TEXT NOT NULL DEFAULT 'auto', quality REAL NOT NULL DEFAULT 0.6, homepage TEXT NOT NULL DEFAULT '', window TEXT NOT NULL DEFAULT '', once INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, interval_min INTEGER NOT NULL DEFAULT 60, last_attempt INTEGER, last_success INTEGER, last_error TEXT, fails INTEGER NOT NULL DEFAULT 0,
  found INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, etag TEXT, last_modified TEXT, discovered_at INTEGER, UNIQUE(kind,url,lang,window));
CREATE TABLE stories (id INTEGER PRIMARY KEY, title TEXT NOT NULL, title_src TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', facts TEXT NOT NULL DEFAULT '[]', why TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL REFERENCES categories(id), region TEXT NOT NULL DEFAULT 'INT', kind TEXT NOT NULL DEFAULT 'nieuws', official INTEGER NOT NULL DEFAULT 0, independent_review INTEGER NOT NULL DEFAULT 0,
  importance INTEGER NOT NULL DEFAULT 30, ai_importance INTEGER, sentiment TEXT NOT NULL DEFAULT 'onvoldoende', sentiment_why TEXT NOT NULL DEFAULT '', basis TEXT NOT NULL DEFAULT 'kop',
  day TEXT NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, pubs INTEGER NOT NULL DEFAULT 1, quality REAL NOT NULL DEFAULT 0.6, parent_id INTEGER, locked INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0, hidden_why TEXT NOT NULL DEFAULT '', ai_status TEXT NOT NULL DEFAULT 'pending', ai_tries INTEGER NOT NULL DEFAULT 0, ai_pubs INTEGER NOT NULL DEFAULT 0, ai_at INTEGER, vec BLOB);
CREATE INDEX stories_time ON stories(hidden, first_at DESC, id DESC);
CREATE INDEX stories_day ON stories(day);
CREATE INDEX stories_ai ON stories(ai_status, first_at DESC);
CREATE TABLE publications (id INTEGER PRIMARY KEY, story_id INTEGER NOT NULL REFERENCES stories(id), url TEXT NOT NULL, url_norm TEXT NOT NULL UNIQUE, title TEXT NOT NULL, title_norm TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '',
  publisher TEXT NOT NULL, domain TEXT NOT NULL, lang TEXT NOT NULL, region TEXT NOT NULL, quality REAL NOT NULL, official INTEGER NOT NULL DEFAULT 0, published_at INTEGER NOT NULL, date_known INTEGER NOT NULL DEFAULT 1,
  found_at INTEGER NOT NULL, source_id INTEGER, content_hash TEXT, via TEXT NOT NULL);
CREATE INDEX pubs_story ON publications(story_id);
CREATE UNIQUE INDEX pubs_title ON publications(domain, title_norm);
CREATE INDEX pubs_hash ON publications(content_hash);
CREATE TABLE url_alias (url_norm TEXT PRIMARY KEY, publication_id INTEGER NOT NULL);
CREATE TABLE story_tags (story_id INTEGER NOT NULL, tag TEXT NOT NULL, PRIMARY KEY (tag, story_id));
CREATE INDEX tags_story ON story_tags(story_id);
CREATE TABLE story_models (story_id INTEGER NOT NULL, model TEXT NOT NULL, PRIMARY KEY (model, story_id));
CREATE INDEX models_story ON story_models(story_id);
CREATE TABLE reviews (story_id INTEGER PRIMARY KEY, version TEXT, powertrain TEXT, conclusion TEXT, score TEXT, pros TEXT NOT NULL DEFAULT '[]', cons TEXT NOT NULL DEFAULT '[]', aspects TEXT NOT NULL DEFAULT '{}');
CREATE TABLE model_overviews (model TEXT PRIMARY KEY, data TEXT NOT NULL, reviews INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE reports (week TEXT PRIMARY KEY, data TEXT NOT NULL, final INTEGER NOT NULL DEFAULT 0, hash TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
CREATE VIRTUAL TABLE search USING fts5(title, summary, sources, tokenize='unicode61 remove_diacritics 2');
CREATE TABLE prefs (kind TEXT NOT NULL, key TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (kind, key));
CREATE TABLE interactions (id INTEGER PRIMARY KEY, type TEXT NOT NULL, story_id INTEGER, ref TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(type, story_id, ref, day));
CREATE TABLE feedback (story_id INTEGER NOT NULL, type TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (story_id, type));
CREATE TABLE interest_log (day TEXT NOT NULL, key TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (day, key));
CREATE TABLE corrections (id INTEGER PRIMARY KEY, type TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, score REAL, at INTEGER NOT NULL);
CREATE TABLE jobs (id INTEGER PRIMARY KEY, trigger TEXT NOT NULL, started INTEGER NOT NULL, touched INTEGER NOT NULL, finished INTEGER, status TEXT NOT NULL, queue TEXT NOT NULL DEFAULT '[]', total INTEGER NOT NULL DEFAULT 0,
  found INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, dups INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0);
CREATE TABLE errors (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, scope TEXT NOT NULL, message TEXT NOT NULL);
CREATE TABLE usage (day TEXT NOT NULL, metric TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (day, metric));
CREATE TABLE sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE login_fails (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE robots (host TEXT PRIMARY KEY, body TEXT NOT NULL, at INTEGER NOT NULL);
`,
'ALTER TABLE stories ADD COLUMN ai_model TEXT',
// Versie 3: taal van gevonden berichten vaststellen uit de tekst (zie fixLang)
'CREATE INDEX pubs_via ON publications(via)',
// Versie 4: gedeelde toegangscode en stemmen van collega's
`CREATE TABLE guests (hash TEXT PRIMARY KEY, code TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE team_votes (story_id INTEGER NOT NULL, guest TEXT NOT NULL, v INTEGER NOT NULL CHECK (v IN (-1,1)), at INTEGER NOT NULL, PRIMARY KEY (story_id, guest));`,
// Versie 5: gerichte indexen en bewaarde tellingen, zodat een groot archief binnen de gratis leeslimiet blijft.
`DROP INDEX stories_day;
CREATE INDEX stories_day ON stories(hidden, day);
DROP INDEX stories_ai;
CREATE INDEX stories_ai ON stories(ai_status, hidden, first_at DESC);
CREATE INDEX stories_value ON stories(hidden, importance DESC, first_at DESC, id DESC);
CREATE TABLE agg (key TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);`,
// Versie 6: vrije modelfoto's en het nieuwe model ID. Tiguan
`CREATE TABLE photos (model TEXT PRIMARY KEY, at INTEGER NOT NULL, ok INTEGER NOT NULL, data BLOB, mime TEXT, author TEXT, license TEXT, license_url TEXT, page TEXT);
INSERT OR IGNORE INTO models(id,name,pattern,commercial,generic,sort) VALUES ('idtiguan','ID. Tiguan','id\\.? ?tiguan',0,1,12);
INSERT OR IGNORE INTO story_models SELECT id,'idtiguan' FROM stories WHERE title_src LIKE '%ID. Tiguan%' OR title_src LIKE '%ID.Tiguan%' OR title_src LIKE '%ID Tiguan%';
DELETE FROM story_models WHERE model='tiguan' AND story_id IN (SELECT story_id FROM story_models WHERE model='idtiguan');`];

export const DEFAULTS: Record<string, string> = {
  access_code: '',
  interval_min: '60', default_view: 'week', personalisation: '1', read_articles: '1', ai_daily_neurons: '9000',
  ai_model: '@cf/google/gemma-4-26b-a4b-it', ai_fallback: '@cf/meta/llama-3.1-8b-instruct-fp8-fast', embed_model: '@cf/baai/bge-m3',
  cluster_bias: '0', w_interest: '35', w_similar: '20', w_importance: '20', w_recency: '15', w_quality: '10', explore_every: '5', backfill_weeks: '8',
};

// naam, feed, startpagina, regio, taal, type, kwaliteit. Een adres dat niet werkt zoekt het systeem zelf opnieuw op.
const FEEDS: [string, string, string, string, string, number][] = [
  ['AutoWeek', 'https://www.autoweek.nl/rss/', 'NL', 'nl', 'auto', 0.9], ['Autoblog', 'https://www.autoblog.nl/feed', 'NL', 'nl', 'auto', 0.8],
  ['AutoRAI', 'https://autorai.nl/feed/', 'NL', 'nl', 'auto', 0.8], ['Autovisie', 'https://www.autovisie.nl/feed/', 'NL', 'nl', 'auto', 0.8],
  ['Automotive Online', 'https://www.automotive-online.nl/feed/', 'NL', 'nl', 'auto', 0.8], ['AutoReview', 'https://www.autoreview.nl/feed/', 'NL', 'nl', 'auto', 0.7],
  ['TopGear Nederland', 'https://topgear.nl/feed/', 'NL', 'nl', 'auto', 0.8], ['AutoGids', 'https://www.autogids.be/rss', 'NL', 'nl', 'auto', 0.75],
  ['Driving-Dutchman', 'https://www.driving-dutchman.com/feed/', 'NL', 'nl', 'auto', 0.6],
  ['NU.nl', 'https://www.nu.nl/rss/Economie', 'NL', 'nl', 'algemeen', 0.85], ['NOS', 'https://feeds.nos.nl/nosnieuwseconomie', 'NL', 'nl', 'algemeen', 0.95],
  ['RTL Nieuws', 'https://www.rtl.nl/rss.xml', 'NL', 'nl', 'algemeen', 0.85], ['AD', 'https://www.ad.nl/auto/rss.xml', 'NL', 'nl', 'algemeen', 0.8],
  ['De Telegraaf', 'https://www.telegraaf.nl/rss', 'NL', 'nl', 'algemeen', 0.75], ['NRC', 'https://www.nrc.nl/rss/', 'NL', 'nl', 'algemeen', 0.95],
  ['de Volkskrant', 'https://www.volkskrant.nl/economie/rss.xml', 'NL', 'nl', 'algemeen', 0.95], ['Het Financieele Dagblad', 'https://fd.nl/?rss', 'NL', 'nl', 'algemeen', 0.95],
  ['BNR', 'https://www.bnr.nl/rss', 'NL', 'nl', 'algemeen', 0.85],
  ['Adformatie', 'https://www.adformatie.nl/rss.xml', 'NL', 'nl', 'marketing', 0.85], ['MarketingTribune', 'https://www.marketingtribune.nl/rss', 'NL', 'nl', 'marketing', 0.8],
  ['Marketingfacts', 'https://www.marketingfacts.nl/feed/', 'NL', 'nl', 'marketing', 0.8], ['Emerce', 'https://www.emerce.nl/feed', 'NL', 'nl', 'marketing', 0.8],
  ['Campaign', 'https://www.campaignlive.co.uk/rss', 'INT', 'en', 'marketing', 0.85], ['The Drum', 'https://www.thedrum.com/rss.xml', 'INT', 'en', 'marketing', 0.85],
  ['Automotive News', 'https://www.autonews.com/arc/outboundfeeds/rss/', 'INT', 'en', 'auto', 0.95], ['Autocar', 'https://www.autocar.co.uk/rss', 'INT', 'en', 'auto', 0.9],
  ['Auto Express', 'https://www.autoexpress.co.uk/feed/all', 'INT', 'en', 'auto', 0.85], ['Car and Driver', 'https://www.caranddriver.com/rss/all.xml/', 'INT', 'en', 'auto', 0.9],
  ['Motor1', 'https://www.motor1.com/rss/news/all/', 'INT', 'en', 'auto', 0.8], ['Carscoops', 'https://www.carscoops.com/feed/', 'INT', 'en', 'auto', 0.7],
  ['Top Gear', 'https://www.topgear.com/rss.xml', 'INT', 'en', 'auto', 0.85], ['InsideEVs', 'https://insideevs.com/rss/news/all/', 'INT', 'en', 'auto', 0.8],
  ['Electrek', 'https://electrek.co/feed/', 'INT', 'en', 'auto', 0.75], ['electrive', 'https://www.electrive.com/feed/', 'INT', 'en', 'auto', 0.85],
  ['Handelsblatt', 'https://www.handelsblatt.com/contentexport/feed/unternehmen', 'INT', 'de', 'algemeen', 0.95], ['Auto Bild', 'https://www.autobild.de/rss/22590661.xml', 'INT', 'de', 'auto', 0.85],
  ['Auto Motor und Sport', 'https://www.auto-motor-und-sport.de/feed/', 'INT', 'de', 'auto', 0.9],
  ['Volkswagen Newsroom', 'https://www.volkswagen-newsroom.com/en/rss', 'INT', 'en', 'officieel', 0.85], ['Volkswagen Group', 'https://www.volkswagen-group.com/en/rss', 'INT', 'en', 'officieel', 0.85],
  ['Volkswagen Nederland', 'https://www.volkswagen.nl/rss', 'NL', 'nl', 'officieel', 0.8],
];
/** Uitgevers zonder (gratis) feed worden via zoekdiensten gevolgd; dit is hun naam en gewicht. */
export const KNOWN: Record<string, [string, string, number, number]> = {
  'reuters.com': ['Reuters', 'INT', 1, 0], 'bloomberg.com': ['Bloomberg', 'INT', 1, 0], 'ft.com': ['Financial Times', 'INT', 1, 0], 'spiegel.de': ['Der Spiegel', 'INT', 0.9, 0], 'tagesschau.de': ['tagesschau', 'INT', 0.95, 0],
  'volkswagen.nl': ['Volkswagen Nederland', 'NL', 0.8, 1], 'volkswagen-newsroom.com': ['Volkswagen Newsroom', 'INT', 0.85, 1], 'volkswagen-group.com': ['Volkswagen Group', 'INT', 0.85, 1], 'media.vw.com': ['Volkswagen of America', 'INT', 0.8, 1],
  'volkswagen.co.uk': ['Volkswagen UK', 'INT', 0.8, 1], 'volkswagen.de': ['Volkswagen Deutschland', 'INT', 0.8, 1], 'vwpress.co.uk': ['Volkswagen UK Press', 'INT', 0.8, 1], 'prnewswire.com': ['PR Newswire', 'INT', 0.4, 0],
};
for (const f of FEEDS) { const h = new URL(f[1]).hostname.replace(/^(www|feeds)\./, ''); KNOWN[h] ??= [f[0], f[2], f[5], f[4] === 'officieel' ? 1 : 0]; }

const QUERIES: [string, string, string, number][] = [
  ['gnews', 'Volkswagen OR "VW"', 'nl', 60], ['gnews', '"Volkswagen Nederland" OR "Volkswagen rijtest" OR "Volkswagen review" OR "Volkswagen test"', 'nl', 120],
  ['gnews', 'Volkswagen (campagne OR marketing OR reclame OR merk OR marktaandeel OR verkoop)', 'nl', 120],
  ['gnews', 'Volkswagen (Golf OR Polo OR Tiguan OR Tayron OR Passat OR "T-Roc" OR "T-Cross" OR Taigo OR Touareg)', 'nl', 120], ['gnews', '"ID.3" OR "ID.4" OR "ID.5" OR "ID.7" OR "ID. Buzz" OR "ID. Polo" OR "ID. Cross"', 'nl', 120],
  ['gnews', 'Volkswagen', 'en', 60], ['gnews', '"Volkswagen Group" OR "Volkswagen AG" OR "Volkswagen strategy"', 'en', 120], ['gnews', 'Volkswagen (review OR "road test" OR "first drive" OR "comparison test")', 'en', 120],
  ['gnews', 'Volkswagen (campaign OR marketing OR advertising OR brand OR sales)', 'en', 120], ['gnews', '"VW ID.3" OR "VW ID.4" OR "VW ID.7" OR "ID. Buzz" OR "ID. Polo" OR "ID. Cross" OR "Volkswagen electric"', 'en', 120],
  ['gnews', 'Volkswagen (site:reuters.com OR site:bloomberg.com OR site:autonews.com OR site:ft.com)', 'en', 120],
  ['gnews', 'Volkswagen OR "VW"', 'de', 60], ['gnews', 'VW (Fahrbericht OR Test OR Vergleichstest OR Dauertest)', 'de', 120], ['gnews', '"Volkswagen AG" OR "VW-Konzern" OR "VW Absatz" OR "VW Werbung"', 'de', 120],
  ['gnews', 'VW (Golf OR Polo OR Tiguan OR Tayron OR Passat OR "T-Roc" OR "ID.3" OR "ID.4" OR "ID.7" OR "ID. Buzz")', 'de', 120],
  ['bing', 'Volkswagen', 'nl', 60], ['bing', 'Volkswagen rijtest', 'nl', 180], ['bing', 'Volkswagen marketing campagne', 'nl', 180], ['bing', 'Volkswagen', 'en', 60], ['bing', 'Volkswagen review road test', 'en', 180],
  ['bing', 'Volkswagen brand campaign', 'en', 180], ['bing', 'Volkswagen sales strategy', 'en', 180], ['bing', 'Volkswagen', 'de', 60], ['bing', 'VW Fahrbericht Test', 'de', 180],
  ['gdelt', 'volkswagen (sourcelang:dutch OR sourcelang:english OR sourcelang:german)', 'en', 120],
];

export function migrate(sql: Sql, now: number): void {
  sql.exec('CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY, at INTEGER NOT NULL)');
  const v = Number(one(sql, 'SELECT COALESCE(MAX(version),0) v FROM migrations')!.v);
  for (let i = v; i < MIGRATIONS.length; i++) {
    sql.exec(MIGRATIONS[i]);
    sql.exec('INSERT INTO migrations VALUES (?,?)', i + 1, now);
    if (i === 0) seed(sql, now);
    if (i === 1) second(sql);
    if (i === 2) fixLang(sql);
  }
  for (const [k, val] of Object.entries(DEFAULTS)) sql.exec('INSERT OR IGNORE INTO settings VALUES (?,?)', k, val);
}
function fixLang(sql: Sql): void {
  for (const p of all(sql, "SELECT id,title,excerpt,lang,via FROM publications WHERE via<>'rss'")) {
    const l = pubLang(p.via, p.lang, p.title, p.excerpt);
    if (l !== p.lang) sql.exec('UPDATE publications SET lang=? WHERE id=?', l, p.id);
  }
}
/** Versie 2: bredere Bing-dekking (Google News weigert vaak cloudservers) en een schone start van de proefverzameling. */
function second(sql: Sql): void {
  const q: [string, string, string, number][] = [];
  const main: Record<string, string[]> = {
    nl: ['Volkswagen', 'VW', 'Volkswagen Nederland', 'Volkswagen elektrisch', 'Volkswagen verkoop marktaandeel', 'Volkswagen reclame campagne', 'Volkswagen test', 'Volkswagen fabriek staking', 'Volkswagen terugroepactie', 'Volkswagen prijs', 'Volkswagen Group', 'Volkswagen strategie'],
    en: ['Volkswagen', 'Volkswagen Group', 'Volkswagen review', 'Volkswagen first drive', 'Volkswagen EV', 'Volkswagen recall', 'Volkswagen sales', 'Volkswagen advertising campaign', 'Volkswagen brand marketing', 'Volkswagen strategy Blume', 'Volkswagen software Rivian', 'Volkswagen China', 'Volkswagen plant workers', 'Volkswagen reuters', 'Volkswagen bloomberg'],
    de: ['Volkswagen', 'VW Konzern', 'VW Fahrbericht', 'VW Test', 'VW Rückruf', 'VW Absatz', 'VW Werbung Kampagne', 'VW Elektroauto', 'VW Werk', 'VW Vergleichstest'],
  };
  const models = ['Golf', 'Polo', 'T-Roc', 'T-Cross', 'Tiguan', 'Tayron', 'Passat', 'Touareg', 'Taigo', 'ID.3', 'ID.4', 'ID.7', 'ID. Buzz', 'ID. Polo', 'ID. Cross'];
  for (const l of ['nl', 'en', 'de']) {
    main[l].forEach((t, i) => { q.push([t, l, '8:1', i ? 120 : 60]); if (!i) q.push([t, l, '8:11', 60], [t, l, '8:21', 120]); });
    for (const m of models) q.push([`Volkswagen ${m}`, l, '8:1', 240]);
  }
  sql.exec("DELETE FROM sources WHERE kind='bing'");
  for (const [t, l, w, iv] of q) sql.exec("INSERT OR IGNORE INTO sources(kind,name,url,lang,window,interval_min,type) VALUES ('bing',?,?,?,?,?,'zoek')", t, t, l, w, iv);
  // Eenmalige terugblik van 30 dagen
  for (const l of ['nl', 'en', 'de']) for (const t of [...main[l], ...models.map((m) => `Volkswagen ${m}`)]) sql.exec("INSERT OR IGNORE INTO sources(kind,name,url,lang,window,once,interval_min,type) VALUES ('bing',?,?,?,'9:1',1,60,'zoek')", 'Terugblik: ' + t, t, l);
  // Alleen de proefverzameling van de eerste minuten; alles wordt opnieuw opgehaald met de verbeterde regels.
  if (Number(one(sql, 'SELECT COUNT(*) n FROM feedback')!.n) === 0 && Number(one(sql, 'SELECT COUNT(*) n FROM publications')!.n) < 400) {
    for (const t of ['publications', 'url_alias', 'story_tags', 'story_models', 'reviews', 'model_overviews', 'reports', 'search', 'stories', 'jobs', 'errors']) sql.exec(`DELETE FROM ${t}`);
    sql.exec('UPDATE sources SET last_attempt=NULL, etag=NULL, last_modified=NULL, fails=0, last_error=NULL, found=0, added=0');
  }
}
function seed(sql: Sql, now: number): void {
  CATEGORIES.forEach(([id, name, pref], i) => {
    sql.exec('INSERT INTO categories(id,name,sort) VALUES (?,?,?)', id, name, i);
    sql.exec("INSERT INTO prefs VALUES ('cat',?,?)", id, pref);
  });
  MODELS.forEach((m, i) => sql.exec('INSERT INTO models(id,name,pattern,commercial,generic,sort) VALUES (?,?,?,?,?,?)', m.id, m.name, m.pattern, m.commercial, m.generic, i));
  for (const [name, url, region, lang, type, q] of FEEDS)
    sql.exec("INSERT OR IGNORE INTO sources(kind,name,url,homepage,region,lang,type,quality) VALUES ('rss',?,?,?,?,?,?,?)", name, url, /feeds\.nos/.test(url) ? 'https://nos.nl/' : new URL(url).origin + '/', region, lang, type, q);
  for (const [kind, q, lang, iv] of QUERIES) sql.exec('INSERT OR IGNORE INTO sources(kind,name,url,lang,interval_min,type) VALUES (?,?,?,?,?,?)', kind, q, q, lang, iv, 'zoek');
  sql.exec('INSERT INTO settings VALUES (?,?)', 'started_at', String(now));
}
