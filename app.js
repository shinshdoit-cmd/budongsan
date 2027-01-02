// 집사고 싶다 화면(2026-12-27 새 디자인: 오늘 / 지역 / 관심 / 내 돈 + 단지 화면). 휴대폰 먼저.
// 약속(사용자 확정): 화면에 설명 문장을 넣지 않는다, 빨강=오름·파랑=내림, 좋고 나쁨을 표현하지 않는다
// 맥미니 앱과 공개판(open.js가 /api에 답함)이 이 파일을 같이 쓴다. 다른 점은 PUB 하나로 가른다
// ★는 서버(공개판은 이 기기), 내 돈·내 지역은 언제나 이 기기 localStorage에만 저장한다
const PUB = !!window.__PUB;
const VER = new URL(import.meta.url).search;   // 같은 판의 조각 파일을 받도록 ?v=를 이어 붙인다
const [{ FACES, LOGO }, { GEO, LAND, RIVER, project }, kmap] = await Promise.all([import('./art.js' + VER), import('./geo.js' + VER), import('./kmap.js' + VER)]);

// ---------- 도구 ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const get = async (u) => { const r = await fetch(u), d = await r.json(); if (!r.ok) throw new Error(d.error || u); return d; };
const post = (u, body, method = 'POST') => fetch(u, { method, ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }).then((r) => r.json()).catch(() => ({ error: '연결이 안 돼요. 잠시 뒤 다시 눌러 주세요.' }));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막힌 기기 */ } } };
const pc = (x, d = 2) => { if (x == null) return '–'; const s = Math.abs(x * 100).toFixed(d); return (+s === 0 ? '' : x > 0 ? '+' : '−') + s; };   // 0.012 → +1.20
const cl = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const ek = (v) => (v == null ? '–' : String(+(v / 10000).toFixed(1)));   // 만원 → 억
const e2 = (v) => (v == null ? '–' : String(+(v / 10000).toFixed(2)));   // 거래 한 건·가장 싼 매물은 둘째 자리까지, 가운데 값·평균은 첫째 자리(ek)
const lg = (v) => (e2(v).length > 4 ? 'lg' : '');   // 17.55처럼 긴 값은 조금 작게
const won2 = (v) => (v >= 10000 ? e2(v) + '억' : Math.round(v).toLocaleString() + '만');
const won = (v) => (v >= 10000 ? ek(v) + '억' : Math.round(v).toLocaleString() + '만');
const man = (v) => { const a = Math.floor(v / 1e4), b = v % 1e4; return v ? [a ? a + '억' : '', b ? b.toLocaleString() + '만' : ''].filter(Boolean).join(' ') + '원' : '0원'; };
const md = (d) => +d.slice(5, 7) + '월 ' + +d.slice(8, 10) + '일';
const dot = (d) => d.slice(2).replace(/-/g, '.');
const batchim = (w) => { const c = w.charCodeAt(w.length - 1) - 44032; return c >= 0 && c < 11172 && c % 28 > 0; };
const mid = (a) => { a = a.slice().sort((p, q) => p - q); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const kst = (t = Date.now()) => new Date(t + 324e5).toISOString().slice(0, 10);
const gu = (r) => r.split(' ')[1] || r;
const guShort = (r) => gu(r).replace(/(.)[구시]$/, '$1');
const shortName = (n, dong) => (dong && n.replace(/\(.*?\)/g, '').length <= 3 && !n.startsWith(dong) ? `${dong} ${n}` : n);   // 짧고 흔한 이름(동부 등)은 동 이름을 붙인다

const PATHS = { next: '<path d="M9 5l7 7-7 7"/>', today: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', region: '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20"/>', star: '<path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.6l6.1-.9z"/>', money: '<path d="M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2h11M16 13.500h.01"/>', back: '<path d="M15 5l-7 7 7 7"/>', find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.01"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 14h.01M15 14h.01M8 17l-2 4M16 17l2 4"/>', here: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>' };
const I = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`;
const face = (m, s) => `<svg class="h" width="${s}" height="${s}" viewBox="-14 -10 228 214" aria-hidden="true"><g filter="url(#stk)" stroke-linecap="round" stroke-linejoin="round">${FACES[m]}</g></svg>`;

// ---------- 상태 ----------
const S = { tab: 'today', mine: null, pick: '서울', met: 'w4', view: 'all', cmp: null, wc: null, g: null, all: 0, x: null, prev: 'star', smap: false, m: null, size: '', ord: 'hh', fitN: 10, yr: 2, dot: null, more: false };
const D = { cfg: {}, home: null, sig: {}, reg: {}, X: null, Z: null, W: new Map(), starId: new Map(), chg: new Map(), chgAt: null, Q: new Map(), det: new Map(), sim: new Map(), settings: null };

// 내 돈(이 기기에만). 옛 저장값의 '기타 대출(other)'은 신용대출로 옮긴다. 계산 방식이 같아 살 수 있는 집값은 그대로다
function readMoney() {
  const o = store.get('money-v1', null) || {};
  return { cash: o.cash ?? null, credit: o.credit ?? (o.corp == null ? o.other || 0 : 0), corp: o.corp || 0, corpRate: typeof o.corpRate === 'number' && o.corpRate >= 0 ? o.corpRate : null, yrs: o.yrs === 5 ? 5 : 10, income: o.income || 0, first: o.first !== false, young: o.young !== false };
}
function saveMoney() { store.set('money-v1', { ...store.get('money-v1', {}), ...S.m, other: S.m.credit + S.m.corp }); }
S.m = readMoney();

// 잘못 적힌 매물(가운데 값의 절반 남짓도 안 되는 값, 예: 18.5억 단지의 1.9억)은 '가장 싼'에서 뺀다
const odd = (p, med) => p < 5000 || p < med * .55;
function lowest(min, med, bins) {   // 낱개가 없는 곳은 5천만원 단위 개수에서 그다음으로 싼 값을 어림한다
  if (min == null || !odd(min, med)) return { min, skip: 0 };
  const i = (bins?.c || []).findIndex((n, k) => n > (k ? bins.c[k - 1] : 0) && !odd(bins.t0 + k * 5000, med));
  return i < 0 ? { min: med, skip: 0 } : { min: Math.min(med, bins.t0 + i * 5000), skip: i ? bins.c[i - 1] : 0 };
}

// 직접 확인해 넣은 다른 출처의 최저가(관심 단지만)와 직방 중 더 싼 쪽을 '가장 싼 값'으로 쓴다. 같으면 다른 출처. 안 쓴 쪽은 zmin(직방)이나 alt(다른 출처)에 둔다
let NV = {};   // 직방 단지 번호 → [네이버부동산 단지 번호, {평형: 평형 번호들}]. scripts/naver-types.mjs(없는 단지·못 받았을 때는 네이버 검색으로)
const nvReady = fetch('naver-types.json' + VER, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : {})).then((d) => { NV = d; }).catch(() => {});
D.old = new Map();   // 직방 단지 번호 → 2년보다 앞선 실거래 { 평형: [[yymmdd, 층, 만원, 1=옛 집]] }. 5년·10년을 볼 때만 받는다
const loadOld = (z) => once('old' + z, async () => { const d = await get(PUB ? `h/${z}.json` : `/api/watch/z${z}/old`), day = (n) => { const s = String(n).padStart(6, '0'); return `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4)}`; };
  D.old.set(z, Object.fromEntries(Object.entries(d).map(([a, L]) => [a, L.map(([n, floor, price, old]) => ({ date: day(n), floor, price, old }))]))); });
const loadLows = async () => { D.Q = new Map(Object.entries(await get('/api/lows').catch(() => ({})))); };
const lowsReady = () => once('lows', loadLows);
const withLow = (x) => { const q = D.Q.get(`${x.z}|${x.a}`); return !q ? x : x.min != null && x.min < q.price ? { ...x, alt: q } : { ...x, zmin: x.min ?? null, min: q.price, src: q.source, at: q.date }; };
const mday = (d) => dot(d).slice(3);
const from = (x) => (x.src ? `${esc(x.src)} ${mday(x.at)} 확인` : x.min != null && x.run ? `직방 ${mday(x.run)}` : '');   // 값의 출처와 날짜

// ---------- 자료 받기: 화면이 필요로 할 때 한 번만 받고, 받으면 다시 그린다 ----------
const jobs = {};
const once = (k, f) => (jobs[k] ||= f().catch((e) => { delete jobs[k]; throw e; }));
const groupOf = (r) => D.home.groups.find((g) => g.members.includes(r));
const southern = () => D.home.regions.map((r) => r.label).filter((l) => !l.startsWith('서울'));
const loadSig = async (rs) => { rs = rs.filter((r) => !D.sig[r]); if (rs.length) Object.assign(D.sig, await get('/api/signals?regions=' + encodeURIComponent(rs.join(',')))); };

const loadFirst = () => once('first', async () => {
  const [cfg, home, fresh] = await Promise.all([get('/api/config'), get('/api/home'), get('/api/freshness').catch(() => null)]);
  D.cfg = cfg; D.home = home; D.steps = fresh?.steps || null;
  for (const r of home.regions) { const v = home.idxSeries[r.label] || []; D.reg[r.label] = { w1: r.change1w, w4: r.change4w, y1: r.change52w, y2: v.length >= 105 ? v.at(-1)[2] / v.at(-105)[2] - 1 : null, med: r.median84 }; }
  const fav = store.get('favGroups', []), ok = (k) => home.groups.some((g) => g.key === k);
  S.mine = [store.get('mine-v1', null), ...(Array.isArray(fav) ? fav : [])].find(ok) || home.groups[0].key;
  S.pick = S.mine;
  await loadSig(['서울', ...southern(), ...home.groups.find((g) => g.key === S.mine).members]);
});
// 단지·평형 요약 전체(매물이 있는 평형) + 좌표·세대수
const loadComplexes = () => once('complexes', async () => {
  const [g, m] = await Promise.all([get('/api/gap?lite=1'), get('/api/map-complexes'), lowsReady()]);
  D.Z = new Map(m.complexes.map((c) => [c.zid, c])); D.X = new Map(); D.run = g.run;
  for (const r of g.rows) {
    const c = D.Z.get(r.zid) || {};
    D.X.set(`${r.zid}|${r.area}`, withLow({ z: r.zid, a: r.area, ran: c.run, n: shortName(r.complex, r.dong), r: r.region, dg: r.dong || '', hh: c.households, y: c.built, op: c.opens, o: c.areas?.find((q) => q.area === r.area)?.oldTrade || null, lat: c.lat, lng: c.lng, ...(r.askLow != null ? { min: r.askLow, skip: r.askSkip } : lowest(r.askMin, r.askMedian, r.askBins)), med: r.askMedian, cnt: r.askCount, tr: r.tradeMedian, l: c.areas?.find((q) => q.area === r.area)?.lastTrade || null, py: c.areas?.find((q) => q.area === r.area)?.py, tn: r.tradeCount, gap: r.gap, bins: r.askBins }));
  }
  for (const k of D.Q.keys()) {   // 직방에는 매물이 없고 다른 출처 값만 있는 평형
    const [z, a] = k.split('|').map(Number), c = D.Z.get(z), q = c?.areas.find((v) => v.area === a); if (D.X.has(k) || !q) continue;
    D.X.set(k, withLow({ z, a, ran: c.run, n: shortName(c.name, c.dong), r: c.region, dg: c.dong || '', hh: c.households, y: c.built, op: c.opens, o: q.oldTrade, lat: c.lat, lng: c.lng, min: null, med: null, cnt: 0, tr: q.tradeMedian, l: q.lastTrade, py: q.py, tn: 0 }));
  }
});
const loadStars = async () => {
  const [w, l, ch] = await Promise.all([get('/api/weekly-summary'), get('/api/watch/list'), get('/api/changes').catch(() => null), (jobs.lows = loadLows()), nvReady]);
  D.W = new Map(w.watch.map((x) => [`${x.zid}|${x.area}`, withLow({ z: x.zid, a: x.area, run: x.askRun, n: shortName(x.name, x.dong), r: x.region, dg: x.dong || '', hh: x.households, y: x.built, op: x.opens, o: x.oldTrade || null, lat: x.lat, lng: x.lng, ...(x.askPrices?.length ? { min: x.askPrices.find((p) => !odd(p, x.askMedian)) } : lowest(x.askMin, x.askMedian, x.askBins)), med: x.askMedian, cnt: x.askCount, tr: x.tradeMedian, l: x.lastTrade, py: x.py, tn: x.tradeCount, gap: x.gap, bins: x.askBins, asks: x.askPrices?.filter((p) => !odd(p, x.askMedian)) })]));
  if (S.wc) S.wc = S.wc.filter((k) => D.W.has(k));
  D.starId = new Map(l.flatMap((x) => x.zids.map((z) => [`${z}|${x.area}`, x.id])));
  D.chg = new Map(); D.chgAt = null; D.chgRun = ch?.latestRun || null;
  for (const it of ch?.items || []) { const t = changeTag(it); if (t) { D.chg.set(`${it.zid}|${it.area}`, t); const p = it.prevRun || ch.prevTradeDay; if (p && (!D.chgAt || p < D.chgAt)) D.chgAt = p; } }
  if (!PUB && !D.settings) D.settings = await get('/api/settings').catch(() => ({}));
};
const starsReady = () => once('stars', loadStars);
const need = (ok, load) => {   // 자료가 없으면 받아 오게 하고 false
  if (ok) return true;
  const at = S.tab + S.x + S.g;
  load().then(() => at === S.tab + S.x + S.g && draw(1), (e) => { console.error(e); if (at === S.tab + S.x + S.g) $('#s-' + S.tab).insertAdjacentHTML('beforeend', '<button class="btn s fail" data-retry>다시 불러오기</button>'); });
  return false;
};
const wait = (m = 'find') => `<div class="wait">${face(m, 110)}</div>`;

// 어제 이후 바뀐 것 → 카드 꼬리표 하나. 맥미니는 매물 낱개 목록, 공개판은 개수만 온다
function changeTag(x) {
  const list = Array.isArray(x.newAsks) ? x.newAsks : null, mv = x.moved || [], cut = mv.filter((m) => m.to < m.from), up = mv.filter((m) => m.to > m.from);
  const n = { a: list ? list.length : x.newAsks || 0, c: x.moved ? cut.length : x.cut || 0, u: x.moved ? up.length : x.up || 0, t: x.newTrades?.length || 0, g: x.gone || 0 };
  if (n.c) return cut[0] ? `값 내림 · ${e2(cut[0].from)}억 → ${e2(cut[0].to)}억` : `값 내린 매물 ${n.c}개`;
  if (n.a) return list ? `새 매물 ${n.a}개 · ${e2(Math.min(...list.map((v) => v.price)))}억부터` : `새 매물 ${n.a}개`;
  if (n.t) return `새 ${x.newTrades[0].old ? '옛 집 거래' : '실거래'} · ${e2(x.newTrades[0].price)}억`;
  if (n.u) return up[0] ? `값 올림 · ${e2(up[0].from)}억 → ${e2(up[0].to)}억` : `값 올린 매물 ${n.u}개`;
  return n.g ? `매물 ${n.g}개 빠짐` : null;
}

// ---------- 지역 흐름 ----------
const weekly = (list, k, f) => {   // 여러 지역의 주간 값 평균(절반 넘게 있는 주만)
  const by = new Map(); for (const s of list) for (const x of s[k] || []) if (x[f] != null) by.set(x.period, [...(by.get(x.period) || []), x[f]]);
  return [...by].filter(([, v]) => v.length >= Math.ceil(list.length / 2)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, v]) => v.reduce((t, x) => t + x, 0) / v.length);
};
function line(ls, n = 104) {   // 주간 지수를 첫 주 = 100으로 맞춘 평균 흐름
  const ms = ls.map((l) => new Map((D.home.idxSeries[l] || []).map((x) => [x[0], x[2]]))).filter((m) => m.size);
  if (!ms.length) return null;
  const w = [...ms[0].keys()].sort().filter((k) => ms.every((m) => m.has(k))).slice(-n - 1);
  return w.length < 20 ? null : w.map((k) => ms.reduce((t, m) => t + m.get(k) / m.get(w[0]), 0) / ms.length * 100);
}
function now(k) {
  const g = D.home.groups.find((x) => x.key === k), rs = g ? g.members : k === '서울' ? ['서울'] : southern(), sig = rs.map((r) => D.sig[r]).filter(Boolean);
  const sale = weekly(sig, 'sale', 'change'), jeonse = weekly(sig, 'jeonse', 'change'), sum = (a) => a.slice(-4).reduce((t, x) => t + x, 0), zones = new Map(sig.map((s) => [s.zone, s.demand?.at(-1)?.value]));
  const dm = [...zones.values()].filter((v) => v != null), t = D.home.trend;
  return { s4: g ? g.change4w * 100 : sum(sale), s1: g ? g.change1w * 100 : sale.at(-1) ?? 0, j4: sum(jeonse), j1: jeonse.at(-1) ?? 0, dm: dm.length ? Math.round(dm.reduce((a, b) => a + b, 0) / dm.length) : null, line: g ? line(g.members, 52) || [100, 100] : (k === '서울' ? t.seoul : t.gg).map((x) => x.v) };
}
const move = (v) => (v >= .03 ? 1 : v <= -.03 ? -1 : 0);   // 0.03%보다 작게 움직이면 그대로
const mood = () => (D.home ? { 1: 'up', '-1': 'down', 0: 'base' }[move(now(S.pick).s4)] : 'base');

// ---------- 예산: 내 돈에서 계산 ----------
// 규정(2026-12-26 다시 확인): 주담대 한도 15억 이하 6억·25억 이하 4억·초과 2억, 규제지역 LTV 40%(생애 첫 집 70%), DSR 40%에 스트레스 +3%p
// 33곳 모두 규제지역. 다른 대출은 주담대 금리 +1%p로 어림한다(회사 대출은 금리를 직접 넣을 수 있다)
const cap = (p) => (p <= 150000 ? 60000 : p <= 250000 ? 40000 : 20000);
const rate = () => D.home?.rates?.mortgage?.value ?? 4.5;
const pmt = (L, y, n = 360) => { const i = y / 1200; return !i ? L / n : L * i / (1 - (1 + i) ** -n); };
const fromPay = (p, y) => { const i = y / 1200; return p <= 0 ? 0 : p * (1 - (1 + i) ** -360) / i; };
const taxRate = (p) => { const e = p / 10000; return e <= 6 ? .01 : e <= 9 ? (e * 2 / 3 - 3) / 100 : .03; };
const feeRate = (p) => { const e = p / 10000; return e < 9 ? .004 : e < 12 ? .005 : e < 15 ? .006 : .007; };
// a: 정확한 전용면적. 85㎡를 넘으면 농어촌특별세 0.2%
// 생애 첫 집 취득세 할인 한도(만원): 40세 미만 300, 그 밖은 200. 12억 이하만(지방세특례제한법 제36조의3, 법률 제22178호, 2027-01-01 확인)
const firstMax = (m) => (!m.first ? 0 : m.young ? 300 : 200);
const firstCut = (p, f) => (p <= 120000 ? Math.min(f, p * taxRate(p)) : 0);   // f: firstMax
const cost = (p, f, a = 0) => p * taxRate(p) * 1.1 + (a > 85 ? p * .002 : 0) - firstCut(p, f) + p * feeRate(p) * 1.1 + p * .003;
const others = (m) => m.credit + m.corp;
const corpRate = (m) => m.corpRate ?? rate() + 1;
const corpPay = (m) => (m.corp ? pmt(m.corp, corpRate(m), m.yrs * 12) : 0);
// v: 그 평형의 실거래가. 한도 구간(15억·25억)은 부르는 값이 아니라 실거래가로 나눈다. 은행이 보는 시세(KB 등)와는 다를 수 있다. 모르면 사는 값으로
function loan(m, p, v = p) {
  let L = Math.min(cap(v), Math.min(p, v) * (m.first ? .7 : .4));
  if (m.income) L = Math.min(L, fromPay((m.income * .4 - ((m.credit ? pmt(m.credit, rate() + 1, 60) : 0) + corpPay(m)) * 12) / 12, rate() + 3));
  return Math.max(0, L);
}
function afford(m, v) {
  let lo = 0, hi = 2e7;
  for (let i = 0; i < 40; i++) { const p = (lo + hi) / 2; m.cash + others(m) + loan(m, p, v) >= p + cost(p, firstMax(m)) ? lo = p : hi = p; }
  const p = Math.floor(lo / 100) * 100, c = cost(p, firstMax(m)), L = Math.min(loan(m, p, v), Math.max(0, p + c - m.cash - others(m)));   // 한도가 남아도 필요한 만큼만 받는다
  return { p, L, mo: pmt(L, rate()), mc: m.credit * (rate() + 1) / 1200, mk: corpPay(m), c };
}
function buy(m, p, a, v) {   // 이 값에 사면: 필요한 만큼만 주담대를 받는다
  const lack = p + cost(p, firstMax(m), a) - m.cash - others(m), L = Math.min(Math.max(0, lack), loan(m, p, v));
  return { L, max: loan(m, p, v), s: lack - L, mo: pmt(L, rate()) + m.credit * (rate() + 1) / 1200 + corpPay(m) };
}
const hasMoney = () => S.m.cash != null;
const dealt = (x) => x?.tr ?? x?.l?.price;   // 석 달 실거래 가운데 값, 없으면 최근 거래. x.l = 최근 거래(직거래 뺌)
const size = (a, py) => a + '㎡' + (py ? ` · ${py}평` : '');
const sz = (x) => (x.op && x.min == null ? '옛 집 ' : '') + size(x.a, x.py);
const yr = (x) => (x.op ? `${+x.op.slice(0, 4)}년${x.op[4] ? ` ${+x.op.slice(5)}월` : ''} 입주 예정` : x.y ? `${x.y}년` : '');
// 가장 싼 매물을 견줄 값: 석 달 거래 가운데 값, 없으면 최근 거래
function versus(x) {
  const b = x.tr != null ? { p: x.tr, k: '석 달' } : x.l ? { p: x.l.price, k: '최근', d: x.l.date } : null;
  return x.min == null || !b ? null : { ...b, r: x.min / b.p - 1 };
}
const unseen = (x) => x.min == null && (x.run || x.ran || '') < kst(Date.now() - 10 * 864e5);   // 열흘 넘게 다시 못 본 단지: 없다고 말하지 않는다
const none = (x) => (unseen(x) ? '확인 전' : '직방 매물 없음');
const lately = (x) => { const t = x.l || x.o; return `${x.l || !x.o ? '최근 거래' : '옛 집 거래'} <b class="ink">${t ? e2(t.price) + '억' : '없음'}</b>${t ? ` · ${t.date >= kst(Date.now() - 300 * 864e5) ? dot(t.date).slice(3) : dot(t.date)}` : ''}`; };
const budget = (x) => (hasMoney() ? afford(S.m, dealt(x)).p : D.settings ? Math.max(D.settings.cash2027 || 0, D.settings.cash2028 || 0) || null : null);   // 맥미니: 내 돈을 안 넣었으면 서버에 저장된 예산
function inBudget(x, B) {   // 예산 안 매물 수(공개판은 5천만원 단위 누적 개수라 '약')
  if (B != null && x.src) return Math.max(+(B >= x.min), inBudget({ ...x, src: null, min: x.zmin }, B));   // 다른 출처의 한 건도 센다
  if (B == null || x.min == null || B < x.min) return 0;
  if (x.asks) return x.asks.filter((p) => p <= B).length;
  if (!x.bins) return 1;
  const k = Math.floor((B - x.bins.t0) / 5000); return k < 0 ? 1 : Math.max(1, x.bins.c[Math.min(k, x.bins.c.length - 1)] - (x.skip || 0));
}

// ---------- 지도 그림 ----------
const PIN = { '강남 4구': [296, 196], '마용성광': [208, 152], '서남 4구': [112, 162], '도심·서북': [166, 106], '동북 3구': [268, 112], '노도강': [240, 56], '금관구': [140, 224], '신분당선 라인': [284, 346], '4호선 라인': [190, 292], '남부': [300, 452] };
const VB = { all: [-58, -62, 480, 615], seoul: [58, -62, 290, 375], gg: [55, 172, 330, 400] };
const FULL = { w1: .003, w4: .012, y1: .2, y2: .35 };   // 색이 가장 진해지는 변화율
function map(vb, g) {
  const m = S.tab === 'region' ? S.met : 'w4';
  const areas = GEO.map((a) => { const v = D.reg[a.l]?.[m] ?? 0, on = !g || g.members.includes(a.l); return `<path d="${a.d}" fill="${on ? `color-mix(in srgb,var(${v >= 0 ? '--up' : '--down'}) ${Math.round(14 + Math.min(1, Math.abs(v) / FULL[m]) * 62)}%,var(--land))` : 'var(--soft2)'}"/>`; }).join('');
  return `<svg class="m" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="var(--land)" stroke="var(--edge)" stroke-width=".7">${LAND.map((d) => `<path d="${d}"/>`).join('')}</g><g stroke="var(--card)" stroke-width="1.3" stroke-linejoin="round">${areas}</g><polyline points="${RIVER.map((p) => p.join()).join(' ')}" fill="none" stroke="var(--river)" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>${g ? `<g fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round">${GEO.filter((a) => g.members.includes(a.l)).map((a) => `<path d="${a.d}"/>`).join('')}</g>` : ''}</svg>`;
}
function pins(sel, vb, arr, html, gap) {   // gap: 이름표가 겹치면 아래로 민다
  const el = $(sel); if (!el) return;
  const W = el.clientWidth, Ht = el.clientHeight, k = Math.max(W / vb[2], Ht / vb[3]);
  const P = arr.map((a) => ({ a, x: (a.x - vb[0] - vb[2] / 2) * k + W / 2, y: (a.y - vb[1] - vb[3] / 2) * k + Ht / 2 }));
  if (gap) P.sort((p, q) => p.y - q.y).forEach((p, i) => { for (const q of P.slice(0, i)) if (Math.abs(q.x - p.x) < 150 && p.y - q.y < gap) p.y = q.y + gap; p.x = Math.max(75, Math.min(W - 75, p.x)); });
  P.forEach((p, i) => el.insertAdjacentHTML('beforeend', html(p.a, i, `left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px`)));
}
const drop = (k, name, i, st) => `<button class="drop" style="${st}" data-x="${k}" aria-label="${esc(name)}"><svg viewBox="0 0 34 42"><path d="M17 40L6 27A15 15 0 1128 27Z" fill="var(--b)" stroke="#141414" stroke-width="5" stroke-linejoin="round"/><path d="M17 40L6 27A15 15 0 1128 27Z" fill="var(--b)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg><b>${i + 1}</b></button>`;
function box(xs) {   // 단지들이 다 보이는 지도 범위
  const P = xs.filter((x) => x.lat).map((x) => project(x.lat, x.lng)); if (!P.length) return VB.all;
  const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), w = Math.max(115, (x1 - x0) * 1.6, (y1 - y0) * 2.5);
  return [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - w * .5, w, w * .84];
}

// ---------- 그래프 ----------
function lines(el, sets, from, base) {
  const W = el.clientWidth, Ht = el.clientHeight, r = 52, b = 22, all = sets.flatMap((s) => s.v), lo = Math.min(...all), hi = Math.max(...all), n = Math.max(...sets.map((s) => s.v.length));
  const X = (i, l) => (i + n - l) / (n - 1) * (W - r), Y = (v) => 12 + (hi - v) / (hi - lo || 1) * (Ht - b - 22), used = [];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Ht}">${(lo < 100 && hi > 100) || base ? `<line x1="0" x2="${W - r}" y1="${Y(100)}" y2="${Y(100)}" stroke="var(--line)" stroke-width="1.5"/>` : ''}${sets.map((s) => {
    const p = s.v.map((v, i) => X(i, s.v.length).toFixed(1) + ' ' + Y(v).toFixed(1)), e = s.v.at(-1); let y = Y(e); while (used.some((q) => Math.abs(q - y) < 17)) y += 6; used.push(y);
    return (s.fill ? `<path d="M${p.join('L')}L${W - r} ${Ht - b}L${X(0, s.v.length)} ${Ht - b}Z" fill="${s.c}" opacity=".12"/>` : '') + `<path d="M${p.join('L')}" fill="none" stroke="${s.c}" stroke-width="${s.w || 4}" ${s.dash ? 'stroke-dasharray="2 7"' : ''} stroke-linecap="round" stroke-linejoin="round"/><circle cx="${W - r}" cy="${Y(e)}" r="5.5" fill="${s.c}"/><text class="l" x="${W - r + 10}" y="${y + 5}" style="fill:${s.c}">${e >= 100 ? '+' : '−'}${Math.abs(e - 100).toFixed(0)}%</text>`;
  }).join('')}<text x="0" y="${Ht - 3}">${from}</text><text x="${W - r}" y="${Ht - 3}" text-anchor="middle">지금</text></svg>`;
}
function heroLine() {
  const el = $('#hc'), v = now(S.pick).line; if (!el) return;
  const W = el.clientWidth, Ht = 128, lo = Math.min(...v), hi = Math.max(...v), X = (i) => i / (v.length - 1) * (W - 34), Y = (y) => 16 + (hi - y) / (hi - lo || 1) * (Ht - 90), p = v.map((y, i) => X(i).toFixed(1) + ' ' + Y(y).toFixed(1)).join('L'), e = Y(v.at(-1));
  el.innerHTML = `<svg width="${W}" height="${Ht}" style="display:block;overflow:visible"><path d="M0 ${Y(v[0])}L${p}L${W} ${e}V${Ht}H0Z" fill="#fff" opacity=".14"/><path d="M${p}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${W - 34}" cy="${e}" r="8" fill="var(--pop)" stroke="#141414" stroke-width="3"/><text x="${W - 52}" y="${e + 42}" text-anchor="end" fill="#fff" class="l">${v.length >= 53 ? '1년' : `${v.length - 1}주`} 새 ${pc(v.at(-1) / 100 - 1, 1)}%</text></svg>`;
}
// 앞뒤 여섯 달의 다른 거래(3건 이상) 가운데 값과 25% 넘게 다른 거래. 선과 'n년 새'에서만 빼고 점은 그대로 보인다
const HALF = 183 * 864e5;
function strays(all) {
  const L = [...all].sort((p, q) => p.at - q.at), out = new Set(); let i = 0, j = 0;
  for (const t of L) {
    while (L[i].at < t.at - HALF) i++; while (j < L.length && L[j].at <= t.at + HALF) j++;
    const near = L.slice(i, j).filter((q) => q !== t).map((q) => q.price); if (near.length >= 3 && Math.abs(t.price / mid(near) - 1) > .25) out.add(t);
  }
  return out;
}
// 단지 화면: 실거래 점 + 달마다 가운데 값 선 + 오른쪽에 지금 호가(최저 기준, 가운데 값은 작게)
function dots(x) {
  const el = $('#dc'); if (!el) return;
  const W = el.clientWidth, Ht = 230, ask = x.min != null, med = x.src || x.med == null ? x.min : x.med, R = ask ? 70 : 16, end = Date.parse(x.run || kst()), from = end - S.yr * 365.25 * 864e5, near = 92 * 864e5, long = S.yr > 2;
  if (long && !D.old.has(x.z)) {   // 옛 거래를 받은 뒤 그린다. 못 받으면 2년으로
    loadOld(x.z).then(() => { if (D.det.get(S.x) === x) dots(x); }, () => { if (D.det.get(S.x) === x && S.yr > 2) { S.yr = 2; draw(1); toast('지금은 불러올 수 없어요'); } }); return;
  }
  const F = [...(long && D.old.get(x.z)[x.a] || []), ...x.t].filter((t) => !t.direct && (!t.old || x.old)).map((t) => ({ at: Date.parse(t.date), ...t })), T = F.filter((t) => t.at >= from), all = [...T.map((t) => t.price), ...(ask ? [x.min, med] : [])];
  if (!all.length) { el.innerHTML = '<p class="empty">이 기간에는 거래가 없어요</p>'; $('#tc').textContent = ''; $('#dt').hidden = true; return; }
  const x0 = long && T.length ? Math.max(from, Math.min(...T.map((t) => t.at))) : from;   // 5년·10년: 자료가 짧으면 첫 거래부터
  const lo = Math.min(...all), hi = Math.max(...all), st = [5e3, 1e4, 2e4, 5e4, 1e5].find((s) => (hi - lo) / s <= 4) || 2e5, a = Math.floor(lo / st) * st, b = Math.max(a + st, Math.ceil(hi / st) * st);
  const X = (t) => 42 + (Math.min(t, end) - x0) / (end - x0) * (W - 42 - R), two = ask && med > x.min, pad = two ? 38 : ask ? 24 : 12, Y = (v) => pad + (b - v) / (b - a) * (Ht - (ask ? 46 : 30) - pad);
  const off = strays(F), K = T.filter((t) => !off.has(t)), months = Object.values(K.reduce((o, t) => ((o[t.date.slice(0, 7)] ||= []).push(t), o), {})).map((q) => [mid(q.map((t) => t.at)), mid(q.map((t) => t.price))]).sort((p, q) => p[0] - q[0]);
  const A = K.filter((t) => t.at < from + near).map((t) => t.price), Z = K.filter((t) => t.at > end - near).map((t) => t.price), ch = A.length > 1 && Z.length > 1 ? mid(Z) / mid(A) - 1 : null;   // 처음 석 달과 마지막 석 달의 가운데 값
  $('#tc').innerHTML = ch == null ? '' : `${S.yr}년 새 <b class="j ${cl(ch)}">${pc(ch, 1)}%</b>`;
  let g = ''; for (let v = a; v <= b; v += st) g += `<line x1="42" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="0" y="${Y(v) + 4}">${v / 1e4}억</text>`;
  const newest = T.reduce((m, t, i) => (m < 0 || t.at > T[m].at ? i : m), -1), t = T[S.dot] || T[newest];
  g += T.map((q) => `<circle cx="${X(q.at)}" cy="${Y(q.price)}" ${long ? 'r="2.2" fill="var(--link)" opacity=".22"' : 'r="4.5" fill="var(--link)" opacity=".38" stroke="var(--bg)"'}/>`).join('');
  const P = months.map((p) => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)), gap = (i) => long && i > 0 && months[i][0] - months[i - 1][0] > HALF;   // 여섯 달 넘게 거래가 없던 구간은 옅은 점선으로 잇는다
  const blank = P.map((q, i) => (gap(i) ? `M${P[i - 1]}L${q}` : '')).join('');
  if (blank) g += `<path class="gap" d="${blank}" fill="none" stroke="var(--link)" stroke-width="1.5" stroke-dasharray="5 5" opacity=".5"/>`;
  if (months.length > 1) g += `<path class="run" d="${P.map((q, i) => (!i ? 'M' + q : gap(i) ? `M${q}L${q}` : 'L' + q)).join('')}" fill="none" stroke="var(--link)" stroke-width="${long ? 3 : 4.5}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (t) g += `<circle cx="${X(t.at)}" cy="${Y(t.price)}" r="8" fill="var(--pop)" stroke="#141414" stroke-width="3"/>`;
  if (long) {   // 해가 바뀌는 자리마다 연도(좁으면 건너뛰며)
    const Y0 = new Date(x0).getUTCFullYear() + 1, Y1 = new Date(end).getUTCFullYear(), yx = (y) => X(Date.UTC(y, 0, 1)), k = Math.ceil(34 / ((yx(Y1 + 1) - yx(Y0)) / (Y1 + 1 - Y0)));
    for (let y = Y1; y >= Y0; y--) if (yx(y) >= 42) g += `<line x1="${yx(y)}" x2="${yx(y)}" y1="${Ht - 21}" y2="${Ht - 16}" stroke="var(--sub)"/>` + ((Y1 - y) % k || yx(y) > W - 14 ? '' : `<text x="${yx(y)}" y="${Ht - 3}" text-anchor="middle">${y}</text>`);
    if (Y0 > Y1) g += `<text x="42" y="${Ht - 3}">${dot(new Date(x0).toISOString()).slice(0, 5)}</text>`;
  } else g += `<text x="42" y="${Ht - 3}">${dot(new Date(x0).toISOString()).slice(0, 5)}</text>`;
  if (ask) {
    const low = Y(x.min), top = Math.min(Y(med), low - 8), last = months.at(-1);
    if (last) g += `<line x1="${X(last[0])}" y1="${Y(last[1])}" x2="${W - 54}" y2="${low}" stroke="var(--ask)" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>`;
    g += `<rect x="${W - 54}" y="${top}" width="44" height="${low - top}" rx="8" fill="var(--ask)" opacity=".3"/><rect x="${W - 56}" y="${low - 3}" width="48" height="6" rx="3" fill="var(--ask)"/>${two ? `<text x="${W - 32}" y="${top - 21}" text-anchor="middle">가운데</text><text x="${W - 32}" y="${top - 7}" text-anchor="middle">${ek(med)}억</text>` : ''}<text x="${W - 32}" y="${low + 19}" text-anchor="middle" style="fill:var(--ask);font-weight:800">지금 호가</text><text x="${W - 32}" y="${low + 38}" text-anchor="middle" class="l">${e2(x.min)}억</text>`;
  }
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Ht}">${g}</svg>`;
  const dt = $('#dt'); dt.hidden = S.dot == null || !t;
  if (t) dt.innerHTML = `<span>${dot(t.date)}${t.floor != null ? ` · ${t.floor}층` : ''}</span><span class="rt"><b class="j">${e2(t.price)}억</b>${ask && !t.old ? `<br><small>지금 호가가 ${x.min === t.price ? '같음' : won2(Math.abs(x.min - t.price)) + (x.min > t.price ? ' 높음' : ' 낮음')}</small>` : ''}</span>`;
  el.onclick = (e) => {   // 가장 가까운 점(40px 안)
    const r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; let bi = null, bd = 1600;
    T.forEach((q, i) => { const d = (X(q.at) - px) ** 2 + (Y(q.price) - py) ** 2; if (d < bd) { bd = d; bi = i; } });
    if (bi != null) { S.dot = bi; dots(x); }
  };
}

// ---------- 화면 조각 ----------
const seg = (id, opts, v) => `<div class="seg" id="${id}">${opts.map(([k, n]) => `<button data-k="${esc(k)}" class="${String(k) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
const star = (k) => `<button class="star ${D.starId.has(k) ? 'on' : ''}" data-st="${k}" aria-pressed="${D.starId.has(k)}" aria-label="관심"><svg viewBox="0 0 24 24">${PATHS.star}</svg></button>`;
const bar = (t, r = '') => `<div class="bar"><button class="ib" data-back aria-label="뒤로">${I('back')}</button><h2>${esc(t)}</h2>${r}</div>`;
const brand = () => { const m = mood(); return `<div class="bar"><span class="logo" role="img" aria-label="${{ base: '집값 그대로', up: '집값 오르는 중', down: '집값 내리는 중' }[m]}">${LOGO[m]}</span><span class="w">집사고 싶다</span><span class="sp"></span><button class="ib" data-find aria-label="단지 찾기">${I('find')}</button><button class="ib" data-info aria-label="안내">${I('info')}</button></div>`; };
const xOf = (k) => D.W.get(k) || D.X?.get(k);
// 네이버부동산에서 그 단지·그 평형의 매매 매물을 싼 순으로 여는 새 창 링크일 뿐, 값을 읽어 오지 않는다. 단지 번호가 없으면 네이버 검색
const naver = (x, t, c) => { const [no, ty] = NV[x.z] || []; return `<a class="${c}" target="_blank" rel="noopener noreferrer" href="${no ? `https://fin.land.naver.com/complexes/${no}?tab=article&amp;articleTradeTypes=A1&amp;articleSortingType=PRICE_ASC${ty?.[x.a] ? `&amp;articlePyeongTypeNumbers=${ty[x.a]}` : ''}` : `https://search.naver.com/search.naver?query=${encodeURIComponent([x.n.startsWith(x.dg) ? '' : x.dg, x.n, '매매'].filter(Boolean).join(' '))}`}">${no ? t : '네이버 검색'}</a>`; };
const card = (k, nv) => {
  const x = xOf(k), c = D.starId.has(k) && D.chg.get(k);
  return `<div class="cc ${nv === true ? 'nv' : ''}"><button class="sq ${x.min == null ? 'o' : ''}" data-x="${k}" aria-label="${esc(x.n)} 열기">${x.min == null ? `<span>${unseen(x) ? '확인<br>전' : '매물<br>없음'}</span>` : `<span>가장 싼</span><b class="${lg(x.min)}">${e2(x.min)}<small>억</small></b>`}</button><button data-x="${k}"><span class="n">${esc(x.n)}</span><span class="sub">${esc(gu(x.r))} · ${sz(x)}</span>${from(x) ? `<br><span class="sub">호가 <b class="ink">${from(x)}</b></span>` : x.min == null ? `<br><span class="sub">${none(x)}${x.run ? ` · ${mday(x.run)}` : ''}</span>` : ''}<br><span class="sub">${lately(x)}</span>${x.op ? `<br><span class="sub">${yr(x)}</span>` : ''}${c ? `<br><span class="tag">${esc(c)}</span>` : ''}</button>${star(k)}${nv === true ? naver(x, '네이버', 'nb') : ''}</div>`;
};
// 관심 단지 비교: 고르는 줄과 나란히 보는 표
const pickRow = (k) => {
  const x = D.W.get(k), i = S.wc.indexOf(k);
  return `<button class="row" data-w="${k}" aria-pressed="${i >= 0}"><span class="no" style="background:${i < 0 ? 'var(--soft2)' : CMP[i]};color:#141414">${i < 0 ? '' : '✓'}</span><span><span class="n">${esc(x.n)}</span><span class="sub">${esc(gu(x.r))} · ${sz(x)}</span></span><span class="r"><span class="v">${x.min == null ? '–' : `${e2(x.min)}<small>억</small>`}</span></span></button>`;
};
function table(xs) {
  const eok = (v, f) => (v == null ? '–' : f(v) + '억'), sub = (t) => (t ? `<small>${t}</small>` : '');
  const R = [['지금 호가', (x) => eok(x.min, e2) + sub(from(x))], ['가운데', (x) => eok(x.cnt ? x.med : null, ek) + sub(x.src && x.cnt && '직방')], ['매물', (x) => (x.cnt || 0) + '개' + sub(x.cnt ? x.src && '직방' : x.run && `직방 ${mday(x.run)}`)],
    ['최근 거래', (x) => (x.l || x.o ? `${e2((x.l || x.o).price)}억${sub(dot((x.l || x.o).date))}${x.l ? '' : sub('옛 집 거래')}` : '–')],
    ['차이', (x) => { const v = versus(x); return v ? `<span class="${cl(v.r)}">${pc(v.r, 1)}%</span>${sub(`${v.k} 거래보다`)}${v.d ? sub(dot(v.d)) : ''}` : '–'; }],
    ['전용·평', (x) => `${x.op && x.min == null ? sub('옛 집') : ''}${x.a}㎡${sub(x.py && x.py + '평')}`], ['준공', (x) => yr(x) || '–'], ['세대수', (x) => (x.hh ? x.hh.toLocaleString() : '–')]];
  return `<div class="ct"><table><thead><tr><td></td>${xs.map((x, i) => `<th scope="col"><i style="background:${CMP[i]}"></i>${esc(x.n)}</th>`).join('')}</tr></thead><tbody>${R.map(([n, f]) => `<tr><th scope="row">${n}</th>${xs.map((x) => `<td>${f(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// 단지마다 평형 하나씩: 조건에 맞는 평형 중 매물이 가장 많은 것
function reps(ok, count = (x) => x.cnt) {
  const per = new Map();
  for (const [k, x] of D.X) { const n = ok(x) ? count(x) : 0; if (n && !(per.get(x.z)?.n >= n)) per.set(x.z, { k, x, n }); }
  return [...per.values()];
}
function groupTop(g) {   // 묶음의 큰 단지: 매물·거래가 넉넉한 55~90㎡ 평형 먼저, 세대수 순
  const all = reps((x) => g.members.includes(x.r)), big = (a) => a.sort((p, q) => (q.x.hh || 0) - (p.x.hh || 0));
  const good = big(reps((x) => g.members.includes(x.r) && x.cnt >= 4 && x.tn >= 3 && x.a >= 55 && x.a <= 90)), seen = new Set(good.map((r) => r.x.z));
  return [...good, ...big(all.filter((r) => !seen.has(r.x.z)))];
}
function recommend(n) {   // 더 찾아보기: 내 지역·관심 지역, 관심 평형과 비슷한 크기, 예산 안 매물이 많은 순
  const B = budget(), fav = store.get('favGroups', []), my = new Set([S.mine, ...(Array.isArray(fav) ? fav : [])].flatMap((k) => D.home.groups.find((g) => g.key === k)?.members || []));
  const zs = new Set([...D.starId.keys()].map((k) => +k.split('|')[0])), as = [...D.W.values()].map((w) => w.a), near = (x) => as.some((a) => Math.abs(a - x.a) <= 15);
  return reps((x) => !zs.has(x.z) && x.a >= 59, (x) => (B == null ? x.cnt : inBudget(x, budget(x)))).sort((p, q) => my.has(q.x.r) - my.has(p.x.r) || near(q.x) - near(p.x) || q.n - p.n).slice(0, n).map((r) => r.k);
}

// ---------- 화면 ----------
const MET = { w1: ['1주', 'change1w', 2], w4: ['4주', 'change4w', 2], y1: ['1년', 'change52w', 1], y2: ['2년', 'change104w', 1] };
const CMP = ['#6F8BFF', '#FFC91F', '#FF7A6B', '#5FD6A8'];
const MF = [['cash', '모은 현금'], ['credit', '신용대출'], ['corp', '회사 대출'], ['income', '부부 연소득']];
// 예산 안 단지: 지도에 보이는 단지만 아래 목록에. 핀을 누르면 그 단지가 목록 맨 위로
const SIZE = { '': [40, 1e4], s: [50, 70], m: [70, 90], l: [90, 1e4] };
const ORD = { hh: (p, q) => (q.x.hh || 0) - (p.x.hh || 0), y: (p, q) => (q.x.y || 0) - (p.x.y || 0), min: (p, q) => p.x.min - q.x.min };
let fitAll = [], fitSeen = null, fitSel = null;   // fitSeen: 지도에 보이는 것(null이면 지도 없이 전부)
function fitCard({ k, x }, sel) {
  const v = versus(x);
  return `<div class="cc ${sel ? 'pick' : ''}"><button class="sq" data-x="${k}" aria-label="${esc(x.n)} 열기"><span>가장 싼</span><b class="${lg(x.min)}">${e2(x.min)}<small>억</small></b></button><button data-x="${k}"><span class="n">${esc(x.n)}</span><span class="sub">${[`${esc(gu(x.r))} ${esc(x.dg)}`, `<b class="ink">${size(x.a, x.py)}</b>`].join(' · ')}</span><br><span class="sub">${[yr(x), x.hh && `${x.hh.toLocaleString()}세대`, `매물 ${x.cnt}개`].filter(Boolean).join(' · ')}</span>${x.src ? `<br><span class="sub">호가 <b class="ink">${from(x)}</b></span>` : ''}<br><span class="sub">${lately(x)}</span>${v ? `<br><span class="sub">${v.k} 거래보다 <b class="${cl(v.r)}">${pc(v.r, 1)}%</b></span>` : ''}<span class="sub way" data-way="${k}"></span></button>${star(k)}</div>`;
}
function fitList() {
  const el = $('#fl'); if (!el) return;
  const ks = fitAll.filter((r) => !fitSeen || fitSeen.has(r.k)).sort(ORD[S.ord]), i = ks.findIndex((r) => r.k === fitSel); if (i > 0) ks.unshift(...ks.splice(i, 1));
  const show = ks.slice(0, S.fitN);
  el.innerHTML = `<div class="hr mid" style="margin:18px 0 12px"><h3 style="margin:0">${fitSeen ? '지도 안' : '모두'} <span class="lk">${ks.length.toLocaleString()}</span></h3>${seg('fo', [['hh', '큰 단지'], ['y', '새 집'], ['min', '싼 집']], S.ord)}</div>${ks.length ? `<div class="list">${show.map((r) => fitCard(r, r.k === fitSel)).join('')}</div>` : '<p class="sub pad">여기에는 없어요.</p>'}${ks.length > show.length ? '<button class="btn s" id="fm">더 보기</button>' : ''}`;
  if (fitSeen) for (const { k, x } of show) if (x.lat) kmap.walk(x.lat, x.lng).then((t) => { const w = $(`[data-way="${k}"]`, el); if (w && t) w.textContent = t; });
}
// 새벽 갱신이 빠진 자료의 꼬리표. 다 됐으면 없음. 새벽 작업이 30시간 넘게 없으면(맥미니가 꺼졌거나 못 올림) 이 기기 시계로 알아챈다
function late() {
  const s = D.steps; if (!s?.at) return '';
  const bad = s.list.filter((x) => x.bad), old = Date.now() - Date.parse(s.at) > 30 * 36e5, d = bad.map((x) => x.d).filter(Boolean).sort()[0];
  const t = old ? `${md(kst(Date.parse(s.at)))} 자료` : bad.length ? `${bad[0].n}${bad.length > 1 ? ` 외 ${bad.length - 1} ·` : ''}${d ? ` ${mday(d)}` : ''} 자료` : '';
  return t && `<button class="late" data-late>${t}</button>`;
}
const latePop = () => pop(`<h1 class="ph">자료 날짜</h1>${D.steps.list.map((x) => `<div class="ln"><b>${esc(x.n)}</b><span class="${x.bad ? 'tag' : 'sub'}">${x.d ? md(x.d) : '–'}</span></div>`).join('')}<button class="btn s" data-shut>닫기</button>`);
const V = {
  today() {
    const n = now(S.pick), a = S.pick === '서울' ? S.mine : S.pick, A = move(now(a).s4), B = move(now('서울').s4), p = (v) => pc(v / 100) + '%', R = D.home.rates, dm = n.dm;
    const say = (v) => (v > 0 ? '올라요' : v < 0 ? '내려요' : '그대로예요'), and = (v) => (v > 0 ? '오르고' : v < 0 ? '내리고' : '그대로고');
    const [, mo, d] = D.home.week.split('-').map(Number), today = kst(), pre = (D.sig['서울'].presales || []).filter((x) => x.receipt_end >= today).sort((x, y) => (x.receipt_begin < y.receipt_begin ? -1 : 1));
    return brand() + `<div class="hero">${late()}<button class="chg" data-mine>내 지역 바꾸기</button><p class="k">${mo}월 ${['첫', '둘', '셋', '넷', '다섯'][Math.ceil(d / 7) - 1]}째 주 집값</p><h1>${A === B ? `${esc(a)}도<br>서울도 ${say(A)}` : `${esc(a)}${batchim(a) ? '은' : '는'} ${and(A)}<br>서울은 ${say(B)}`}</h1>
<div class="seg" id="pk">${[S.mine, '서울', '경기남부'].map((k, i) => `<button data-k="${esc(k)}" class="${k === S.pick ? 'on' : ''}">${i ? '' : `<svg class="ms" viewBox="0 0 24 24">${PATHS.star}</svg>`}${esc(k)}</button>`).join('')}</div>
<div class="hr"><div><div class="big" style="margin-top:18px"><i>${n.s4 > 0 ? '▲' : n.s4 < 0 ? '▼' : ''}</i>${Math.abs(n.s4).toFixed(2)}<small>%</small></div><p class="k" style="margin-top:4px">최근 4주 동안</p></div><div class="hop">${face(mood(), 138)}</div></div><div id="hc"></div></div>
<div class="sheet"><div class="grab"></div><div class="t2"><div class="tile">지난주 집값<b class="${cl(n.s1)}">${p(n.s1)}</b>매주 금요일에 바뀌어요</div><div class="tile">전세 4주<b class="${cl(n.j4)}">${p(n.j4)}</b>지난주 ${p(n.j1)}</div></div>
${dm == null ? '' : `<div class="tile wide"><span>집을 사려는 사람이<b>${dm >= 110 ? '훨씬 많아요' : dm > 100 ? '조금 많아요' : dm >= 90 ? '조금 적어요' : '훨씬 적어요'}</b></span><span class="rt">점수 <span class="j sc">${dm}</span><br>100이 보통</span></div>`}
<h3>대출 <small>어느 지역이든 같아요</small></h3><div class="box"><div class="t2"><div>기준금리<div class="j rt32">${R.base.value.toFixed(2)}%</div><span class="sub">${+R.base.period.slice(4)}월</span></div><div>주택담보대출<div class="j rt32">${rate().toFixed(2)}%</div><span class="sub">${+R.mortgage.period.slice(4)}월${R.mortgagePrev ? ` · 전달보다 ${pc((R.mortgage.value - R.mortgagePrev.value) / 100)}%p` : ''}</span></div></div><button class="btn" data-t="money">얼마까지 살 수 있을까?</button></div>
<h3>청약 일정 <small>서울·경기남부</small></h3><div>${pre.map((x) => `<a class="ln" ${/^https:/.test(x.url || '') ? `href="${esc(x.url)}" target="_blank" rel="noopener"` : ''}><span><b>${esc(x.house_nm)}</b><br><span class="sub">${esc(x.region)} · ${(x.total_units || 0).toLocaleString()}세대${x.min_price ? ` · ${ek(x.min_price)}억부터` : ''}</span></span><span class="tag">${x.receipt_begin > today ? md(x.receipt_begin) + ' 시작' : md(x.receipt_end) + ' 마감'}</span></a>`).join('') || '<p class="sub">지금은 받고 있거나 곧 시작하는 청약이 없어요.</p>'}</div></div>`;
  },
  region() {
    const [, f, d] = MET[S.met], G = S.view === 'all', cmp = G && S.cmp;
    const src = G ? D.home.groups.map((g) => ({ k: g.key, to: g.key, sub: g.members.map(guShort).join('·'), v: g[f] })) : Object.entries(D.reg).filter(([l]) => l.startsWith('서울') === (S.view === 'seoul')).map(([l, x]) => ({ k: gu(l), to: groupOf(l).key, sub: x.med ? `84㎡ ${ek(x.med)}억` : '', v: x[S.met] }));
    const r = src.filter((x) => x.v != null).sort((a, b) => b.v - a.v), none = src.filter((x) => x.v == null), mx = Math.max(...r.map((x) => Math.abs(x.v))) || 1, t = r[0];
    return brand() + `<div class="map" id="mp">${map(VB[S.view])}<div class="mseg">${seg('vw', [['all', '전체'], ['seoul', '서울'], ['gg', '경기남부']], S.view)}</div></div>
<div class="sheet"><div class="grab"></div><div class="hr mid"><h1 class="t25"><span class="lk">${esc(t.k)}</span>${batchim(t.k) ? '이' : '가'} ${t.v > 0 ? '가장 많이 올랐어요' : t.v < 0 ? '가장 적게 내렸어요' : '그대로예요'}</h1>${G ? `<button class="chip ${cmp ? 'on' : ''}" id="cb">${cmp ? '닫기' : '비교'}</button>` : ''}</div>
<div class="tabs" id="mt">${Object.entries(MET).map(([k, v]) => `<button data-k="${k}" class="${k === S.met ? 'on' : ''}">${v[0]}</button>`).join('')}</div>
<div class="list">${cmp ? '<p class="sub pad">4곳까지 골라 겹쳐 봐요</p>' : ''}${r.map((x, i) => { const q = cmp ? S.cmp.indexOf(x.k) : -1, top = !i && !cmp; return `<button class="row ${top ? 'top' : ''}" data-g="${esc(x.to)}"><span class="no" ${cmp ? `style="background:${q < 0 ? 'var(--soft2)' : CMP[q]};color:#141414"` : ''}>${cmp ? (q < 0 ? '' : '✓') : i + 1}</span><span><span class="n">${esc(x.k)}</span><span class="sub">${esc(x.sub)}</span></span><span class="r"><span class="v ${cl(x.v)}">${pc(x.v, d)}<small>%</small></span><span class="m ${cl(x.v)}"><i style="width:${Math.abs(x.v) / mx * 100}%"></i></span></span>${top ? face(x.v > 0 ? 'up' : x.v < 0 ? 'down' : 'base', 68) : ''}</button>`; }).join('')}${none.map((x) => `<button class="row" data-g="${esc(x.to)}"><span class="no off"></span><span class="n">${esc(x.k)}</span><span class="sub">자료 모으는 중</span></button>`).join('')}</div></div>`;
  },
  group() {
    const g = D.home.groups.find((x) => x.key === S.g), main = g.change52w ?? g.change13w, L = line(g.members), ok = need(D.X, loadComplexes), top = ok ? groupTop(g) : [], shown = top.slice(0, S.all || 7);
    S.vb = ok ? box(top.slice(0, 7).map((r) => r.x)) : VB[g.city === '서울' ? 'seoul' : 'gg']; S.top = top.slice(0, 7);
    return bar(g.key) + `<div class="map s" id="mp">${map(S.vb, g)}</div><div class="sheet"><div class="grab"></div><div class="blue"><div class="peek">${face(g.change4w > 0 ? 'up' : 'down', 92)}</div><p><b>${g.change52w != null ? '1년 새 집값' : '최근 석 달 집값'}</b></p><div class="big" style="font-size:62px;margin-top:4px">${pc(main, 1)}<small>%</small></div><p style="margin-top:8px">1주 <b>${pc(g.change1w)}%</b> · 4주 <b>${pc(g.change4w)}%</b>${g.change104w != null ? ` · 2년 <b>${pc(g.change104w, 1)}%</b>` : ''}</p></div>
${L ? `<h3>${L.length >= 104 ? '2년' : `${L.length - 1}주`} 흐름 <small>점선은 서울 전체</small></h3><div class="fig" id="gl"></div>` : ''}
<h3>구별로 보면 <small>최근 4주</small></h3><div class="gu">${g.members.map((m) => { const r = D.reg[m]; return `<div class="tile">${esc(gu(m))}<b class="${cl(r?.w4)}">${pc(r?.w4)}%</b>${r?.med ? `84㎡ ${ek(r.med)}억` : ''}</div>`; }).join('')}</div>
<h3>단지 <small>${ok ? `모은 단지 ${top.length}곳, 큰 단지부터` : ''}</small></h3>${ok ? `<div class="list">${shown.map(({ k, x }, i) => `<button class="row" data-x="${k}"><span class="no">${i + 1}</span><span><span class="n">${esc(x.n)}</span><span class="sub">${esc(gu(x.r))} · ${sz(x)} · ${x.src ? from(x) : x.min == null ? none(x) : `매물 ${x.cnt}개`}</span></span><span class="r"><span class="v">${x.min == null ? '–' : `${e2(x.min)}<small>억</small>`}</span><span class="sub">${x.l || !x.o ? '최근 거래' : '옛 집 거래'} ${x.l || x.o ? e2((x.l || x.o).price) + '억' : '없음'}</span></span></button>`).join('')}</div>${top.length > shown.length ? '<button class="btn s" id="ga">단지 더 보기</button>' : ''}` : wait()}</div>`;
  },
  star() {
    const ready = need(jobs.starsOk, () => starsReady().then(() => { jobs.starsOk = true; })), more = need(D.X, loadComplexes);
    const ks = [...D.W.keys()].sort((a, b) => D.chg.has(b) - D.chg.has(a)), nc = ks.filter((k) => D.chg.has(k)).length, yday = D.chgAt && D.chgRun >= kst(Date.now() - 864e5) && Date.parse(D.chgRun) - Date.parse(D.chgAt) <= 864e5;
    return brand() + `<div class="hero pb"><div class="hr mid"><div>${nc ? `<p class="k">${yday ? '어제' : md(D.chgAt || D.chgRun)} 이후</p>` : ''}<h1 class="t33">${!ready ? '불러오는<br>중이에요' : !ks.length ? '별을 눌러<br>단지를 모아요' : nc ? `${nc}곳이<br>바뀌었어요` : '지난번과<br>똑같아요'}</h1></div><div class="hop">${face(!ks.length ? 'find' : nc ? 'star' : 'base', 126)}</div></div></div>
<div class="sheet"><div class="grab"></div><div class="hr mid"><h1 class="t23">관심 단지 <span class="lk">${ks.length}</span></h1>${seg('sm', [['', '목록'], ['1', '지도']], S.smap ? '1' : '')}</div>
${S.smap ? '<div id="wm"></div>' : `<div class="hr mid" style="margin-top:14px"><button class="add" style="margin:0" data-find>${I('find')}${ks.length > 1 ? '역이나 단지 추가' : '역이나 단지 이름으로 추가'}</button>${ks.length > 1 ? `<button class="chip ${S.wc ? 'on' : ''}" id="wb">${S.wc ? '닫기' : '비교'}</button>` : ''}</div>`}${PUB ? `<button class="unsent" data-mac ${macStars.wait() ? '' : 'hidden'}>보낼 별 ${macStars.wait()}개</button>` : ''}<div class="list" style="margin-top:14px">${ks.map(S.wc && !S.smap ? pickRow : (k) => card(k, true)).join('') || (ready ? '<p class="sub pad">아직 모은 단지가 없어요.</p>' : '')}</div><div id="rq"></div>${PUB ? `<button class="mac" data-mac>${macStars.label()}</button>` : ''}
<h3>더 찾아보기</h3><div class="list">${PUB ? '' : `<button class="row go" data-go><span class="no">${I('train')}</span><span class="n">출퇴근으로 찾기</span>${I('next')}</button>`}${ready && more ? recommend(3).map(card).join('') : wait()}</div></div>`;
  },
  home() {
    const x = D.det.get(S.x);
    if (!need(x, () => loadDetail(S.x))) { const q = xOf(S.x); return bar(q?.n || '') + `<div class="hero pb"><p class="k">&nbsp;</p><h1 class="t33">불러오는<br>중이에요</h1></div><div class="sheet"><div class="grab"></div>${wait('key')}</div>`; }
    const k = x.k, m = S.m, B = budget(x), n = inBudget(x, B), y = hasMoney() && x.min != null ? buy(m, x.min, x.m2, dealt(x)) : null, T = x.t.slice().reverse(), last = x.l, was = !x.l && x.o, v = versus(x), sim = D.sim.get(k);
    const fact = [`${gu(x.r)} ${x.dg}`, yr(x), x.hh && `${x.hh.toLocaleString()}세대`].filter(Boolean).join(' · ');
    return bar(x.n, star(k)) + `<div class="hero pb"><p class="k">${esc(fact)}</p>${x.as.length > 1 ? `<div class="ars" id="as">${x.as.map(([a, py, n]) => `<button data-k="${x.z}|${a}" class="${a === x.a ? 'on' : ''}">${n ? '' : x.op ? '옛 집 ' : ''}${size(a, py)}</button>`).join('')}</div>` : ''}<div class="hr" style="margin-top:14px"><div><p class="lab">${x.min != null ? '가장 싼 매물' : unseen(x) ? '매물 확인 전' : '직방 매물 없음'}${x.as.length > 1 || !(x.cnt || x.min != null || x.t.length || last || x.o) ? '' : ` · ${sz({ ...x, py: x.as[0]?.[1] })}`}</p>${x.min != null || last ? `<div class="big ${lg(x.min ?? last.price)}" style="margin-top:8px">${e2(x.min ?? last.price)}<small>억</small></div>` : ''}${x.min == null && last ? `<p class="k" style="margin-top:6px">${dot(last.date)} 최근 거래</p>` : from(x) ? `<p class="k" style="margin-top:6px">${from(x)}</p>` : ''}</div>${face('key', 118)}</div></div>
<div class="sheet"><div class="grab"></div><div class="t3"><div class="tile">${was ? '옛 집 거래' : '최근 거래'}${((t) => `<b class="${t ? lg(t.price) : ''}">${t ? e2(t.price) + '억' : '–'}</b>${t ? `${dot(t.date)}${t.floor != null ? ` · ${t.floor}층` : ''}` : '거래 없음'}`)(last || was)}${x.tr != null ? `<small>석 달 가운데 ${ek(x.tr)}억</small>` : ''}</div><div class="tile">지금 호가<b class="${lg(x.min)}">${x.min != null ? e2(x.min) + '억' : '–'}</b>${x.src ? `${from(x)}<small>직방 ${x.zmin != null ? `${e2(x.zmin)}억 · ${x.cnt}개` : unseen({ ...x, min: null }) ? '확인 전' : '매물 없음'}${x.run ? ` · ${mday(x.run)}` : ''}</small>` : `${x.min == null ? none(x) : `매물 ${x.cnt}개`}${x.min != null && x.med > x.min ? `<small>가운데 ${ek(x.med)}억</small>` : ''}${x.run ? `<small>${mday(x.run)}${x.min == null ? '' : ' 직방'}</small>` : ''}${x.alt ? `<small>${esc(x.alt.source)} ${e2(x.alt.price)}억 · ${mday(x.alt.date)}</small>` : ''}`}</div><div class="tile">${v ? v.k : x.tr == null && last ? '최근' : '석 달'} 거래보다<b class="${cl(v?.r)}">${v ? pc(v.r, 1) + '%' : '–'}</b>${!v ? (x.min == null ? (unseen(x) ? '확인 전' : '매물 없음') : '거래 없음') : `${won2(Math.abs(x.min - v.p))} ${x.min >= v.p ? '높음' : '낮음'}${v.d ? `<small>${dot(v.d)}</small>` : ''}`}</div></div>
${x.min == null ? '' : y ? `<h3>이 집을 사면 <small>예산 안 매물 ${n ? `${x.asks ? '' : '약 '}${n}개` : '0개'}</small></h3><p class="lim">주담대 한도 <b>${ek(y.max)}억</b>${dealt(x) == null ? '' : ` · ${x.tr != null ? '석 달 가운데 ' + ek(x.tr) : '최근 거래 ' + e2(dealt(x))}억`}</p><button class="buy" data-t="money"><span>주담대<b>${ek(y.L)}억</b></span><span>매달<b>${Math.round(y.mo).toLocaleString()}만</b></span><span>${y.s > 0 ? '더 필요한 돈' : y.s < 0 ? '남는 돈' : '세금·중개비'}<b>${won(y.s ? Math.abs(y.s) : cost(x.min, firstMax(m), x.m2))}</b></span></button>` : '<h3>이 집을 사면</h3><button class="btn" data-t="money" style="margin-top:0">내 돈 넣어 보기</button>'}
<div class="hr mid" style="margin:28px 0 8px"><div><h3 style="margin:0">${x.old ? '옛 집 거래 추이' : '실거래가 추이'}</h3><span class="sub" id="tc"></span></div>${seg('yr', [[1, '1년'], [2, '2년'], [5, '5년'], [10, '10년']], S.yr)}</div><div class="fig" id="dc" style="height:230px"></div><div class="dcap" id="dt" hidden></div>
${T.length ? `<h3>${x.old ? '옛 집 거래' : '최근 실거래'}</h3>` : ''}<div>${T.slice(0, S.more ? 30 : 3).map((t) => `<div class="ln"><span class="sub">${dot(t.date)}${t.floor != null ? ` · ${t.floor}층` : ''}${t.direct ? ' <span class="tag">직거래</span>' : ''}${t.old && !x.old ? ' <span class="tag">옛 집</span>' : ''}</span><b class="j t19">${e2(t.price)}억</b></div>`).join('')}</div>${T.length > 3 ? `<button class="btn s" id="mr">${S.more ? '접기' : '거래 더 보기'}</button>` : ''}
${x.list?.length ? `<h3>지금 매물 <small>${x.src ? '직방 ' : ''}${x.list.length}개</small></h3><div class="ask">${x.list.map((a) => `<span class="${B != null && a.price <= B ? 'in' : ''}"><b class="j">${e2(a.price)}억</b>${a.floor ? `${esc(a.floor)}${/층$/.test(a.floor) ? '' : '층'}` : ''}</span>`).join('')}</div>` : ''}
${x.lat ? `<h3>위치 <small id="stn"></small></h3><div class="map xs" id="mp" role="button" tabindex="0" aria-label="지도 크게 보기" data-big></div><div class="t3 go" style="margin-top:10px">${[['map', '카카오맵'], ['to', '길찾기']].map(([t, l]) => `<a class="btn s" style="margin:0" target="_blank" rel="noopener" href="https://map.kakao.com/link/${t}/${encodeURIComponent(x.n)},${x.lat},${x.lng}">${l}</a>`).join('')}${naver(x, '네이버 매물', 'btn s')}</div>` : naver(x, '네이버 매물', 'btn s')}
${sim?.length ? `<h3>비슷한 가격, 다른 동네</h3><div class="hs">${sim.slice(0, 8).map((q) => `<button data-x="${q.zid}|${q.area}"><b class="j">${e2(q.min)}억</b><span class="n">${esc(shortName(q.name, q.dong))}</span><span class="sub">${esc(gu(q.region || ''))} · ${size(q.area, D.X?.get(`${q.zid}|${q.area}`)?.py)}</span></button>`).join('')}</div>` : ''}</div>`;
  },
  go() { return bar('출퇴근으로 찾기') + (D.commute ? D.commute.view() : wait('find')); },
  money() {
    const m = S.m, opt = (id, l, o, v) => `<div class="rw"><b>${l}</b>${seg(id, o, v)}</div>`;
    return brand() + `<div class="hero pb" id="mh"></div><div class="sheet"><div class="grab"></div><div class="t2" id="mt2"></div><div style="padding:14px 4px 0">${MF.map(([k, n]) => `<button class="mr" data-pad="${k}"><b>${n}</b><span class="tag" id="g-${k}" hidden></span><span class="mv j" id="o-${k}"></span>${I('next')}</button>` + (k === 'corp' ? `<div id="yw" class="in" ${m.corp ? '' : 'hidden'}>${opt('ys', '회사 대출 갚는 기간', [[5, '5년'], [10, '10년']], m.yrs)}<label class="rw"><b>회사 대출 금리</b><span class="cb"><input id="cpr" inputmode="decimal" autocomplete="off" maxlength="5" value="${corpRate(m).toFixed(2)}" aria-label="회사 대출 금리(%)">%</span></label></div>` : '')).join('')}${opt('fs', '생애 첫 집', [[1, '네'], [0, '아니요']], +m.first)}${m.first ? opt('yg', '만 40세 미만', [[1, '네'], [0, '아니요']], +m.young) : ''}</div><button class="btn" data-fit id="fb">이 예산으로 단지 보기</button></div>`;
  },
  fit() {
    const ok = need(D.X && jobs.starsOk, () => Promise.all([loadComplexes(), starsReady().then(() => { jobs.starsOk = true; })])), [lo, hi] = SIZE[S.size];
    fitAll = ok ? reps((x) => x.a >= lo && x.a < hi && x.min <= budget(x), (x) => inBudget(x, budget(x))) : [];
    return bar('예산 안 단지') + `<div class="hero pb"><div class="hr"><div><p class="k">내 돈으로 살 수 있는</p><div class="big" style="font-size:52px;margin-top:4px">${ok ? fitAll.length.toLocaleString() : '…'}<small>곳</small></div></div>${face(fitAll.length || !ok ? 'find' : 'think', 76)}</div>${seg('fz', [['', '전체'], ['s', '59㎡쯤'], ['m', '84㎡쯤'], ['l', '더 큰 집']], S.size)}</div><div class="sheet"><div class="grab"></div>${ok ? '<div class="kw fm" id="fmap"></div><div id="fl"></div>' : wait()}</div>`;
  },
};

// 단지 자료. k = '단지번호|평형'(평형을 비우면 84㎡에 가까운 평형으로 서버가 고른다)
async function loadDetail(k) {
  const [z, a] = k.split('|'), d = await get(`/api/watch/z${z}/detail${a ? `?area=${a}` : ''}`);
  await lowsReady();
  if (!jobs.starsOk) await starsReady().then(() => { jobs.starsOk = true; });
  const asks = d.asks?.filter((q) => !odd(q.price, d.askMedian)), key = `${z}|${d.area}`;
  const x = withLow({ k: key, z: +z, a: d.area, n: shortName(d.name, d.dong), r: d.region, dg: d.dong || '', hh: d.households, y: d.built, op: d.opens, o: d.oldTrade || null, lat: d.lat, lng: d.lng, ...(asks ? { min: asks[0]?.price ?? null } : lowest(d.askMin, d.askMedian, d.askBins)), med: d.askMedian, cnt: asks ? asks.length : d.askCount || 0, tr: d.tradeMedian, l: d.lastTrade, m2: d.m2, tn: d.tradeCount, gap: d.gap, bins: d.askBins, asks: asks?.map((q) => q.price), list: asks, t: d.trades || [], old: !!d.trades?.length && d.trades.every((t) => t.old), run: d.askingRun,
    as: d.areas.filter((q) => q.asks || q.trades || q.area === d.area).map((q) => [q.area, q.py, q.asks]) });
  D.det.set(k, x); D.det.set(key, x);
  if (x.med != null) Promise.all([get(`/api/similar?complex=z${z}&area=${d.area}`), loadComplexes()]).then(([s]) => { D.sim.set(key, (s.items || []).map((q) => ({ ...q, min: D.X.get(`${q.zid}|${q.area}`)?.min ?? q.askMedian }))); if (S.tab === 'home' && D.det.get(S.x) === x) draw(1); }).catch(() => {});
}

// 내 돈 머리와 숫자(숫자판에서 바꿔도 화면이 튀지 않게 따로 그린다)
function drawMoney() {
  const m = S.m, on = hasMoney(), a = on && afford(m), P = [[m.cash, '현금', '#fff'], [m.credit, '신용', 'rgba(255,255,255,.62)'], [m.corp, '회사', 'rgba(255,255,255,.36)'], [a.L, '주담대', 'var(--pop)']].filter((p) => p[0]), t = P.reduce((q, p) => q + p[0], 0) || 1;
  $('#mh').innerHTML = on ? `<p class="k">내 돈으로 살 수 있는 집값</p><div class="hr"><div class="big" style="font-size:82px;margin-top:12px">${ek(a.p)}<small>억</small></div>${face('think', 118)}</div><div class="stack">${P.map((p) => `<i style="width:${p[0] / t * 100}%;background:${p[2]}"></i>`).join('')}</div><div class="key">${P.map((p) => `<span><i style="background:${p[2]}"></i>${p[1]} ${ek(p[0])}억</span>`).join('')}</div>${a.p >= 135000 && a.p <= 150000 ? '<div class="edge"><b>15억</b> 넘으면 주담대 6억 → 4억</div>' : ''}`
    : `<div class="hr mid"><h1 class="t33">얼마까지<br>살 수 있을까?</h1>${face('think', 118)}</div><button class="btn w" data-pad="cash">모은 현금 넣기</button>`;
  for (const [k] of MF) { const o = $('#o-' + k); o.textContent = m[k] ? man(m[k]) : k === 'cash' && on ? '0원' : '넣기'; o.classList.toggle('off', !m[k]); }
  const g = $('#g-credit'); g.hidden = m.credit <= 10000; g.textContent = '1년 뒤 구입';   // 신용대출 1억 초과: 받은 뒤 1년 규제지역 구입 제한
  $('#yw').hidden = !m.corp; $('#fb').hidden = !on; $('#mt2').hidden = !on;
  if (on) $('#mt2').innerHTML = `<button class="tile" data-det="mo">매달 갚을 돈<b>${Math.round(a.mo + a.mc + a.mk).toLocaleString()}만원</b>자세히</button><button class="tile" data-det="tax">세금·중개비<b>${won(a.c)}${a.c >= 10000 ? '' : '원'}</b>자세히</button>`;
}

function draw(keep) {
  const s = $('#s-' + S.tab), y = s.scrollTop;
  document.querySelectorAll('.scr').forEach((e) => { e.classList.toggle('on', e === s); if (e !== s) e.innerHTML = ''; });
  s.innerHTML = V[S.tab](); s.scrollTop = keep ? y : 0;
  const root = { group: 'region', home: { star: 'star', go: 'star', fit: 'money' }[S.prev] || 'region', go: 'star', fit: 'money' }[S.tab] || S.tab;
  $('#nav').innerHTML = [['today', '오늘'], ['region', '지역'], ['star', '관심'], ['money', '내 돈']].map(([k, n]) => `<button data-t="${k}" class="${k === root ? 'on' : ''}" ${k === root ? 'aria-current="page"' : ''}>${I(k)}${n}${k === 'star' && root !== 'star' && D.chg.size && localStorage.getItem('chgSeen') !== D.chgRun ? '<i class="nd"></i>' : ''}</button>`).join('');
  $('#icon').href = 'data:image/svg+xml,' + encodeURIComponent(LOGO[mood()]);
  after[S.tab]?.();
  const cp = $('#cmp'), on = S.tab === 'region' && S.cmp?.length, wc = S.tab === 'star' && !S.smap && S.wc?.length > 1; cp.hidden = !on && !wc;
  for (const [t, v] of [['region', on], ['star', wc]]) if (!v) $('#s-' + t).style.paddingBottom = '';
  cp.classList.toggle('go', !!wc);
  if (wc) { cp.innerHTML = `<button class="btn" data-cw>${S.wc.length}곳 비교하기</button>`; $('#s-star').style.paddingBottom = cp.offsetHeight + 108 + 'px'; }
  if (on) {
    const L = S.cmp.map((k) => line(D.home.groups.find((g) => g.key === k).members)), n = Math.min(...L.filter(Boolean).map((l) => l.length));
    cp.innerHTML = `<div class="key">${S.cmp.map((k, i) => `<span><i style="background:${CMP[i]}"></i>${esc(k)}</span>`).join('')}</div><div class="fig"></div>`;
    if (isFinite(n)) lines($('.fig', cp), L.flatMap((l, i) => (l ? [{ v: l.slice(-n).map((v) => v / l.at(-n) * 100), c: CMP[i] }] : [])), n >= 104 ? '2년 전' : `${n - 1}주 전`);
    $('#s-region').style.paddingBottom = cp.offsetHeight + 108 + 'px';   // 고정된 그래프(아래 92px)에 마지막 줄이 가리지 않게
  }
}
const after = {   // 그린 뒤에 크기를 재야 하는 것(그래프·지도 이름표)
  today: heroLine, money: drawMoney,
  region() {
    const n = MET[S.met][2], to = (l) => esc(groupOf(l).key), num = (v) => (v == null ? '–' : pc(v, n));
    if (S.view === 'all') return pins('#mp', VB.all, D.home.groups.filter((g) => PIN[g.key]).map((g) => ({ x: PIN[g.key][0], y: PIN[g.key][1], g, v: g[MET[S.met][1]] })), (a, i, st) => `<button class="pin" style="${st}" data-g="${esc(a.g.key)}">${esc(a.g.key)}<b class="${cl(a.v)}">${num(a.v)}</b></button>`);
    pins('#mp', VB[S.view], GEO.filter((g) => D.reg[g.l] && g.l.startsWith('서울') === (S.view === 'seoul')).map((g) => ({ x: g.c[0], y: g.c[1], l: g.l, v: D.reg[g.l][S.met] })), (a, i, st) => (S.view === 'gg' ? `<button class="pin" style="${st}" data-g="${to(a.l)}">${esc(gu(a.l))}<b class="${cl(a.v)}">${num(a.v)}</b></button>` : `<button class="gl" style="${st}" data-g="${to(a.l)}">${esc(gu(a.l).replace(/(..)구$/, '$1'))}<b>${num(a.v)}</b></button>`));
  },
  group() {
    pins('#mp', S.vb, S.top.filter((r) => r.x.lat).map((r) => { const [x, y] = project(r.x.lat, r.x.lng); return { x, y, k: r.k, n: r.x.n }; }), (a, i, st) => drop(a.k, a.n, i, st));
    const L = line(D.home.groups.find((x) => x.key === S.g).members), sl = line(['서울']); if (!L) return;
    const s = sl.slice(-L.length); lines($('#gl'), [{ v: s.map((v) => v / s[0] * 100), c: 'var(--sub)', w: 3, dash: 1 }, { v: L, c: 'var(--link)', w: 5, fill: 1 }], L.length >= 104 ? '2년 전' : `${L.length - 1}주 전`, 1);
  },
  star() {
    if (D.chgRun) localStorage.setItem('chgSeen', D.chgRun);
    if (S.smap) loadComplexes().then(() => { const el = $('#wm'); if (el) kmap.watch(el); }, () => {});
    if (!PUB) kmap.requests($('#rq'));
  },
  home() {
    const x = D.det.get(S.x); if (!x) return; dots(x);
    $('#as .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (x.lat) kmap.mini($('#mp'), x).then((st) => { if (st && $('#stn')) $('#stn').textContent = st; }).catch(() => {   // 카카오 지도를 못 받으면 지역 지도로
      const [a, b] = project(x.lat, x.lng), vb = [a - 45, b - 24, 90, 42], el = $('#mp'); if (!el || D.det.get(S.x) !== x) return; el.removeAttribute('data-big'); el.innerHTML = map(vb); pins('#mp', vb, [{ x: a, y: b }], (q, i, st) => `<span class="pin" style="${st}">${esc(x.n)}</span>`); });
  },
  fit() {
    const el = $('#fmap'); if (!el) return; fitList();
    const mine = D.home.groups.find((g) => g.key === S.mine).members;
    kmap.fit(el, fitAll.filter((r) => r.x.lat).map(({ k, x }) => ({ k, lat: x.lat, lng: x.lng, min: x.min, mine: mine.includes(x.r) })), (seen, sel) => { if (fitSeen && sel === fitSel && seen.size === fitSeen.size && [...seen].every((k) => fitSeen.has(k))) return; const picked = sel && sel !== fitSel; fitSeen = seen; fitSel = sel; S.fitN = 10; fitList(); if (picked) { const s = $('#s-fit'); s.scrollTo({ top: $('#fmap').getBoundingClientRect().top + s.scrollTop - 74, behavior: 'smooth' }); } })
      .catch(() => { fitSeen = null; const e = $('#fmap'); if (e) e.hidden = true; fitList(); });
  },
  go() { D.commute?.after(); },
};
// 큰 지도: 이 단지 + 비슷한 가격 단지
function bigMap() {
  const x = D.det.get(S.x); if (!x) return;
  kmap.big([{ k: x.k, n: x.n, lat: x.lat, lng: x.lng, price: x.min, sub: `${gu(x.r)} · ${x.a}㎡`, base: true }, ...(D.sim.get(x.k) || []).map((q) => ({ k: `${q.zid}|${q.area}`, n: shortName(q.name, q.dong), lat: q.lat, lng: q.lng, price: q.min, sub: `${gu(q.region || '')} · ${q.area}㎡` }))]);
}

// ---------- 아래에서 올라오는 창 ----------
const pop = (h) => { $('#dim').innerHTML = `<div class="pop" role="dialog" aria-modal="true">${h}</div>`; $('#dim').hidden = false; sync(); };
const shut = () => { $('#dim').hidden = true; $('#dim').innerHTML = ''; sync(); };
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, 3200); };
function pad(k) {   // 숫자판(만원 단위). 처음 누르는 숫자는 있던 값을 지우고 새로 쓴다
  let v = S.m[k] || 0, fresh = true;
  pop(`<p class="sub pt">${MF.find((f) => f[0] === k)[1]}</p><div class="pv j" id="pv" aria-live="polite"></div><div class="pc">${[['1억', 10000], ['1,000만', 1000], ['100만', 100]].map(([n, a]) => `<button data-add="${a}">+${n}</button>`).join('')}</div><div class="kp">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'b'].map((d) => `<button data-d="${d}" ${d === 'b' ? 'aria-label="지우기"' : ''}>${d === 'b' ? '←' : d}</button>`).join('')}</div><button class="btn" data-ok style="margin-top:12px">확인</button>`);
  const set = (n) => { if (n <= 9999999) v = n; $('#pv').textContent = man(v); $('#pv').style.opacity = v ? 1 : .35; };
  set(v);
  $('#dim .pop').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('ok' in d) { S.m[k] = v; if (k !== 'cash' && S.m.cash == null) S.m.cash = 0; saveMoney(); shut(); return draw(1); }
    if (d.add) set(v + +d.add); else if (d.d === 'b') set(Math.floor(v / 10)); else if (d.d) set(+((fresh ? '' : String(v || '')) + d.d));
    fresh = false;
  };
}
function breakdown(t) {
  const m = S.m, a = afford(m), p = a.p, tax = p * taxRate(p);
  const R = (t === 'mo' ? [['주담대', a.mo, `${ek(a.L)}억 · ${rate()}% · 30년`], ['신용대출', a.mc, `이자만 · ${(rate() + 1).toFixed(2)}%`], ['회사 대출', a.mk, `${m.yrs}년 나눠 갚기 · ${corpRate(m).toFixed(2)}%`]]
    : [['취득세', tax, `집값의 ${(taxRate(p) * 100).toFixed(1)}%`], ['지방교육세', tax * .1, '취득세의 10%'], ['생애 첫 집 할인', -firstCut(p, firstMax(m)), `최대 ${firstMax(m)}만원`], ['중개비', p * feeRate(p) * 1.1, '상한 요율 · 부가세 포함'], ['등기 등', p * .003, '어림한 값']]).filter((r) => Math.round(r[1]));
  pop(`<h1 class="ph">${t === 'mo' ? '매달 갚을 돈' : '세금·중개비'}</h1>${R.map((r) => `<div class="ln"><span><b>${r[0]}</b><br><span class="sub">${r[2]}</span></span><b class="j t21">${r[1] < 0 ? '−' : ''}${Math.abs(Math.round(r[1])).toLocaleString()}만</b></div>`).join('')}<div class="ln"><b>모두</b><b class="j t27 lk">${Math.round(R.reduce((s, r) => s + r[1], 0)).toLocaleString()}만원</b></div><button class="btn s" data-shut>닫기</button>`);
}
const pickMine = () => pop(`<h1 class="ph">내 지역을 골라 주세요</h1><div class="list" style="margin:0 -20px">${D.home.groups.map((g) => `<button class="row two" data-pickmine="${esc(g.key)}"><span><span class="n">${esc(g.key)}</span><span class="sub">${esc(g.members.map(guShort).join('·'))}</span></span>${g.key === S.mine ? '<span class="tag">지금 내 지역</span>' : ''}</button>`).join('')}</div>`);
let installEvt = null; window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function macPop() {   // 공개판: 별을 보낼 내 맥미니 주소(이 기기에만 저장)
  pop(`<h2 class="mt">맥미니 연결</h2><input class="srch" id="ma" type="text" inputmode="url" enterkeyhint="done" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="https://…ts.net" aria-label="맥미니 주소" value="${esc(macStars.addr() || '')}"><button class="btn" id="mk">저장</button>${macStars.addr() ? '<button class="btn s" id="mo">연결 끊기</button>' : ''}`);
  const save = async () => ((await macStars.set($('#ma').value).catch(() => false)) ? shut() : toast('주소를 확인해 주세요'));
  $('#mk').onclick = save; $('#ma').onkeydown = (e) => { if (e.key === 'Enter') save(); };
  if ($('#mo')) $('#mo').onclick = () => { macStars.off(); shut(); };
}
async function info(first) {
  const f = await get('/api/freshness').catch(() => ({})), iOS = /iPhone|iPad/.test(navigator.userAgent), day = (d) => (d ? `(${+d.slice(5, 7)}.${+d.slice(8, 10)})` : '');
  pop(`<div class="top"><span class="tagw">${first ? '처음 오셨나요?' : '안내'}</span><button class="ib x" data-shut aria-label="닫기">${I('x')}</button>${face('hi', 150)}</div><h1>집값이 어디로 가는지<br><span class="lk">숫자 하나로</span> 보여 줘요</h1>${[['오늘 흐름부터 봐요', '내 지역과 서울이 오르는지 내리는지 나와요.'], ['지도에서 지역을 골라요', '빨강은 오른 곳, 파랑은 내린 곳이에요.'], ['별을 눌러 단지를 모아요', '새 매물과 새 거래가 생기면 알려 줘요.'], ...(standalone() ? [] : [['홈 화면에 추가해요', iOS ? '공유 버튼을 누르고 ‘홈 화면에 추가’를 골라요.' : '브라우저 메뉴에서 ‘홈 화면에 추가’를 골라요.']])].map((a, i) => `<div class="step"><i>${i + 1}</i><span><b>${a[0]}</b><span class="sub">${a[1]}</span></span></div>`).join('')}
${installEvt && !standalone() ? '<button class="btn s" data-install style="margin-top:20px">홈 화면에 추가</button>' : ''}<button class="btn" ${first ? 'data-mine' : 'data-shut'} style="margin-top:${installEvt ? 10 : 24}px">${first ? '내 지역 고르기' : '닫기'}</button>
${PUB || first ? '' : `<details class="csv"><summary>네이버 등 다른 출처 최저가 넣기</summary><input type="file" id="csvFile" accept=".csv,text/csv"><div class="t2"><button class="btn s" id="csvGo">올리기</button><a class="btn s" href="/api/manual-csv" download>양식 받기</a></div><p class="sub" id="csvMsg"></p></details>`}
<p class="sub" style="margin-top:16px">자료: 한국부동산원${day(D.home.week)}, 국토교통부${day(f.molit?.at && kst(Date.parse(f.molit.at)))}, 직방${day(f.asking?.run)}, 한국은행, 청약홈. 지도 경계: 통계청. 공개 통계와 매물 정보를 모아 보여 주며 투자 조언이 아니에요. ${PUB ? '관심 단지와 ' : ''}내 돈은 이 기기에만 저장돼요.</p>`);
  store.set('guideSeen', 1);
}
async function uploadCsv() {
  const f = $('#csvFile').files[0], m = $('#csvMsg'); if (!f) { m.textContent = '파일을 골라 주세요.'; return; }
  const buf = await f.arrayBuffer(); let body; try { body = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { body = new TextDecoder('euc-kr').decode(buf); }   // 엑셀이 옛 한글 방식으로 저장한 파일
  const d = await fetch('/api/manual-csv', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body }).then((r) => r.json()).catch(() => ({ error: '연결이 안 돼요' }));
  if (d.error) { m.textContent = `못 올렸어요: ${d.error}`; return; }
  for (const k of ['lows', 'stars', 'starsOk', 'complexes']) delete jobs[k];
  D.X = null; D.det.clear();
  if (d.kind === 'low') { m.textContent = [`저장 ${d.saved}건`, d.removed && `지움 ${d.removed}건`, d.blank && `가격이 빈 줄 ${d.blank}개`, ...d.invalid.map((v) => `${v.line}번째 줄: ${v.why}`)].filter(Boolean).join(' · '); return draw(1); }
  const u = await get('/api/manual-unmatched').catch(() => []);
  m.textContent = `저장 ${d.saved}건 · 이미 있던 줄 ${d.duplicates}건${d.invalid.length ? ` · 형식이 다른 줄 ${d.invalid.map((x) => x.line).join(', ')}` : ''}${u.length ? ` · 못 찾은 단지 ${u.map((x) => x.complex_input).join(', ')}` : ''}`;
}
// 널리 쓰는 줄임말 → 모은 단지의 이름. 이름에 그대로 든 말(헬리오, 원베일리)은 없어도 찾힌다
const NICK = { __proto__: null, 올파포: ['올림픽파크포레온'], 마래푸: ['마포래미안푸르지오'], 래대팰: ['래미안대치팰리스'], 아리팍: ['아크로리버파크'], 마프자: ['마포프레스티지자이'], 디퍼아: ['디에이치퍼스티어아이파크'], 엘리트: ['잠실엘스', '리센츠', '트리지움'] };
const names = (v) => NICK[v.replace(/\s/g, '').replace(/^잠실(?=엘리트$)/, '')] || [v.split(/\s+/).map((w) => NICK[w]?.[0] ?? w).join(' ')];
// 붙여 쓴 '수지현대' → '수지 현대': 앞이 모은 단지의 구·동 이름이면 띄운다(가장 긴 이름). 아니면 null
const apart = (v, L) => {
  if (/\s/.test(v)) return null;
  const P = new Set(L.flatMap((c) => [...(c.region || '').split(' '), c.dong || ''].flatMap((w) => [w, w.replace(/[구동시]$/, '')])).filter((w) => w.length > 1 && v.startsWith(w) && v.length - w.length > 1)), p = [...P].sort((a, b) => b.length - a.length)[0];
  return p ? `${p} ${v.slice(p.length)}` : null;
};
// 찾기에서 끝에 붙인 숫자에 맞는 평형: 전용㎡ 이름, 1㎡ 차이(85 → 84), 그다음 평. '평'을 붙이면 평으로만. 없으면 undefined
function sized(A, { n, py }) {
  const hit = (f) => A.filter(f).sort((p, q) => !!q.asks - !!p.asks || Math.abs(p.area - n) - Math.abs(q.area - n))[0];
  return (!py && (hit((x) => x.area === n) || hit((x) => Math.abs(x.area - n) <= 1))) || hit((x) => x.py === n);
}
function find() {   // 단지 찾기: 모은 단지 전체에서. 역 이름이면 그 역 1km 안의 단지도
  pop('<input class="srch" id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="역이나 단지 이름" aria-label="단지 찾기"><div id="qr"></div><button class="btn s" data-shut>닫기</button>');
  const q = $('#q'), box = $('#qr'), api = (s) => get('/api/complex-search?v=2&' + s).catch(() => null); let t;
  const row = (c, want) => {   // 84㎡에 가까운, 매물 있는 평형부터. 값은 카드·단지 화면과 같은 가장 싼 값, 매물이 없으면 마지막 실거래
    const A = c.areas.filter((x) => x.asks || x.trades), a = (want && sized(A, want)) || A.sort((x, y) => !!y.asks - !!x.asks || Math.abs(x.area - 84) - Math.abs(y.area - 84))[0], best = a && withLow({ z: Number(c.zigbang_id), a: a.area, min: a.asks ? lowest(a.askMin, a.askMedian, a.askBins).min : null }), low = best?.src && { source: best.src, date: best.at }, ask = best?.min ?? null, t = a?.lastTrade || a?.oldTrade, p = ask ?? t?.price;
    const k = `${Number(c.zigbang_id)}|${a?.area ?? ''}`;
    return `<div class="ln fr"><button data-x="${k}"><span><b>${esc(shortName(c.name, c.dong))}</b><br><span class="sub">${esc(c.region)} ${esc(c.dong)}${a ? ` · ${sz({ op: c.opens, min: ask, a: a.area, py: a.py })}` : ''}${c.opens ? `<br>${yr({ op: c.opens })}` : ''}</span></span><span class="rt"><b class="j t19">${p ? e2(p) + '억' : ''}</b>${low ? `<br><span class="sub">${esc(low.source)} ${mday(low.date)}</span>` : p && ask == null ? `<br><span class="sub">${a.lastTrade ? '실거래' : '옛 집 거래'}</span>` : ''}</span></button>${a ? star(k) : ''}</div>`;
  };
  const more = (el, n, total, load, want) => {   // 20곳씩 끝까지
    if (n >= total) return;
    const b = document.createElement('button'); b.className = 'btn s'; b.textContent = '더 보기'; el.append(b);
    b.onclick = async () => { b.disabled = true; const r = await load(n); if (!el.isConnected) return; if (!r?.found.length) { b.disabled = false; return toast('지금은 찾을 수 없어요'); } b.insertAdjacentHTML('beforebegin', r.found.map((c) => row(c, want)).join('')); b.remove(); more(el, n + r.found.length, total, load, want); };
  };
  const near = async (v) => {   // 역 1km 안의 모은 단지를 가까운 순으로
    const [s] = await Promise.all([kmap.findStation(v), loadComplexes()]); if (!s) return null;
    const zs = [...D.Z.values()].map((c) => [c.zid, Math.min(...s.at.map((p) => kmap.meters(p, c)))]).filter((x) => x[1] <= 1000).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
    if (!zs.length) return null;
    const load = (n) => api('zids=' + zs.slice(n, n + 20).join(',')), r = await load(0); return r && { name: s.name, total: zs.length, load, r };
  };
  q.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
    const v = q.value.trim(), old = () => q.value.trim() !== v || !box.isConnected; if (!v) { box.innerHTML = ''; return; }
    // 적은 그대로 먼저 찾고(이름에 원래 든 숫자가 먼저), 없으면 끝의 숫자를 평형으로 본다(헬리오 84, 헬리오 34평)
    const num = v.match(/^(.*\D)(\d{2,3})\s*(㎡|평|타입)?$/), base = num?.[1].trim();
    const pick = (s) => async (n) => { const L = names(s), R = await Promise.all(L.map((q) => api(`from=${n}&q=${encodeURIComponent(q)}`))); return L.length < 2 ? R[0] : R.every(Boolean) ? { found: R.flatMap((r) => r.found), pending: [], total: R.reduce((t, r) => t + r.found.length, 0) } : null; };
    let by = pick(v), want = null;
    const first = async () => { const r = await by(0); if (!r || r.found.length || r.pending?.length || !base) return r; by = pick(base); want = { n: +num[2], py: num[3] === '평' }; return by(0); };
    const spaced = async () => {   // 그래도 없으면 지역 이름을 띄어서
      const r = await first(); if (!r || r.found.length || r.pending?.length) return r;
      await loadComplexes(); const L = [...D.Z.values()], a = apart(v, L), b = base && apart(base, L); if (!a && !b) return r;
      if (a) { by = pick(a); want = null; const x = await by(0); if (!x || x.found.length || !b) return x; }
      by = pick(b); want = { n: +num[2], py: num[3] === '평' }; return by(0);
    };
    const named = spaced(), st = near(v).then(async (s) => s || (await named, want && near(base))).catch(() => null);
    const draw = (r, s) => {
      box.innerHTML = '';
      const part = (h, x, total, load) => { const el = document.createElement('div'); el.innerHTML = h + x.found.map((c) => row(c, want)).join(''); box.append(el); more(el, x.found.length, total, load, want); };
      if (s) part(`<h3>${esc(s.name)} <small>1km 안 ${s.total}곳</small></h3>`, s.r, s.total, s.load);
      if (r?.found.length) part(s ? `<h3>이름으로 <small>${r.total}곳</small></h3>` : '', r, r.total, by);
      box.insertAdjacentHTML('beforeend', (r?.pending || []).map((c) => `<div class="ln"><span><b>${esc(c.molit_name || c.dong)}</b><br><span class="sub">${esc(c.dong || '')}</span></span><span class="tag">자료 모으는 중</span></div>`).join(''));
      if (!box.innerHTML) box.innerHTML = `<p class="sub pad">${r ? '찾는 단지가 없어요.' : '지금은 찾을 수 없어요.'}</p>`;
    };
    // 역은 1.2초까지만 기다리고, 늦게 오면 그때 붙인다
    const [r, s] = await Promise.all([named, Promise.race([st, new Promise((ok) => setTimeout(ok, 1200, 'late'))]), starsReady().catch(() => {})]); if (old()) return;
    draw(r, s === 'late' ? null : s);
    if (s === 'late') { const x = await st; if (x && !old()) draw(r, x); }
  }, 220); };
  q.focus(); kmap.ready();
}

// ---------- 누르기 ----------
async function toggleStar(k) {
  const [z, a] = k.split('|'), on = !D.starId.has(k), paint = (v) => document.querySelectorAll(`[data-st="${k}"]`).forEach((b) => { b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
  if (!on && D.starId.get(k) === 0) return;   // 방금 누른 별이 저장되는 중
  paint(on);
  const id = D.starId.get(k); on ? D.starId.set(k, 0) : D.starId.delete(k);
  const r = await (on ? post('/api/watch', { zigbang_id: +z, area: +a }) : post('/api/watch/' + id, null, 'DELETE'));
  if (r.error) { on ? D.starId.delete(k) : D.starId.set(k, id); paint(!on); return toast(r.error); }
  await loadStars().catch(() => {}); jobs.starsOk = true; kmap.refresh();
  if (S.tab === 'star') draw(1);
}
// 뒤로 가기: 오늘 탭이 바닥(0)이고, 다른 탭 +1, 안으로 들어간 화면마다 +1, 열린 창·큰 지도 +1. 화면이 바뀐 뒤 기록 수를 여기에 맞춘다
let hist = [], depth = history.state?.n || 0, moving = false, asked = false;
const popOpen = () => !$('#dim').hidden, bigOpen = () => !$('#kbig').hidden;
const want = () => ((hist[0] || S).tab !== 'today') + hist.length + !!S.wc + popOpen() + bigOpen();
function sync() {
  if (asked) return; asked = true;
  queueMicrotask(() => {
    asked = false; if (moving) return;
    const n = want(); if (n < depth) { moving = true; return history.go(n - depth); }
    while (depth < n) history.pushState({ n: ++depth }, '');
  });
}
function go(t, o = {}) {
  hist.push({ tab: S.tab, g: S.g, x: S.x, prev: S.prev, all: S.all, y: $('#s-' + S.tab).scrollTop });
  Object.assign(S, o, { tab: t }); shut(); draw(); sync();
}
function tab(t) { hist = []; Object.assign(S, { tab: t, cmp: null, wc: null }); shut(); draw(); sync(); }
function stepBack() {   // 한 칸 뒤로: 열린 창 → 앞 화면 → 오늘 탭
  if (bigOpen()) return kmap.closeBig(); if (popOpen()) return shut();
  if (S.wc && S.tab === 'star') { S.wc = null; return draw(1); }
  const h = hist.pop(); if (!h) return tab('today');
  const y = h.y; Object.assign(S, h); draw(); $('#s-' + S.tab).scrollTop = y || 0;
}
window.addEventListener('popstate', (e) => {
  const n = e.state?.n || 0, ours = moving; depth = n; moving = false;
  if (!ours) while (want() > depth) stepBack();
  sync();
});
const openX = (k) => go('home', { x: k, dot: null, more: false, prev: S.tab === 'home' ? S.prev : ['star', 'fit', 'go'].includes(S.tab) ? S.tab : 'region' });
const setMoney = (o) => { Object.assign(S.m, o); saveMoney(); draw(1); };
const PICK = {   // 고르는 단추 묶음: id → 누른 값으로 할 일
  pk: (k) => { if (k === S.mine && k === S.pick) return pickMine(); S.pick = k; draw(1); }, vw: (k) => { Object.assign(S, { view: k, cmp: null }); draw(1); }, mt: (k) => { S.met = k; draw(1); }, sm: (k) => { Object.assign(S, { smap: !!k, wc: null }); draw(1); sync(); if (k) $('#s-star').scrollTo({ top: $('.sheet h1').getBoundingClientRect().top + $('#s-star').scrollTop - 84, behavior: 'smooth' }); },
  as: (k) => { Object.assign(S, { x: k, dot: null, more: false }); draw(1); }, yr: async (k) => {   // 5년·10년은 옛 거래를 다 받은 뒤에 바꾼다(받는 동안 지금 그래프 그대로)
    const at = S.x, x = D.det.get(at), on = (v) => document.querySelectorAll('#yr button').forEach((b) => b.classList.toggle('on', b.dataset.k === String(v))); S.yq = k; on(k);
    if (+k > 2 && x && !D.old.has(x.z)) { try { await loadOld(x.z); } catch { if (S.yq === k && S.x === at) { on(S.yr); toast('지금은 불러올 수 없어요'); } return; } if (S.yq !== k || S.x !== at) return; }
    Object.assign(S, { yr: +k, dot: null }); draw(1);
  }, fz: (k) => { Object.assign(S, { size: k, fitN: 10 }); draw(1); }, fo: (k) => { Object.assign(S, { ord: k, fitN: 10 }); fitList(); },
  fs: (k) => setMoney({ first: k === '1' }), yg: (k) => setMoney({ young: k === '1' }), ys: (k) => setMoney({ yrs: +k }),
};
document.addEventListener('click', (e) => {
  const q = (s) => e.target.closest(s); let b;
  if (e.target.id === 'dim' || q('[data-shut]')) return shut();
  if (b = q('[data-st]')) return toggleStar(b.dataset.st);
  if (b = q('[data-t]')) return tab(b.dataset.t);
  if (q('[data-back]')) return hist.length ? history.back() : tab('today');
  if (q('[data-retry]')) return draw(1);
  if (b = q('[data-x]')) return openX(b.dataset.x);
  if (b = q('[data-g]')) { const k = b.dataset.g; if (S.tab === 'region' && S.cmp) { const i = S.cmp.indexOf(k); i >= 0 ? S.cmp.splice(i, 1) : S.cmp.length < 4 && S.cmp.push(k); return draw(1); } return go('group', { g: k, all: 0 }); }
  if (q('[data-late]')) return latePop(); if (q('[data-info]')) return info(); if (q('[data-find]')) return find(); if (q('[data-mac]')) return macPop(); if (q('[data-mine]')) return pickMine();
  if (b = q('[data-pickmine]')) { const k = b.dataset.pickmine; store.set('mine-v1', k); return loadSig(D.home.groups.find((g) => g.key === k).members).then(() => { S.mine = S.pick = k; shut(); draw(); }, () => toast('지금은 바꿀 수 없어요')); }
  if (q('[data-big]')) return bigMap();
  if (q('[data-go]')) { go('go'); if (!D.commute) import('./commute.js' + VER).then((m) => { D.commute = m.start(ctx); if (S.tab === 'go') draw(1); }); return; }
  if (q('#wb')) { S.wc = S.wc ? null : []; draw(1); return sync(); } if (q('[data-cw]')) return pop(table(S.wc.map((k) => D.W.get(k))) + '<button class="btn s" data-shut>닫기</button>');
  if (b = q('[data-w]')) { const k = b.dataset.w, i = S.wc.indexOf(k); i >= 0 ? S.wc.splice(i, 1) : S.wc.length < 4 && S.wc.push(k); return draw(1); }
  if (q('#cb')) { S.cmp = S.cmp ? null : []; return draw(1); } if (q('#mr')) { S.more = !S.more; return draw(1); } if (q('#ga')) { S.all += 40; return draw(1); } if (q('#fm')) { S.fitN += 20; return fitList(); }
  if (q('[data-fit]')) return go('fit', { fitN: 10 }); if (b = q('[data-pad]')) return pad(b.dataset.pad); if (b = q('[data-det]')) return breakdown(b.dataset.det);
  if (q('[data-install]')) { installEvt.prompt(); installEvt = null; return shut(); } if (q('#csvGo')) return uploadCsv();
  if ((b = q('.seg button, .tabs button, .ars button')) && PICK[b.parentNode.id]) PICK[b.parentNode.id](b.dataset.k);
});
document.addEventListener('input', (e) => {   // 회사 대출 금리: 비우면 처음 값(주담대 +1%p)으로
  if (e.target.id !== 'cpr') return; const s = e.target.value.trim().replace(',', '.'), v = s === '' ? null : +s;
  if (v != null && !(/^\d*\.?\d*$/.test(s) && v >= 0 && v <= 30)) return;
  S.m.corpRate = v; saveMoney(); drawMoney();
});
document.addEventListener('focusout', (e) => { if (e.target.id === 'cpr') e.target.value = corpRate(S.m).toFixed(2); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { shut(); kmap.closeBig(); } if (e.key === 'Enter' && e.target.matches?.('[data-big]')) bigMap(); });

// 지도·출퇴근 조각이 쓰는 것
const ctx = { sync, none: (run) => run === undefined ? '매물 없음' : `${none({ run })}${run ? ` · ${mday(run)}` : ''}`, $, esc, ek, e2, yr, dot, names, apart, gu, get, post, pop, shut, toast, store, seg, I, PUB, D, S, shortName, budget, budgetOf: (z, a) => budget(D.X?.get(`${z}|${a.area}`)), hasMoney, openX, toggleStar, loadComplexes, groupOf, minOf: (z, a) => D.X?.get(`${z}|${a.area}`)?.min ?? a.askMin, mday, lowOf: (z, a) => D.X?.get(`${z}|${a.area}`) || {}, draw: () => draw(1), face };
kmap.start(ctx);

// 공개판: 맥미니와 별을 맞춘 뒤
if (PUB) window.addEventListener('mac', async (e) => {
  const b = $('.mac'), w = $('.unsent'), n = macStars.wait(); if (b) b.textContent = macStars.label(); if (w) { w.hidden = !n; w.textContent = `보낼 별 ${n}개`; }
  if (e.detail.miss) toast('맥미니에 아직 못 보냈어요');
  if (!e.detail.changed || !D.starId) return;
  await loadStars().catch(() => {}); jobs.starsOk = true; kmap.refresh();
  document.querySelectorAll('[data-st]').forEach((b) => { const v = D.starId.has(b.dataset.st); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
  if (S.tab === 'star') draw(1);
});

// 앱을 켜 둔 채 돌아왔을 때(홈 화면 앱은 며칠씩 그대로다): 30분 넘게 나가 있었고 그사이 새 자료가 나왔으면 다시 연다
let left = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { left = Date.now(); return; }
  if (!left || Date.now() - left < 30 * 6e4 || !D.home) return;
  const fresh = await (PUB ? fetch('data.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => '?v=' + encodeURIComponent(d.generatedAt) !== VER) : get('/api/freshness').then((d) => d.steps?.at !== D.steps?.at)).catch(() => false);
  if (fresh && !document.hidden && !popOpen()) location.reload();
});

// ---------- 시작 ----------
try {
  await loadFirst(); draw(); sync();   // 새로고침이면 남아 있던 기록을 바닥으로
  if (!store.get('guideSeen', 0)) info(true);
  setTimeout(() => { starsReady().then(() => { jobs.starsOk = true; if (S.tab !== 'star' && D.chg.size && localStorage.getItem('chgSeen') !== D.chgRun) $('#nav [data-t=star]')?.insertAdjacentHTML('beforeend', '<i class="nd"></i>'); }).catch(() => {}); loadComplexes().catch(() => {}); }, 600);   // 첫 화면 다음에 미리 받아 둔다
} catch (e) {
  console.error(e); $('#s-today').innerHTML = `<div class="hero" style="margin-top:0;min-height:100%"><h1>지금은 자료를<br>못 받았어요</h1>${face('sleep', 150)}<button class="btn w" onclick="location.reload()">다시 열기</button></div>`;
}
let width = innerWidth; window.addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (D.home) draw(1); } });
