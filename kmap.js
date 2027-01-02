// 카카오 지도 네 가지: 단지 화면의 작은 지도(mini), 비슷한 가격 단지까지 보는 큰 지도(big), 예산 안 단지 지도(fit), 관심 탭 지도(watch)
// 관심 탭 지도의 핀 값: 84㎡에 가까운 평형의 가장 싼 호가(없으면 실거래, '실'). 파란 핀 = 예산 안, 노란 테두리 = ★
// 맥미니 앱만: 확대하면 자료 없는 아파트(카카오 장소)도 회색 핀 → ★하면 다음 새벽부터 호가를 모은다
let C, sdk = null;   // C: app.js가 넘겨준 도구
export const start = (ctx) => { C = ctx; };

function load() {
  if (sdk) return sdk;
  const p = sdk = new Promise((ok, no) => {
    const key = C.D.cfg.kakaoJsKey; if (!key) return no(new Error('지도 키 없음'));
    const s = document.createElement('script');
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services,clusterer&autoload=false`;
    s.onload = () => (window.kakao?.maps?.load ? kakao.maps.load(ok) : no(new Error('지도 SDK가 비어 있음(도메인 미등록)')));
    s.onerror = () => no(new Error('지도 SDK를 받지 못함'));
    document.head.append(s);
  });
  p.catch((e) => { console.warn('[kakao]', e.message); if (sdk === p) sdk = null; });
  return p;
}
const LL = (lat, lng) => new kakao.maps.LatLng(lat, lng);
const pinEl = (html, cls = '') => { const d = document.createElement('div'); d.className = 'kpin ' + cls; d.innerHTML = html; return d; };
const onTap = (el, f) => el.addEventListener('click', (e) => { e.stopPropagation(); f(); });
const clusters = (map, minLevel) => new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel, gridSize: 60, minClusterSize: 2, texts: (n) => `${n}곳`, calculator: [99999],
  styles: [{ width: '48px', height: '48px', lineHeight: '46px', borderRadius: '24px', background: '#1F3FE0', color: '#fff', textAlign: 'center', fontWeight: '700', fontSize: '13px', border: '2px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,.25)' }] });

// 가장 가까운 지하철역(직선거리)
const stations = {};
const station = (lat, lng) => (stations[`${lat},${lng}`] ||= new Promise((ok) => {
  new kakao.maps.services.Places().categorySearch('SW8', (r, st) => ok(st === kakao.maps.services.Status.OK ? r[0] : null), { location: LL(lat, lng), radius: 2000, sort: kakao.maps.services.SortBy.DISTANCE });
}).catch(() => null));
const stText = (s) => `${s.place_name.split(' ')[0]} 걸어서 약 ${Math.max(1, Math.round(s.distance / 67))}분`;
const stPin = (map, s) => new kakao.maps.CustomOverlay({ map, position: LL(s.y, s.x), content: pinEl(C.esc(s.place_name.split(' ')[0]), 'st'), yAnchor: 1.3, zIndex: 2 });
const links = (n, la, lo) => { const q = `${encodeURIComponent(n)},${la},${lo}`; return `<a class="chip" href="https://map.kakao.com/link/map/${q}" target="_blank" rel="noopener">카카오맵</a><a class="chip" href="https://map.kakao.com/link/to/${q}" target="_blank" rel="noopener">길찾기</a>`; };

// 단지 찾기의 역 이름: '미금'·'미금역' → 그 이름의 역 자리들(노선마다 하나). 지도를 못 받으면 없음(null)
export const ready = () => load().catch(() => {});
export const meters = (p, c) => Math.hypot((p.lat - c.lat) * 111000, (p.lng - c.lng) * 88800);
const stName = (s) => s.split(' ')[0].replace(/\(.*?\)/g, '').replace(/역$/, '');
export async function findStation(q) {
  q = stName(q.replace(/\s/g, '')); if (!q) return null;
  try { await load(); } catch { return null; }
  const [r] = await search('keywordSearch', q + '역', { category_group_code: 'SW8', size: 15 }), hit = r.filter((p) => stName(p.place_name) === q);
  return hit.length ? { name: q + '역', at: hit.map((p) => ({ lat: +p.y, lng: +p.x })) } : null;
}

// ---------- 작은 지도: 같은 단지면 그려 둔 것을 다시 붙인다(별·기간을 눌러도 깜빡이지 않게) ----------
let mini0 = { z: null, el: null, st: null };
export async function mini(host, x) {
  if (mini0.z === x.z) { host.replaceChildren(mini0.el); return mini0.st; }
  await load(); if (!host.isConnected) return null;
  const el = document.createElement('div'); el.className = 'kin'; host.replaceChildren(el);
  const c = LL(x.lat, x.lng), map = new kakao.maps.Map(el, { center: c, level: 4, draggable: false, scrollwheel: false, disableDoubleClickZoom: true });
  new kakao.maps.CustomOverlay({ map, position: c, content: pinEl(C.esc(x.n), 'inb'), yAnchor: 1.3, zIndex: 5 });
  const me = mini0 = { z: x.z, el, st: null }, s = await station(x.lat, x.lng);
  if (s) { me.st = stText(s); stPin(map, s); const b = new kakao.maps.LatLngBounds(); b.extend(c); b.extend(LL(s.y, s.x)); map.setBounds(b, 50, 60, 30, 60); }
  return host.isConnected ? me.st : null;
}

// ---------- 큰 지도 ----------
const bigEl = () => document.getElementById('kbig');
export function closeBig() { const e = bigEl(); if (e.hidden) return false; e.hidden = true; e.innerHTML = ''; C.sync(); return true; }
export async function big(items) {
  const e = bigEl(), keep = items.filter((x) => x.lat); if (!keep.length) return;
  e.hidden = false; C.sync(); e.innerHTML = `<div class="kin"></div><button class="ib kx" aria-label="닫기">${C.I('x')}</button><div class="kcard" hidden></div>`;
  C.$('.kx', e).onclick = closeBig;
  try { await load(); } catch { closeBig(); return C.toast('지금은 지도를 열 수 없어요'); }
  await new Promise(requestAnimationFrame); if (e.hidden) return;
  const map = new kakao.maps.Map(C.$('.kin', e), { center: LL(keep[0].lat, keep[0].lng), level: 5 }), b = new kakao.maps.LatLngBounds(), card = C.$('.kcard', e); let sel = -1;
  const ovs = keep.map((x, i) => { const p = LL(x.lat, x.lng), el = pinEl(x.price == null ? C.esc(x.n) : `${C.e2(x.price)}억`, x.base ? 'inb mine' : ''); b.extend(p); onTap(el, () => pick(i)); return { el, ov: new kakao.maps.CustomOverlay({ map: x.base ? map : null, position: p, content: el, yAnchor: 1.3, zIndex: x.base ? 5 : 1 }) }; });
  const pick = (i, pan = true) => {
    const x = keep[i]; if (sel === i && !x.base) { closeBig(); return C.openX(x.k); }
    sel = i; ovs.forEach((o, j) => { o.el.classList.toggle('on', i === j); o.ov.setZIndex(i === j ? 10 : keep[j].base ? 5 : 1); }); if (pan) map.panTo(LL(x.lat, x.lng));
    card.hidden = false; card.innerHTML = `<div class="hr mid"><span><span class="n">${C.esc(x.n)}</span><span class="sub">${C.esc(x.sub)}</span></span><b class="j t27">${x.price == null ? '' : `${C.e2(x.price)}억`}</b></div><div class="kl">${links(x.n, x.lat, x.lng)}${x.base ? '' : '<button class="chip on">단지 보기</button>'}</div>`;
    const go = C.$('button.chip', card); if (go) go.onclick = () => { closeBig(); C.openX(x.k); };
  };
  clusters(map, 7).addMarkers(ovs.filter((o, i) => !keep[i].base).map((o) => o.ov));
  if (keep.length > 1) map.setBounds(b, 70, 40, 160, 40);
  pick(0, false);
}

// ---------- 예산 안 단지 지도: 움직이면 보이는 단지를, 핀을 누르면 그 단지를 알려 준다 ----------
export const walk = (lat, lng) => station(lat, lng).then((s) => (s ? stText(s) : ''));
const F = { el: null, map: null, cl: null, pins: new Map(), sel: null, sig: '', tell: null };
export async function fit(host, items, tell) {
  await load(); if (!host.isConnected) return;
  F.tell = tell; const first = !F.map;
  if (first) { F.el = document.createElement('div'); F.el.className = 'kin'; }
  host.replaceChildren(F.el);
  if (first) {
    F.map = new kakao.maps.Map(F.el, { center: LL(37.47, 127.06), level: 8 }); F.cl = clusters(F.map, 5);
    const near = items.filter((x) => x.mine), b = new kakao.maps.LatLngBounds(); (near.length ? near : items).forEach((x) => b.extend(LL(x.lat, x.lng)));
    if (items.length) F.map.setBounds(b, 30, 30, 30, 30);
    kakao.maps.event.addListener(F.map, 'idle', fitTell);
    kakao.maps.event.addListener(F.map, 'click', () => fitPick(null));
  } else F.map.relayout();
  const sig = items.map((x) => x.k + x.min).join();
  if (sig !== F.sig) {
    F.sig = sig; F.cl.clear(); F.pins.clear();
    for (const x of items) { const el = pinEl(`${C.e2(x.min)}억`, 'inb'); onTap(el, () => fitPick(x.k)); F.pins.set(x.k, { x, el, ov: new kakao.maps.CustomOverlay({ position: LL(x.lat, x.lng), content: el, yAnchor: 1.3, zIndex: 1 }) }); }
    if (!F.pins.has(F.sel)) F.sel = null; else F.pins.get(F.sel).el.classList.add('on');
    F.cl.addMarkers([...F.pins.values()].map((p) => p.ov));
  }
  fitTell();
}
function fitTell() {
  if (!F.el.isConnected) return; const b = F.map.getBounds();
  F.tell(new Set([...F.pins.values()].filter((p) => b.contain(LL(p.x.lat, p.x.lng))).map((p) => p.x.k)), F.sel);
}
function fitPick(k) {
  const mark = (on) => { const p = F.pins.get(F.sel); if (p) { p.el.classList.toggle('on', on); p.ov.setZIndex(on ? 10 : 1); } };
  mark(false); F.sel = k === F.sel ? null : k; mark(true); fitTell();
}

// ---------- 관심 탭 지도 ----------
const W = { box: null, map: null, data: null, ovs: [], cl: null, gray: [], view: '', me: null, circle: null, sel: null, st: null };
const norm = (s) => String(s || '').replace(/\s|아파트|APT|[()\[\]·,.-]|단지|마을|주공|타운/gi, '').toLowerCase();
const nums = (s) => (String(s || '').match(/\d+/g) || []).map(Number).join(',');
const starred = (c) => c.areas.some((a) => a.watchId);
const inB = (c) => c.areas.some((a) => { const p = C.minOf(c.zid, a), B = p == null ? null : C.budgetOf(c.zid, a); return B != null && p <= B; });
const w$ = (s) => C.$(s, W.box);
const search = (f, q, o) => new Promise((ok) => new kakao.maps.services.Places()[f](q, (r, st, pg) => ok([st === kakao.maps.services.Status.OK ? r : [], pg]), o));

export async function watch(host) {
  if (!W.box) {
    W.box = document.createElement('div');
    W.box.innerHTML = `<div class="ks"><input type="search" enterkeyhint="search" autocomplete="off" placeholder="역이나 단지 이름" aria-label="지도에서 찾기"><div class="kr" hidden></div></div><div class="kw"><div class="kin"></div><button class="ib kme" aria-label="내 위치로">${C.I('here')}</button><div class="kcard" hidden></div></div>`;
    const q = w$('input'); let t;
    q.oninput = () => { clearTimeout(t); t = setTimeout(suggest, 250); }; q.onfocus = suggest;
    q.onkeydown = (e) => { if (e.key === 'Enter') w$('.kr button')?.click(); };
    w$('.kme').onclick = locate;
  }
  host.replaceChildren(W.box);
  try { [W.data] = await Promise.all([C.get('/api/map-complexes'), load()]); } catch { W.box.remove(); W.box = null; W.map = null; host.innerHTML = '<p class="sub pad">지금은 지도를 열 수 없어요.</p>'; return; }
  if (!host.isConnected) return;
  if (!W.map) {
    const c = home() || C.store.get('wmCenter', null) || [37.47, 127.06, 8];
    W.map = new kakao.maps.Map(w$('.kin'), { center: LL(c[0], c[1]), level: c[2] });
    kakao.maps.event.addListener(W.map, 'idle', () => { const p = W.map.getCenter(); C.store.set('wmCenter', [p.getLat(), p.getLng(), W.map.getLevel()]); gray(); });
    kakao.maps.event.addListener(W.map, 'click', close);
  } else W.map.relayout();
  pins(); gray(true);
}
export async function refresh() { if (!W.map) return; W.data = await C.get('/api/map-complexes'); pins(); if (W.sel?.zid) { const c = W.data.complexes.find((y) => y.zid === W.sel.zid); if (c && !w$('.kcard').hidden) select({ c, zid: c.zid }); } }
function home() {   // 시작 위치: ★가 가장 많이 모인 곳, 없으면 내 지역 가운데
  const cs = W.data.complexes, km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 88.8), s = cs.filter(starred);
  const g = C.D.home.groups.find((x) => x.key === C.S.mine).members, P = s.length ? s.map((p) => s.filter((q) => km(p, q) <= 3)).sort((a, b) => b.length - a.length)[0] : cs.filter((c) => g.includes(c.region));
  if (!P.length) return null;
  const mid = (k) => P.map((p) => p[k]).sort((a, b) => a - b)[P.length >> 1];
  return [mid('lat'), mid('lng'), P.some((p) => km(p, P[0]) > 1.2) ? 5 : 4];
}
function price(c) {
  const near = (a) => a.sort((p, q) => Math.abs(p.area - 84) - Math.abs(q.area - 84))[0], a = near(c.areas.filter((x) => C.minOf(c.zid, x) != null)); if (a) return `${C.e2(C.minOf(c.zid, a))}억`;
  const t = near(c.areas.filter((x) => x.tradeMedian != null || x.lastTrade)); return t ? `${t.lastTrade ? C.e2(t.lastTrade.price) : C.ek(t.tradeMedian)}억<i>실</i>` : C.esc(c.name.slice(0, 6));
}
function pins() {
  W.cl?.clear(); W.ovs.forEach((o) => o.setMap(null)); W.ovs = [];
  const add = (o, html, cls, f, z) => { const el = pinEl(html, cls); onTap(el, f); const ov = new kakao.maps.CustomOverlay({ position: LL(o.lat, o.lng), content: el, yAnchor: 1.3, zIndex: z }); W.ovs.push(ov); return ov; };
  const many = W.data.complexes.map((c) => { const s = starred(c); return add(c, `${s ? '★ ' : ''}${price(c)}`, `${inB(c) ? 'inb' : ''} ${s ? 'mine' : ''}`, () => select({ c, zid: c.zid }), s ? 3 : 1); });
  for (const r of (W.data.requests || []).filter((x) => x.state !== 'done')) add(r, `★ ${C.esc(r.name.slice(0, 8))}`, 'gray mine', () => select({ r }), 3).setMap(W.map);
  W.cl = clusters(W.map, 6); W.cl.addMarkers(many);
}
const clearGray = () => { W.gray.forEach((g) => g.setMap(null)); W.gray = []; };
async function gray(force) {   // 화면 안의 '자료 없는 아파트'(맥미니 앱만)
  if (!W.data?.canRequest || !W.map || !W.box?.isConnected) return;
  if (W.map.getLevel() > 5) { clearGray(); W.view = ''; return; }
  const b = W.map.getBounds(), view = b.toString(); if (!force && view === W.view) return; W.view = view;
  const found = [];
  for (let page = 1; page <= 3; page++) { const [r, pg] = await search('keywordSearch', '아파트', { bounds: b, page, size: 15 }); if (W.view !== view) return; for (const p of r) if (/(^|> )아파트$/.test(p.category_name) && !found.some((x) => x.id === p.id)) found.push(p); if (!r.length || !pg?.hasNextPage) break; }
  clearGray();
  const asked = new Set((W.data.requests || []).map((r) => r.place_id)), m = (p, c) => Math.hypot((p.y - c.lat) * 111000, (p.x - c.lng) * 88000);
  for (const p of found) {
    const n = norm(p.place_name), same = (c) => { const d = m(p, c), k = norm(c.name); return d < 70 || (d < 250 && n && nums(c.name) === nums(p.place_name) && (k.includes(n) || n.includes(k))); };
    if (asked.has(p.id) || W.data.complexes.some(same)) continue;
    const el = pinEl(C.esc(p.place_name.slice(0, 8)), 'gray'); onTap(el, () => select({ p })); W.gray.push(new kakao.maps.CustomOverlay({ map: W.map, position: LL(p.y, p.x), content: el, yAnchor: 1.3, zIndex: 0 }));
  }
}
function close() { w$('.kcard').hidden = true; w$('.kr').hidden = true; W.sel = null; W.st?.setMap(null); }
async function select(x) {
  W.sel = x; const { c, r, p } = x, card = w$('.kcard'), name = c?.name ?? r?.name ?? p.place_name, lat = +(c?.lat ?? r?.lat ?? p.y), lng = +(c?.lng ?? r?.lng ?? p.x);
  const head = (n, s) => `<div class="hr mid"><span><span class="n">${C.esc(n)}</span><span class="sub">${C.esc(s)}</span><span class="sub" data-near></span></span><button class="ib" data-close aria-label="닫기">${C.I('x')}</button></div>`;
  const STATE = { waiting: '내일 새벽부터 찾아요', matched: '매물을 모으는 중이에요', nomatch: '매물 자료를 못 찾았어요' };
  if (c) card.innerHTML = head(C.shortName(c.name, c.dong), `${C.gu(c.region)} ${c.dong}${c.households ? ` · ${c.households.toLocaleString()}세대` : ''}${c.opens ? ` · ${C.yr({ op: c.opens })}` : ''}`) + `<div class="kas">${c.areas.filter((a) => a.askCount || a.tradeMedian != null || a.lastTrade || a.oldTrade || a.watchId).map((a) => `<div class="ka"><button data-open="${a.area}"><b>${c.opens && C.minOf(c.zid, a) == null ? '옛 집 ' : ''}${a.area}㎡</b><span class="j">${C.minOf(c.zid, a) != null ? `${C.e2(C.minOf(c.zid, a))}억` : '–'}</span><span class="sub">${C.lowOf(c.zid, a).src ? `${C.esc(C.lowOf(c.zid, a).src)} ${C.mday(C.lowOf(c.zid, a).at)}` : a.askMin != null ? `매물 ${a.askCount}개` : C.none(c.run)}</span></button><button class="star ${a.watchId ? 'on' : ''}" data-st="${c.zid}|${a.area}" aria-pressed="${!!a.watchId}" aria-label="${a.area}㎡ 관심"><svg viewBox="0 0 24 24"><path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.6l6.1-.9z"/></svg></button></div>`).join('') || '<p class="sub">아직 자료가 없어요.</p>'}</div>`;
  else if (r) card.innerHTML = head(name, r.address || r.region || '') + `<p class="tag">${STATE[r.state] || ''}</p><button class="btn s" data-del>관심에서 빼기</button>`;
  else card.innerHTML = head(name, p.road_address_name || p.address_name) + '<button class="btn" data-ask>관심에 넣기</button>';
  card.hidden = false; C.$('[data-close]', card).onclick = close;
  card.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => C.openX(`${c.zid}|${b.dataset.open}`); });
  const del = C.$('[data-del]', card), ask = C.$('[data-ask]', card);
  if (del) del.onclick = async () => { await C.post('/api/watch-requests/' + r.id, null, 'DELETE'); await refresh(); gray(true); close(); C.draw(); };
  if (ask) ask.onclick = () => request(p, ask);
  const s = await station(lat, lng); if (W.sel !== x || !s) return;
  W.st?.setMap(null); W.st = stPin(W.map, s); C.$('[data-near]', card).textContent = stText(s);
}
function request(p, btn) {   // 자료 없는 아파트 ★: 법정동을 찾아 서버에 맡긴다
  btn.disabled = true; const fail = (t) => { btn.disabled = false; C.toast(t); };
  new kakao.maps.services.Geocoder().coord2RegionCode(p.x, p.y, async (res, st) => {
    const b = st === kakao.maps.services.Status.OK && res.find((y) => y.region_type === 'B'); if (!b) return fail('위치를 찾지 못했어요');
    const r = await C.post('/api/watch-requests', { place_id: p.id, name: p.place_name, address: p.road_address_name || p.address_name, lat: +p.y, lng: +p.x, b_code: b.code, r1: b.region_1depth_name, r2: b.region_2depth_name, r3: b.region_3depth_name });
    if (r.error) return fail(r.error);
    await refresh(); gray(true); C.toast('내일 새벽부터 매물을 모아요'); const q = W.data.requests.find((y) => y.place_id === p.id); if (q) select({ r: q });
  });
}
// 지도에서 ★한 '자료 모으는 중' 아파트 목록(관심 목록 아래, 맥미니)
export async function requests(host) {
  const rs = (await C.get('/api/watch-requests').catch(() => [])).filter((r) => r.state !== 'done'); if (!host?.isConnected || !rs.length) return;
  host.innerHTML = `<h3>매물 찾는 중 <small>${rs.length}곳</small></h3>` + rs.map((r) => `<div class="ln"><span><b>${C.esc(r.name)}</b><br><span class="sub">${C.esc(r.region || '')}</span></span><span class="tag">${{ waiting: '내일 새벽부터', matched: '모으는 중', nomatch: '못 찾음' }[r.state] || ''}</span></div>`).join('');
}
// 지도 검색: 지하철역 먼저, 단지 다음. 최근 3개는 이 기기에
async function suggest() {
  const q = w$('input').value.trim(), box = w$('.kr'), recent = C.store.get('wmRecent-v1', []);
  const show = (items) => { box.innerHTML = items.map((x) => `<button><b>${C.esc(x.name)}</b><span class="sub">${C.esc(x.sub || '')}</span></button>`).join('') || (q ? '<p class="sub pad">찾는 역이나 단지가 없어요.</p>' : ''); box.hidden = !box.innerHTML; box.querySelectorAll('button').forEach((b, i) => { b.onclick = () => jump(items[i]); }); };
  if (!q) return show(recent); if (!W.map) return;
  // 이름이 똑같은 곳, 이름에 든 곳, 그다음 띄어 쓴 말이 이름·동·구에 모두 든 곳(풍덕천동 현대)
  const rank = (L) => { const S = L.map((s) => [norm(s), s.split(/\s+/).map(norm).filter(Boolean)]).filter((x) => x[0]), at = (c) => { const n = norm(c.name), all = norm(c.name + c.dong + c.region); return Math.min(9, ...S.map(([s, ws]) => (n === s ? 0 : n.includes(s) ? 1 : ws.every((w) => all.includes(w)) ? 2 : 9))); }; return W.data.complexes.map((c) => [at(c), c]).filter((x) => x[0] < 9).sort((x, y) => x[0] - y[0]).map((x) => x[1]); };
  const hit = rank(C.names(q)), sp = hit.length ? null : C.apart(q, W.data.complexes), cs = (sp ? rank([sp]) : hit).slice(0, 6).map((c) => ({ t: 'c', name: C.shortName(c.name, c.dong), sub: `${C.gu(c.region)} ${c.dong}`, zid: c.zid, lat: c.lat, lng: c.lng }));
  const [r] = await search('keywordSearch', q.endsWith('역') ? q : q + '역', { category_group_code: 'SW8', size: 10 }); if (w$('input').value.trim() !== q) return;
  show([...r.slice(0, 5).map((p) => ({ t: 's', name: p.place_name, sub: (p.road_address_name || p.address_name || '').split(' ').slice(0, 3).join(' '), lat: +p.y, lng: +p.x })), ...cs]);
}
async function jump(x) {
  C.store.set('wmRecent-v1', [x, ...C.store.get('wmRecent-v1', []).filter((y) => y.name !== x.name)].slice(0, 3));
  const q = w$('input'); q.value = x.name; q.blur(); w$('.kr').hidden = true; W.circle?.setMap(null); W.circle = null;
  const at = LL(x.lat, x.lng); W.map.setLevel(x.t === 's' ? 4 : 3); W.map.setCenter(at);
  if (x.t === 'c') { const c = W.data.complexes.find((y) => y.zid === x.zid); if (c) select({ c, zid: c.zid }); return; }
  close(); W.circle = new kakao.maps.Circle({ map: W.map, center: at, radius: 500, strokeWeight: 1.5, strokeColor: '#1F3FE0', strokeOpacity: .55, strokeStyle: 'dash', fillColor: '#1F3FE0', fillOpacity: .07 });
  const r = await C.post('/api/station-priority', { name: x.name, lat: x.lat, lng: x.lng }); if (r.waiting && q.value === x.name) C.toast(`이 역 둘레 ${r.waiting}곳은 자료를 모으는 중이에요`);
}
function locate() {
  if (!navigator.geolocation || !W.map) return C.toast('이 기기에서는 위치를 알 수 없어요');
  navigator.geolocation.getCurrentPosition((g) => { const at = LL(g.coords.latitude, g.coords.longitude); W.me?.setMap(null); W.me = new kakao.maps.CustomOverlay({ map: W.map, position: at, content: pinEl('', 'me'), zIndex: 9 }); W.map.setLevel(5); W.map.panTo(at); }, () => C.toast('위치 사용을 허락하면 내 주변을 보여 줘요'), { timeout: 10000 });
}
