(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const GROUPS = ['Грудь', 'Спина', 'Плечи', 'Бицепс', 'Трицепс', 'Предплечья', 'Пресс', 'Ноги', 'Ягодицы', 'Икры', 'Шея', 'Кардио', 'Растяжка'];
const EQUIP = ['Штанга', 'Гантели', 'Блок', 'Тренажёр', 'Гири', 'Свой вес', 'Резина', 'Медбол', 'Фитбол', 'EZ-гриф', 'Ролик', 'Другое'];
const FMT = {
  w: { name: 'Вес × повторы', a: 'Макс. вес', b: 'Объём', au: 'кг', bu: 'кг' },
  b: { name: 'Повторы (свой вес)', a: 'Макс. повторов', b: 'Всего повторов', au: 'повт.', bu: 'повт.' },
  t: { name: 'Время', a: 'Лучшее время', b: 'Общее время', au: 'с', bu: 'с' },
  c: { name: 'Кардио: время и дистанция', a: 'Дистанция', b: 'Время', au: 'км', bu: 'мин' }
};
const MEAS = [['neck', 'Шея'], ['shoulders', 'Плечи'], ['chest', 'Грудь'], ['waist', 'Талия'], ['hips', 'Ягодицы'], ['biceps', 'Бицепс'], ['triceps', 'Трицепс'], ['forearm', 'Предплечье'], ['thigh', 'Бедро'], ['calf', 'Голень']];
const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONF = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const DAY = 864e5;

// ---------- dates and numbers
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const pdate = s => { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
const dshort = s => { const d = pdate(s); return d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
const dlong = s => WD[pdate(s).getDay()] + ', ' + dshort(s);
const num = v => { if (v == null || String(v).trim() === '') return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };
const f = n => n == null ? '–' : (Math.round(n * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + f(Math.abs(n));
const dur = ms => { const m = Math.round(ms / 6e4); return m >= 60 ? Math.floor(m / 60) + ' ч ' + pad(m % 60) + ' мин' : m + ' мин'; };
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return n + ' ' + (m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c); };
const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

// ---------- state
const S = {
  ready: false, mode: 'loading', slow: false, sync: 'idle', dirty: false,
  workouts: {}, body: {}, custom: {}, tpls: {}, prefs: { fmt: {} },
  nut: {}, foods: { items: {} }, dishes: { items: {} }, nprof: {}, food: { date: null, range: '1m' },
  tab: 'workout', editId: null, ov: [], charts: [],
  cal: { y: new Date().getFullYear(), m: new Date().getMonth(), sel: null },
  prog: { ex: null, range: '3m', mode: 'idx' },
  bodyUI: { metric: 'w', form: false },
  assets: null
};

// ---------- exercises
const EX = new Map();
(window.EXDB || []).forEach((r, i) => EX.set(r[0], { id: r[0], name: r[1], g: r[2], eq: r[3], fmt0: r[4], img: r[5] ? i : -1, en: r[0].replace(/_/g, ' ').toLowerCase(), lc: r[1].toLowerCase() }));
function exOf(id) {
  const e = EX.get(id); if (e) return e;
  const c = S.custom[id];
  if (c) return { id, name: c.name || 'Без названия', g: c.g, eq: -1, fmt0: c.fmt || 'w', img: -1, photo: c.photo, custom: true, en: '', lc: String(c.name || '').toLowerCase() };
  return { id, name: 'Удалённое упражнение', g: -1, eq: -1, fmt0: 'w', img: -1, en: '', lc: '' };
}
const fmtOf = id => (S.prefs.fmt && S.prefs.fmt[id]) || exOf(id).fmt0;
const exMeta = e => [GROUPS[e.g], e.custom ? 'Своё' : EQUIP[e.eq]].filter(Boolean).join(' · ');
const ownPh = id => (S.prefs.ph && S.prefs.ph[id]) || null;
function thumb(e, set, lazy, cls) {
  cls = cls ? ' ' + cls : '';
  if (!e.custom && ownPh(e.id)) e = { photo: ownPh(e.id), g: e.g };
  if (e.img >= 0) {
    const k = e.img % 36, url = 'img/' + (set || 'a') + pad(Math.floor(e.img / 36)) + '.jpg';
    const st = 'background-size:600% 600%;background-position:' + (k % 6) * 20 + '% ' + Math.floor(k / 6) * 20 + '%';
    return lazy ? '<span class="th' + cls + '" data-bg="' + url + '" style="' + st + '"></span>' : '<span class="th' + cls + '" style="background-image:url(' + url + ');' + st + '"></span>';
  }
  if (e.photo && (e.photo.a || e.photo.d)) {
    const u = e.photo.a ? '/_blob/' + String(e.photo.a).replace(/[^0-9a-zA-Z]/g, '') : String(e.photo.d).replace(/['"()\s]/g, '');
    return '<span class="th' + cls + '" style="background-image:url(\'' + u + '\');background-size:cover;background-position:center"></span>';
  }
  return '<span class="th th-none' + cls + '">' + esc((GROUPS[e.g] || '?')[0]) + '</span>';
}
let io = null;
function lazyScan() {
  const els = $$('[data-bg]'); if (!els.length) return;
  if (!('IntersectionObserver' in window)) { els.forEach(showBg); return; }
  if (!io) io = new IntersectionObserver(en => en.forEach(x => { if (x.isIntersecting) { showBg(x.target); io.unobserve(x.target); } }), { rootMargin: '300px' });
  els.forEach(el => io.observe(el));
}
function showBg(el) { el.style.backgroundImage = 'url(' + el.dataset.bg + ')'; el.removeAttribute('data-bg'); }

// ---------- storage
const stable = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v);
const DEL = { __del: 1 };
const LS = 'ironlog.v1';
function bucket(id) { return id.startsWith('w_') ? S.workouts : id.startsWith('body_') ? S.body : id.startsWith('x_') ? S.custom : id.startsWith('t_') ? S.tpls : id.startsWith('nut_') ? S.nut : null; }
const SINGLE = { prefs: () => ({ fmt: {} }), foods: () => ({ items: {} }), dishes: () => ({ items: {} }), nprof: () => ({}) };
function getDoc(id) { if (SINGLE[id]) return S[id]; const b = bucket(id); return b ? b[id] : null; }
function putDoc(id, data) { if (SINGLE[id]) S[id] = Object.assign(SINGLE[id](), data); else { const b = bucket(id); if (b) b[id] = data; } }
function dropDoc(id) { const b = bucket(id); if (b) delete b[id]; }
function allIds() { return [...Object.keys(S.workouts), ...Object.keys(S.body), ...Object.keys(S.custom), ...Object.keys(S.tpls), ...Object.keys(S.nut)]; }
const Store = {
  col: null, queue: new Map(), running: false, current: null, recent: new Map(), timers: new Map(),
  save(id) {
    const d = getDoc(id); if (!d) return;
    if (S.mode !== 'cloud') { this.local(); return; }
    this.queue.delete(id); this.queue.set(id, JSON.parse(JSON.stringify(d))); this.pump();
  },
  saveSoon(id) { clearTimeout(this.timers.get(id)); this.timers.set(id, setTimeout(() => this.save(id), 700)); },
  remove(id) {
    clearTimeout(this.timers.get(id)); dropDoc(id);
    if (S.mode !== 'cloud') { this.local(); return; }
    this.queue.delete(id); this.queue.set(id, DEL); this.pump();
  },
  local() { try { localStorage.setItem(LS, JSON.stringify({ workouts: S.workouts, body: S.body, custom: S.custom, tpls: S.tpls, prefs: S.prefs, nut: S.nut, foods: S.foods, dishes: S.dishes, nprof: S.nprof })); } catch (e) { setSync('err'); } },
  busy(id) { return this.queue.has(id) || this.current === id || (Date.now() - (this.recent.get(id) || 0) < 5000); },
  async pump() {
    if (this.running) return; this.running = true; setSync('saving');
    let failed = false;
    while (this.queue.size) {
      const [id, d] = this.queue.entries().next().value; this.queue.delete(id); this.current = id;
      let ok = false;
      for (let a = 0; a < 4 && !ok; a++) {
        try { if (d === DEL) await this.col.doc(id).delete(); else await this.col.doc(id).set(d); ok = true; }
        catch (e) {
          const c = e && e.code;
          if (c === 'quota_exceeded') { toast('Хранилище заполнено. Удалите старые записи.'); break; }
          if (c && c !== 'unavailable' && c !== 'resource_exhausted') break;
          await sleep(900 * (a + 1) + Math.random() * 500);
        }
      }
      if (!ok) failed = true;
      this.recent.set(id, Date.now()); this.current = null;
    }
    this.running = false; setSync(failed ? 'err' : 'idle');
  }
};
function setSync(s) { S.sync = s; renderSync(); }
function renderSync() {
  const el = $('#sync'); if (!el) return;
  let t = '', c = '';
  if (!S.ready) t = '';
  else if (S.mode === 'local') t = 'Только на этом устройстве';
  else if (S.sync === 'saving') { t = 'Сохраняю…'; c = 'saving'; }
  else if (S.sync === 'err') { t = 'Не сохранилось. Проверьте интернет'; c = 'err'; }
  else t = 'Сохранено';
  el.className = 'sync ' + c; el.innerHTML = t ? '<i></i>' + t : '';
}
function loadLocal() {
  try { const d = JSON.parse(localStorage.getItem(LS) || '{}'); S.workouts = d.workouts || {}; S.body = d.body || {}; S.custom = d.custom || {}; S.tpls = d.tpls || {}; S.nut = d.nut || {}; S.foods = Object.assign({ items: {} }, d.foods || {}); S.dishes = Object.assign({ items: {} }, d.dishes || {}); S.nprof = d.nprof || {}; S.prefs = Object.assign({ fmt: {} }, d.prefs || {}); } catch (e) { }
}
function afterLoad() {
  if (!S.editId) { const open = Object.keys(S.workouts).filter(id => !S.workouts[id].end && !S.workouts[id].plan).sort().pop(); if (open) S.editId = open; }
}
async function boot() {
  const h = location.hash.slice(1); if (['workout', 'progress', 'calendar', 'body', 'food'].includes(h)) S.tab = h;
  render();
  let db = null, user = null, uid = null;
  try { if (window.claude && window.claude.use) { [db, user, S.assets] = await Promise.all([window.claude.use('db'), window.claude.use('user'), window.claude.use('assets')]); } } catch (e) { }
  try { uid = user ? await user.id() : null; } catch (e) { }
  if (!db || !uid) { S.mode = 'local'; loadLocal(); S.ready = true; afterLoad(); render(); return; }
  S.mode = 'cloud'; Store.col = db.collection('data/users/' + uid);
  const timer = setTimeout(() => { if (!S.ready) { S.slow = true; render(); } }, 10000);
  Store.col.limit(1000).onSnapshot(snap => {
    let changed = false; const seen = new Set();
    snap.docs.forEach(d => {
      seen.add(d.id); if (Store.busy(d.id)) return;
      const data = JSON.parse(JSON.stringify(d.data() || {}));
      if (stable(getDoc(d.id)) !== stable(SINGLE[d.id] ? Object.assign(SINGLE[d.id](), data) : data)) { putDoc(d.id, data); changed = true; }
    });
    const real = !snap.metadata || !snap.metadata.fromCache;
    if (real) {
      clearTimeout(timer); S.slow = false;
      allIds().forEach(id => { if (!seen.has(id) && !Store.busy(id)) { dropDoc(id); changed = true; } });
    }
    const first = !S.ready && (real || snap.size > 0);
    if (first) { S.ready = true; afterLoad(); }
    if (S.editId && !S.workouts[S.editId]) { S.editId = null; changed = true; }
    if (first || (changed && S.ready)) softRender();
  }, () => { clearTimeout(timer); if (!S.ready) { S.mode = 'local'; loadLocal(); S.ready = true; afterLoad(); } setSync('err'); render(); });
}
function softRender() {
  const a = document.activeElement;
  if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { S.dirty = true; return; }
  render();
}

// ---------- workout model
const sortedWorkouts = () => Object.entries(S.workouts).map(([id, w]) => ({ id, w })).sort((a, b) => (a.w.date < b.w.date ? -1 : a.w.date > b.w.date ? 1 : (a.w.start || 0) - (b.w.start || 0)));
const reqOk = (s, fm) => fm === 'w' ? s.w != null && s.r > 0 : fm === 'b' ? s.r > 0 : fm === 't' ? s.s > 0 : (s.m > 0 || s.d > 0);
function metrics(it) {
  const fm = fmtOf(it.ex), ss = (it.sets || []).filter(s => s.ok); if (!ss.length) return null;
  const sum = k => ss.reduce((t, s) => t + (+s[k] || 0), 0), max = k => Math.max(...ss.map(s => +s[k] || 0));
  if (fm === 'w') return { a: max('w'), b: ss.reduce((t, s) => t + (+s.w || 0) * (+s.r || 0), 0) };
  if (fm === 'b') return { a: max('r'), b: sum('r') };
  if (fm === 't') return { a: max('s'), b: sum('s') };
  return { a: sum('d'), b: sum('m') };
}
function setsText(it) {
  const fm = fmtOf(it.ex), ss = (it.sets || []).filter(s => s.ok); if (!ss.length) return '';
  if (fm === 'w') { const out = []; ss.forEach(s => { const l = out[out.length - 1]; if (l && l.w === s.w) l.r.push(s.r); else out.push({ w: s.w, r: [s.r] }); }); return out.map(g => f(g.w) + ' × ' + g.r.map(f).join(', ')).join('; '); }
  if (fm === 'b') return ss.map(s => f(s.r) + (s.w ? ' (+' + f(s.w) + ' кг)' : '')).join(', ');
  if (fm === 't') return ss.map(s => f(s.s) + ' с').join(', ');
  return ss.map(s => [s.d ? f(s.d) + ' км' : '', s.m ? f(s.m) + ' мин' : ''].filter(Boolean).join(' за ')).join(', ');
}
function histOf(exId) {
  const out = [];
  for (const { id, w } of sortedWorkouts()) for (const it of w.items || []) { if (it.ex !== exId) continue; const m = metrics(it); if (m) out.push({ id, date: w.date, t: pdate(w.date).getTime(), it, m }); }
  return out;
}
function lastItem(exId, w, wid) {
  let best = null;
  for (const x of sortedWorkouts()) {
    if (x.id === wid) continue;
    if (x.w.date > w.date || (x.w.date === w.date && (x.w.start || 0) > (w.start || 0))) continue;
    const it = (x.w.items || []).find(i => i.ex === exId && (i.sets || []).some(s => s.ok));
    if (it) best = { date: x.w.date, it, sets: it.sets.filter(s => s.ok) };
  }
  return best;
}
function usage() {
  const u = new Map();
  for (const { w } of sortedWorkouts()) for (const it of w.items || []) { if (!(it.sets || []).some(s => s.ok)) continue; const x = u.get(it.ex) || { n: 0, last: '' }; x.n++; x.last = w.date; u.set(it.ex, x); }
  return u;
}
function wSummary(w) {
  const items = (w.items || []).filter(it => w.plan || (it.sets || []).some(s => s.ok));
  const sets = items.reduce((t, it) => t + (w.plan ? (it.sets || []).length : it.sets.filter(s => s.ok).length), 0);
  const parts = [plural(items.length, 'упражнение', 'упражнения', 'упражнений'), plural(sets, 'подход', 'подхода', 'подходов')];
  if (w.end && w.start && !w.manual && w.end - w.start > 6e4) parts.push(dur(w.end - w.start));
  return { line: parts.join(' · '), names: items.map(it => exOf(it.ex).name).join(', ') };
}
const hasDemo = () => Object.values(S.workouts).some(w => w.demo) || Object.values(S.body).some(b => Object.values(b.e || {}).some(e => e.demo)) || Object.values(S.nut).some(m => Object.values(m.d || {}).some(d => d.demo));

// ---------- body model
function bodyEntries() {
  const out = [];
  Object.values(S.body).forEach(b => Object.entries(b.e || {}).forEach(([date, e]) => out.push({ date, w: e.w, m: e.m || {}, demo: e.demo })));
  return out.sort((a, b) => a.date < b.date ? -1 : 1);
}
function bodyPatch(date, fn) {
  const id = 'body_' + date.slice(0, 4);
  if (!S.body[id]) S.body[id] = { e: {} };
  const e = S.body[id].e[date] || {}; const r = fn(e);
  if (r === null || (e.w == null && !Object.keys(e.m || {}).length)) delete S.body[id].e[date]; else S.body[id].e[date] = e;
  Store.save(id);
}
const bval = (e, k) => k === 'w' ? e.w : (e.m || {})[k];

// ---------- chart
function niceTicks(a, b, n) {
  const raw = (b - a) / n || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / p;
  const st = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p, out = [];
  for (let v = Math.floor(a / st) * st; v < b + st * 0.999; v += st) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
function drawChart(host, cfg) {
  const all = cfg.series.flatMap(s => s.pts);
  if (!all.length) { host.innerHTML = '<p class="mut sm">Пока нет данных за этот период.</p>'; return; }
  const W = Math.max(260, host.clientWidth || 320), H = cfg.h || 210, m = { l: 42, r: 14, t: 16, b: 24 };
  let x0 = Math.min(...all.map(p => p.x)), x1 = Math.max(...all.map(p => p.x));
  if (cfg.xr) { x0 = cfg.xr[0]; x1 = cfg.xr[1]; }
  if (x0 === x1) { x0 -= 3 * DAY; x1 += 3 * DAY; }
  let y0 = Math.min(...all.map(p => p.y)), y1 = Math.max(...all.map(p => p.y));
  if (cfg.zero) { y0 = Math.min(0, y0); y1 = Math.max(0, y1); }
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const tk = niceTicks(y0, y1, 4); y0 = tk[0]; y1 = tk[tk.length - 1];
  const X = x => m.l + (x - x0) / (x1 - x0) * (W - m.l - m.r), Y = y => H - m.b - (y - y0) / (y1 - y0) * (H - m.t - m.b);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="' + esc(cfg.label || 'График') + '">';
  tk.forEach(v => {
    const zero = cfg.zero && v === 0;
    s += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--' + (zero ? 'ink3' : 'line') + ')" stroke-width="1"/>';
    s += '<text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + f(v) + (cfg.unit === '%' ? '%' : '') + '</text>';
  });
  for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * i / 3, d = new Date(x);
    s += '<text x="' + X(x) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === 3 ? 'end' : 'middle') + '">' + d.getDate() + ' ' + MON[d.getMonth()] + '</text>';
  }
  cfg.series.forEach(se => {
    if (!se.pts.length) return;
    if (se.pts.length > 1) s += '<path d="' + se.pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join('') + '" fill="none" style="stroke:' + se.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    if (se.pts.length <= 40) se.pts.forEach(p => { s += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="3" style="fill:' + se.color + ';stroke:var(--surface)" stroke-width="1.5"/>'; });
  });
  s += '<line class="cx" y1="' + m.t + '" y2="' + (H - m.b) + '" style="stroke:var(--ink3)" stroke-width="1" visibility="hidden"/>';
  s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent"/></svg><div class="tip" hidden></div>';
  host.innerHTML = s;
  const xs = [...new Set(all.map(p => p.x))].sort((a, b) => a - b), cx = $('.cx', host), tip = $('.tip', host), svg = $('svg', host);
  const move = ev => {
    const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
    let best = xs[0]; xs.forEach(x => { if (Math.abs(X(x) - px) < Math.abs(X(best) - px)) best = x; });
    cx.setAttribute('x1', X(best)); cx.setAttribute('x2', X(best)); cx.setAttribute('visibility', 'visible');
    const d = new Date(best);
    tip.innerHTML = '<b>' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() + '</b>' + cfg.series.map(se => { const p = se.pts.find(q => q.x === best); return p ? '<br><i style="background:' + se.color + '"></i>' + esc(se.name) + ': ' + esc(p.tip) : ''; }).join('');
    tip.hidden = false;
    const tw = tip.offsetWidth, left = Math.min(Math.max(0, X(best) / W * r.width - tw / 2), r.width - tw);
    tip.style.left = left + 'px';
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); });
}

// ---------- views
function vWorkout() {
  if (S.editId && S.workouts[S.editId]) return vEditor();
  const ws = sortedWorkouts().reverse().filter(x => !x.w.plan), last = ws[0], pl = sortedWorkouts().filter(x => x.w.plan);
  let h = '<section class="start"><h1>Тренировка</h1>';
  h += '<p class="mut">' + (last ? 'Последняя: ' + dlong(last.w.date) + ' · ' + wSummary(last.w).line : 'Добавляйте упражнения по ходу и записывайте каждый подход.') + '</p>';
  h += '<button class="btn primary big" data-act="start">Начать тренировку</button>';
  h += '<div class="past"><span>Другой день: прошедший записать, будущий запланировать</span><input type="date" id="pastDate" aria-label="Дата тренировки"><button class="btn small" data-act="start-past">Выбрать</button></div></section>';
  if (pl.length) h += '<h2>Запланировано</h2><div class="card tl">' + pl.map(x => '<div class="trow"><button class="pmain" data-act="open" data-id="' + x.id + '"><b>' + planDay(x.w.date) + '</b><small>' + esc(wSummary(x.w).names || 'Пока без упражнений') + '</small></button><button class="btn small" data-act="plan-go" data-id="' + x.id + '">Начать</button></div>').join('') + '</div>';
  h += '<h2>Схемы тренировок</h2><div class="card tl">' + (Object.keys(S.tpls).length ? tplRows() : '<p class="mut sm" style="padding:8px 0">Схема — это заготовка тренировки: упражнения, подходы и цели на каждый подход. Соберите её один раз и запускайте в одно нажатие.</p>') + '<div style="padding:8px 0"><button class="btn small" data-act="tpl-new">+ Новая схема</button></div></div>';
  h += '<h2>Последние тренировки</h2>';
  if (!ws.length) h += '<div class="empty"><p>Здесь появится список ваших тренировок. Чтобы увидеть, как выглядят графики и календарь, можно загрузить примеры, их легко удалить.</p><button class="btn small" data-act="demo">Показать на примерах</button></div>';
  else h += '<div class="list">' + ws.slice(0, 8).map(wRow).join('') + '</div>';
  h += '<h2>Данные</h2><div class="card start" style="max-width:none"><p class="mut sm">' + (S.mode === 'cloud' ? 'Журнал хранится в вашем аккаунте Claude. Экспорт сохранит всё в один файл: его можно загрузить в приложение журнала на телефоне.' : 'Журнал хранится только на этом устройстве. Время от времени сохраняйте резервную копию.') + '</p><div class="frow"><button class="btn small" data-act="data-exp">Экспорт данных</button><button class="btn small" data-act="data-imp">Импорт</button></div></div>';
  return h;
}
function planDay(d) { const td = today(), tm = ymd(new Date(Date.now() + DAY)); return d === td ? 'Сегодня' : d === tm ? 'Завтра' : dlong(d) + (d < td ? ' · дата прошла' : ''); }
function wRow(x) { const su = wSummary(x.w); return '<button class="wrow" data-act="open" data-id="' + x.id + '"><b>' + dlong(x.w.date) + (x.w.plan ? ' · план' : x.w.end ? '' : ' · идёт сейчас') + '</b><span>' + su.line + '</span><span>' + esc(su.names) + '</span>' + (x.w.note ? '<span>«' + esc(x.w.note) + '»</span>' : '') + '</button>'; }
const colsOf = fm => fm === 'w' ? [['w', 'кг'], ['r', 'повт.']] : fm === 'b' ? [['r', 'повт.'], ['w', 'доп. кг']] : fm === 't' ? [['s', 'секунды']] : [['m', 'минуты'], ['d', 'км']];
const sepOf = fm => fm === 'w' ? '×' : fm === 'b' ? '+' : '';
const vals = o => { const r = {}; ['w', 'r', 's', 'm', 'd'].forEach(k => { if (o && o[k] != null) r[k] = o[k]; }); return r; };
const tplSets = it => it.sets || Array.from({ length: Math.max(1, it.n || 3) }, () => ({}));
function cmpSet(c, p, fm) {
  if (!p || !reqOk(c, fm)) return null;
  const d = (a, b) => (a || 0) > (b || 0) ? 1 : (a || 0) < (b || 0) ? -1 : 0;
  if (fm === 't') return d(c.s, p.s);
  if (fm === 'c') return c.d && p.d ? (d(c.d, p.d) || -d(c.m, p.m)) : d(c.m, p.m);
  return d(c.w, p.w) || d(c.r, p.r);
}
function setLabel(s, fm) {
  if (fm === 'w') return [s.w != null ? f(s.w) + ' кг' : '', s.r != null ? '× ' + f(s.r) : ''].filter(Boolean).join(' ');
  if (fm === 'b') return [s.r != null ? f(s.r) + ' повт.' : '', s.w ? '+ ' + f(s.w) + ' кг' : ''].filter(Boolean).join(' ');
  if (fm === 't') return f(s.s) + ' с';
  return [s.d ? f(s.d) + ' км' : '', s.m ? f(s.m) + ' мин' : ''].filter(Boolean).join(' за ');
}
function prLine(s, ps, fm) {
  const g = s.g && Object.keys(s.g).length ? s.g : null;
  if (!ps && !g) return '';
  const cm = cmpSet(s, ps, fm);
  const past = ps ? (cm > 0 ? '▲ Больше, чем в прошлый раз: ' : cm < 0 ? '▼ Меньше, чем в прошлый раз: ' : cm === 0 ? '= Как в прошлый раз: ' : 'Прошлый раз: ') + setLabel(ps, fm) : '';
  const goal = g ? '<span class="gl">' + (past ? ' · ' : '') + 'Цель: ' + setLabel(g, fm) + '</span>' : '';
  return '<p class="pr' + (cm > 0 ? ' up' : cm < 0 ? ' down' : '') + '">' + past + goal + '</p>';
}
const DUP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.500 5.500v-1a1.500 1.500 0 0 0-1.500-1.500h-8.500A1.500 1.500 0 0 0 4 4.500V13a1.500 1.500 0 0 0 1.500 1.500h1"/></svg>';
const isFav = id => !!(S.prefs.fav && S.prefs.fav[id]);
const starBtn = id => '<button class="icon star" data-act="fav" data-ex="' + esc(id) + '" aria-pressed="' + isFav(id) + '" aria-label="Избранное">' + (isFav(id) ? '★' : '☆') + '</button>';
const tplSorted = () => Object.entries(S.tpls).map(([id, t]) => ({ id, t })).sort((a, b) => (b.t.at || 0) - (a.t.at || 0));
const tplNames = t => (t.items || []).map(i => exOf(i.ex).name).join(', ') || 'Пока без упражнений';
function tplRows() { return tplSorted().map(x => '<div class="trow"><button class="pmain" data-act="start-tpl" data-id="' + x.id + '"><b>' + esc(x.t.name || 'Без названия') + '</b><small>' + esc(tplNames(x.t)) + '</small></button><button class="btn small" data-act="tpl-edit" data-id="' + x.id + '">Изменить</button><button class="btn small ghost danger" data-act="tpl-del" data-id="' + x.id + '" data-confirm="Точно?" aria-label="Удалить схему «' + esc(x.t.name || 'Без названия') + '»">Удалить</button></div>').join(''); }
function tplFromWorkout(w, name) {
  const id = 't_' + Date.now().toString(36);
  S.tpls[id] = { name, at: Date.now(), items: (w.items || []).map(it => ({ ex: it.ex, sets: it.sets.map(s => vals(s.ok ? s : s.g)) })) };
  Store.save(id); return id;
}
const startDate = () => { const st = S.ov.find(o => o.type === 'start'); return st ? st.date : today(); };
function openStart(date) {
  const d = date || today();
  S.ov.push({ type: 'start', date: d, plan: d > today() }); renderOv(); lazyScan();
}
function chooseEx(id) {
  const pi = S.ov.findIndex(o => o.type === 'picker'), picker = S.ov[pi]; if (!picker) return;
  if (picker.mode === 'progress') { S.ov = []; S.prog.ex = id; render(); }
  else if (picker.mode === 'tpl') { const t = S.tpls[picker.tpl]; if (t) { t.items.push({ ex: id, sets: [{}, {}, {}] }); Store.save(picker.tpl); } S.ov.length = pi; renderOv(); lazyScan(); }
  else { S.ov = []; addExercise(id); render(); const cards = $$('.ex'), c = cards[cards.length - 1]; if (c) c.scrollIntoView({ block: 'center' }); }
}
function vEditor() {
  const id = S.editId, w = S.workouts[id], P = !!w.plan;
  let h = '<div class="ed-head"><div class="l"><input type="date" id="edDate" value="' + w.date + '"' + (P ? '' : ' max="' + today() + '"') + ' aria-label="Дата тренировки">' + (w.end || P ? '' : '<span class="timer" id="timer"></span>') + '</div>';
  h += '<div class="l"><button class="btn small ghost danger" data-act="del-w" data-confirm="' + (P ? 'Удалить план?' : 'Удалить тренировку?') + '">Удалить</button><button class="btn' + (P ? '' : ' primary') + '" data-act="finish">' + (P ? 'Сохранить план' : w.end ? 'Готово' : 'Завершить') + '</button></div></div>';
  if (P) h += '<div class="card planbar"><p><b>План' + (w.date === today() ? ' на сегодня' : ' на ' + dshort(w.date)) + '.</b> Вес и повторы здесь — цель. На тренировке они будут стоять в полях серым, а результат вы впишете по ходу.</p><button class="btn primary big" data-act="plan-go">Начать эту тренировку</button></div>';
  h += (w.tpl && S.tpls[w.tpl] ?'<p class="mut sm">Схема «' + esc(S.tpls[w.tpl].name) + '». Изменения в этой тренировке саму схему не меняют.</p>' : '') + '<div class="exs">';
  (w.items || []).forEach((it, i) => {
    const e = exOf(it.ex), fm = fmtOf(it.ex), prev = lastItem(it.ex, w, id);
    h += '<article class="ex" data-i="' + i + '"><header><button class="thb" data-act="detail" data-ex="' + esc(it.ex) + '" aria-label="Фото и настройки упражнения">' + thumb(e, 'a', true) + '</button>';
    h += '<div class="ex-t"><h3>' + esc(e.name) + '</h3><p class="prev">' + (prev ? 'Прошлый раз: ' + dshort(prev.date) + (prev.it.note ? ' · «' + esc(prev.it.note) + '»' : '') : 'Первый раз в журнале') + '</p></div>';
    const nI = (w.items || []).length;
    h += (nI > 1 ? '<div class="tmv"><button data-act="ex-mv" data-i="' + i + '" data-v="-1" aria-label="Переместить выше"' + (i ? '' : ' disabled') + '>↑</button><button data-act="ex-mv" data-i="' + i + '" data-v="1" aria-label="Переместить ниже"' + (i < nI - 1 ? '' : ' disabled') + '>↓</button></div>' : '');
    h += '<button class="icon" data-act="rm-ex" data-i="' + i + '" data-confirm="×?" aria-label="Убрать упражнение">×</button></header><div class="sets">';
    const cols = fm === 'w' ? [['w', 'кг'], ['r', 'повт.']] : fm === 'b' ? [['r', 'повт.'], ['w', 'доп. кг']] : fm === 't' ? [['s', 'секунды']] : [['m', 'минуты'], ['d', 'км']];
    const sep = sepOf(fm), hasG = !P && it.sets.some(s => s.g);
    h += '<div class="sr head"><span class="n">#</span>' + cols.map((c, ci) => (ci && sep ? '<span class="x"></span>' : '') + '<span class="hd">' + c[1] + '</span>').join('') + (hasG ? '<span class="cw"></span>' : '') + '<span class="cw"></span></div>';
    it.sets.forEach((s, si) => {
      const ps = prev && prev.sets[si], canDup = si > 0 || !!ps, sv = P ? (s.g || {}) : s, sg = P ? null : s.g;
      const okBtn = !hasG ? '' : s.g ? '<button class="okb" data-act="okb" aria-label="Выполнено по плану" title="Выполнено по плану"' + (s.ok ? ' style="visibility:hidden"' : '') + '>✓</button>' : '<span class="cw"></span>';
      h += '<div class="sr' + (s.ok && !P ? ' ok' : '') + '" data-s="' + si + '"><span class="n">' + (si + 1) + '</span>';
      cols.forEach((c, ci) => {
        h += (ci && sep ? '<span class="x">' + sep + '</span>' : '') + '<input type="text" inputmode="decimal" autocomplete="off" id="s-' + id + '-' + i + '-' + si + '-' + c[0] + '" data-f="' + c[0] + '" value="' + (sv[c[0]] != null ? f(sv[c[0]]).replace(/\s/g, '') : '') + '" placeholder="' + (sg && sg[c[0]] != null ? f(sg[c[0]]) : '') + '" aria-label="' + (P ? 'Цель: ' : '') + c[1] + ', подход ' + (si + 1) + '">';
      });
      h += okBtn + (canDup ? '<button class="dup" data-act="dup" aria-label="' + (si > 0 ? 'Повторить вес предыдущего подхода' : 'Взять вес из прошлой тренировки') + '" title="' + (si > 0 ? 'Повторить вес предыдущего подхода' : 'Взять вес из прошлой тренировки') + '">' + DUP_ICON + '</button>' : '<span class="cw"></span>') + '</div>' + prLine(P ? { ok: 0 } : s, ps, fm);
    });
    h += '</div>' + (it.note != null ? '<input type="text" class="note" data-note="' + i + '" id="n-' + id + '-' + i + '" value="' + esc(it.note) + '" placeholder="Заметка: настройки тренажёра, ощущения" autocomplete="off" aria-label="Заметка к упражнению">' : '');
    h += '<footer><button class="btn small" data-act="add-set" data-i="' + i + '">+ подход</button>' + (it.sets.length > 1 ? '<button class="btn small ghost" data-act="rm-set" data-i="' + i + '">− подход</button>' : '') + (it.note == null ? '<button class="btn small ghost" data-act="note-ex" data-i="' + i + '">Заметка</button>' : '') + '</footer></article>';
  });
  h += '</div><button class="btn add-ex" data-act="pick">+ Добавить упражнение</button>';
  h += '<label class="fld">Заметка к тренировке<textarea id="wNote" rows="2" placeholder="Самочувствие, что изменить в следующий раз">' + esc(w.note || '') + '</textarea></label>';
  if ((w.items || []).length) h += '<div class="frow">' + (w.tpl && S.tpls[w.tpl] ? '<button class="btn small" data-act="upd-scheme">Обновить схему «' + esc(S.tpls[w.tpl].name) + '»</button>' : '') + '<button class="btn small" data-act="save-scheme">Сохранить как новую схему</button>' + (!P && !w.end ? '<button class="btn small" data-act="to-plan">Отложить как план</button>' : '') + '</div>';
  return h;
}
function vProgress() {
  const u = usage();
  let h = '<h1>Прогресс</h1>';
  if (!u.size) return h + '<div class="empty"><p>Графики появятся после первой записанной тренировки. Чтобы посмотреть, как они выглядят, загрузите примеры.</p><button class="btn small" data-act="demo">Показать на примерах</button></div>';
  if (!S.prog.ex || !u.has(S.prog.ex)) S.prog.ex = [...u.entries()].sort((a, b) => b[1].n - a[1].n)[0][0];
  const id = S.prog.ex, e = exOf(id), fm = fmtOf(id), F = FMT[fm], hist = histOf(id);
  const days = { '1m': 31, '3m': 92, '6m': 183, '1y': 366, all: 1e5 }[S.prog.range];
  const cut = Date.now() - days * DAY, hr = hist.filter(x => x.t >= cut);
  h += '<button class="exsel" data-act="prog-pick">' + thumb(e, 'a', true) + '<b>' + esc(e.name) + '</b><span class="mut">Сменить ▾</span></button>';
  h += '<div class="chips" role="group" aria-label="Период">' + [['1m', '1 месяц'], ['3m', '3 месяца'], ['6m', 'Полгода'], ['1y', 'Год'], ['all', 'Всё время']].map(r => '<button class="chip" data-act="range" data-v="' + r[0] + '" aria-pressed="' + (S.prog.range === r[0]) + '">' + r[1] + '</button>').join('') + '</div>';
  const best = hist.reduce((a, x) => (!a || x.m.a > a.m.a ? x : a), null), last = hist[hist.length - 1];
  let delta = '<b>–</b><em>мало данных</em>';
  if (hr.length > 1) { const d = hr[hr.length - 1].m.a - hr[0].m.a, p = hr[0].m.a ? d / hr[0].m.a * 100 : null; delta = '<b class="' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + sgn(d) + ' <span>' + F.au + '</span></b><em>' + (p == null ? '' : sgn(Math.round(p)) + '%') + '</em>'; }
  h += '<div class="tiles"><div class="tile"><small>Рекорд</small><b>' + f(best.m.a) + ' <span>' + F.au + '</span></b><em>' + dshort(best.date) + '</em></div>';
  h += '<div class="tile"><small>Последний раз</small><b>' + f(last.m.a) + ' <span>' + F.au + '</span></b><em>' + dshort(last.date) + '</em></div>';
  h += '<div class="tile"><small>За период</small>' + delta + '</div></div>';
  h += '<div class="seg" role="group" aria-label="Вид графика"><button data-act="pmode" data-v="idx" aria-pressed="' + (S.prog.mode === 'idx') + '">Вместе, рост в %</button><button data-act="pmode" data-v="sep" aria-pressed="' + (S.prog.mode === 'sep') + '">Раздельно</button></div>';
  const A = hr.map(x => ({ x: x.t, y: x.m.a, tip: f(x.m.a) + ' ' + F.au })), B = hr.map(x => ({ x: x.t, y: x.m.b, tip: f(x.m.b) + ' ' + F.bu }));
  S.charts = [];
  if (S.prog.mode === 'idx') {
    const idx = pts => { const b0 = (pts.find(p => p.y > 0) || {}).y; return b0 ? pts.map(p => ({ x: p.x, y: Math.round((p.y / b0 - 1) * 1000) / 10, tip: p.tip + ' (' + sgn(Math.round((p.y / b0 - 1) * 100)) + '%)' })) : []; };
    h += '<div class="chartbox"><div class="legend"><span><i style="background:var(--s1)"></i>' + F.a + '</span><span><i style="background:var(--s2)"></i>' + F.b + '</span></div><div class="chart" id="ch0"></div><p class="mut sm">Обе линии показывают рост в процентах от первой тренировки периода, поэтому их можно сравнивать на одной шкале.</p></div>';
    S.charts.push({ id: 'ch0', cfg: { unit: '%', zero: true, h: 230, label: 'Рост в процентах: ' + F.a + ' и ' + F.b, series: [{ name: F.a, color: 'var(--s1)', pts: idx(A) }, { name: F.b, color: 'var(--s2)', pts: idx(B) }] } });
  } else {
    h += '<div class="chartbox"><div class="legend"><span><i style="background:var(--s1)"></i>' + F.a + ', ' + F.au + '</span></div><div class="chart" id="ch0"></div></div>';
    h += '<div class="chartbox"><div class="legend"><span><i style="background:var(--s2)"></i>' + F.b + ', ' + F.bu + '</span></div><div class="chart" id="ch1"></div></div>';
    S.charts.push({ id: 'ch0', cfg: { h: 170, label: F.a, series: [{ name: F.a, color: 'var(--s1)', pts: A }] } }, { id: 'ch1', cfg: { h: 170, label: F.b, series: [{ name: F.b, color: 'var(--s2)', pts: B }] } });
  }
  h += '<h2>История</h2><div class="tw"><table><thead><tr><th>Дата</th><th>Подходы</th><th class="r">' + F.a + '</th><th class="r">' + F.b + '</th></tr></thead><tbody>';
  h += (hr.length ? hr : hist.slice(-5)).slice().reverse().map(x => '<tr><td style="white-space:nowrap">' + dshort(x.date) + '</td><td>' + esc(setsText(x.it)) + (x.it.note ? '<br><span class="mut">' + esc(x.it.note) + '</span>' : '') + '</td><td class="r">' + f(x.m.a) + ' ' + F.au + '</td><td class="r">' + f(x.m.b) + ' ' + F.bu + '</td></tr>').join('');
  return h + '</tbody></table></div>';
}
function vCalendar() {
  const by = {}, pb = {}; sortedWorkouts().forEach(x => { if (x.w.plan) (pb[x.w.date] = pb[x.w.date] || []).push(x); else if ((x.w.items || []).some(it => (it.sets || []).some(s => s.ok)) || !x.w.end) (by[x.w.date] = by[x.w.date] || []).push(x); });
  const now = new Date(), c = S.cal, td = today();
  const wk = {}; Object.keys(by).forEach(d => { const k = ymd(monday(pdate(d))); wk[k] = (wk[k] || 0) + by[d].length; });
  const weeks = []; for (let i = 11; i >= 0; i--) { const d = monday(now); d.setDate(d.getDate() - i * 7); weeks.push({ k: ymd(d), d, n: wk[ymd(d)] || 0 }); }
  const inMonth = Object.keys(by).filter(d => d.slice(0, 7) === td.slice(0, 7)).reduce((t, d) => t + by[d].length, 0);
  const avg = weeks.slice(4).reduce((t, x) => t + x.n, 0) / 8;
  let streak = 0; { const d = monday(now); if (!wk[ymd(d)]) d.setDate(d.getDate() - 7); while (wk[ymd(d)]) { streak++; d.setDate(d.getDate() - 7); } }
  let h = '<h1>Календарь</h1><div class="tiles"><div class="tile"><small>В этом месяце</small><b>' + inMonth + '</b><em>' + plural(inMonth, 'тренировка', 'тренировки', 'тренировок').replace(/^\d+ /, '') + '</em></div>';
  h += '<div class="tile"><small>В среднем</small><b>' + f(Math.round(avg * 10) / 10) + '</b><em>в неделю за 8 недель</em></div>';
  h += '<div class="tile"><small>Без пропусков</small><b>' + streak + '</b><em>' + plural(streak, 'неделя', 'недели', 'недель').replace(/^\d+ /, '') + ' подряд</em></div></div>';
  h += '<div class="cal"><div class="cal-h"><button class="icon" data-act="cal-nav" data-v="-1" aria-label="Предыдущий месяц">‹</button><b>' + MONF[c.m] + ' ' + c.y + '</b><button class="icon" data-act="cal-nav" data-v="1" aria-label="Следующий месяц">›</button></div><div class="cal-g">';
  h += ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map(x => '<span>' + x + '</span>').join('');
  const first = new Date(c.y, c.m, 1, 12), lead = (first.getDay() + 6) % 7, n = new Date(c.y, c.m + 1, 0).getDate();
  for (let i = 0; i < lead; i++) h += '<button class="day out" tabindex="-1" aria-hidden="true"></button>';
  for (let d = 1; d <= n; d++) { const k = c.y + '-' + pad(c.m + 1) + '-' + pad(d); h += '<button class="day' + (by[k] ? ' has' : pb[k] ? ' plan' : '') + (k === td ? ' today' : '') + (k === c.sel ? ' sel' : '') + '" data-act="day" data-d="' + k + '" aria-label="' + d + ' ' + MON[c.m] + (by[k] ? ', есть тренировка' : pb[k] ? ', запланирована тренировка' : '') + '">' + d + '</button>'; }
  h += '</div></div>';
  if (c.sel) {
    const l = (by[c.sel] || []).concat(pb[c.sel] || []);
    h += '<h2>' + dlong(c.sel) + '</h2>' + (l.length ? '<div class="list">' + l.map(wRow).join('') + '</div>' : '<div class="empty"><p>В этот день тренировок нет.</p><button class="btn small" data-act="start-day" data-d="' + c.sel + '">' + (c.sel < td ? 'Записать тренировку за этот день' : c.sel === td ? 'Начать или запланировать тренировку' : 'Запланировать тренировку на этот день') + '</button></div>');
  }
  const mx = Math.max(1, ...weeks.map(x => x.n));
  h += '<h2>Тренировок по неделям</h2><div class="bars">' + weeks.map((x, i) => '<div class="bar" title="Неделя с ' + dshort(x.k) + ': ' + x.n + '"><b>' + (x.n || '') + '</b><i style="height:' + Math.round(x.n / mx * 70) + '%"></i><small>' + (i % 3 === 2 || i === 0 ? x.d.getDate() + '.' + pad(x.d.getMonth() + 1) : '') + '</small></div>').join('') + '</div>';
  return h;
}
function vBody() {
  const es = bodyEntries(), td = today(), k = S.bodyUI.metric;
  const lastOf = key => { const l = es.filter(e => bval(e, key) != null); return { cur: l[l.length - 1], prev: l[l.length - 2], all: l }; };
  const W = lastOf('w');
  let h = '<h1>Тело</h1><section class="card" style="display:flex;flex-direction:column;gap:12px"><div class="bw">';
  if (W.cur) {
    const ref = W.all.filter(e => pdate(e.date).getTime() <= pdate(W.cur.date).getTime() - 27 * DAY).pop() || (W.all.length > 1 ? W.all[0] : null);
    const d = ref ? W.cur.w - ref.w : 0;
    h += '<b>' + f(W.cur.w) + ' <span>кг</span></b><span class="mut sm">' + dshort(W.cur.date) + (ref && d ? ' · ' + sgn(Math.round(d * 10) / 10) + ' кг с ' + dshort(ref.date) : '') + '</span>';
  } else h += '<span class="mut">Запишите вес, чтобы следить за динамикой.</span>';
  h += '</div><div class="frow"><input type="date" id="bwDate" value="' + td + '" max="' + td + '" aria-label="Дата взвешивания"><input type="text" inputmode="decimal" id="bwVal" placeholder="Вес, кг" autocomplete="off" aria-label="Вес в килограммах"><button class="btn primary" data-act="bw-save">Записать вес</button></div></section>';
  h += '<h2>Замеры, см</h2><div class="card" style="display:flex;flex-direction:column;gap:12px">';
  if (S.bodyUI.form) {
    h += '<div class="fld">Дата<input type="date" id="mDate" value="' + td + '" max="' + td + '"></div><div class="mgrid">' + MEAS.map(([key, name]) => { const L = lastOf(key).cur; return '<label>' + name + '<input type="text" inputmode="decimal" autocomplete="off" id="m-' + key + '" data-m="' + key + '" placeholder="' + (L ? f(L.m[key]) : 'см') + '"></label>'; }).join('') + '</div>';
    h += '<p class="mut sm">Заполните только то, что измерили. Пустые поля не сохраняются.</p><div class="frow"><button class="btn primary" data-act="m-save">Сохранить замеры</button><button class="btn ghost" data-act="m-cancel">Отмена</button></div>';
  } else {
    h += '<div class="mgrid">' + MEAS.map(([key, name]) => { const L = lastOf(key); let d = ''; if (L.cur && L.prev) { const x = L.cur.m[key] - L.prev.m[key]; if (x) d = ' <span class="mut sm">' + sgn(Math.round(x * 10) / 10) + '</span>'; } return '<button class="mcell" data-act="metric" data-v="' + key + '" aria-pressed="' + (k === key) + '"><small>' + name + '</small><b>' + (L.cur ? f(L.cur.m[key]) : '–') + '</b>' + d + '</button>'; }).join('') + '</div>';
    h += '<div class="frow"><button class="btn" data-act="m-form">Записать замеры</button></div>';
  }
  h += '</div>';
  const name = k === 'w' ? 'Вес тела, кг' : (MEAS.find(x => x[0] === k) || [])[1] + ', см', L = lastOf(k).all;
  h += '<h2>Динамика</h2><div class="chips" role="group" aria-label="Показатель"><button class="chip" data-act="metric" data-v="w" aria-pressed="' + (k === 'w') + '">Вес</button>' + MEAS.map(([key, nm]) => '<button class="chip" data-act="metric" data-v="' + key + '" aria-pressed="' + (k === key) + '">' + nm + '</button>').join('') + '</div>';
  h += '<div class="chartbox"><div class="legend"><span><i style="background:var(--s1)"></i>' + name + '</span></div><div class="chart" id="ch0"></div></div>';
  S.charts = [{ id: 'ch0', cfg: { h: 190, label: name, series: [{ name: name, color: 'var(--s1)', pts: L.map(e => ({ x: pdate(e.date).getTime(), y: bval(e, k), tip: f(bval(e, k)) + (k === 'w' ? ' кг' : ' см') })) }] } }];
  if (es.length) {
    h += '<h2>Записи</h2><div class="tw"><table><thead><tr><th>Дата</th><th>Вес</th><th>Замеры</th><th></th></tr></thead><tbody>' + es.slice().reverse().slice(0, 30).map(e => '<tr><td style="white-space:nowrap">' + dshort(e.date) + '</td><td style="white-space:nowrap">' + (e.w != null ? f(e.w) + ' кг' : '') + '</td><td>' + MEAS.filter(x => e.m[x[0]] != null).map(x => x[1].toLowerCase() + ' ' + f(e.m[x[0]])).join(', ') + '</td><td class="r"><button class="btn small ghost danger" data-act="b-del" data-d="' + e.date + '" data-confirm="Удалить?">Удалить</button></td></tr>').join('') + '</tbody></table></div>';
  }
  return h;
}

// ---------- overlays
function ovPicker(o) {
  const add = o.mode !== 'progress';
  const chips = (add ? [['recent', 'Недавние']] : [['hist', 'С записями']]).concat([['fav', '★ Избранное'], ['all', 'Все'], ['mine', 'Свои']], GROUPS.map((g, i) => [String(i), g]));
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><input type="search" id="pq" placeholder="Поиск упражнения" value="' + esc(o.q) + '" autocomplete="off" aria-label="Поиск упражнения">' + (add ? '<button class="btn small" data-act="new-ex">+ Своё</button>' : '') + '</div>'
    + '<div class="chips" role="group" aria-label="Группа мышц">' + chips.map(c => '<button class="chip" data-act="pgroup" data-v="' + c[0] + '" aria-pressed="' + (o.g === c[0]) + '">' + c[1] + '</button>').join('') + '</div><div class="plist" id="plist">' + pickerList(o) + '</div></div>';
}
function pickerItems(o) {
  const u = usage(), q = o.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const custom = Object.keys(S.custom).map(exOf);
  let list;
  if (q.length) list = custom.concat([...EX.values()]);
  else if (o.g === 'recent' || o.g === 'hist') list = [...u.entries()].sort((a, b) => o.g === 'hist' ? b[1].n - a[1].n : (a[1].last < b[1].last ? 1 : -1)).map(x => exOf(x[0])).filter(e => e.g >= 0);
  else if (o.g === 'fav') list = Object.keys(S.prefs.fav || {}).map(exOf).filter(e => e.g >= 0);
  else if (o.g === 'all') list = custom.concat([...EX.values()]);
  else if (o.g === 'mine') list = custom;
  else list = custom.concat([...EX.values()]).filter(e => e.g === +o.g);
  if (o.mode === 'progress' && q.length) list = list.filter(e => u.has(e.id));
  if (q.length) list = list.filter(e => q.every(t => e.lc.includes(t) || e.en.includes(t)));
  return list;
}
function pickerList(o) {
  const list = pickerItems(o), n = o.n || 50;
  if (!list.length) {
    if (o.q) return '<p class="mut" style="padding:16px 0">Ничего не нашлось. Попробуйте другое слово' + (o.mode !== 'progress' ? ' или добавьте своё упражнение.' : '.') + '</p>';
    if (o.g === 'recent') return '<p class="mut" style="padding:16px 0">Здесь будут упражнения, которые вы уже делали. Пока выберите группу мышц выше или воспользуйтесь поиском.</p>';
    if (o.g === 'fav') return '<p class="mut" style="padding:16px 0">В избранном пока пусто. Нажмите ☆ рядом с упражнением, и оно появится здесь.</p>';
    if (o.g === 'mine') return '<p class="mut" style="padding:16px 0">Своих упражнений пока нет.' + (o.mode !== 'progress' ? ' Нажмите «+ Своё», чтобы добавить.' : '') + '</p>';
    return '<p class="mut" style="padding:16px 0">Пусто.</p>';
  }
  return list.slice(0, n).map(e => '<div class="prow"><button class="thb" data-act="detail" data-ex="' + esc(e.id) + '" aria-label="Фото: ' + esc(e.name) + '">' + thumb(e, 'a', true) + '</button><button class="pmain" data-act="choose" data-ex="' + esc(e.id) + '"><b>' + esc(e.name) + '</b><small>' + esc(exMeta(e)) + '</small></button>' + starBtn(e.id) + '</div>').join('')
    + (list.length > n ? '<button class="btn" data-act="pmore" style="margin-top:12px">Показать ещё (' + (list.length - n) + ')</button>' : '');
}
function ovDetail(o) {
  const e = exOf(o.ex), fm = fmtOf(o.ex), under = S.ov[S.ov.length - 2];
  let h = '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>' + esc(e.name) + '</h2></div><div class="sbody">';
  const own = e.custom ? e.photo : ownPh(o.ex), stock = !own && e.img >= 0;
  if (own) h += '<div class="photos">' + thumb(e, 'a', false) + '</div>';
  else if (stock) h += '<div class="photos">' + thumb(e, 'a', false) + thumb(e, 'b', false) + '</div>';
  h += '<div class="frow phrow">' + (o.busy ? '<span class="btn small" aria-live="polite">Загружаю фото…</span>' : '<label class="btn small upl">' + (own || stock ? 'Заменить фото' : 'Добавить фото') + '<input type="file" id="exPhoto" accept="image/*" data-ex="' + esc(o.ex) + '"></label>')
    + (own && !o.busy ? '<button class="btn small ghost danger" data-act="ph-del" data-ex="' + esc(o.ex) + '" data-confirm="Точно?">' + (e.custom ? 'Убрать фото' : 'Вернуть стандартные фото') + '</button>' : '') + '</div>';
  h += '<p class="mut">' + esc(exMeta(e)) + '</p>';
  h += '<label class="fld">Как записывать подходы<select id="dfmt" data-ex="' + esc(o.ex) + '">' + Object.keys(FMT).map(k => '<option value="' + k + '"' + (k === fm ? ' selected' : '') + '>' + FMT[k].name + '</option>').join('') + '</select></label>';
  h += '<div class="frow">' + (under && under.type === 'picker' && under.mode !== 'progress' ? '<button class="btn primary" data-act="choose" data-ex="' + esc(o.ex) + '">' + (under.mode === 'tpl' ? 'Добавить в схему' : 'Добавить в тренировку') + '</button>' : '') + '<button class="btn" data-act="fav" data-ex="' + esc(o.ex) + '">' + (isFav(o.ex) ? '★ В избранном' : '☆ В избранное') + '</button>' + (usage().has(o.ex) ? '<button class="btn" data-act="to-prog" data-ex="' + esc(o.ex) + '">Смотреть прогресс</button>' : '') + '</div>';
  if (e.custom) h += '<div><button class="btn small ghost danger" data-act="del-ex" data-ex="' + esc(o.ex) + '" data-confirm="Удалить упражнение?">Удалить упражнение</button></div>';
  if (stock) h += '<p class="credit">Фото из открытой базы free-exercise-db (общественное достояние).</p>';
  return h + '</div></div>';
}
function ovForm(o) {
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>Своё упражнение</h2></div><div class="sbody">'
    + '<label class="fld">Название<input type="text" id="nxName" value="' + esc(o.name || '') + '" placeholder="Жим в хаммере" autocomplete="off"></label>'
    + '<label class="fld">Группа мышц<select id="nxGroup">' + GROUPS.map((g, i) => '<option value="' + i + '"' + (i === o.g ? ' selected' : '') + '>' + g + '</option>').join('') + '</select></label>'
    + '<label class="fld">Как записывать подходы<select id="nxFmt">' + Object.keys(FMT).map(k => '<option value="' + k + '"' + (k === o.fmt ? ' selected' : '') + '>' + FMT[k].name + '</option>').join('') + '</select></label>'
    + '<label class="fld">Фото (необязательно)<input type="file" id="nxPhoto" accept="image/*"></label>'
    + (o.preview ? '<div class="photos"><span class="th" style="background-image:url(\'' + o.preview + '\');background-size:cover;background-position:center"></span></div>' : '')
    + '<p class="down sm" id="nxErr" hidden></p><button class="btn primary big" data-act="nx-save">' + (o.busy ? 'Сохраняю…' : 'Сохранить упражнение') + '</button></div></div>';
}
function ovStart(o) {
  const ws = sortedWorkouts().reverse().filter(x => x.w.end && (x.w.items || []).length).slice(0, 5);
  const td = today(), P = !!o.plan;
  let h = '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>' + (P ? 'План тренировки' : 'Новая тренировка' + (o.date !== td ? ' · ' + dshort(o.date) : '')) + '</h2></div><div class="sbody">';
  if (o.date >= td) {
    h += '<div style="display:flex;flex-direction:column;gap:8px"><div class="seg" role="group" aria-label="Когда"><button data-act="st-mode" data-v="now" aria-pressed="' + !P + '">Начать сейчас</button><button data-act="st-mode" data-v="plan" aria-pressed="' + P + '">Запланировать</button></div>';
    if (P) h += '<label class="fld">На какой день<input type="date" id="stDate" value="' + o.date + '" min="' + td + '"></label><p class="mut sm">План сохранится в разделе «Запланировано». В день тренировки откройте его и нажмите «Начать».</p>';
    h += '</div>';
  }
  h += '<div><button class="btn primary big" data-act="start-empty">' + (P ? 'Пустой план' : 'Пустая тренировка') + '</button><p class="mut sm" style="margin-top:6px">' + (P ? 'Упражнения и цели добавите на следующем экране. Ниже можно взять за основу схему или прошлую тренировку.' : 'Упражнения добавите по ходу.') + '</p></div>';
  h += '<div><h2>Избранные схемы</h2>' + (Object.keys(S.tpls).length ? '<div class="tl">' + tplRows() + '</div>' : '<p class="mut sm">Сохраните удачную тренировку как схему, чтобы не собирать её каждый раз заново.</p>') + '<button class="btn small" data-act="tpl-new" style="margin-top:8px">+ Новая схема</button></div>';
  if (ws.length) h += '<div><h2>Повторить недавнюю</h2><div class="tl">' + ws.map(x => '<div class="trow"><button class="pmain" data-act="start-copy" data-id="' + x.id + '"><b>' + dlong(x.w.date) + '</b><small>' + esc(wSummary(x.w).names) + '</small></button><button class="btn small" data-act="tpl-from-w" data-id="' + x.id + '">☆ В схемы</button></div>').join('') + '</div></div>';
  return h + '</div></div>';
}
function ovTpl(o) {
  const t = S.tpls[o.id]; if (!t) return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>Схема удалена</h2></div></div>';
  let h = '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>Схема тренировки</h2></div><div class="sbody">';
  h += '<label class="fld">Название<input type="text" id="tplName" value="' + esc(t.name || '') + '" placeholder="Грудь и трицепс" autocomplete="off"></label><p class="mut sm">Впишите план на каждый подход: в тренировке он будет стоять в полях серым. Пустые цели можно не заполнять.</p><div class="tl">';
  h += (t.items || []).map((it, i) => {
    const e = exOf(it.ex);
    const fm = fmtOf(it.ex), cols = colsOf(fm), sep = sepOf(fm);
    if (!it.sets) { it.sets = tplSets(it); delete it.n; Store.saveSoon(o.id); }
    const rows = '<div class="sets"><div class="sr head"><span class="n">#</span>' + cols.map((c, ci) => (ci && sep ? '<span class="x"></span>' : '') + '<span class="hd">' + c[1] + '</span>').join('') + '</div>'
      + it.sets.map((s, si) => '<div class="sr" data-ti="' + i + '" data-ts="' + si + '"><span class="n">' + (si + 1) + '</span>' + cols.map((c, ci) => (ci && sep ? '<span class="x">' + sep + '</span>' : '') + '<input type="text" inputmode="decimal" autocomplete="off" id="t-' + o.id + '-' + i + '-' + si + '-' + c[0] + '" data-tf="' + c[0] + '" value="' + (s[c[0]] != null ? f(s[c[0]]).replace(/\s/g, '') : '') + '" aria-label="Цель: ' + c[1] + ', подход ' + (si + 1) + '">').join('') + '</div>').join('') + '</div>'
      + '<div class="frow"><button class="btn small" data-act="tpl-set" data-i="' + i + '" data-v="1">+ подход</button>' + (it.sets.length > 1 ? '<button class="btn small ghost" data-act="tpl-set" data-i="' + i + '" data-v="-1">− подход</button>' : '') + '</div>';
    return '<div class="tex"><header>' + thumb(e, 'a', true) + '<div class="ex-t"><b>' + esc(e.name) + '</b></div>'
      + '<div class="tmv"><button data-act="tpl-mv" data-i="' + i + '" data-v="-1" aria-label="Выше">↑</button><button data-act="tpl-mv" data-i="' + i + '" data-v="1" aria-label="Ниже">↓</button><button data-act="tpl-rm" data-i="' + i + '" aria-label="Убрать из схемы">×</button></div></header>' + rows + '</div>';
  }).join('') || '<p class="mut sm" style="padding:8px 0">В схеме пока нет упражнений.</p>';
  h += '</div><button class="btn add-ex" data-act="tpl-add">+ Добавить упражнение</button>';
  h += '<button class="btn primary big" data-act="start-tpl" data-id="' + o.id + '">' + (S.ov.some(x => x.type === 'start' && x.plan) ? 'Запланировать по этой схеме' : 'Начать по этой схеме') + '</button>';
  h += '<div><button class="btn small ghost danger" data-act="tpl-del" data-id="' + o.id + '" data-confirm="Да, удалить схему">Удалить схему</button></div>';
  return h + '</div></div>';
}
function ovData(o) {
  let h = '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>' + (o.mode === 'exp' ? 'Экспорт данных' : 'Импорт данных') + '</h2></div><div class="sbody">';
  if (o.mode === 'exp') {
    if (!o.json) return h + '<p class="mut">Готовлю файл' + (o.ph ? ', перевожу фото: ' + o.ph : '') + '…</p></div></div>';
    h += '<p class="mut sm">Здесь всё: тренировки, планы, схемы, свои упражнения и фото, тело и питание. Сохраните файл (например, в «Файлы»), а потом откройте его через «Импорт» в приложении журнала. Если файл не сохраняется, нажмите «Скопировать» и вставьте текст в поле импорта.</p>';
    h += '<div class="frow">' + (o.canShare ? '<button class="btn primary" data-act="data-share">Поделиться / сохранить файл</button>' : '') + '<button class="btn' + (o.canShare ? '' : ' primary') + '" data-act="data-dl">Скачать файл</button><button class="btn" data-act="data-copy">Скопировать</button></div>';
    h += '<textarea id="dataOut" rows="6" readonly aria-label="Данные журнала">' + esc(o.json) + '</textarea><p class="mut sm">' + o.sum + '</p>';
  } else {
    h += '<p class="mut sm">Выберите файл экспорта или вставьте его текст. Записи из файла добавятся к журналу; совпадающие записи заменятся версией из файла, остальное останется как есть.</p>';
    h += '<label class="btn primary upl">Выбрать файл<input type="file" id="dataFile" accept=".json,application/json,text/plain"></label>';
    h += '<label class="fld">Или вставьте текст<textarea id="dataIn" rows="6" placeholder="{&quot;app&quot;:&quot;ironlog&quot;, …}"></textarea></label><button class="btn" data-act="data-paste">Загрузить из текста</button>';
  }
  return h + '</div></div>';
}
const DATA_BUCKETS = ['workouts', 'body', 'custom', 'tpls', 'nut'], DATA_SINGLE = ['prefs', 'foods', 'dishes', 'nprof'];
async function photoToData(ph) {
  if (!ph || ph.d || !ph.a) return ph;
  const r = await fetch('/_blob/' + String(ph.a).replace(/[^0-9a-zA-Z]/g, '')); if (!r.ok) throw 0;
  const p = await fileToPhoto(await r.blob());
  return { d: await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(p.blob); }) };
}
async function buildExport(o) {
  const d = JSON.parse(JSON.stringify({ app: 'ironlog', v: 1, at: new Date().toISOString(), workouts: S.workouts, body: S.body, custom: S.custom, tpls: S.tpls, nut: S.nut, prefs: S.prefs, foods: S.foods, dishes: S.dishes, nprof: S.nprof }));
  const jobs = [];
  Object.values(d.custom).forEach(c => { if (c.photo && c.photo.a) jobs.push([c, 'photo']); });
  Object.keys((d.prefs && d.prefs.ph) || {}).forEach(k => { if (d.prefs.ph[k].a) jobs.push([d.prefs.ph, k]); });
  let lost = 0;
  for (let i = 0; i < jobs.length; i++) {
    o.ph = (i + 1) + ' из ' + jobs.length; renderOv();
    const [obj, key] = jobs[i];
    try { obj[key] = await photoToData(obj[key]); } catch (e) { delete obj[key]; lost++; }
  }
  o.json = JSON.stringify(d);
  o.sum = plural(Object.keys(d.workouts).length, 'тренировка', 'тренировки', 'тренировок') + ', ' + plural(Object.keys(d.tpls).length, 'схема', 'схемы', 'схем') + ', размер ' + Math.max(1, Math.round(o.json.length / 1024)) + ' КБ' + (lost ? '. Не удалось взять фото: ' + lost : '');
  try { o.canShare = !!(navigator.canShare && navigator.canShare({ files: [exportFile(o)] })); } catch (e) { o.canShare = false; }
  renderOv();
}
const exportFile = o => new File([o.json], 'zhurnal-' + today() + '.json', { type: 'application/json' });
function importData(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  if (!d || d.app !== 'ironlog' || typeof d !== 'object') { toast('Это не файл экспорта журнала'); return false; }
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  let n = 0;
  DATA_BUCKETS.forEach(k => { if (!obj(d[k])) return; Object.keys(d[k]).forEach(id => { if (bucket(id) !== S[k] || !obj(d[k][id])) return; S[k][id] = d[k][id]; if (S.mode === 'cloud') Store.save(id); n++; }); });
  if (obj(d.prefs)) { ['fmt', 'fav', 'ph'].forEach(k => { if (obj(d.prefs[k])) S.prefs[k] = Object.assign({}, S.prefs[k] || {}, d.prefs[k]); }); }
  ['foods', 'dishes'].forEach(k => { if (obj(d[k]) && obj(d[k].items)) S[k].items = Object.assign({}, S[k].items || {}, d[k].items); });
  if (obj(d.nprof) && Object.keys(d.nprof).length) S.nprof = Object.assign({}, d.nprof);
  DATA_SINGLE.forEach(k => Store.save(k));
  afterLoad(); S.ov = []; render();
  toast('Загружено записей: ' + n);
  return true;
}
function renderOv() {
  const el = $('#ov'), top = S.ov[S.ov.length - 1];
  document.documentElement.classList.toggle('ov-open', !!top);
  if (!top) { el.hidden = true; el.innerHTML = ''; rearm(); return; }
  el.hidden = false;
  el.innerHTML = ({ picker: ovPicker, detail: ovDetail, form: ovForm, start: ovStart, tpl: ovTpl, food: ovFood, amt: ovAmt, fnew: ovFnew, fquick: ovFquick, nprof: ovNprof, dname: ovDname, rec: ovRec, data: ovData }[top.type])(top);
  rearm();
}

// ---------- nutrition
const FCATS = ['Мясо и птица', 'Рыба', 'Молочное и яйца', 'Крупы и гарниры', 'Хлеб и выпечка', 'Овощи', 'Фрукты и ягоды', 'Орехи, масла, соусы', 'Сладкое и снеки', 'Напитки', 'Готовые блюда', 'Спортпит'];
const MEALS = [['b', 'Завтрак'], ['l', 'Обед'], ['d', 'Ужин'], ['s', 'Перекусы']];
const ACT = [[1.2, 'Сидячая работа, мало хожу'], [1.375, 'Умеренно подвижный день'], [1.55, 'Много хожу или физическая работа']];
const GOAL = [[-0.15, 'Снизить вес'], [0, 'Удержать вес'], [0.1, 'Набрать массу']];
const r1 = v => Math.round(v * 10) / 10;
const FD = new Map();
(window.FOODS || []).forEach((r, i) => FD.set('f' + (i + 1), { id: 'f' + (i + 1), name: r[0], cat: r[1], k: r[2], p: r[3], f: r[4], c: r[5], ug: r[6] || 0, un: r[7] || '', lc: r[0].toLowerCase() }));
function foodOf(id) {
  const b = FD.get(id); if (b) return b;
  const c = (S.foods.items || {})[id];
  return c ? { id, name: c.name || 'Без названия', cat: -1, k: c.k || 0, p: c.p || 0, f: c.f || 0, c: c.c || 0, ug: c.ug || 0, un: c.un || '', lc: String(c.name || '').toLowerCase(), custom: true, rec: !!c.rec } : null;
}
const nutId = date => 'nut_' + date.slice(0, 7);
function dayOf(date) { const m = S.nut[nutId(date)]; return (m && m.d && m.d[date.slice(8)]) || null; }
function dayEdit(date, fn) {
  const id = nutId(date); if (!S.nut[id]) S.nut[id] = { d: {} };
  const k = date.slice(8), day = S.nut[id].d[k] || { m: {} };
  if (!day.m) day.m = {};
  fn(day); delete day.demo; S.nut[id].d[k] = day; Store.save(id);
}
const sumItems = items => (items || []).reduce((t, it) => { t.k += it.k || 0; t.p += it.p || 0; t.f += it.f || 0; t.c += it.c || 0; return t; }, { k: 0, p: 0, f: 0, c: 0 });
function dayTotals(day) { const all = []; if (day && day.m) MEALS.forEach(([mk]) => all.push(...(day.m[mk] || []))); return sumItems(all); }
const mline = t => f(Math.round(t.k)) + ' ккал · Б ' + f(Math.round(t.p)) + ' · Ж ' + f(Math.round(t.f)) + ' · У ' + f(Math.round(t.c));
const per100 = fd => f(fd.k) + ' ккал · Б ' + f(fd.p) + ' · Ж ' + f(fd.f) + ' · У ' + f(fd.c) + ' на 100 г';
function latestWeight() { const l = bodyEntries().filter(e => e.w != null); return l.length ? l[l.length - 1].w : null; }
function calcNorm(pr, w) {
  const bmr = 10 * w + 6.25 * pr.h - 5 * pr.age + (pr.sex === 'f' ? -161 : 5), g = pr.goal == null ? 1 : pr.goal;
  const k = Math.round(bmr * ACT[pr.act || 0][0] * (1 + GOAL[g][0]) / 10) * 10;
  const p = Math.round(w * (g === 0 ? 2 : g === 2 ? 1.8 : 1.6)), fat = Math.round(w * 0.9);
  return { k, p, f: fat, c: Math.max(0, Math.round((k - p * 4 - fat * 9) / 4)) };
}
function baseNorm(pr, w) {
  if (pr.manual) return pr.man && pr.man.k ? { k: pr.man.k, p: pr.man.p || 0, f: pr.man.f || 0, c: pr.man.c || 0 } : null;
  return w && pr.h && pr.age ? calcNorm(pr, w) : null;
}
function isTrainDay(date) {
  const day = dayOf(date); if (day && day.t != null) return !!day.t;
  return Object.values(S.workouts).some(w => w.date === date && (w.plan ? date >= today() : (!w.end || (w.items || []).some(it => (it.sets || []).some(s => s.ok)))));
}
function normFor(date) {
  const pr = S.nprof; if (!pr || !pr.set) return null;
  const base = baseNorm(pr, latestWeight()); if (!base) return null;
  if (!isTrainDay(date)) return Object.assign({ train: false }, base);
  const add = pr.tadd == null ? 300 : pr.tadd;
  return { train: true, k: base.k + add, p: base.p, f: base.f, c: base.c + Math.round(add / 4) };
}
function foodUsage() {
  const u = new Map();
  Object.keys(S.nut).sort().forEach(mid => { const d = S.nut[mid].d || {}; Object.keys(d).sort().forEach(dk => MEALS.forEach(([mk]) => ((d[dk].m || {})[mk] || []).forEach(it => { if (it.id && it.g) { u.delete(it.id); u.set(it.id, it.g); } }))); });
  return u;
}
function fBar(val, max, cls) {
  const pct = max ? Math.min(100, Math.round(val / max * 100)) : 0;
  return '<div class="pbar' + (cls ? ' ' + cls : '') + (cls !== 'water' && max && val > max * 1.05 ? ' over' : '') + '"><i style="width:' + pct + '%"></i></div>';
}
function vFood() {
  if (!S.food.date) S.food.date = today();
  const date = S.food.date, td = today(), day = dayOf(date) || { m: {} }, t = dayTotals(day), n = normFor(date);
  let h = '<div class="ed-head"><h1>Питание</h1><div class="l"><button class="icon" data-act="f-nav" data-v="-1" aria-label="Предыдущий день">‹</button><input type="date" id="fdDate" value="' + date + '" max="' + td + '" aria-label="День"><button class="icon" data-act="f-nav" data-v="1" aria-label="Следующий день">›</button></div></div>';
  if (!Object.keys(S.nut).length && !(S.nprof && S.nprof.set)) h += '<div class="empty"><p>Записывайте, что съели за день, и приложение посчитает калории и БЖУ. Чтобы увидеть раздел заполненным, загрузите примеры, их легко удалить.</p><button class="btn small" data-act="demo-food">Показать на примерах</button></div>';
  h += '<section class="card fsum">';
  if (n) {
    const left = n.k - Math.round(t.k);
    h += '<div class="kc"><b>' + f(Math.round(t.k)) + '</b><span>из ' + f(n.k) + ' ккал</span><em class="' + (left < 0 ? 'down' : '') + '">' + (left >= 0 ? 'осталось ' + f(left) : 'сверх нормы ' + f(-left)) + '</em></div>' + fBar(t.k, n.k);
    h += '<div class="mac">' + [['Белки', t.p, n.p], ['Жиры', t.f, n.f], ['Углеводы', t.c, n.c]].map(x => '<div><small>' + x[0] + '</small><b>' + f(Math.round(x[1])) + ' <span>/ ' + f(x[2]) + ' г</span></b>' + fBar(x[1], x[2], 'thin') + '</div>').join('') + '</div>';
  } else {
    h += '<div class="kc"><b>' + f(Math.round(t.k)) + '</b><span>ккал за день</span></div><div class="mac">' + [['Белки', t.p], ['Жиры', t.f], ['Углеводы', t.c]].map(x => '<div><small>' + x[0] + '</small><b>' + f(Math.round(x[1])) + ' <span>г</span></b></div>').join('') + '</div>';
    h += '<p class="mut sm">Рассчитайте дневную норму, чтобы видеть, сколько ещё можно съесть.</p>';
  }
  h += '<div class="frow">' + (n ? '<button class="chip" data-act="f-train" aria-pressed="' + n.train + '">День тренировки' + (n.train ? ': норма выше' : '') + '</button>' : '') + '<button class="btn small' + (n ? ' ghost' : ' primary') + '" data-act="f-prof">' + (n ? 'Норма и профиль' : 'Рассчитать норму') + '</button></div></section>';
  const yday = dayOf(ymd(new Date(pdate(date).getTime() - DAY)));
  MEALS.forEach(([mk, mn]) => {
    const items = day.m[mk] || [], yi = (yday && yday.m && yday.m[mk]) || [];
    h += '<section class="card meal"><header><h3>' + mn + '</h3><span class="mut sm">' + (items.length ? mline(sumItems(items)) : '') + '</span></header>';
    h += items.map((it, i) => '<button class="fitem" data-act="f-item" data-m="' + mk + '" data-i="' + i + '"><span>' + esc(it.n) + (it.g ? '<small>' + f(it.g) + ' г</small>' : '') + '</span><b>' + f(Math.round(it.k || 0)) + '</b></button>').join('');
    h += '<footer><button class="btn small" data-act="f-add" data-m="' + mk + '">+ Добавить</button>' + (items.length > 1 ? '<button class="btn small ghost" data-act="f-save-dish" data-m="' + mk + '">Сохранить как блюдо</button>' : '') + (!items.length && yi.length ? '<button class="btn small ghost" data-act="f-copy" data-m="' + mk + '">Как вчера</button>' : '') + '</footer></section>';
  });
  const wt = (S.nprof && S.nprof.water) || 2000, wv = day.w || 0;
  h += '<section class="card meal"><header><h3>Вода</h3><span class="mut sm">' + f(wv) + ' из ' + f(wt) + ' мл</span></header>' + fBar(wv, wt, 'water') + '<footer><button class="btn small" data-act="f-water" data-v="250">+ 250 мл</button><button class="btn small" data-act="f-water" data-v="500">+ 500 мл</button>' + (wv > 0 ? '<button class="btn small ghost" data-act="f-water" data-v="-250">− 250 мл</button>' : '') + '</footer></section>';
  const days = { '2w': 14, '1m': 31, '3m': 92 }[S.food.range], x1 = pdate(td).getTime(), x0 = x1 - (days - 1) * DAY, eaten = [], norm = [];
  for (let i = 0; i < days; i++) {
    const d = ymd(new Date(x0 + i * DAY)), tt = dayTotals(dayOf(d));
    if (tt.k > 0) { const x = pdate(d).getTime(), nn = normFor(d); eaten.push({ x, y: Math.round(tt.k), tip: f(Math.round(tt.k)) + ' ккал' }); if (nn) norm.push({ x, y: nn.k, tip: f(nn.k) + ' ккал' }); }
  }
  const wp = bodyEntries().filter(e => e.w != null).map(e => ({ x: pdate(e.date).getTime(), y: e.w, tip: f(e.w) + ' кг' })).filter(p => p.x >= x0 - DAY / 2 && p.x <= x1 + DAY / 2);
  const mon = monday(pdate(date)), wk = [], pw = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon); d.setDate(d.getDate() + i); const ds = ymd(d), tt = dayTotals(dayOf(ds));
    wk.push({ ds, d, t: tt, n: tt.k > 0 ? normFor(ds) : null });
    const p = new Date(mon); p.setDate(p.getDate() + i - 7); const pt = dayTotals(dayOf(ymd(p))); if (pt.k > 0) pw.push(pt.k);
  }
  const lg = wk.filter(x => x.t.k > 0), sun = wk[6].d;
  h += '<h2>Итоги недели: ' + mon.getDate() + (mon.getMonth() !== sun.getMonth() ? ' ' + MON[mon.getMonth()] : '') + '–' + sun.getDate() + ' ' + MON[sun.getMonth()] + '</h2>';
  if (!lg.length) h += '<p class="card mut sm">За эту неделю записей пока нет.</p>';
  else {
    const av = k => lg.reduce((s, x) => s + x.t[k], 0) / lg.length, ak = Math.round(av('k')), ap = Math.round(av('p'));
    const wn = lg.filter(x => x.n), nk = wn.length ? Math.round(wn.reduce((s, x) => s + x.n.k, 0) / wn.length) : null, npr = wn.length ? wn[0].n.p : null;
    const inN = wn.filter(x => x.t.k >= x.n.k * 0.9 && x.t.k <= x.n.k * 1.1).length;
    const pk = pw.length ? Math.round(pw.reduce((s, x) => s + x, 0) / pw.length) : null;
    h += '<div class="tiles"><div class="tile"><small>Калории в среднем</small><b>' + f(ak) + '</b><em>' + (nk ? 'норма ' + f(nk) : 'за ' + plural(lg.length, 'день', 'дня', 'дней')) + '</em>' + (pk ? '<em>' + sgn(ak - pk) + ' к прошлой неделе</em>' : '') + '</div>';
    h += '<div class="tile"><small>Белок в среднем</small><b>' + f(ap) + ' <span>г</span></b><em>' + (npr ? 'норма ' + f(npr) + ' г' : '') + '</em></div>';
    h += '<div class="tile"><small>Дней в норме</small><b>' + (wn.length ? inN + ' из ' + wn.length : '–') + '</b><em>' + (wn.length ? 'из дней с записями' : 'норма не задана') + '</em></div></div>';
    const mx = Math.max(1, ...wk.map(x => Math.max(x.t.k, x.n ? x.n.k : 0)));
    h += '<div class="bars">' + wk.map((x, i) => {
      const st = !x.n ? '' : x.t.k > x.n.k * 1.1 ? 'over' : x.t.k < x.n.k * 0.9 ? 'under' : '';
      return '<div class="bar" title="' + dshort(x.ds) + ': ' + f(Math.round(x.t.k)) + ' ккал' + (x.n ? ' при норме ' + f(x.n.k) : '') + '"><b>' + (x.t.k > 0 ? f(Math.round(x.t.k)) : '') + '</b><i class="' + st + '" style="height:' + Math.round(x.t.k / mx * 70) + '%"></i><small' + (x.ds === date ? ' style="color:var(--ink);font-weight:600"' : '') + '>' + ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'][i] + '</small></div>';
    }).join('') + '</div>';
    if (wn.length) h += '<p class="mut sm">День в норме, если калорий от 90 до 110% нормы. Синий столбик: в норме, серый: меньше, красный: больше.</p>';
  }
  h += '<h2>Калории и вес</h2><div class="chips" role="group" aria-label="Период">' + [['2w', '2 недели'], ['1m', 'Месяц'], ['3m', '3 месяца']].map(r => '<button class="chip" data-act="f-range" data-v="' + r[0] + '" aria-pressed="' + (S.food.range === r[0]) + '">' + r[1] + '</button>').join('') + '</div>';
  h += '<div class="chartbox"><div class="legend"><span><i style="background:var(--s1)"></i>Съедено, ккал</span><span><i style="background:var(--ink3)"></i>Норма</span></div><div class="chart" id="ch0"></div></div>';
  h += '<div class="chartbox"><div class="legend"><span><i style="background:var(--s2)"></i>Вес тела, кг</span></div><div class="chart" id="ch1"></div></div>';
  S.charts = [{ id: 'ch0', cfg: { h: 180, xr: [x0, x1], label: 'Калории по дням и норма', series: [{ name: 'Съедено', color: 'var(--s1)', pts: eaten }, { name: 'Норма', color: 'var(--ink3)', pts: norm }] } },
    { id: 'ch1', cfg: { h: 150, xr: [x0, x1], label: 'Вес тела', series: [{ name: 'Вес тела', color: 'var(--s2)', pts: wp }] } }];
  return h;
}
function foodList(o) {
  const q = o.q.trim().toLowerCase().split(/\s+/).filter(Boolean), custom = Object.keys(S.foods.items || {}).map(foodOf).filter(Boolean);
  const msg = t => '<p class="mut" style="padding:16px 0">' + t + '</p>';
  if (!q.length && o.g === 'dish') {
    const ds = Object.entries(S.dishes.items || {});
    if (!ds.length) return msg('Блюд пока нет. Запишите приём пищи из нескольких продуктов и нажмите «Сохранить как блюдо»: в следующий раз он добавится одним нажатием.');
    return ds.map(([id, d]) => '<div class="trow"><button class="pmain" data-act="f-dish" data-id="' + id + '"><b>' + esc(d.name) + '</b><small>' + mline(sumItems(d.items)) + ' · ' + plural((d.items || []).length, 'продукт', 'продукта', 'продуктов') + '</small></button><button class="btn small ghost danger" data-act="f-dish-del" data-id="' + id + '" data-confirm="Удалить?">Удалить</button></div>').join('');
  }
  let list;
  if (q.length) list = custom.concat([...FD.values()]).filter(e => q.every(t => e.lc.includes(t)));
  else if (o.g === 'recent') list = [...foodUsage().keys()].reverse().map(foodOf).filter(Boolean);
  else if (o.g === 'mine') list = custom;
  else list = [...FD.values()].filter(e => e.cat === +o.g);
  if (!list.length) return msg(q.length ? 'Ничего не нашлось. Добавьте свой продукт или запишите приём пищи числами.' : o.g === 'recent' ? 'Здесь будут продукты, которые вы уже записывали. Пока выберите категорию выше или воспользуйтесь поиском.' : o.g === 'mine' ? 'Своих продуктов и рецептов пока нет. «+ Продукт»: цифры с упаковки. «+ Рецепт»: блюдо из нескольких ингредиентов.' : 'Пусто.');
  const n = o.n || 60;
  return list.slice(0, n).map(e => '<div class="trow"><button class="pmain" data-act="f-pick" data-id="' + esc(e.id) + '"><b>' + esc(e.name) + '</b><small>' + per100(e) + (e.rec ? ' · рецепт' : '') + '</small></button>' + (e.custom && o.mode !== 'rec' ? '<button class="btn small ghost" data-act="f-new" data-id="' + esc(e.id) + '">Изменить</button>' : '') + '</div>').join('')
    + (list.length > n ? '<button class="btn" data-act="f-more" style="margin-top:12px">Показать ещё (' + (list.length - n) + ')</button>' : '');
}
function ovFood(o) {
  const rec = o.mode === 'rec';
  const chips = [['recent', 'Недавние']].concat(rec ? [] : [['dish', 'Блюда']], [['mine', 'Свои']], FCATS.map((c, i) => [String(i), c]));
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><input type="search" id="fq" placeholder="Поиск продукта" value="' + esc(o.q) + '" autocomplete="off" aria-label="Поиск продукта"><button class="btn small primary" data-act="ov-close">Готово</button></div>'
    + '<div class="chips" role="group" aria-label="Категория">' + chips.map(c => '<button class="chip" data-act="f-fgroup" data-v="' + c[0] + '" aria-pressed="' + (o.g === c[0]) + '">' + c[1] + '</button>').join('') + '</div>'
    + (rec ? '<p class="mut sm" style="padding:0 12px 8px">Выберите ингредиент для рецепта. Граммы поправите в самом рецепте.</p>'
      : '<div class="frow" style="padding:0 12px 8px"><span class="mut sm" style="flex:1 1 100%">' + (MEALS.find(m => m[0] === o.meal) || [])[1] + ', ' + dshort(o.date) + '</span><button class="btn small" data-act="f-new">+ Продукт</button><button class="btn small" data-act="rc-new">+ Рецепт</button><button class="btn small" data-act="f-quick">Записать числами</button></div>')
    + '<div class="plist tl" id="flist">' + foodList(o) + '</div></div>';
}
function amtBase(o) {
  if (o.idx != null) { const it = dayOf(o.date).m[o.meal][o.idx], fd = it.id && foodOf(it.id), r = 100 / it.g; return { name: it.n, k: it.k * r, p: it.p * r, f: it.f * r, c: it.c * r, ug: fd ? fd.ug : 0, un: fd ? fd.un : '', g0: it.g, id: it.id }; }
  const fd = foodOf(o.id);
  return { name: fd.name, k: fd.k, p: fd.p, f: fd.f, c: fd.c, ug: fd.ug, un: fd.un, g0: foodUsage().get(o.id) || fd.ug || 100, id: fd.id };
}
const amtLine = (b, g) => g > 0 ? f(Math.round(b.k * g / 100)) + ' ккал · Б ' + f(r1(b.p * g / 100)) + ' · Ж ' + f(r1(b.f * g / 100)) + ' · У ' + f(r1(b.c * g / 100)) : 'Введите количество';
function ovAmt(o) {
  const b = amtBase(o); if (o.g == null) o.g = b.g0;
  const chips = (b.ug ? [[b.ug, '1 ' + b.un + ' · ' + f(b.ug) + ' г'], [b.ug * 2, '×2 · ' + f(b.ug * 2) + ' г']] : []).concat([50, 100, 150, 200, 250, 300].map(v => [v, v + ' г']));
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>' + esc(b.name) + '</h2></div><div class="sbody">'
    + '<p class="mut sm">' + per100({ k: Math.round(b.k), p: r1(b.p), f: r1(b.f), c: r1(b.c) }) + '</p>'
    + '<label class="fld">Количество, г (для напитков мл)<input type="text" inputmode="decimal" id="fg" value="' + f(o.g).replace(/\s/g, '') + '" autocomplete="off"></label>'
    + '<div class="chips" style="flex-wrap:wrap">' + chips.map(c => '<button class="chip" data-act="f-amt" data-v="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>'
    + '<p class="famt" id="famt">' + amtLine(b, o.g) + '</p>'
    + '<button class="btn primary big" data-act="f-amt-save">' + (o.idx != null ? 'Сохранить' : 'Добавить') + '</button>'
    + (o.idx != null ? '<div><button class="btn small ghost danger" data-act="f-amt-del" data-confirm="Удалить запись?">Удалить запись</button></div>' : '') + '</div></div>';
}
const numField = (id, label, v, ph) => '<label>' + label + '<input type="text" inputmode="decimal" id="' + id + '" value="' + (v != null && v !== '' ? f(v).replace(/\s/g, '') : '') + '" placeholder="' + (ph || '') + '" autocomplete="off"></label>';
function ovFnew(o) {
  const c = o.id ? (S.foods.items || {})[o.id] || {} : {};
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>' + (o.id ? 'Изменить продукт' : 'Свой продукт') + '</h2></div><div class="sbody">'
    + '<label class="fld">Название<input type="text" id="fnN" value="' + esc(o.id ? c.name : o.name || '') + '" placeholder="Йогурт с упаковки" autocomplete="off"></label>'
    + '<p class="mut sm">Цифры на 100 г, как на этикетке.</p><div class="mgrid">' + numField('fnK', 'Калории, ккал', c.k) + numField('fnP', 'Белки, г', c.p) + numField('fnF', 'Жиры, г', c.f) + numField('fnC', 'Углеводы, г', c.c) + '</div>'
    + '<p class="mut sm">Порция необязательна: например, «шт» весом 125 г.</p><div class="mgrid">' + numField('fnUg', 'Вес порции, г', c.ug || null) + '<label>Название порции<input type="text" id="fnUn" value="' + esc(c.un || '') + '" placeholder="шт" autocomplete="off"></label></div>'
    + '<p class="down sm" id="fnErr" hidden></p><button class="btn primary big" data-act="f-new-save">Сохранить продукт</button>'
    + (o.id ? '<div><button class="btn small ghost danger" data-act="f-new-del" data-confirm="Удалить продукт?">Удалить продукт</button></div>' : '') + '</div></div>';
}
function recDraft(id) {
  const c = id && (S.foods.items || {})[id];
  return c && c.rec ? { name: c.name, items: JSON.parse(JSON.stringify(c.rec.items || [])), out: c.rec.out || null, ug: c.ug || null, un: c.un || '' } : { name: '', items: [], out: null, ug: null, un: '' };
}
function recCalc(d) {
  const t = { k: 0, p: 0, f: 0, c: 0 }; let raw = 0;
  d.items.forEach(it => { const g = it.g || 0; raw += g; t.k += it.k100 * g / 100; t.p += it.p100 * g / 100; t.f += it.f100 * g / 100; t.c += it.c100 * g / 100; });
  const out = d.out || raw, r = out ? 100 / out : 0;
  return { t, raw, out, k: Math.round(t.k * r), p: r1(t.p * r), f: r1(t.f * r), c: r1(t.c * r) };
}
function recSum(d) {
  if (!d.items.length) return 'Добавьте ингредиенты, и здесь появится расчёт.';
  const c = recCalc(d);
  return '<b>Вся кастрюля:</b> ' + mline(c.t) + '<br><b>На 100 г готового:</b> ' + f(c.k) + ' ккал · Б ' + f(c.p) + ' · Ж ' + f(c.f) + ' · У ' + f(c.c);
}
function ovRec(o) {
  const d = o.d, raw = recCalc(d).raw;
  let h = '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>' + (o.id ? 'Изменить рецепт' : 'Новый рецепт') + '</h2></div><div class="sbody">';
  h += '<label class="fld">Название<input type="text" id="rcN" value="' + esc(d.name || '') + '" placeholder="Плов домашний" autocomplete="off"></label>';
  h += '<div><h2>Ингредиенты</h2><p class="mut sm">Впишите всё, что положили, в сыром виде.</p><div class="tl">' + d.items.map((it, i) => '<div class="trow"><div class="pmain"><b>' + esc(it.n) + '</b><small>' + f(Math.round(it.k100 * (it.g || 0) / 100)) + ' ккал</small></div><input type="text" inputmode="decimal" class="rg" id="rg-' + i + '" data-rg="' + i + '" value="' + (it.g ? f(it.g).replace(/\s/g, '') : '') + '" autocomplete="off" aria-label="Граммы: ' + esc(it.n) + '"><span class="mut sm">г</span><button class="icon" data-act="rc-rm" data-i="' + i + '" aria-label="Убрать ингредиент">×</button></div>').join('') + '</div>';
  h += '<button class="btn add-ex" data-act="rc-add" style="margin-top:8px">+ Добавить ингредиент</button></div>';
  h += '<div class="mgrid">' + numField('rcOut', 'Вес готового блюда, г', d.out, raw ? f(raw) : '') + numField('rcUg', 'Вес порции, г', d.ug) + '<label>Название порции<input type="text" id="rcUn" value="' + esc(d.un || '') + '" placeholder="тарелка" autocomplete="off"></label></div>';
  h += '<p class="mut sm">Готовое блюдо лучше взвесить: крупа при варке набирает воду, а мясо теряет вес. Если поле пустое, считаем по сумме ингредиентов. Порция необязательна.</p>';
  h += '<p class="card" id="rcSum" style="background:var(--surface)">' + recSum(d) + '</p>';
  h += '<p class="down sm" id="rcErr" hidden></p><button class="btn primary big" data-act="rc-save">Сохранить рецепт</button>';
  return h + (o.id ? '<div><button class="btn small ghost danger" data-act="rc-del" data-confirm="Удалить рецепт?">Удалить рецепт</button></div>' : '') + '</div></div>';
}
function ovFquick(o) {
  const it = o.idx != null ? dayOf(o.date).m[o.meal][o.idx] : {};
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>Записать числами</h2></div><div class="sbody">'
    + '<p class="mut sm">Для еды, которой нет в списке: обед в кафе, блюдо с известной калорийностью.</p>'
    + '<label class="fld">Что это<input type="text" id="fqN" value="' + esc(it.n || '') + '" placeholder="Бизнес-ланч" autocomplete="off"></label>'
    + '<div class="mgrid">' + numField('fqK', 'Калории, ккал', it.k) + numField('fqP', 'Белки, г', it.p) + numField('fqF', 'Жиры, г', it.f) + numField('fqC', 'Углеводы, г', it.c) + '</div>'
    + '<p class="down sm" id="fqErr" hidden></p><button class="btn primary big" data-act="f-quick-save">' + (o.idx != null ? 'Сохранить' : 'Добавить') + '</button>'
    + (o.idx != null ? '<div><button class="btn small ghost danger" data-act="f-amt-del" data-confirm="Удалить запись?">Удалить запись</button></div>' : '') + '</div></div>';
}
function npPreview(v) {
  const base = baseNorm(v, v.w);
  if (!base) return v.manual ? 'Введите калории нормы.' : 'Заполните вес, рост и возраст, и здесь появится расчёт.';
  const add = v.tadd == null ? 300 : v.tadd;
  return '<b>День отдыха:</b> ' + mline(base) + '<br><b>День тренировки:</b> ' + mline({ k: base.k + add, p: base.p, f: base.f, c: base.c + Math.round(add / 4) });
}
function ovNprof(o) {
  const v = o.v, sel = (id, opts, cur) => '<select id="' + id + '">' + opts.map((x, i) => '<option value="' + (x[2] != null ? x[2] : i) + '"' + (String(x[2] != null ? x[2] : i) === String(cur) ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>';
  let h = '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>Норма и профиль</h2></div><div class="sbody">';
  h += '<div class="mgrid"><label>Пол' + sel('npSex', [[0, 'Мужской', 'm'], [0, 'Женский', 'f']], v.sex || 'm') + '</label>' + numField('npAge', 'Возраст, лет', v.age) + numField('npH', 'Рост, см', v.h) + numField('npW', 'Вес, кг', v.w) + '</div>';
  h += '<label class="fld">Обычный день без тренировки' + sel('npAct', ACT, v.act || 0) + '</label>';
  h += '<label class="fld">Цель' + sel('npGoal', GOAL, v.goal == null ? 1 : v.goal) + '</label>';
  h += '<div class="mgrid">' + numField('npAdd', 'Добавка в день тренировки, ккал', v.tadd == null ? 300 : v.tadd) + numField('npWater', 'Норма воды, мл', v.water || (v.w ? Math.round(v.w * 30 / 100) * 100 : 2000)) + '</div>';
  h += '<label class="chk2"><input type="checkbox" id="npManual"' + (v.manual ? ' checked' : '') + '> Задать норму вручную</label>';
  if (v.manual) { const m = v.man || {}; h += '<div class="mgrid">' + numField('npK', 'Калории, ккал', m.k) + numField('npP', 'Белки, г', m.p) + numField('npF', 'Жиры, г', m.f) + numField('npC', 'Углеводы, г', m.c) + '</div>'; }
  h += '<p class="card" id="npPrev" style="background:var(--surface)">' + npPreview(v) + '</p>';
  h += '<p class="mut sm">Расчёт ориентировочный, по формуле Миффлина — Сан-Жеора. Если у вас есть рекомендации врача или тренера, задайте норму вручную.</p>';
  return h + '<p class="down sm" id="npErr" hidden></p><button class="btn primary big" data-act="np-save">Сохранить</button></div></div>';
}
function readNp(o) {
  const g = id => { const el = document.getElementById(id); return el ? el.value : null; }, v = o.v;
  v.sex = g('npSex'); v.age = num(g('npAge')); v.h = num(g('npH')); v.w = num(g('npW')); v.act = +g('npAct'); v.goal = +g('npGoal');
  const add = num(g('npAdd')); v.tadd = add == null ? 300 : add; v.water = num(g('npWater')) || 2000; v.manual = $('#npManual').checked ? 1 : 0;
  if (document.getElementById('npK')) v.man = { k: num(g('npK')) || 0, p: num(g('npP')) || 0, f: num(g('npF')) || 0, c: num(g('npC')) || 0 };
}
function ovDname(o) {
  return '<div class="sheet"><div class="sh-h"><button class="icon" data-act="ov-close" aria-label="Назад">←</button><h2>Сохранить как блюдо</h2></div><div class="sbody">'
    + '<p class="mut sm">Все продукты этого приёма пищи сохранятся вместе. Потом блюдо добавляется одним нажатием во вкладке «Блюда».</p>'
    + '<label class="fld">Название блюда<input type="text" id="dnName" placeholder="Овсянка с бананом" autocomplete="off"></label><button class="btn primary big" data-act="dn-save">Сохранить блюдо</button></div></div>';
}
function makeDemoFood() {
  const R = rnd(7), byName = n => { for (const e of FD.values()) if (e.name === n) return e; return null; };
  const mk = list => list.map(([n, g]) => { const e = byName(n); return e ? { n: e.name, g, k: Math.round(e.k * g / 100), p: r1(e.p * g / 100), f: r1(e.f * g / 100), c: r1(e.c * g / 100), id: e.id } : null; }).filter(Boolean);
  const P = {
    b: [[['Овсянка на молоке', 300], ['Банан', 120], ['Яйцо куриное варёное', 110]], [['Омлет с молоком', 200], ['Хлеб цельнозерновой', 60], ['Капучино', 250]], [['Творог 5%', 200], ['Мёд', 10], ['Банан', 120]]],
    l: [[['Куриная грудка запечённая или варёная', 180], ['Гречка варёная', 220], ['Салат овощной с маслом', 150]], [['Борщ с мясом', 300], ['Хлеб ржаной', 60], ['Котлета куриная', 160], ['Рис белый варёный', 150]], [['Плов с курицей', 350], ['Огурец', 100]]],
    d: [[['Сёмга запечённая', 160], ['Рис белый варёный', 180], ['Брокколи варёная', 150]], [['Говядина тушёная', 170], ['Макароны варёные', 220], ['Помидор', 120]], [['Индейка филе запечённое', 180], ['Картофель запечённый', 250], ['Салат греческий', 150]]],
    s: [[['Яблоко', 180], ['Миндаль', 30]], [['Протеин сывороточный (порошок)', 30], ['Молоко 2,5%', 250]], [['Йогурт греческий 2%', 200]], [['Шоколад молочный', 40], ['Чай или кофе без сахара', 250]]]
  };
  for (let i = 34; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); const date = ymd(d), id = nutId(date), k = date.slice(8);
    if (!S.nut[id]) S.nut[id] = { d: {} };
    if (S.nut[id].d[k] || R() < 0.08) continue;
    const m = {}; MEALS.forEach(([mk2]) => { m[mk2] = mk(P[mk2][Math.floor(R() * P[mk2].length)]); });
    S.nut[id].d[k] = { m, w: 1000 + Math.round(R() * 7) * 250, demo: 1 };
  }
  Object.keys(S.nut).forEach(id => { if (Object.values(S.nut[id].d || {}).some(x => x.demo)) Store.save(id); });
  if (!S.nprof.set) { S.nprof = { set: 1, sex: 'm', age: 28, h: 180, act: 0, goal: 1, tadd: 300, water: 2500, demo: 1 }; Store.save('nprof'); }
  if (latestWeight() == null) bodyPatch(today(), e => { e.w = 78; e.demo = 1; });
}

// ---------- render
function render() {
  S.dirty = false; S.charts = [];
  $$('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === S.tab ? 'page' : 'false'));
  const v = $('#view');
  if (!S.ready) v.innerHTML = '<div class="loading"><p>' + (S.slow ? 'Не получается связаться с хранилищем. Проверьте интернет: данные появятся сами, страницу перезагружать не нужно.' : 'Загружаю ваши данные…') + '</p></div>';
  else v.innerHTML = ({ workout: vWorkout, progress: vProgress, calendar: vCalendar, body: vBody, food: vFood }[S.tab])();
  $('#banner').innerHTML = S.ready && hasDemo() ? '<div class="banner"><span>Сейчас в журнале показаны примеры, а не ваши данные.</span><button class="btn small" data-act="demo-del">Удалить примеры</button></div>' : '';
  renderOv(); renderSync(); lazyScan(); drawCharts(); tick(); rearm();
}
function drawCharts() { S.charts.forEach(c => { const el = document.getElementById(c.id); if (el) drawChart(el, c.cfg); }); }
function tick() { const el = $('#timer'), w = S.workouts[S.editId]; if (el && w && !w.end && !w.plan) { const s = Math.max(0, Math.floor((Date.now() - w.start) / 1000)); el.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); } }
setInterval(tick, 1000);
let toastT = 0;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600); }
function go(tab) { S.tab = tab; try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; } window.scrollTo(0, 0); render(); }

// ---------- actions
function newWorkout(date, items, tpl) {
  const id = 'w_' + Date.now().toString(36), now = Date.now(), isToday = !date || date === today();
  const st = S.ov.find(o => o.type === 'start'), plan = (date && date > today()) || !!(st && st.plan && !(date && date < today()));
  S.workouts[id] = plan ? { date: date || today(), start: now, end: 0, plan: 1, items: items || [] } : isToday ? { date: today(), start: now, end: 0, items: items || [] } : { date, start: pdate(date).getTime(), end: pdate(date).getTime(), manual: 1, items: items || [] };
  if (tpl) S.workouts[id].tpl = tpl;
  S.ov = []; S.editId = id; S.tab = 'workout'; Store.save(id); render(); window.scrollTo(0, 0);
}
function toPlan(w) {
  w.items = (w.items || []).map(it => {
    const o = { ex: it.ex, sets: (it.sets || []).map(s => { const g = Object.assign({}, s.g, vals(s)); return Object.keys(g).length ? { ok: 0, g } : { ok: 0 }; }) };
    if (it.note != null && String(it.note).trim()) o.note = String(it.note).trim();
    return o;
  });
  w.plan = 1; w.end = 0; delete w.manual;
}
function closeEditor(finish) {
  const id = S.editId, w = S.workouts[id]; if (!w) { S.editId = null; render(); return; }
  const anyOk = (w.items || []).some(it => (it.sets || []).some(s => s.ok));
  if (w.plan || (!w.end && !anyOk && (w.items || []).length)) {
    const was = !!w.plan; toPlan(w);
    if (w.note != null) { w.note = String(w.note).trim(); if (!w.note) delete w.note; }
    if (!w.items.length) { Store.remove(id); toast('Пустой план не сохранён'); }
    else { Store.save(id); toast(was ? 'План сохранён' : 'Подходы не записаны: сохранено как план'); }
    S.editId = null; render(); window.scrollTo(0, 0); return;
  }
  w.items = (w.items || []).map(it => { const o = { ex: it.ex, sets: it.sets.filter(s => s.ok) }; if (it.note && it.note.trim()) o.note = it.note.trim(); return o; }).filter(it => it.sets.length);
  if (w.note != null) { w.note = String(w.note).trim(); if (!w.note) delete w.note; }
  if (!w.items.length) { Store.remove(id); toast('Пустая тренировка не сохранена'); }
  else { if (!w.end) w.end = Date.now(); Store.save(id); if (finish) toast('Тренировка сохранена'); }
  S.editId = null; render(); window.scrollTo(0, 0);
}
function addExercise(exId) {
  const w = S.workouts[S.editId]; if (!w) return;
  const prev = lastItem(exId, w, S.editId), n = prev ? Math.min(prev.sets.length, 6) : 3;
  w.items.push({ ex: exId, sets: Array.from({ length: n }, () => ({ ok: 0 })) });
  Store.save(S.editId);
}
function rowCommit(row, fill) {
  const w = S.workouts[S.editId]; if (!w || !row) return;
  const i = +row.closest('.ex').dataset.i, si = +row.dataset.s, it = w.items[i], set = it && it.sets[si]; if (!set) return;
  const fm = fmtOf(it.ex);
  if (w.plan) {
    const g = {}; $$('input', row).forEach(inp => { const v = num(inp.value); if (v != null) g[inp.dataset.f] = v; });
    if (Object.keys(g).length) set.g = g; else delete set.g;
    set.ok = 0; Store.saveSoon(S.editId); return;
  }
  $$('input', row).forEach(inp => {
    const k = inp.dataset.f, v = num(inp.value);
    if (v != null) set[k] = v; else delete set[k];
  });
  set.ok = reqOk(set, fm) ? 1 : 0;
  row.classList.toggle('ok', !!set.ok);
  const ob = $('.okb', row); if (ob) ob.style.visibility = set.ok ? 'hidden' : 'visible';
  const pr = row.nextElementSibling;
  if (pr && pr.classList.contains('pr')) { const prev = lastItem(it.ex, w, S.editId); pr.outerHTML = prLine(set, prev && prev.sets[si], fm) || '<p class="pr"></p>'; }
  Store.saveSoon(S.editId);
}
async function fileToPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const draw = (mw, q) => { const sc = Math.min(1, mw / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return { c, q }; };
    const big = draw(1000, 0.82), small = draw(360, 0.7);
    const blob = await new Promise(res => big.c.toBlob(res, 'image/jpeg', big.q));
    return { blob, preview: small.c.toDataURL('image/jpeg', small.q) };
  } finally { URL.revokeObjectURL(url); }
}
async function storePhoto(p) {
  if (S.assets && p.blob) { try { const r = await S.assets.upload(p.blob, { type: 'image/jpeg' }); if (r && r.id) return { a: r.id }; } catch (e) { toast('Фото сохранено в уменьшенном виде'); } }
  return { d: p.preview };
}
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function makeDemo() {
  const R = rnd(42), has = id => EX.has(id), r25 = v => Math.round(v / 2.5) * 2.5;
  const plan = [
    [['Barbell_Bench_Press_-_Medium_Grip', 60, 1.6, 8], ['Wide-Grip_Lat_Pulldown', 50, 1.2, 10], ['Dumbbell_Shoulder_Press', 16, 0.5, 10], ['Triceps_Pushdown', 25, 0.8, 12], ['Plank', 45, 3, 0]],
    [['Barbell_Squat', 70, 2.2, 8], ['Leg_Press', 120, 4, 10], ['Barbell_Curl', 25, 0.6, 10], ['Pullups', 6, 0.35, 0]],
    [['Barbell_Deadlift', 90, 2.4, 5], ['Barbell_Bench_Press_-_Medium_Grip', 60, 1.6, 8], ['Seated_Cable_Rows', 45, 1.1, 10], ['Running_Treadmill', 2.5, 0.08, 0]]
  ];
  const start = monday(new Date()); start.setDate(start.getDate() - 12 * 7);
  let n = 0;
  for (let wk = 0; wk < 13; wk++) [0, 2, 4].forEach((off, pi) => {
    const d = new Date(start); d.setDate(d.getDate() + wk * 7 + off);
    if (d > new Date() || R() < 0.1) return;
    const items = plan[pi].filter(p => has(p[0])).map(p => {
      const fm = fmtOf(p[0]), base = p[1] + p[2] * wk * (0.85 + R() * 0.3);
      let sets;
      if (fm === 'w') { const kg = r25(base); sets = [0, 1, 2].map(k => ({ w: kg, r: Math.max(3, p[3] - k * Math.round(R()) - (R() < 0.25 ? 1 : 0)), ok: 1 })); }
      else if (fm === 'b') sets = [0, 1, 2].map(k => ({ r: Math.max(2, Math.round(base) - k), ok: 1 }));
      else if (fm === 't') sets = [0, 1].map(k => ({ s: Math.round((base - k * 10) / 5) * 5, ok: 1 }));
      else { const km = Math.round(base * 10) / 10; sets = [{ d: km, m: Math.round(km * (6.2 - wk * 0.05)), ok: 1 }]; }
      return { ex: p[0], sets };
    });
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 30).getTime();
    S.workouts['w_demo' + pad(n++)] = { date: ymd(d), start: t, end: t + (55 + Math.round(R() * 25)) * 6e4, items, demo: 1 };
  });
  const touched = new Set();
  for (let wk = 0; wk < 13; wk++) {
    const d = new Date(start); d.setDate(d.getDate() + wk * 7 + 5); if (d > new Date()) break;
    const id = 'body_' + d.getFullYear(); if (!S.body[id]) S.body[id] = { e: {} };
    if (S.body[id].e[ymd(d)]) continue;
    const e = { w: Math.round((80 - wk * 0.13 + (R() - 0.5) * 0.6) * 10) / 10, demo: 1 };
    if (wk % 4 === 0) e.m = { chest: 102 + wk * 0.15, waist: 86 - wk * 0.2, biceps: 37 + wk * 0.08, triceps: 37.5 + wk * 0.05, forearm: 29.5 + wk * 0.03, thigh: 58 + wk * 0.1 };
    if (e.m) Object.keys(e.m).forEach(k => { e.m[k] = Math.round(e.m[k] * 2) / 2; });
    S.body[id].e[ymd(d)] = e; touched.add(id);
  }
  Object.keys(S.workouts).filter(id => S.workouts[id].demo).forEach(id => Store.save(id));
  touched.forEach(id => Store.save(id));
  toast('Примеры загружены'); render();
}
function removeDemo() {
  Object.keys(S.nut).forEach(id => { const d = S.nut[id].d || {}; let ch = false; Object.keys(d).forEach(k => { if (d[k].demo) { delete d[k]; ch = true; } }); if (ch) { if (Object.keys(d).length) Store.save(id); else Store.remove(id); } });
  if (S.nprof.demo) { S.nprof = {}; Store.save('nprof'); }
  Object.keys(S.workouts).filter(id => S.workouts[id].demo).forEach(id => Store.remove(id));
  Object.keys(S.body).forEach(id => { const e = S.body[id].e || {}; let ch = false; Object.keys(e).forEach(d => { if (e[d].demo) { delete e[d]; ch = true; } }); if (ch) Store.save(id); });
  if (S.editId && !S.workouts[S.editId]) S.editId = null;
  S.prog.ex = null; toast('Примеры удалены'); render();
}

let armed = null;
// Two-tap confirm. The armed state is kept by what the button does, not by the DOM node, so a redraw between the taps
// (a sync from the cloud, a re-render) does not swallow the second tap.
const armKey = b => [b.dataset.act, b.dataset.id || '', b.dataset.i || '', b.dataset.ex || '', b.dataset.d || '', b.closest('#ov') ? 'ov' : 'v'].join('|');
const findArmed = () => armed ? $$('[data-confirm]').find(b => armKey(b) === armed.key) : null;
function armLook(b) { if (b.dataset.txt == null) b.dataset.txt = b.textContent; b.classList.add('armed'); b.textContent = b.dataset.confirm; }
function rearm() { const b = findArmed(); if (b && !b.classList.contains('armed')) armLook(b); }
function disarm() { if (!armed) return; clearTimeout(armed.t); const b = findArmed(); if (b) { b.classList.remove('armed'); b.textContent = b.dataset.txt; } armed = null; }
function confirmTap(btn) {
  const key = armKey(btn);
  if (armed && armed.key === key) { clearTimeout(armed.t); armed = null; return true; }
  disarm(); armLook(btn); toast('Нажмите ещё раз, чтобы подтвердить');
  armed = { key, t: setTimeout(disarm, 4000) };
  return false;
}

document.addEventListener('click', ev => {
  const tabBtn = ev.target.closest('#tabs button'); if (tabBtn) { go(tabBtn.dataset.tab); return; }
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, w = S.workouts[S.editId], top = S.ov[S.ov.length - 1];
  if (b.dataset.confirm) { if (!confirmTap(b)) return; } else disarm();
  switch (act) {
    case 'start': openStart(); break;
    case 'start-empty': newWorkout(startDate()); break;
    case 'start-tpl': { const t = S.tpls[b.dataset.id]; if (t) newWorkout(startDate(), (t.items || []).map(i => ({ ex: i.ex, sets: tplSets(i).map(g => { const v = vals(g); return Object.keys(v).length ? { ok: 0, g: v } : { ok: 0 }; }) })), b.dataset.id); break; }
    case 'start-copy': { const src = S.workouts[b.dataset.id]; if (src) newWorkout(startDate(), src.items.map(it => ({ ex: it.ex, sets: it.sets.map(() => ({ ok: 0 })) })), src.tpl && S.tpls[src.tpl] ? src.tpl : undefined); break; }
    case 'tpl-new': { const id = 't_' + Date.now().toString(36); S.tpls[id] = { name: 'Новая схема', at: Date.now(), items: [].slice() }; Store.save(id); S.ov.push({ type: 'tpl', id }); renderOv(); break; }
    case 'tpl-edit': S.ov.push({ type: 'tpl', id: b.dataset.id }); renderOv(); lazyScan(); break;
    case 'tpl-from-w': { const src = S.workouts[b.dataset.id]; if (!src) break; const id = tplFromWorkout(src, 'Схема от ' + dshort(src.date)); S.ov.push({ type: 'tpl', id }); renderOv(); lazyScan(); toast('Схема сохранена. Можно дать ей название'); break; }
    case 'save-scheme': { const id = tplFromWorkout(w, 'Схема от ' + dshort(w.date)); w.tpl = id; Store.save(S.editId); S.ov.push({ type: 'tpl', id }); render(); toast('Схема сохранена. Можно дать ей название'); break; }
    case 'upd-scheme': { const t = S.tpls[w.tpl]; if (t) { t.items = w.items.map(it => ({ ex: it.ex, sets: it.sets.map(s => vals(s.ok ? s : s.g)) })); Store.save(w.tpl); toast('Схема обновлена'); } break; }
    case 'tpl-set': { const it = S.tpls[top.id].items[+b.dataset.i]; if (!it.sets) { it.sets = tplSets(it); delete it.n; } if (+b.dataset.v > 0) { if (it.sets.length < 12) it.sets.push(Object.assign({}, it.sets[it.sets.length - 1] || {})); } else if (it.sets.length > 1) it.sets.pop(); Store.save(top.id); renderOv(); lazyScan(); break; }
    case 'okb': {
      const row = b.closest('.sr'), i = +row.closest('.ex').dataset.i, si = +row.dataset.s, it = w.items[i], set = it.sets[si];
      rowCommit(row);
      Object.keys(set.g || {}).forEach(k => { if (set[k] == null) set[k] = set.g[k]; });
      set.ok = reqOk(set, fmtOf(it.ex)) ? 1 : 0; Store.save(S.editId); render();
      if (!set.ok) { const inp = $$('.ex[data-i="' + i + '"] .sr[data-s="' + si + '"] input').find(x => !x.value); if (inp) inp.focus(); }
      break;
    }
    case 'tpl-mv': { const t = S.tpls[top.id], i = +b.dataset.i, j = i + (+b.dataset.v); if (j >= 0 && j < t.items.length) { const x = t.items[i]; t.items[i] = t.items[j]; t.items[j] = x; Store.save(top.id); renderOv(); lazyScan(); } break; }
    case 'tpl-rm': S.tpls[top.id].items.splice(+b.dataset.i, 1); Store.save(top.id); renderOv(); lazyScan(); break;
    case 'tpl-add': S.ov.push({ type: 'picker', mode: 'tpl', tpl: top.id, q: '', g: usage().size ? 'recent' : '0', n: 50 }); renderOv(); lazyScan(); break;
    case 'tpl-del': { const id = b.dataset.id || (top && top.id); if (!id || !S.tpls[id]) break; Store.remove(id); if (top && top.type === 'tpl' && top.id === id) S.ov.pop(); toast('Схема удалена'); render(); break; }
    case 'fav': {
      const id = b.dataset.ex; S.prefs.fav = S.prefs.fav || {};
      if (S.prefs.fav[id]) delete S.prefs.fav[id]; else S.prefs.fav[id] = 1;
      Store.save('prefs');
      if (top && top.type === 'detail') renderOv();
      else if (top && top.type === 'picker' && top.g === 'fav' && !top.q) { $('#plist').innerHTML = pickerList(top); lazyScan(); }
      else { b.setAttribute('aria-pressed', isFav(id)); b.textContent = isFav(id) ? '★' : '☆'; }
      break;
    }
    case 'note-ex': { w.items[+b.dataset.i].note = ''; render(); const n = $('[data-note="' + b.dataset.i + '"]'); if (n) n.focus(); break; }
    case 'dup': {
      const row = b.closest('.sr'), i = +row.closest('.ex').dataset.i, si = +row.dataset.s, it = w.items[i], fm = fmtOf(it.ex), set = it.sets[si];
      const prev = lastItem(it.ex, w, S.editId);
      if (w.plan) {
        const pg = it.sets.slice(0, si).reverse().map(s => s.g || {}).find(g => fm === 'w' ? g.w != null : Object.keys(g).length) || (prev && prev.sets[si]);
        if (!pg) { toast('Сначала заполните предыдущий подход'); break; }
        set.g = set.g || {};
        if (fm === 'w') set.g.w = pg.w; else ['w', 'r', 's', 'm', 'd'].forEach(k => { if (pg[k] != null) set.g[k] = pg[k]; });
        Store.save(S.editId); render();
        const pi = $$('.ex[data-i="' + i + '"] .sr[data-s="' + si + '"] input').find(x => !x.value); if (pi) pi.focus();
        break;
      }
      const src = it.sets.slice(0, si).reverse().find(s => fm === 'w' ? s.w != null : reqOk(s, fm)) || (prev && prev.sets[si]);
      if (!src) { toast('Сначала заполните предыдущий подход'); break; }
      if (fm === 'w') set.w = src.w; else ['w', 'r', 's', 'm', 'd'].forEach(k => { if (src[k] != null) set[k] = src[k]; });
      set.ok = reqOk(set, fm) ? 1 : 0; Store.save(S.editId); render();
      const inp = $$('.ex[data-i="' + i + '"] .sr[data-s="' + si + '"] input').find(x => !x.value); if (inp) inp.focus();
      break;
    }
    case 'start-past': { const d = $('#pastDate').value; if (!d) { toast('Выберите дату'); $('#pastDate').focus(); break; } openStart(d); break; }
    case 'start-day': openStart(b.dataset.d); break;
    case 'st-mode': { const td = today(); if (b.dataset.v === 'plan') { top.plan = true; if (top.date < td) top.date = td; } else { top.plan = false; top.date = td; } renderOv(); lazyScan(); break; }
    case 'plan-go': {
      const id = b.dataset.id || S.editId, p = S.workouts[id]; if (!p || !p.plan) break;
      const live = Object.keys(S.workouts).find(k => k !== id && !S.workouts[k].end && !S.workouts[k].plan);
      if (live) { toast('Сначала завершите тренировку, которая идёт сейчас'); break; }
      delete p.plan; p.date = today(); p.start = Date.now(); p.end = 0;
      S.editId = id; S.tab = 'workout'; Store.save(id); render(); window.scrollTo(0, 0); toast('Тренировка началась'); break;
    }
    case 'to-plan': { toPlan(w); Store.save(S.editId); render(); window.scrollTo(0, 0); toast('Это план. Выберите день и сохраните'); break; }
    case 'open': S.editId = b.dataset.id; S.tab = 'workout'; go('workout'); break;
    case 'finish': closeEditor(true); break;
    case 'del-w': { const wasPlan = w && w.plan; Store.remove(S.editId); S.editId = null; toast(wasPlan ? 'План удалён' : 'Тренировка удалена'); render(); break; }
    case 'pick': S.ov.push({ type: 'picker', mode: 'add', q: '', g: usage().size ? 'recent' : '0', n: 50 }); renderOv(); lazyScan(); break;
    case 'prog-pick': S.ov.push({ type: 'picker', mode: 'progress', q: '', g: 'hist', n: 50 }); renderOv(); lazyScan(); break;
    case 'ov-close': { const o = S.ov.pop(); if (!S.ov.length || (o && o.type === 'tpl')) render(); else { renderOv(); lazyScan(); } break; }
    case 'pgroup': top.g = b.dataset.v; top.q = ''; top.n = 50; renderOv(); lazyScan(); break;
    case 'pmore': top.n += 100; $('#plist').innerHTML = pickerList(top); lazyScan(); break;
    case 'detail': S.ov.push({ type: 'detail', ex: b.dataset.ex }); renderOv(); break;
    case 'data-exp': { const o = { type: 'data', mode: 'exp' }; S.ov.push(o); renderOv(); buildExport(o).catch(() => { toast('Не получилось подготовить файл'); }); break; }
    case 'data-imp': S.ov.push({ type: 'data', mode: 'imp' }); renderOv(); break;
    case 'data-share': { if (!top || !top.json) break; navigator.share({ files: [exportFile(top)], title: 'Железный журнал' }).catch(e => { if (!e || e.name !== 'AbortError') toast('Не получилось. Попробуйте «Скачать файл» или «Скопировать»'); }); break; }
    case 'data-dl': { if (!top || !top.json) break; const u = URL.createObjectURL(new Blob([top.json], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = exportFile(top).name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Если файл не появился, нажмите «Скопировать»'); break; }
    case 'data-copy': { const ta = $('#dataOut'); if (!ta) break; const done = () => toast('Скопировано. Вставьте в поле импорта в приложении'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, () => { ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Выделите текст в поле и скопируйте вручную'); } }); else { ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Выделите текст в поле и скопируйте вручную'); } } break; }
    case 'data-paste': { const ta = $('#dataIn'); if (ta && ta.value.trim()) importData(ta.value.trim()); else toast('Вставьте текст экспорта в поле'); break; }
    case 'ph-del': { const id = b.dataset.ex; if (S.custom[id]) { delete S.custom[id].photo; Store.save(id); toast('Фото убрано'); } else if (S.prefs.ph && S.prefs.ph[id]) { delete S.prefs.ph[id]; Store.save('prefs'); toast('Вернули стандартные фото'); } render(); break; }
    case 'choose': chooseEx(b.dataset.ex); break;
    case 'to-prog': S.ov = []; S.prog.ex = b.dataset.ex; go('progress'); break;
    case 'new-ex': S.ov.push({ type: 'form', name: top && top.q || '', g: top && /^\d+$/.test(top.g) ? +top.g : 0, fmt: 'w' }); renderOv(); break;
    case 'nx-save': saveCustom(top); break;
    case 'del-ex': Store.remove(b.dataset.ex); S.ov.pop(); toast('Упражнение удалено'); render(); break;
    case 'add-set': { const it = w.items[+b.dataset.i]; it.sets.push({ ok: 0 }); Store.save(S.editId); render(); const rows = $$('.ex[data-i="' + b.dataset.i + '"] .sr[data-s]'), inp = rows.length ? $('input', rows[rows.length - 1]) : null; if (inp) inp.focus(); break; }
    case 'rm-set': { const it = w.items[+b.dataset.i]; it.sets.pop(); Store.save(S.editId); render(); break; }
    case 'rm-ex': w.items.splice(+b.dataset.i, 1); Store.save(S.editId); render(); break;
    case 'ex-mv': { const i = +b.dataset.i, j = i + (+b.dataset.v); if (j >= 0 && j < w.items.length) { const x = w.items[i]; w.items[i] = w.items[j]; w.items[j] = x; Store.save(S.editId); render(); const c = $('.ex[data-i="' + j + '"]'), nb = c && $('[data-act="ex-mv"][data-v="' + b.dataset.v + '"]', c); if (c) c.scrollIntoView({ block: 'nearest' }); if (nb && !nb.disabled) nb.focus(); } break; }
    case 'f-nav': { const s = ymd(new Date(pdate(S.food.date).getTime() + (+b.dataset.v) * DAY)); if (s <= today()) { S.food.date = s; render(); } break; }
    case 'f-train': { const cur = isTrainDay(S.food.date); dayEdit(S.food.date, day => { day.t = cur ? 0 : 1; }); render(); break; }
    case 'f-prof': S.ov.push({ type: 'nprof', v: Object.assign({ sex: 'm', act: 0, goal: 1, tadd: 300 }, JSON.parse(JSON.stringify(S.nprof)), { w: latestWeight() }) }); renderOv(); break;
    case 'f-add': S.ov.push({ type: 'food', date: S.food.date, meal: b.dataset.m, q: '', g: foodUsage().size ? 'recent' : '0', n: 60 }); renderOv(); break;
    case 'f-fgroup': top.g = b.dataset.v; top.q = ''; top.n = 60; renderOv(); break;
    case 'f-more': top.n += 100; $('#flist').innerHTML = foodList(top); break;
    case 'f-pick': {
      if (top.mode === 'rec') {
        const fd = foodOf(b.dataset.id), ro = S.ov[S.ov.length - 2];
        if (fd && ro && ro.type === 'rec') ro.d.items.push({ n: fd.name, id: fd.id, g: fd.ug || 100, k100: fd.k, p100: fd.p, f100: fd.f, c100: fd.c });
        S.ov.pop(); renderOv(); const rg = $$('.rg').pop(); if (rg) { rg.focus(); rg.select(); } break;
      }
      S.ov.push({ type: 'amt', date: top.date, meal: top.meal, id: b.dataset.id }); renderOv(); const i = $('#fg'); if (i) { i.focus(); i.select(); } break;
    }
    case 'rc-new': S.ov.push({ type: 'rec', id: null, d: Object.assign(recDraft(null), { name: (top && top.q) || '' }) }); renderOv(); break;
    case 'rc-add': S.ov.push({ type: 'food', mode: 'rec', q: '', g: foodUsage().size ? 'recent' : '0', n: 60 }); renderOv(); break;
    case 'rc-rm': top.d.items.splice(+b.dataset.i, 1); renderOv(); break;
    case 'rc-save': {
      const d = top.d, er = $('#rcErr'), name = (d.name || '').trim(), items = d.items.filter(it => it.g > 0);
      if (!name || !items.length) { er.textContent = !name ? 'Введите название рецепта.' : 'Добавьте хотя бы один ингредиент с весом.'; er.hidden = false; break; }
      d.items = items; const c = recCalc(d), id = top.id || 'c' + Date.now().toString(36);
      const rec = { name, k: c.k, p: c.p, f: c.f, c: c.c, rec: { items: JSON.parse(JSON.stringify(items)) } };
      if (d.out) rec.rec.out = d.out;
      if (d.ug) { rec.ug = d.ug; rec.un = (d.un || '').trim() || 'порция'; }
      S.foods.items = S.foods.items || {}; S.foods.items[id] = rec; Store.save('foods');
      const wasNew = !top.id; S.ov.pop(); const under = S.ov[S.ov.length - 1];
      if (wasNew && under && under.type === 'food' && under.mode !== 'rec') S.ov.push({ type: 'amt', date: under.date, meal: under.meal, id });
      renderOv(); toast('Рецепт сохранён'); break;
    }
    case 'rc-del': delete S.foods.items[top.id]; Store.save('foods'); S.ov.pop(); renderOv(); toast('Рецепт удалён'); break;
    case 'f-item': { const it = dayOf(S.food.date).m[b.dataset.m][+b.dataset.i]; S.ov.push({ type: it.g ? 'amt' : 'fquick', date: S.food.date, meal: b.dataset.m, idx: +b.dataset.i }); renderOv(); break; }
    case 'f-amt': top.g = +b.dataset.v; $('#fg').value = f(top.g).replace(/\s/g, ''); $('#famt').textContent = amtLine(amtBase(top), top.g); break;
    case 'f-amt-save': {
      const g = num($('#fg').value); if (!g) { toast('Введите количество'); $('#fg').focus(); break; }
      const bs = amtBase(top), it = { n: bs.name, g, k: Math.round(bs.k * g / 100), p: r1(bs.p * g / 100), f: r1(bs.f * g / 100), c: r1(bs.c * g / 100) }; if (bs.id) it.id = bs.id;
      dayEdit(top.date, day => { const arr = day.m[top.meal] = day.m[top.meal] || []; if (top.idx != null) arr[top.idx] = it; else arr.push(it); });
      S.ov.pop(); toast(top.idx != null ? 'Сохранено' : 'Добавлено: ' + bs.name);
      if (S.ov.length) renderOv(); else render(); break;
    }
    case 'f-amt-del': dayEdit(top.date, day => { (day.m[top.meal] || []).splice(top.idx, 1); }); S.ov.pop(); render(); break;
    case 'f-water': dayEdit(S.food.date, day => { day.w = Math.max(0, (day.w || 0) + (+b.dataset.v)); }); render(); break;
    case 'f-range': S.food.range = b.dataset.v; render(); break;
    case 'f-copy': { const src = ((dayOf(ymd(new Date(pdate(S.food.date).getTime() - DAY))) || {}).m || {})[b.dataset.m] || []; dayEdit(S.food.date, day => { day.m[b.dataset.m] = JSON.parse(JSON.stringify(src)); }); render(); break; }
    case 'f-save-dish': S.ov.push({ type: 'dname', date: S.food.date, meal: b.dataset.m }); renderOv(); { const i = $('#dnName'); if (i) i.focus(); } break;
    case 'dn-save': {
      const name = $('#dnName').value.trim(); if (!name) { toast('Введите название блюда'); $('#dnName').focus(); break; }
      const src = ((dayOf(top.date) || {}).m || {})[top.meal] || [];
      S.dishes.items = S.dishes.items || {}; S.dishes.items['d' + Date.now().toString(36)] = { name, items: JSON.parse(JSON.stringify(src)) }; Store.save('dishes');
      S.ov.pop(); toast('Блюдо сохранено'); render(); break;
    }
    case 'f-dish': { const d = (S.dishes.items || {})[b.dataset.id]; if (d) { dayEdit(top.date, day => { day.m[top.meal] = (day.m[top.meal] || []).concat(JSON.parse(JSON.stringify(d.items || []))); }); toast('Блюдо добавлено: ' + d.name); } break; }
    case 'f-dish-del': delete S.dishes.items[b.dataset.id]; Store.save('dishes'); renderOv(); break;
    case 'f-new': {
      const fid = b.dataset.id || null, cur = fid && (S.foods.items || {})[fid];
      if (cur && cur.rec) S.ov.push({ type: 'rec', id: fid, d: recDraft(fid) });
      else S.ov.push({ type: 'fnew', id: fid, name: (!fid && top && top.q) || '' });
      renderOv(); break;
    }
    case 'f-new-save': {
      const name = $('#fnN').value.trim(), k = num($('#fnK').value), er = $('#fnErr');
      if (!name || k == null) { er.textContent = 'Введите название и калории на 100 г.'; er.hidden = false; break; }
      const id = top.id || 'c' + Date.now().toString(36), rec = { name, k, p: num($('#fnP').value) || 0, f: num($('#fnF').value) || 0, c: num($('#fnC').value) || 0 }, ug = num($('#fnUg').value), un = $('#fnUn').value.trim();
      if (ug) { rec.ug = ug; rec.un = un || 'порция'; }
      S.foods.items = S.foods.items || {}; S.foods.items[id] = rec; Store.save('foods');
      const wasNew = !top.id; S.ov.pop(); const under = S.ov[S.ov.length - 1];
      if (wasNew && under && under.type === 'food') S.ov.push({ type: 'amt', date: under.date, meal: under.meal, id });
      renderOv(); toast('Продукт сохранён'); break;
    }
    case 'f-new-del': delete S.foods.items[top.id]; Store.save('foods'); S.ov.pop(); renderOv(); break;
    case 'f-quick': S.ov.push({ type: 'fquick', date: top.date, meal: top.meal }); renderOv(); break;
    case 'f-quick-save': {
      const name = $('#fqN').value.trim(), k = num($('#fqK').value), er = $('#fqErr');
      if (!name || k == null) { er.textContent = 'Введите название и калории.'; er.hidden = false; break; }
      const it = { n: name, k: Math.round(k), p: num($('#fqP').value) || 0, f: num($('#fqF').value) || 0, c: num($('#fqC').value) || 0 };
      dayEdit(top.date, day => { const arr = day.m[top.meal] = day.m[top.meal] || []; if (top.idx != null) arr[top.idx] = it; else arr.push(it); });
      S.ov.pop(); toast('Записано'); if (S.ov.length) renderOv(); else render(); break;
    }
    case 'np-save': {
      readNp(top); const v = top.v, er = $('#npErr');
      if (!baseNorm(v, v.w)) { er.textContent = v.manual ? 'Введите калории нормы.' : 'Заполните вес, рост и возраст.'; er.hidden = false; break; }
      S.nprof = { set: 1, sex: v.sex, age: v.age, h: v.h, act: v.act, goal: v.goal, tadd: v.tadd, water: v.water, manual: v.manual ? 1 : 0 }; if (v.man) S.nprof.man = v.man;
      Store.save('nprof');
      if (v.w && v.w !== latestWeight()) bodyPatch(today(), e => { e.w = v.w; delete e.demo; });
      S.ov.pop(); toast('Норма сохранена'); render(); break;
    }
    case 'demo-food': makeDemoFood(); toast('Примеры загружены'); render(); break;
    case 'range': S.prog.range = b.dataset.v; render(); break;
    case 'pmode': S.prog.mode = b.dataset.v; render(); break;
    case 'cal-nav': { const c = S.cal, d = new Date(c.y, c.m + (+b.dataset.v), 1); c.y = d.getFullYear(); c.m = d.getMonth(); c.sel = null; render(); break; }
    case 'day': S.cal.sel = S.cal.sel === b.dataset.d ? null : b.dataset.d; render(); break;
    case 'metric': S.bodyUI.metric = b.dataset.v; render(); break;
    case 'bw-save': { const v = num($('#bwVal').value), d = $('#bwDate').value || today(); if (v == null || v < 20 || v > 400) { toast('Введите вес в килограммах'); $('#bwVal').focus(); break; } bodyPatch(d, e => { e.w = v; delete e.demo; }); S.bodyUI.metric = 'w'; toast('Вес записан'); render(); break; }
    case 'm-form': S.bodyUI.form = true; render(); break;
    case 'm-cancel': S.bodyUI.form = false; render(); break;
    case 'm-save': {
      const vals = {}; $$('[data-m]').forEach(i => { const v = num(i.value); if (v != null && v > 0) vals[i.dataset.m] = v; });
      if (!Object.keys(vals).length) { toast('Заполните хотя бы одно поле'); break; }
      bodyPatch($('#mDate').value || today(), e => { e.m = Object.assign({}, e.m || {}, vals); delete e.demo; });
      S.bodyUI.form = false; S.bodyUI.metric = Object.keys(vals)[0]; toast('Замеры сохранены'); render(); break;
    }
    case 'b-del': bodyPatch(b.dataset.d, () => null); render(); break;
    case 'demo': makeDemoFood(); makeDemo(); break;
    case 'demo-del': removeDemo(); break;
  }
});
async function saveCustom(o) {
  if (!o || o.busy) return;
  const name = $('#nxName').value.trim();
  if (!name) { const er = $('#nxErr'); er.textContent = 'Введите название упражнения.'; er.hidden = false; $('#nxName').focus(); return; }
  o.name = name; o.g = +$('#nxGroup').value; o.fmt = $('#nxFmt').value; o.busy = true; renderOv();
  const id = 'x_' + Date.now().toString(36), doc = { name, g: o.g, fmt: o.fmt };
  if (o.photo) doc.photo = await storePhoto(o.photo);
  S.custom[id] = doc; Store.save(id);
  S.ov.pop();
  const picker = S.ov.find(x => x.type === 'picker');
  if (picker && picker.mode !== 'progress') { chooseEx(id); toast('Упражнение добавлено'); return; }
  render();
}
document.addEventListener('input', ev => {
  const t = ev.target, top = S.ov[S.ov.length - 1];
  if (t.dataset.f && t.closest('.sr')) rowCommit(t.closest('.sr'), null);
  else if (t.id === 'pq' && top) { top.q = t.value; top.n = 50; $('#plist').innerHTML = pickerList(top); lazyScan(); }
  else if (t.dataset.tf && top && S.tpls[top.id]) { const row = t.closest('.sr'), it = S.tpls[top.id].items[+row.dataset.ti], s = it && it.sets && it.sets[+row.dataset.ts]; if (s) { const v = num(t.value); if (v == null) delete s[t.dataset.tf]; else s[t.dataset.tf] = v; Store.saveSoon(top.id); } }
  else if (top && top.type === 'rec' && (t.dataset.rg != null || /^rc/.test(t.id))) {
    const d = top.d;
    if (t.dataset.rg != null) { const it = d.items[+t.dataset.rg]; it.g = num(t.value) || 0; const sm = t.closest('.trow').querySelector('small'); if (sm) sm.textContent = f(Math.round(it.k100 * it.g / 100)) + ' ккал'; }
    else if (t.id === 'rcN') d.name = t.value; else if (t.id === 'rcOut') d.out = num(t.value); else if (t.id === 'rcUg') d.ug = num(t.value); else if (t.id === 'rcUn') d.un = t.value;
    $('#rcSum').innerHTML = recSum(d); const ro = $('#rcOut'); if (ro) ro.placeholder = f(recCalc(d).raw);
  }
  else if (t.id === 'fq' && top) { top.q = t.value; top.n = 60; $('#flist').innerHTML = foodList(top); }
  else if (t.id === 'fg' && top) { top.g = num(t.value) || 0; $('#famt').textContent = amtLine(amtBase(top), top.g); }
  else if (t.id && t.id.slice(0, 2) === 'np' && top && top.type === 'nprof') { readNp(top); if (t.id === 'npManual') renderOv(); else $('#npPrev').innerHTML = npPreview(top.v); }
  else if (t.id === 'wNote') { const w = S.workouts[S.editId]; if (w) { w.note = t.value; Store.saveSoon(S.editId); } }
  else if (t.dataset.note != null) { const w = S.workouts[S.editId], it = w && w.items[+t.dataset.note]; if (it) { it.note = t.value; Store.saveSoon(S.editId); } }
  else if (t.id === 'tplName' && top && S.tpls[top.id]) { S.tpls[top.id].name = t.value; Store.saveSoon(top.id); }
  else if (t.id === 'nxName' && top) top.name = t.value;
});
document.addEventListener('change', async ev => {
  if (ev.target.id === 'dataFile' && ev.target.files[0]) { try { importData(await ev.target.files[0].text()); } catch (e) { toast('Не удалось прочитать файл'); } return; }
  const t = ev.target, top = S.ov[S.ov.length - 1];
  if (t.dataset.f && t.closest('.sr')) { if ($$('input', t.closest('.sr')).some(i => num(i.value) != null)) rowCommit(t.closest('.sr'), { all: false }); }
  else if (t.id === 'fdDate') { if (t.value) { S.food.date = t.value; render(); } }
  else if (t.id === 'stDate' && top && top.type === 'start') { const td = today(); top.date = t.value && t.value >= td ? t.value : td; renderOv(); lazyScan(); }
  else if (t.id === 'edDate') { const w = S.workouts[S.editId]; if (w && t.value) { w.date = t.value; Store.save(S.editId); render(); } }
  else if (t.id === 'dfmt') { S.prefs.fmt = S.prefs.fmt || {}; if (t.value === exOf(t.dataset.ex).fmt0) delete S.prefs.fmt[t.dataset.ex]; else S.prefs.fmt[t.dataset.ex] = t.value; Store.save('prefs'); toast('Формат записи изменён'); }
  else if (t.id === 'nxGroup' && top) top.g = +t.value;
  else if (t.id === 'nxFmt' && top) top.fmt = t.value;
  else if (t.id === 'nxPhoto' && top && t.files[0]) { try { top.photo = await fileToPhoto(t.files[0]); top.preview = top.photo.preview; top.name = $('#nxName').value; renderOv(); } catch (e) { toast('Не удалось прочитать фото'); } }
  else if (t.id === 'exPhoto' && t.files[0]) {
    const id = t.dataset.ex, o = S.ov.find(x => x.type === 'detail' && x.ex === id);
    try {
      const p = await fileToPhoto(t.files[0]); if (o) { o.busy = true; renderOv(); }
      const ph = await storePhoto(p);
      if (S.custom[id]) { S.custom[id].photo = ph; Store.save(id); }
      else if (EX.has(id)) { S.prefs.ph = S.prefs.ph || {}; S.prefs.ph[id] = ph; Store.save('prefs'); }
      toast('Фото обновлено');
    } catch (e) { toast('Не удалось прочитать фото'); }
    if (o) o.busy = false; render();
  }
});
document.addEventListener('focusout', () => { if (S.dirty) setTimeout(() => { if (S.dirty) softRender(); }, 50); });
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && S.ov.length) { S.ov.pop(); renderOv(); lazyScan(); }
  if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.f) { const inputs = $$('.sr input'), i = inputs.indexOf(ev.target); if (inputs[i + 1]) inputs[i + 1].focus(); else ev.target.blur(); }
  if (ev.key === 'Enter' && ev.target.id === 'fg') $('[data-act="f-amt-save"]').click();
  if (ev.key === 'Enter' && ev.target.id === 'bwVal') $('[data-act="bw-save"]').click();
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['workout', 'progress', 'calendar', 'body', 'food'].includes(h) && h !== S.tab) { S.tab = h; render(); } });
let rsT = 0, lastW = window.innerWidth;
window.addEventListener('resize', () => { if (window.innerWidth === lastW) return; lastW = window.innerWidth; clearTimeout(rsT); rsT = setTimeout(drawCharts, 150); });
boot();
})();
