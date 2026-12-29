// Openbare website. Alles wat van buiten komt gaat door esc(); links alleen via link().
export const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (u) => (/^https?:\/\//i.test(u) ? esc(u) : '#');
const TZ = 'Europe/Amsterdam';
const fmt = (o) => new Intl.DateTimeFormat('nl-NL', o);
const F = { long: fmt({ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }), full: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), short: fmt({ day: 'numeric', month: 'short', timeZone: 'UTC' }), dmy: fmt({ day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), time: fmt({ hour: '2-digit', minute: '2-digit', timeZone: TZ }), dt: fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }), d: fmt({ day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }) };
const D = (d) => new Date(d + 'T00:00:00Z');
export const when = (ms) => F.dt.format(ms), date = (ms) => F.d.format(ms), cap = (s) => s[0].toUpperCase() + s.slice(1), num = (n) => Number(n || 0).toLocaleString('nl-NL');
export const add = (d, n) => new Date(D(d).getTime() + n * 864e5).toISOString().slice(0, 10), mon = (d) => add(d, -((D(d).getUTCDay() + 6) % 7));
export const week = (d) => { const t = add(mon(d), 3), y = t.slice(0, 4); return `${y}-W${String(1 + Math.round((D(mon(d)) - D(mon(y + '-01-04'))) / 6048e5)).padStart(2, '0')}`; };
const weekMon = (w) => add(mon(w.slice(0, 4) + '-01-04'), (Number(w.slice(6)) - 1) * 7), wk = (w) => `Week ${Number(w.slice(6))}`;
export const S = { status: null, admin: false, feedback: {}, votes: { can: false, counts: {}, mine: {} }, filters: {}, land: '', sort: 'datum', stories: new Map(), day: '', view: 'week' };
export const SENT = { positief: 'Positief', neutraal: 'Neutraal', negatief: 'Negatief', gemengd: 'Gemengd', onvoldoende: 'Onvoldoende informatie' };
const BASIS = { artikel: 'Samengevat op basis van het vrij toegankelijke artikel.', rss: 'Samengevat op basis van de korte omschrijving van de uitgever, niet het hele artikel.', zoek: 'Samengevat op basis van een fragment uit zoekresultaten, niet het hele artikel.', kop: 'Alleen de kop was beschikbaar. Lees de originele bron voor de inhoud.' };
const ASP = { comfort: 'Rijcomfort', weggedrag: 'Weggedrag', prestaties: 'Prestaties', interieur: 'Interieurkwaliteit', praktisch: 'Praktisch gebruik', infotainment: 'Infotainment', software: 'Software', rijhulp: 'Rijhulpsystemen', verbruik: 'Verbruik', actieradius: 'Actieradius', laden: 'Laden', prijs: 'Prijs-kwaliteit', concurrenten: 'Vergeleken met concurrenten' };
const FB = { relevant: 'Relevant', nietrelevant: 'Niet relevant', meer: 'Meer zoals dit', minder: 'Minder zoals dit', opslaan: 'Opslaan als favoriet', belangrijk: 'Markeren als belangrijk' };
const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>', ARR = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;

export async function api(p, body) {
  const r = await fetch('/api/' + p, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-VMI': '1' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({ error: 'Geen geldig antwoord van de server' }));
  if (!r.ok) { if (r.status === 401 && !['login', 'enter'].includes(p)) { if (S.private) { location.reload(); } else if (S.admin) { S.admin = false; menu(); location.hash = '#/login'; } } throw new Error(j.error || 'Er ging iets mis'); }
  return j;
}
let tt; export const toast = (m) => { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => ($('#toast').textContent = ''), 4500); };
const catName = (id) => S.status.categories.find((c) => c.id === id)?.name ?? id, modName = (id) => S.status.models.find((c) => c.id === id)?.name ?? id;
const remember = (l) => l.forEach((s) => S.stories.set(s.id, s));

// ---------- Nieuwsregel ----------
export function row(s, opt = {}) {
  const names = [...new Set(s.publications.map((p) => p.publisher))], t = opt.date ? F.short.format(D(s.day)) : F.time.format(s.first_at);
  return `<article class="story" data-id="${s.id}"><button class="row" aria-expanded="false"><time title="${esc(when(s.first_at))}">${esc(t)}</time><span class="cat">${esc(catName(s.category))}</span><span class="ttl">${s.parent_id ? '<span class="flag">Vervolg</span>' : ''}${opt.pick ? `<span class="flag">${opt.pick}</span>` : ''}${esc(s.title)}${['positief', 'negatief', 'gemengd'].includes(s.sentiment) ? `<span class="dot ${s.sentiment}" role="img" aria-label="Sentiment: ${s.sentiment}" title="AI-inschatting: ${s.sentiment}"></span>` : ''}</span><span class="src">${names.length > 1 ? names.length + ' bronnen' : esc(names[0] || '')}</span>${CHEV}</button><div class="body" hidden></div>${opt.print ? `<p class="printsum">${esc(s.summary)}</p>` : ''}</article>`;
}
function detail(s) {
  const r = s.review, li = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, done = s.ai_status === 'klaar', fb = S.feedback[s.id] || [];
  return `${done ? `<p class="sum">${esc(s.summary)}</p>` : `<p class="sum">Er is nog geen Nederlandse samenvatting. ${s.ai_status === 'pending' ? 'Die volgt zodra er gratis AI-capaciteit is.' : 'Het maken ervan is niet gelukt.'}</p>`}
  ${s.facts.length ? `<div><h3>Belangrijkste feiten</h3>${li(s.facts)}</div>` : ''}
  ${r && (r.conclusion || r.pros.length || r.cons.length) ? `<div><h3>Conclusie van de test${r.score ? ` (score: ${esc(r.score)})` : ''}</h3>${r.conclusion ? `<p>${esc(r.conclusion)}</p>` : ''}${r.version || r.powertrain ? `<p class="small">${esc([r.version, r.powertrain].filter(Boolean).join(', '))}</p>` : ''}</div>${r.pros.length || r.cons.length ? `<div class="cols">${r.pros.length ? `<div><h3>Pluspunten</h3>${li(r.pros)}</div>` : ''}${r.cons.length ? `<div><h3>Minpunten</h3>${li(r.cons)}</div>` : ''}</div>` : ''}${Object.keys(r.aspects).length ? `<div class="cols">${Object.entries(r.aspects).map(([k, v]) => `<div><h3>${ASP[k] || esc(k)}</h3>${esc(v)}</div>`).join('')}</div>` : ''}` : ''}
  ${s.why ? `<div><h3>Waarom dit ertoe doet voor Volkswagen (AI-duiding)</h3><p>${esc(s.why)}</p></div>` : ''}
  <div class="chips">${s.models.map((m) => `<a href="#/model/${esc(m)}">${esc(modName(m))}</a>`).join('')}${s.tags.filter((t) => t !== s.category).map((t) => `<span>${esc(catName(t))}</span>`).join('')}</div>
  <div><h3>${s.publications.length > 1 ? `Originele bronnen (${s.publications.length})` : 'Originele bron'}</h3><ul class="pubs">${s.publications.map((p) => `<li><span>${esc(p.publisher)}${p.official ? ' <span class="small">officieel</span>' : ''}</span><a href="${link(p.url)}" target="_blank" rel="noopener noreferrer" data-src="${esc(p.domain)}" lang="${esc(p.lang)}">${esc(p.title)}</a><span class="small">${p.date_known ? esc(date(p.published_at)) : 'datum onbekend'}${S.admin && s.publications.length > 1 ? ` <button class="btn small" data-split="${p.id}">Splitsen</button>` : ''}</span></li>`).join('')}</ul></div>
  <p class="small">${s.parent_id ? `Dit is een nieuwe ontwikkeling in een eerder verhaal. <a href="#/verhaal/${s.parent_id}">Bekijk het eerdere bericht</a>. ` : ''}${s.last_at - s.first_at > 36e5 ? `Laatste publicatie: ${esc(when(s.last_at))}. ` : ''}${done ? BASIS[s.basis] || '' : ''} ${esc(s.note)}${done ? ` Sentiment (AI-inschatting${s.official ? ', officiële communicatie van Volkswagen' : ''}): ${SENT[s.sentiment].toLowerCase()}${s.sentiment_why ? '. ' + esc(s.sentiment_why) : ''}` : ''}</p>
  ${voteBar(s.id)}
  ${S.admin ? `<div class="fb"><span class="small lab">Alleen voor jou</span>${Object.entries(FB).map(([k, v]) => `<button class="btn small ${fb.includes(k) ? 'on' : ''}" aria-pressed="${fb.includes(k)}" data-fb="${k}">${v}</button>`).join('')}<button class="btn small" data-hide>Verbergen</button><button class="btn small" data-redo>Opnieuw samenvatten</button></div>` : ''}`;
}
function voteBar(id) {
  const [u, d] = S.votes.counts[id] || [0, 0], me = S.votes.mine[id] || 0;
  if (!S.votes.can) return u + d ? `<p class="small">${u} vinden dit interessant, ${d} niet</p>` : '';
  return `<div class="fb vote"><span class="small lab">Voor het team</span><button class="btn small ${me === 1 ? 'on' : ''}" aria-pressed="${me === 1}" data-vote="1">Interessant${u ? ` (${u})` : ''}</button><button class="btn small ${me === -1 ? 'on' : ''}" aria-pressed="${me === -1}" data-vote="-1">Niet interessant${d ? ` (${d})` : ''}</button></div>`;
}
function toggle(art, open) {
  const b = $('.row', art), d = $('.body', art), on = open ?? b.getAttribute('aria-expanded') !== 'true', s = S.stories.get(+art.dataset.id);
  if (on && !d.innerHTML && s) d.innerHTML = detail(s);
  b.setAttribute('aria-expanded', on); d.hidden = !on;
  if (on && open === undefined && S.admin) setTimeout(() => { if (b.getAttribute('aria-expanded') === 'true') track('open', s.id); }, 2000);
}
// ---------- Leren: alleen voor de ingelogde beheerder ----------
let ev = []; const once = new Set();
export function track(type, id, ref = '') { if (!S.admin) return; const k = type + id + ref; if (once.has(k)) return; once.add(k); ev.push({ type, id, ref }); }
const flush = () => { if (S.admin && ev.length) { const e = ev.splice(0, 100); api('admin/track', { events: e }).catch(() => {}); } };
setInterval(flush, 8000); addEventListener('visibilitychange', flush);
const seen = new IntersectionObserver((l) => l.forEach((e) => { const el = e.target; if (e.isIntersecting) el._t = setTimeout(() => { track('seen', +el.dataset.id); seen.unobserve(el); }, 1500); else clearTimeout(el._t); }), { threshold: 1 });
export const watch = (root = document) => S.admin && $$('.story:not([data-w])', root).forEach((a) => { a.dataset.w = 1; seen.observe($('.row', a).parentElement); });

// ---------- Onderdelen ----------
const SECT = [['', 'Overzicht'], ['aanbevolen', 'Aanbevolen'], ['reviews', 'Rijtesten & Reviews'], ['modellen', 'Modellen'], ['rapporten', 'Weekrapporten'], ['archief', 'Nieuwsarchief'], ['analytics', 'Analytics']];
const ADM = [['foryou', 'Voor jou'], ['favorieten', 'Favorieten'], ['interesses', 'Mijn interesses'], ['bronnen', 'Nieuwsbronnen'], ['zoektermen', 'Zoektermen'], ['duplicaten', 'Duplicatenbeheer'], ['systeem', 'Systeemstatus'], ['toegang', 'Toegang en team'], ['bezoeken', 'Bezoekcijfers'], ['limieten', 'Gebruikslimieten'], ['instellingen', 'Instellingen']];
export function menu() {
  const h = location.hash.replace(/^#\//, ''), cur = (k, a) => (a ? h === 'beheer/' + k : k ? h.startsWith(k) || (k === 'modellen' && h.startsWith('model/')) : !h || /^(dag|week|alles)/.test(h)) ? ' aria-current="page"' : '';
  $('#nav').innerHTML = SECT.map(([k, n]) => `<a href="#/${k}"${cur(k)}>${esc(n)}</a>`).join('') + (S.admin ? `<h3>Beheer</h3>${ADM.map(([k, n]) => `<a href="#/beheer/${k}"${cur(k, 1)}>${n}</a>`).join('')}<button id="logout">Uitloggen</button>` : `<h3>Beheer</h3><a href="#/login"${cur('login')}>Inloggen</a>`);
}
function header(day) {
  const w = week(day), m = mon(day);
  $('#weeklabel').textContent = `${wk(w)}, ${w.slice(0, 4)}`; $('#rangelabel').textContent = `${F.short.format(D(m))} t/m ${F.short.format(D(add(m, 6)))}`;
  const u = S.status.lastUpdate; $('#updated').innerHTML = u ? `Laatste update<br> ${esc(when(u))}${S.status.busy ? ', bezig met verversen' : ''}` : 'Eerste nieuws wordt verzameld';
}
const LANDS = [['', 'Alles', 'Nieuws uit alle landen'], ['nl', 'Nederlands', 'Nieuws van Nederlandse media'], ['de', 'Duits', 'Nieuws van Duitse media'], ['eu', 'Europees', 'Nieuws van alle Europese media, ook Nederlandse en Duitse']];
const landBar = () => `<div class="lands" role="group" aria-label="Herkomst van het nieuws">${LANDS.map(([k, n, t]) => `<button data-land="${k}" aria-pressed="${S.land === k}" title="${t}">${n}</button>`).join('')}</div>`;
const inLand = (s) => !S.land || s.lands.includes(S.land);
async function calendar(view, day) {
  const t = S.status.today, m = mon(day), go = (d) => (view === 'week' ? `#/week/${week(d)}` : `#/${view}/${d}`);
  const step = (n) => go(add(day, n));
  const html = (c) => `<div class="tabs" role="navigation" aria-label="Weergave"><a href="#/dag/${day}"${view === 'dag' ? ' aria-current="page"' : ''}>Dagoverzicht</a><a href="#/week/${week(day)}"${view === 'week' ? ' aria-current="page"' : ''}>Weekoverzicht</a><a href="#/alles"${view === 'alles' ? ' aria-current="page"' : ''}>Alle nieuws</a>${landBar()}</div>
  <div class="cal"><div class="nav"><button class="icon" data-go="${view === 'week' ? '#/week/' + week(add(day, -7)) : step(-7)}" aria-label="Vorige week" title="Vorige week">${ARR('m12 6-6 6 6 6M19 6l-6 6 6 6')}</button><button class="icon" data-go="${view === 'week' ? '#/dag/' + add(day, -1) : step(-1)}" aria-label="Vorige dag" title="Vorige dag">${ARR('m15 6-6 6 6 6')}</button></div>
  <div class="days">${['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'].map((n, i) => { const d = add(m, i), k = c ? c[d] || 0 : null, sel = view !== 'week' && d === day; return `<a href="#/${view === 'alles' ? 'alles' : 'dag'}/${d}" class="${sel ? 'sel ' : ''}${d === t ? 'today ' : ''}${d > t ? 'future' : ''}"${sel ? ' aria-current="date"' : ''} aria-label="${esc(F.long.format(D(d)))}${d === t ? ', vandaag' : ''}, ${k ?? 0} verhalen"><span>${n}</span><b${d === t ? ' title="Vandaag"' : ''}>${D(d).getUTCDate()}<i style="font-style:normal"> ${F.short.format(D(d)).replace(/^\d+ /, '')}</i></b><small>${k === null ? '&nbsp;' : k}<em style="font-style:normal"> ${k === null ? '' : k === 1 ? 'verhaal' : 'verhalen'}</em></small></a>`; }).join('')}</div>
  <div class="nav"><button class="icon" data-go="${view === 'week' ? '#/week/' + week(add(day, 7)) : step(7)}" aria-label="Volgende week" title="Volgende week"${add(m, 7) > t ? ' disabled' : ''}>${ARR('m5 6 6 6-6 6M12 6l6 6-6 6')}</button><button class="icon" data-go="${view === 'week' ? '#/dag/' + add(day, 1) : step(1)}" aria-label="Volgende dag" title="Volgende dag"${add(day, 1) > t ? ' disabled' : ''}>${ARR('m9 6 6 6-6 6')}</button></div>
  <div class="pick"><button class="btn" data-go="${go(t)}">Vandaag</button><input type="date" class="btn" id="date" aria-label="Kies een datum" value="${day}" max="${t}"></div></div>`;
  const el = document.createElement('div'); el.className = 'sticky'; el.innerHTML = html(null);
  api(`days?from=${m}&to=${add(m, 6)}${S.land ? '&land=' + S.land : ''}`).then((r) => { el.innerHTML = html(r.days); }).catch(() => {});
  return el;
}
const ALL = '<button class="btn all" data-all="1">Alles uitklappen</button>';
// De knop staat boven de lijst waarvoor hij geldt, dus hij verschuift niet als berichten opengaan.
const secHead = (t) => `<div class="sech"><h2>${t}</h2>${ALL}</div>`;
function tools(o = {}) {
  const f = S.filters, sel = (k, lab, opts) => `<select data-f="${k}" aria-label="${lab}" class="${f[k] ? 'on' : ''}"><option value="">${lab}</option>${opts.map(([v, n]) => `<option value="${esc(v)}"${f[k] === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  return `<div class="tools noprint">${o.nocat ? '' : sel('cat', 'Alle categorieën', S.status.categories.map((c) => [c.id, c.name]))}${sel('model', 'Alle modellen', S.status.models.map((c) => [c.id, c.name]))}${sel('source', 'Alle bronnen', S.status.sources.map((c) => [c.domain, c.name]))}${o.power ? sel('powertrain', 'Alle aandrijvingen', ['elektrisch', 'plug-in hybride', 'hybride', 'benzine', 'diesel'].map((x) => [x, cap(x)])) : sel('sentiment', 'Alle sentimenten', Object.entries(SENT))}<select data-sort aria-label="Sorteren"><option value="datum">Sorteren op datum</option><option value="waarde"${S.sort === 'waarde' ? ' selected' : ''}>Sorteren op nieuwswaarde</option></select>${Object.values(f).some(Boolean) ? '<button class="btn" data-clear>Filters wissen</button>' : ''}${o.noall ? '' : ALL}</div>`;
}
const qs = (o = {}) => new URLSearchParams(Object.entries({ ...S.filters, land: S.land, ...(S.sort === 'waarde' ? { sort: 'waarde' } : {}), ...o }).filter(([, v]) => v)).toString();
const passes = (s) => { const f = S.filters; return (!f.cat || s.category === f.cat || s.tags.includes(f.cat)) && (!f.model || s.models.includes(f.model)) && (!f.source || s.publications.some((p) => p.domain === f.source)) && (!f.sentiment || s.sentiment === f.sentiment); };
const dayName = (d) => { const t = S.status.today; return d === t ? 'Vandaag, ' + F.long.format(D(d)) : d === add(t, -1) ? 'Gisteren, ' + F.long.format(D(d)) : cap((d.slice(0, 4) === t.slice(0, 4) ? F.long : F.full).format(D(d))); };
function coverage(d) {
  const st = S.status, start = new Date(st.startedAt).toLocaleDateString('sv', { timeZone: TZ });
  return d < start ? `<p class="notice">Deze monitor verzamelt sinds ${F.dmy.format(D(start))}. Nieuws van daarvoor is achteraf opgehaald en dus onvolledig.</p>` : '';
}
const starting = () => `<p class="empty">Het eerste nieuws wordt nu verzameld. Dat duurt meestal enkele minuten; deze pagina ververst vanzelf.</p>`;

/** Doorlopende lijst met automatisch bijladen. */
export function feed(root, params, o = {}) {
  const box = document.createElement('div'), end = document.createElement('div'); root.append(box, end);
  let cursor = null, busy = false, last = '', lastW = '', lst = null, stop = false, count = 0;
  const more = async () => {
    if (busy || stop) return; busy = true; end.innerHTML = '<p class="empty">Eerder nieuws laden…</p>';
    try {
      const r = await api('stories?' + qs({ ...params, ...(cursor ? { cursor } : {}) }));
      if (!box.isConnected) { stop = true; return; }
      remember(r.stories); count += r.stories.length;
      for (const s of r.stories) {
        if (S.sort !== 'waarde' && !o.flat) {
          const w = week(s.day);
          if (w !== lastW) { if (lastW) box.insertAdjacentHTML('beforeend', `<h2 class="weeksep">${wk(w)}, ${F.short.format(D(weekMon(w)))} t/m ${F.short.format(D(add(weekMon(w), 6)))}</h2>`); lastW = w; }
          if (s.day !== last) { box.insertAdjacentHTML('beforeend', `<h3 class="day">${esc(dayName(s.day))}</h3><div class="list"></div>`); last = s.day; lst = null; }
        } else if (!count || !box.lastElementChild) box.insertAdjacentHTML('beforeend', '<div class="list"></div>');
        lst ??= box.lastElementChild; lst.insertAdjacentHTML('beforeend', row(s, { date: S.sort === 'waarde' || o.flat }));
      }
      cursor = r.next; stop = !cursor; watch(box);
      end.innerHTML = stop ? `<p class="empty">${count ? 'Dit is het begin van het archief.' : S.status.stories ? 'Geen nieuws gevonden met deze keuze.' : ''}</p>${count || S.status.stories ? '' : starting()}` : '<p class="empty">&nbsp;</p>';
    } catch (e) { end.innerHTML = `<p class="empty err">${esc(e.message)} <button class="btn small" data-more>Opnieuw proberen</button></p>`; stop = true; $('[data-more]', end).onclick = () => { stop = false; more(); }; }
    busy = false;
    if (!stop && end.getBoundingClientRect().top < innerHeight + 600) more();
  };
  new IntersectionObserver((e) => e[0].isIntersecting && more(), { rootMargin: '800px' }).observe(end);
  return more();
}

// ---------- Pagina's ----------
async function pageDay(m, day) {
  m.append(await calendar('dag', day));
  const r = await api('stories?' + qs({ day })); remember(r.stories);
  const filtered = Object.values(S.filters).some(Boolean), hi = filtered || S.sort === 'waarde' ? [] : [...r.stories].sort((a, b) => b.importance - a.importance).filter((s) => s.importance >= 45).slice(0, 5), n = r.stories.length, rev = r.stories.filter((s) => s.independent_review).length;
  m.insertAdjacentHTML('beforeend', `<div class="head"><h1>${esc(cap(F.full.format(D(day))))}</h1><span class="meta">${n} ${n === 1 ? 'uniek verhaal' : 'unieke verhalen'}, ${rev} onafhankelijke ${rev === 1 ? 'test' : 'tests'}</span></div>${coverage(day)}${hi.length && n > 6 ? `<section data-scope>${secHead('Belangrijkste nieuws van de dag')}<div class="list">${hi.map((s) => row(s)).join('')}</div></section>` : ''}<section data-scope>${hi.length && n > 6 ? '<h2>Al het nieuws van deze dag</h2>' : n ? secHead('Nieuws') : '<h2>Nieuws</h2>'}${tools({ noall: 1 })}<div class="list">${r.stories.map((s) => row(s)).join('') || (S.status.stories ? `<p class="empty">${filtered || S.land ? 'Geen nieuws met deze keuze.' : 'Voor deze dag is geen nieuws gevonden.'}</p>` : starting())}</div></section>`);
}
// ---------- Zijpaneel: beurskoers en nieuw model ----------
/** Koers via het gratis paneel van TradingView, in een afgeschermd kader: hun code draait niet in onze pagina. */
const QUOTE = 'https://www.tradingview-widget.com/embed-widget/mini-symbol-overview/?locale=en#' + encodeURIComponent(JSON.stringify({ symbol: 'SWB:VOW3', width: '100%', height: '100%', dateRange: '1M', colorTheme: 'light', isTransparent: false, autosize: true, largeChartUrl: '' }));
const stock = () => `<section class="card"><h2>Aandeel Volkswagen</h2><p class="small">Preferent aandeel (VOW3) op de beurs van Stuttgart, in euro, laatste maand. De koers loopt iets achter.</p><iframe class="quote" title="Koers van het aandeel Volkswagen" src="${esc(QUOTE)}" loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe><p class="small"><a href="https://www.tradingview.com/symbols/XETR-VOW3/" target="_blank" rel="noopener noreferrer">Koers door TradingView</a>. Geen beleggingsadvies.</p></section>`;
// Eigen, algemene lijntekeningen per type auto. Bewust geen persfoto's of herkenbare modellen.
const BODY = { suv: 'M14 78V60q1-9 10-11l28-5 22-20q4-4 10-4h62q7 0 11 5l17 21 14 4q8 3 8 11v17', hatch: 'M14 78V65q1-8 10-10l30-6 26-19q5-4 11-4h46q8 0 13 5l22 19 13 4q7 3 7 10v14', wagon: 'M10 78V66q1-8 10-10l34-6 26-18q5-4 11-4h72q8 0 11 5l10 17 6 4q4 3 4 9v15', bus: 'M14 78V50q1-6 6-10l20-22q4-4 10-4h126q10 0 11 10l3 38v16' };
const GLASS = { suv: 'M62 44l19-17q2-2 6-2h24v19zM118 25h26q5 0 8 4l12 15h-46z', hatch: 'M64 49l20-15q3-2 7-2h20v17zM118 32h20q5 0 9 4l14 13h-43z', wagon: 'M64 50l20-14q3-2 7-2h20v16zM118 34h42q5 0 7 4l6 12h-55z', bus: 'M36 42l14-16q2-2 6-2h20v18zM83 24h38v18H83zM128 24h38v18h-38z' };
const bodyOf = (id) => (['idbuzz', 'transporter', 'caddy', 'crafter'].includes(id) ? 'bus' : ['passat', 'arteon', 'id7'].includes(id) ? 'wagon' : ['golf', 'polo', 'id1', 'id3', 'idpolo', 'up'].includes(id) ? 'hatch' : 'suv');
const car = (id) => { const b = bodyOf(id); return `<svg class="car" viewBox="0 0 204 100" aria-hidden="true"><path d="M4 92h196" stroke="#c4ccd9"/><path class="fill" d="${BODY[b]}H176a17 17 0 0 0-34 0H68a17 17 0 0 0-34 0z"/><path class="glass" d="${GLASS[b]}"/><circle cx="51" cy="79" r="13"/><circle cx="51" cy="79" r="5"/><circle cx="159" cy="79" r="13"/><circle cx="159" cy="79" r="5"/></svg>`; };
const picOf = (id) => S.status.models.find((m) => m.id === id)?.photo;
/** Echte foto met naamsvermelding; anders de eigen tekening. */
function picture(id) {
  const p = picOf(id);
  if (!p) return `${car(id)}<p class="small">Tekening van het type auto. Er is nog geen vrije foto gevonden.</p>`;
  return `<img class="photo" src="/api/photo?m=${esc(id)}&v=${p.at}" alt="Volkswagen ${esc(modName(id))}" loading="lazy"><p class="small">Foto: <a href="${link(p.page)}" target="_blank" rel="noopener noreferrer">${esc(p.author)}</a>, ${p.license_url ? `<a href="${link(p.license_url)}" target="_blank" rel="noopener noreferrer">${esc(p.license)}</a>` : esc(p.license)}, via Wikimedia Commons. De uitvoering kan afwijken.</p>`;
}
function newModel(stories) {
  const s = stories.filter((x) => ['nieuwmodel', 'productupdate'].includes(x.category) && x.models.length).sort((a, b) => b.importance - a.importance || b.first_at - a.first_at)[0] || stories.filter((x) => x.models.length).sort((a, b) => b.importance - a.importance)[0];
  if (!s) return '';
  const id = s.models[0];
  return `<section class="card"><h2>${s.category === 'nieuwmodel' ? 'Nieuw model in beeld' : 'Model in het nieuws'}</h2>${picture(id)}<h3>${esc(modName(id))}</h3><p>${esc(s.title)}</p><p><a href="#/verhaal/${s.id}">Lees het bericht</a> <a class="gapl" href="#/model/${esc(id)}">Alles over dit model</a></p></section>`;
}
async function pageWeek(m, w) {
  const today = S.status.today, day = week(today) === w ? today : weekMon(w); m.append(await calendar('week', day));
  const r = await api('report?week=' + w); remember(r.stories);
  const total = r.stories.length;
  if (S.land) {
    r.stories = r.stories.filter(inLand);
    r.top = [...r.stories].filter((s) => s.importance >= 45).sort((a, b) => b.importance - a.importance).slice(0, 10).map((s) => s.id);
    r.stats = { stories: r.stories.length, publications: r.stories.reduce((a, s) => a + s.publications.length, 0), reviews: r.stories.filter((s) => s.independent_review).length, sources: new Set(r.stories.flatMap((s) => s.publications.map((p) => p.domain))).size };
  }
  const by = new Map(r.stories.map((s) => [s.id, s])), shown = new Map(), top = r.top.filter((i) => by.has(i));
  const item = (i, lab) => { if (shown.has(i)) return `<button class="ref" data-ref="${i}">${esc(by.get(i).title)} <span class="small">(zie ${shown.get(i)})</span></button>`; shown.set(i, lab); return row(by.get(i), { date: 1, print: 1 }); };
  const sec = (k, t, none) => { const l = (r.sections[k] || []).filter((i) => by.has(i)); return `<section><h2>${t}</h2>${l.length ? `<div class="list">${l.map((i) => item(i, t)).join('')}</div>` : `<p class="small">${none}</p>`}</section>`; };
  const list = r.stories.filter(passes); if (S.sort === 'waarde') list.sort((a, b) => b.importance - a.importance);
  let last = '', full = ''; for (const s of list) { if (S.sort !== 'waarde' && s.day !== last) { full += `${last ? '</div>' : ''}<h3 class="day">${esc(dayName(s.day))}<span>${list.filter((x) => x.day === s.day).length}</span></h3><div class="list">`; last = s.day; } else if (!full) full = '<div class="list">'; full += row(s, { date: S.sort === 'waarde' }); }
  const x = r.stats;
  m.insertAdjacentHTML('beforeend', `<div class="head"><h1>${wk(w)}: ${F.short.format(D(r.from))} t/m ${F.dmy.format(D(r.to))}</h1><span class="meta">${r.ongoing ? 'Lopende week, wordt nog bijgewerkt' : r.final ? 'Definitief rapport' : 'Rapport wordt nog afgerond'}</span><button class="btn right noprint" data-print>Afdrukken of PDF</button></div>
  <div class="stats"><div><b>${num(x.stories)}</b> unieke verhalen</div><div><b>${num(x.publications)}</b> publicaties</div><div><b>${num(x.reviews)}</b> onafhankelijke rijtesten</div><div><b>${num(x.sources)}</b> actieve nieuwsbronnen</div></div>${coverage(r.from)}
  ${r.stories.length ? `<div class="lead"><div class="maincol"><div class="exec"><h2>Samenvatting van de week</h2>${S.land ? '<p class="small">Deze samenvatting gaat over al het nieuws, niet alleen over je keuze.</p>' : ''}${(r.exec || 'De samenvatting wordt gemaakt zodra er voldoende nieuws is verwerkt.').split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('')}<p class="small">${r.by === 'ai' ? `Door AI samengesteld uit de verzamelde berichten, ${esc(when(r.at))}.` : r.exec ? 'Automatisch samengesteld uit de koppen.' : ''}</p></div>
  <section data-scope>${top.length ? secHead('Top 10 belangrijkste nieuwsverhalen') : '<h2>Top 10 belangrijkste nieuwsverhalen</h2>'}${top.length ? `<div class="list">${top.map((i) => item(i, 'Top 10')).join('')}</div>` : '<p class="small">Er zijn deze week nog geen verhalen met duidelijke nieuwswaarde.</p>'}</section>
  </div><aside class="side2 noprint" aria-label="Koers en model">${r.ongoing ? stock() : ''}${newModel(r.stories)}</aside></div>
  ${sec('reviews', 'Rijtesten &amp; Reviews', 'Geen onafhankelijke rijtesten gevonden.')}${sec('marketing', 'Marketing &amp; Merkpositionering', 'Geen marketing- of merknieuws gevonden.')}${sec('modellen', 'Nieuwe modellen &amp; Productnieuws', 'Geen modelnieuws gevonden.')}${sec('concurrentie', 'Concurrentie', 'Geen relevant concurrentienieuws gevonden.')}${sec('verkoop', 'Verkoop &amp; Marktaandeel', 'Geen verkoopnieuws gevonden.')}${sec('reputatie', 'Media &amp; Reputatie', 'Geen opvallend positieve, negatieve of gemengde berichtgeving gevonden.')}
  <section class="fullweek"><h2>Volledig weeknieuws</h2>${tools({ noall: 1 })}<div id="fullweek">${full ? full + '</div>' : '<p class="empty">Geen nieuws met deze filters.</p>'}</div></section>` : S.status.stories ? `<p class="empty">${S.land && total ? 'Geen nieuws met deze herkomst in deze week. Kies “Alles” voor al het nieuws.' : 'Voor deze week is geen nieuws gevonden.'}</p>` : starting()}`);
}
async function pageAll(m, day) {
  m.append(await calendar('alles', day || S.status.today));
  m.insertAdjacentHTML('beforeend', `<div class="head"><h1>Alle nieuws</h1><span class="meta">${day && day !== S.status.today ? `Vanaf ${F.dmy.format(D(day))} terug in de tijd` : 'Nieuwste eerst, scrol omlaag voor eerder nieuws'}</span></div>${tools()}`);
  await feed(m, day ? { to: day } : {});
}
async function pageSearch(m, q) {
  $('#search input').value = q;
  m.insertAdjacentHTML('beforeend', `<div class="head"><h1>Zoeken naar “${esc(q)}”</h1><span class="meta">In koppen, samenvattingen en bronnen</span></div>${landBar()}${tools()}`);
  await feed(m, { q });
}
async function pageReviews(m) {
  m.insertAdjacentHTML('beforeend', `<div class="head"><h1>Rijtesten &amp; Reviews</h1><span class="meta">Onafhankelijke tests; persberichten en gesponsorde artikelen tellen niet mee</span></div><p>Terugkerende plus- en minpunten per auto staan bij <a href="#/modellen">Modellen</a>.</p>${landBar()}${tools({ nocat: 1, power: 1 })}<div class="inline noprint"><label>Van <input type="date" class="btn" data-f="from" value="${esc(S.filters.from || '')}"></label><label>tot en met <input type="date" class="btn" data-f="to" value="${esc(S.filters.to || '')}"></label></div>`);
  await feed(m, { review: '1' });
}
async function pageModels(m) {
  const r = await api('models');
  const g = (l) => `<div class="modelgrid">${l.map((x) => `<a href="#/model/${esc(x.id)}"><b>${esc(x.name)}</b><span class="small">${x.stories} verhalen, ${x.reviews} tests</span></a>`).join('')}</div>`;
  m.innerHTML = `<div class="head"><h1>Modellen</h1></div>${g(r.models.filter((x) => !x.commercial))}<section><h2>Bedrijfswagens en campers</h2>${g(r.models.filter((x) => x.commercial))}</section>`;
}
async function pageModel(m, id) {
  const r = await api('model?id=' + encodeURIComponent(id)), o = r.overview; remember(r.stories);
  const rev = r.stories.filter((s) => s.independent_review), rest = r.stories.filter((s) => !s.independent_review);
  const refs = (ids) => ids.map((i) => S.stories.get(i)).filter(Boolean).map((s) => { const p = s.publications[0]; return `<a href="${link(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.publisher)}</a>`; }).join(', ');
  const part = (k, t) => (o?.[k]?.length ? `<div><h3>${t}</h3><ul>${o[k].map((x) => `<li>${esc(x.punt)} <span class="small">(${refs(x.ids)})</span></li>`).join('')}</ul></div>` : '');
  m.innerHTML = `<div class="head"><h1>Volkswagen ${esc(r.name)}</h1><span class="meta">${r.stories.length} verhalen, ${rev.length} onafhankelijke tests</span></div>${picOf(r.id) ? `<div class="modelpic">${picture(r.id)}</div>` : ''}
  <section><h2>Terugkerende conclusies uit tests</h2>${o ? `<div class="cols">${part('geprezen', 'Vaak geprezen')}${part('bekritiseerd', 'Vaak bekritiseerd')}${part('verschillen', 'Verschillen tussen testers')}${part('kansen', 'Mogelijke communicatiekansen')}</div><p class="small">AI-analyse van ${o.reviews} tests, ${esc(when(o.at))}. Alleen punten uit minstens twee tests.</p>` : '<p class="small">Nog te weinig onafhankelijke tests met voldoende inhoud voor een betrouwbare vergelijking (minimaal drie).</p>'}</section>
  <section><h2>Rijtesten &amp; Reviews</h2><div class="list">${rev.map((s) => row(s, { date: 1 })).join('') || '<p class="empty">Nog geen onafhankelijke tests gevonden.</p>'}</div></section><section><h2>Overig nieuws</h2><div class="list">${rest.map((s) => row(s, { date: 1 })).join('') || '<p class="empty">Nog geen nieuws gevonden.</p>'}</div></section>`;
}
async function pageReports(m) {
  const r = await api('reports');
  m.innerHTML = `<div class="head"><h1>Weekrapporten</h1></div>${r.weeks.length ? `<div class="scroll"><table><tr><th>Week</th><th>Periode</th><th class="n">Verhalen</th><th class="n">Publicaties</th><th class="n">Rijtesten</th><th>Status</th></tr>${r.weeks.map((x) => `<tr><td><a href="#/week/${x.week}">${wk(x.week)}, ${x.week.slice(0, 4)}</a></td><td>${F.short.format(D(x.from))} t/m ${F.short.format(D(x.to))}</td><td class="n">${x.stories}</td><td class="n">${x.publications}</td><td class="n">${x.reviews}</td><td>${x.ongoing ? 'Lopend' : x.final ? 'Definitief' : 'In voorbereiding'}${x.from < r.startedDay && !x.ongoing ? ', onvolledig' : ''}</td></tr>`).join('')}</table></div>` : starting()}`;
}
async function pageArchive(m) {
  const r = await api('reports'), y = {};
  for (const x of r.weeks) { const k = x.to.slice(0, 7); (y[k] ??= []).push(x); }
  m.innerHTML = `<div class="head"><h1>Nieuwsarchief</h1><span class="meta">${num(S.status.stories)} verhalen uit ${num(S.status.publications)} publicaties${r.first ? `, vanaf ${F.dmy.format(D(r.first))}` : ''}</span></div><p class="notice">Dit archief bevat alleen wat deze monitor heeft gevonden. Nieuws van vóór ${F.dmy.format(D(r.startedDay))} is achteraf opgehaald en onvolledig.</p>
  <form class="inline" id="jump"><label>Ga naar datum <input type="date" required max="${S.status.today}" value="${S.status.today}"></label><button class="btn primary">Bekijk dag</button></form>
  ${Object.entries(y).map(([k, l]) => `<section><h2>${cap(fmt({ month: 'long', year: 'numeric', timeZone: 'UTC' }).format(D(k + '-01')))}</h2><div class="modelgrid">${l.map((x) => `<a href="#/week/${x.week}"><b>${wk(x.week)}</b><span class="small">${x.stories} verhalen</span></a>`).join('')}</div></section>`).join('')}`;
  $('#jump', m).onsubmit = (e) => { e.preventDefault(); location.hash = '#/dag/' + e.target.querySelector('input').value; };
}
export const bars = (l, name = (x) => x) => { const mx = Math.max(1, ...l.map((x) => x.n)); return l.length ? `<div class="bars">${l.map((x) => `<div class="bar" title="${esc(name(x.k))}: ${num(x.n)}"><span>${esc(name(x.k))}</span><i style="width:${(100 * x.n) / mx}%"></i><b>${num(x.n)}</b></div>`).join('')}</div>` : '<p class="small">Nog geen gegevens.</p>'; };
export const cols = (l, unit) => { const mx = Math.max(1, ...l.map((x) => x.n)); return `<p class="small colread" aria-live="polite">Hoogste waarde: ${num(mx)} ${unit}. Wijs een kolom aan voor het aantal.</p><div class="colchart">${l.map((x) => `<button data-tip="${esc(x.label)}: ${num(x.n)} ${unit}" aria-label="${esc(x.label)}: ${num(x.n)} ${unit}"><i style="height:${(100 * x.n) / mx}%"></i></button>`).join('')}</div><div class="axis"><span>${esc(l[0]?.label || '')}</span><span>${esc(l.at(-1)?.label || '')}</span></div>`; };
async function pageAnalytics(m) {
  const r = await api('analytics'), by = new Map(r.days.map((d) => [d.day, d])), w = new Map(), first = r.days[0]?.day;
  if (!first) { m.innerHTML = '<div class="head"><h1>Analytics</h1></div>' + starting(); return; }
  const all = []; for (let d = first; d <= r.to; d = add(d, 1)) all.push(d);
  for (const d of r.days) { const k = week(d.day), x = w.get(k) || { s: 0, p: 0, r: 0 }; x.s += d.stories; x.p += d.publications; x.r += d.reviews; w.set(k, x); }
  const ser = (k) => all.map((d) => ({ label: F.short.format(D(d)), n: by.get(d)?.[k] || 0 }));
  m.innerHTML = `<div class="head"><h1>Analytics</h1><span class="meta">Laatste 12 weken, vanaf ${F.dmy.format(D(first))}</span></div><p class="notice">Deze cijfers gaan alleen over berichten die deze monitor heeft verzameld, niet over alle media. Vóór ${F.dmy.format(D(r.startedDay))} is de dekking onvolledig, dus een stijging rond die datum zegt niets over het nieuws zelf.</p>
  <div class="grid2"><section><h2>Unieke verhalen per dag</h2>${cols(ser('stories'), 'verhalen')}</section><section><h2>Publicaties per dag</h2>${cols(ser('publications'), 'publicaties')}</section>
  <section><h2>Meest besproken modellen</h2>${bars(r.models, modName)}</section><section><h2>Meest besproken onderwerpen</h2>${bars(r.topics, catName)}</section>
  <section><h2>Actiefste nieuwsbronnen</h2><p class="small">Aantal publicaties</p>${bars(r.sources)}</section><div><section><h2>Sentiment</h2><p class="small">AI-inschatting van onafhankelijke berichten</p>${bars(r.sentiment, (k) => SENT[k])}</section><section><h2>Nederlands en internationaal</h2><p class="small">Aantal publicaties</p>${bars(r.regions, (k) => (k === 'NL' ? 'Nederland' : 'Internationaal'))}</section></div></div>
  <section><h2>Vergelijking per week</h2><div class="scroll"><table><tr><th>Week</th><th class="n">Verhalen</th><th class="n">Publicaties</th><th class="n">Onafhankelijke rijtesten</th></tr>${[...w].reverse().map(([k, x]) => `<tr><td><a href="#/week/${k}">${wk(k)}, ${k.slice(0, 4)}</a></td><td class="n">${x.s}</td><td class="n">${x.p}</td><td class="n">${x.r}</td></tr>`).join('')}</table></div></section>`;
}
async function pageTeam(m) {
  const r = await api('team'); remember(r.stories);
  m.innerHTML = `<div class="head"><h1>Aanbevolen</h1><span class="meta">${r.votes ? `Op basis van ${num(r.votes)} ${r.votes === 1 ? 'keuze' : 'keuzes'} van ${num(r.voters)} ${r.voters === 1 ? 'lezer' : 'lezers'}` : 'Samen bepalen wat interessant is'}</span></div>
  ${r.stories.length ? `<div class="list">${r.stories.map((s) => row(s, { date: 1, pick: s.pick === 'ontdekking' ? 'Ontdekking' : s.pick === 'belangrijk' ? 'Belangrijk' : '' })).join('')}</div>` : `<p class="empty">Er zijn nog geen keuzes gemaakt. ${S.votes.can ? 'Klap een bericht uit en kies “Interessant” of “Niet interessant”. Daarna verschijnt hier nieuws dat daarbij past.' : 'Zodra lezers met de toegangscode aangeven wat ze interessant vinden, verschijnt hier nieuws dat daarbij past.'}</p>`}`;
}
function gate() {
  document.body.classList.add('locked');
  const pre = /^#\/toegang\/([a-z0-9-]+)$/i.exec(location.hash)?.[1] || '';
  $('#main').innerHTML = `<div class="gate"><h1>Deze site is besloten</h1><p>Vul de toegangscode in die je hebt gekregen. Dat hoeft maar één keer op dit apparaat.</p><form class="form" id="enter" method="post"><label>Toegangscode<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" required maxlength="60" value="${esc(pre)}"></label><p class="err" role="alert"></p><div><button class="btn primary">Naar het nieuws</button></div></form><p class="small">Er wordt één noodzakelijk cookie geplaatst om de code te onthouden. Je keuzes worden zonder naam bewaard.</p><details><summary>Ik ben de beheerder</summary><form class="form" id="adm" method="post"><label>Wachtwoord<input type="password" name="password" autocomplete="current-password" required></label><p class="err" role="alert"></p><div><button class="btn">Inloggen</button></div></form></details></div>`;
  for (const [f, p, k] of [['#enter', 'enter', 'code'], ['#adm', 'login', 'password']]) $(f).onsubmit = async (e) => { e.preventDefault(); try { await api(p, { [k]: e.target[k].value }); if (location.hash.startsWith('#/toegang')) history.replaceState(null, '', '/'); location.reload(); } catch (x) { $('.err', e.target).textContent = x.message; } };
}
function pageLogin(m) {
  m.innerHTML = `<div class="head"><h1>Inloggen voor beheer</h1></div><p class="empty">Alleen voor de beheerder. Het nieuws is voor iedereen zonder account te lezen.</p><form class="form" id="login" method="post"><label>Wachtwoord<input type="password" name="password" autocomplete="current-password" required></label><p class="err" id="loginerr" role="alert"></p><div><button class="btn primary">Inloggen</button></div></form>`;
  $('#login', m).onsubmit = async (e) => { e.preventDefault(); try { await api('login', { password: e.target.password.value }); S.admin = true; S.feedback = (await api('admin/feedback')).feedback; S.votes = await api('votes'); location.hash = '#/beheer/foryou'; } catch (x) { $('#loginerr').textContent = x.message; } };
}

// ---------- Navigatie ----------
let seq = 0;
export async function route(keep) {
  const my = ++seq, y = scrollY, [p, a] = location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } }), m = document.createElement('main');
  m.id = 'main'; m.tabIndex = -1; menu(); $('#nav').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false');
  const t = S.status.today, isD = /^\d{4}-\d\d-\d\d$/.test(a || '') && !isNaN(D(a)), isW = /^\d{4}-W\d\d$/.test(a || '');
  let view = p || S.status.defaultView; S.day = isD ? a : isW ? weekMon(a) : t; S.view = view; header(S.day);
  if (p !== 'zoek') $('#search input').value = '';
  const old = $('#main'); if (!keep) { old.style.opacity = 0.5; }
  try {
    const run = { dag: () => pageDay(m, S.day), week: () => pageWeek(m, isW ? a : week(S.day)), alles: () => pageAll(m, isD ? a : ''), zoek: () => pageSearch(m, a || ''), aanbevolen: () => pageTeam(m), reviews: () => pageReviews(m), modellen: () => pageModels(m), model: () => pageModel(m, a), rapporten: () => pageReports(m), archief: () => pageArchive(m), analytics: () => pageAnalytics(m), login: () => pageLogin(m),
      verhaal: async () => { const { story } = await api('story?id=' + Number(a)); remember([story]); m.innerHTML = `<div class="head"><h1>Bericht van ${esc(date(story.first_at))}</h1></div><div class="list">${row(story, { date: 1 })}</div>`; toggle($('.story', m), true); },
      beheer: async () => { if (!S.admin) return pageLogin(m); await (await import('/admin.js')).page(m, a); } }[view];
    // De lijst laadt bij terwijl hij al op het scherm staat.
    if (['alles', 'zoek', 'reviews'].includes(view)) { old.replaceWith(m); if (!keep) scrollTo(0, 0); await run(); } else { await (run || (() => { m.innerHTML = '<p class="empty">Deze pagina bestaat niet. <a href="#/">Naar het overzicht</a></p>'; }))(); if (my !== seq) return; $('#main').replaceWith(m); scrollTo(0, keep ? y : 0); }
  } catch (e) { if (my !== seq) return; m.insertAdjacentHTML('beforeend', `<p class="empty err">${esc(e.message)}</p><button class="btn" data-retry>Opnieuw proberen</button>`); if (!m.isConnected) $('#main').replaceWith(m); }
  watch(m); scrolled();
  if (!keep) count(view);
}
// Anonieme bezoekteller: stuurt alleen de naam van het onderdeel. Een ververste pagina telt niet als nieuw bezoek.
let first = performance.getEntriesByType('navigation')[0]?.type !== 'reload';
function count(page) {
  if (S.admin || ['login', 'beheer'].includes(page)) return;
  api('visit', { page, first }).catch(() => {}); first = false;
}
const scrolled = () => { const v = S.view; $('#totop').hidden = !(['dag', 'week', 'alles'].includes(v) && (scrollY > 1400 || (v !== 'week' && S.day !== S.status?.today))); };
addEventListener('scroll', scrolled, { passive: true });
addEventListener('hashchange', () => { if (!S.status) return; flush(); route(); });

document.addEventListener('click', async (e) => {
  const t = e.target.closest('button,a'); if (!t) return; const art = t.closest('.story');
  if (t.classList.contains('row')) return toggle(art);
  if (t.dataset.go) return void (location.hash = t.dataset.go);
  if (t.dataset.src && art) { track('click', +art.dataset.id, t.dataset.src); flush(); return; }
  if (t.dataset.all) { const on = t.dataset.all === '1'; $$('.story', t.closest('[data-scope]') || $('#main')).forEach((x) => toggle(x, on)); t.dataset.all = on ? '0' : '1'; t.textContent = on ? 'Alles inklappen' : 'Alles uitklappen'; return; }
  if (t.dataset.ref) { const x = $(`.story[data-id="${+t.dataset.ref}"]`); if (x) { toggle(x, true); x.scrollIntoView({ block: 'start' }); $('.row', x).focus({ preventScroll: true }); } return; }
  if ('land' in t.dataset) { S.land = t.dataset.land; await route(true); $(`[data-land="${S.land}"]`)?.focus({ preventScroll: true }); return; }
  if ('clear' in t.dataset) { S.filters = {}; return route(true); }
  if ('print' in t.dataset) return print();
  if ('retry' in t.dataset) return route();
  if (t.id === 'menu') { const o = $('#nav').classList.toggle('open'); t.setAttribute('aria-expanded', o); return; }
  if (t.id === 'totop') { const v = S.view; const h = v === 'alles' ? '#/alles' : v === 'dag' ? '#/dag/' + S.status.today : '#/week/' + week(S.status.today); if (location.hash === h || (v === 'week' && week(S.day) === week(S.status.today))) scrollTo({ top: 0 }); else location.hash = h; return; }
  if (t.id === 'logout') { flush(); await api('logout', {}).catch(() => {}); S.admin = false; S.feedback = {}; if (S.private) return location.reload(); S.votes = await api('votes'); location.hash = '#/'; return route(); }
  if (t.dataset.vote && art) {
    const id = +art.dataset.id, v = +t.dataset.vote, now = S.votes.mine[id] === v ? 0 : v;
    try { const r = await api('vote', { id, v: now }); S.votes.mine[id] = r.v; S.votes.counts[id] = [r.up, r.down]; $$('.story').filter((x) => +x.dataset.id === id && $('.vote', x)).forEach((x) => ($('.vote', x).outerHTML = voteBar(id))); toast(now ? 'Dank je, de site leert hiervan' : 'Je keuze is verwijderd'); } catch (x) { toast(x.message); }
    return;
  }
  if (!art || !S.admin) return; const id = +art.dataset.id, d = $('.body', art);
  try {
    if (t.dataset.fb) { const on = !(S.feedback[id] || []).includes(t.dataset.fb); S.feedback[id] = (await api('admin/feedback', { id, type: t.dataset.fb, on })).feedback; $$('.story').filter((x) => +x.dataset.id === id && $('.body', x).innerHTML).forEach((x) => ($('.body', x).innerHTML = detail(S.stories.get(id)))); toast(on ? 'Opgeslagen. Dit telt mee voor “Voor jou”.' : 'Feedback verwijderd'); }
    else if (t.dataset.split) { await api('admin/split', { publication: +t.dataset.split }); toast('Gesplitst in een eigen verhaal'); route(true); }
    else if ('hide' in t.dataset) { await api('admin/hide', { id }); art.remove(); toast('Verborgen. Terugzetten kan bij Duplicatenbeheer.'); }
    else if ('redo' in t.dataset) { await api('admin/reanalyse', { id }); toast('Staat in de wachtrij voor een nieuwe samenvatting'); }
  } catch (x) { toast(x.message); }
  void d;
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.f) { S.filters[t.dataset.f] = t.value; if (S.admin && t.value && ['cat', 'model'].includes(t.dataset.f)) { track('filter', 0, `${t.dataset.f}:${t.value}`); } route(true); }
  else if ('sort' in t.dataset) { S.sort = t.value; route(true); }
  else if (t.id === 'date' && t.value) location.hash = S.view === 'week' ? '#/week/' + week(t.value) : `#/${S.view === 'alles' ? 'alles' : 'dag'}/${t.value}`;
});
for (const n of ['mouseover', 'focusin']) document.addEventListener(n, (e) => { const b = e.target.closest?.('[data-tip]'); if (b) b.closest('section').querySelector('.colread').textContent = b.dataset.tip; });
// Vangnet: een formulier mag nooit gegevens in het webadres zetten.
addEventListener('submit', (e) => e.preventDefault());
$('#search').addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.q.value.trim(); location.hash = q ? '#/zoek/' + encodeURIComponent(q) : '#/'; });

(async () => {
  try { const me = await api('me'); S.private = me.private; if (me.private && !me.guest && !me.admin) return gate(); if (location.hash.startsWith('#/toegang')) history.replaceState(null, '', '/'); const [s, v] = await Promise.all([api('status'), api('votes')]); S.status = s; S.votes = v; S.admin = me.admin; if (S.admin) S.feedback = (await api('admin/feedback')).feedback; await route(); }
  catch (e) { $('#main').innerHTML = `<p class="empty err">${esc(e.message)}</p>`; return; }
  setInterval(async () => { if (document.hidden) return; try { const o = S.status, n = await api('status'); S.status = n; header(S.day); if ((!o.stories && n.stories) || n.today !== o.today) route(true); else if (n.stories > o.stories && scrollY < 200 && !$('.row[aria-expanded=true]') && ['dag', 'week', 'alles'].includes(S.view)) route(true); } catch { /* volgende keer */ } }, 90000);
})();
