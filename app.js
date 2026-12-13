const $ = (s) => document.querySelector(s);
const KIND_NAMES = { apt_trade: '아파트 매매', apt_rent: '아파트 전월세', rh_trade: '연립다세대 매매', rh_rent: '연립다세대 전월세', sh_trade: '단독다가구 매매', sh_rent: '단독다가구 전월세', silv_trade: '분양권 전매' };
// 만원 → '12억 3,400'
const won = (v) => { if (v == null) return '–'; const e = Math.floor(v / 10000), r = v % 10000; return (e ? `${e}억` : '') + (r ? `${e ? ' ' : ''}${r.toLocaleString()}` : (e ? '' : '0')); };
const pct = (x) => x == null ? '–' : `<span class="${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%</span>`;
const get = (u) => fetch(u).then((r) => r.json());
// 공개판(github.io, 비밀번호 없음): ★·관심 지역·내 돈은 이 기기에만. 매물은 낱개 없이 요약(5천만원 단위 누적 개수)이라 예산 안 개수는 '약'
const PUB = location.hostname.endsWith('github.io') || !!window.__PUB;
const APX = PUB ? '약 ' : '';
const BIN = 5000;
// 예산 B 이하 매물 수: 낱개 가격이 있으면 정확히, 없으면 누적 개수(bins)로. min = 가장 싼 값(알면)
function countIn(prices, bins, B, min) {
  if (B == null) return 0;
  if (Array.isArray(prices)) return prices.filter((p) => p <= B).length;
  if (!bins || (min != null && B < min)) return 0;
  const k = Math.floor((B - bins.t0) / BIN);
  return k < 0 ? (min != null ? 1 : 0) : bins.c[Math.min(k, bins.c.length - 1)];
}
// '어제 이후' 한 단지: 맥미니는 매물 낱개 목록, 공개판은 개수
const chgN = (x) => Array.isArray(x.newAsks) || x.moved
  ? { a: (x.newAsks || []).length, c: (x.moved || []).filter((m) => m.to < m.from).length, u: (x.moved || []).filter((m) => m.to > m.from).length, g: x.gone || 0, t: (x.newTrades || []).length }
  : { a: x.newAsks || 0, c: x.cut || 0, u: x.up || 0, g: x.gone || 0, t: (x.newTrades || []).length };
const ym = (d) => d.toISOString().slice(0, 7);
const monthsAgo = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return ym(d); };

let cfg; const loaded = {};
async function init() {
  const stP = PUB ? null : get('/api/settings').catch(() => null);   // 설정은 config와 동시에
  cfg = await get('/api/config');
  document.body.classList.toggle('nomap', !cfg.kakaoJsKey);   // 지도 키가 없으면(공개판) 지도 버튼을 숨기고 카카오맵 링크만
  paintIcons();
  $('#status').textContent = cfg.hasTradeKey ? '실거래 키 연결됨' : '실거래 키 없음 (.env의 DATA_GO_KR_KEY)';
  for (const sel of ['#guKind', '#trKind']) $(sel).innerHTML = cfg.kinds.map((k) => `<option value="${k}">${KIND_NAMES[k] || k}</option>`).join('');
  $('#trLawd').innerHTML += Object.entries(cfg.regions).map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
  $('#aFrom').value = monthsAgo(12); $('#aTo').value = monthsAgo(10); $('#bFrom').value = monthsAgo(2); $('#bTo').value = monthsAgo(0);
  $('#trFrom').value = monthsAgo(12); $('#trTo').value = monthsAgo(0);
  $('#cash2027').value = localStorage.cash2027 || cfg.defaultCash.y2027; $('#cash2028').value = localStorage.cash2028 || cfg.defaultCash.y2028;
  document.querySelectorAll('.tab').forEach((b) => b.onclick = () => {
    document.querySelectorAll('.tab, .panel').forEach((x) => x.classList.remove('on'));
    b.classList.add('on'); $('#' + b.dataset.tab).classList.add('on'); if (typeof updateCmpBar === 'function') updateCmpBar();
    if (b.dataset.tab === 'gap') loadGap();
    if (b.dataset.tab === 'home') loadHome();
    // 숨겨진 탭에서 지도를 만들면 크기가 0으로 잡혀 한반도 전체가 보인다 → 탭이 보일 때 처음 그리고, 다시 열면 크기·범위를 맞춘다
    if (b.dataset.tab === 'gu') { if (!loaded.gu) { loaded.gu = true; loadGu(); } else refreshMap('guMap'); }
    if (b.dataset.tab === 'trades' && !loaded.trades) { loaded.trades = true; loadTrades(); }
    if (b.dataset.tab === 'watch') { setWatchView(localStorage.getItem('watchView') || 'list'); seenChanges(); }
    if (b.dataset.tab === 'signals') loadSignals();
    if (b.dataset.tab === 'today') loadToday();
    if (b.dataset.tab === 'money') loadMoney();
    if (b.dataset.tab === 'region') loadRegion();
    window.scrollTo(0, 0);
  });
  $('#sgRegion').innerHTML += Object.values(cfg.regions).map((n) => `<option>${n}</option>`).join(''); $('#sgRegion').onchange = loadSignals;
  $('#guGo').onclick = loadGu; $('#csvGo').onclick = uploadCsv; $('#trGo').onclick = loadTrades;
  // 예산은 서버에 저장해 요약·브리핑에도 같은 값을 쓴다
  const st = await stP; if (st) { $('#cash2027').value = st.cash2027; $('#cash2028').value = st.cash2028; srvBudget = Math.max(st.cash2027, st.cash2028); }
  let saveT;
  for (const id of ['#cash2027', '#cash2028', '#onlyAfford', '#enoughOnly']) $(id).oninput = () => {
    localStorage.cash2027 = $('#cash2027').value; localStorage.cash2028 = $('#cash2028').value; renderGap(); drawGapMap();
    if (PUB) return; clearTimeout(saveT); saveT = setTimeout(() => fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cash2027: $('#cash2027').value, cash2028: $('#cash2028').value }) }), 600);
  };
  injectBrand(); paintIcons();
  loadToday().finally(() => { loadHome(); addFont(); setTimeout(() => gapLite().catch(() => {}), 800); });   // 첫 화면(오늘)을 먼저, 긴 지수 시계열·글꼴은 그다음
}

async function loadGu() {
  const q = new URLSearchParams({ kind: $('#guKind').value, aFrom: $('#aFrom').value, aTo: $('#aTo').value, bFrom: $('#bFrom').value, bTo: $('#bTo').value });
  const rows = await get('/api/median-by-gu?' + q);
  drawGuMap(rows);
  $('#guTable').innerHTML = `<tr><th>지역</th><th>A 거래</th><th>A 중위가</th><th>B 거래</th><th>B 중위가</th><th>변화</th><th>B ㎡당 중위가</th></tr>` +
    rows.map((r) => `<tr><td>${r.name}</td><td>${r.a.n}</td><td>${won(r.a.median)}</td><td>${r.b.n}</td><td>${won(r.b.median)}</td><td>${pct(r.change)}</td><td>${r.b.perM2 ? r.b.perM2.toLocaleString() + '만' : '–'}</td></tr>`).join('');
}

async function loadTrades() {
  const q = new URLSearchParams({ kind: $('#trKind').value, lawd: $('#trLawd').value, from: $('#trFrom').value, to: $('#trTo').value });
  const d = await get('/api/trades?' + q);
  $('#trCards').innerHTML = `<div class="card">거래 수<b>${d.n.toLocaleString()}건</b></div><div class="card">중위가${$('#trKind').value.endsWith('rent') ? '(보증금)' : ''}<b>${won(d.median)}</b></div>`;
  const max = Math.max(1, ...d.months.map((m) => m.median || 0));
  $('#trChart').innerHTML = d.months.length ? `<svg width="100%" height="160" viewBox="0 0 ${d.months.length * 40} 160" preserveAspectRatio="none">` +
    d.months.map((m, i) => `<rect x="${i * 40 + 8}" y="${140 - (m.median / max) * 120}" width="24" height="${(m.median / max) * 120}" fill="#1d2330"><title>${m.ym} 중위가 ${won(m.median)} (${m.n}건)</title></rect><text x="${i * 40 + 20}" y="156" font-size="9" text-anchor="middle" fill="#6b7280">${m.ym.slice(2, 4)}.${m.ym.slice(4)}</text>`).join('') + '</svg>'
    : '<p class="empty">이 조건의 실거래 자료가 아직 없습니다.</p>';
  $('#trTable').innerHTML = `<tr><th>계약일</th><th>지역</th><th>동</th><th>이름</th><th>전용㎡</th><th>층</th><th>매매가</th><th>보증금</th><th>월세</th></tr>` +
    d.recent.map((r) => `<tr><td>${r.deal_date}</td><td class="l">${cfg.regions[r.lawd_cd]}</td><td class="l">${r.dong ?? ''}</td><td class="l">${r.name ?? ''}</td><td>${r.area ?? ''}</td><td>${r.floor ?? ''}</td><td>${won(r.price_manwon)}</td><td>${won(r.deposit_manwon)}</td><td>${r.monthly_manwon ?? ''}</td></tr>`).join('');
}

let gap = null;
let watched = new Set();
async function loadGap() { gap = await get('/api/gap'); watched = new Set((await get('/api/watch/list')).flatMap((w) => w.zids.map((z) => `${z}|${w.area}`))); renderGap(); loadUnmatched(); drawGapMap(); }
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-gapadd]'); if (!b) return;
  const z = b.dataset.gapadd, area = Math.round(Number(b.dataset.area));
  const r = await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: z, area }) }).then((x) => x.json());
  if (r.error) alert(r.error); else { watched.add(`${z}|${area}`); renderGap(); }
});
async function loadUnmatched() {
  const u = await get('/api/manual-unmatched');
  $('#unmatched').innerHTML = u.length ? `<b>매칭 안 됨</b> (대상 단지 목록에서 못 찾은 이름, 비교에서 빠짐): ` + u.map((x) => `${x.complex_input} ${x.n}건`).join(', ') : '';
}
async function uploadCsv() {
  const f = $('#csvFile').files[0]; if (!f) { $('#csvMsg').textContent = '파일을 고르세요.'; return; }
  const r = await fetch('/api/manual-csv', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: await f.text() });
  const d = await r.json();
  $('#csvMsg').textContent = d.error ? `실패: ${d.error}` : `저장 ${d.saved}건, 이미 있던 줄 ${d.duplicates}건, 형식 오류 ${d.invalid.length}줄` + (d.invalid.length ? ` (${d.invalid.map((x) => x.line + '번째 줄').join(', ')})` : '');
  loadGap();
}
const gapState = { group: null, gu: null, lv: 1, mapZ: null };
function renderGap() {
  if (!gap) return;
  const c27 = +$('#cash2027').value, c28 = +$('#cash2028').value;
  let rows = gap.rows;
  if ($('#onlyAfford').checked) rows = rows.filter((r) => r.askMedian <= Math.max(c27, c28));
  if ($('#enoughOnly').checked) rows = rows.filter((r) => r.askCount >= 3 && r.tradeCount >= 3);
  // 폰에서는 넓은 표 대신 단지 카드(누르면 단지 상세)
  const phone = true;   // 폰 화면 위주: 표 대신 카드(표 코드는 남겨 둠)
  const sorted = [...rows].sort((a, b) => (b.gap ?? -9) - (a.gap ?? -9));
  $('#gapTable').hidden = phone;
  // 지역 기준 3단계: 묶음 9개 → 구 → 단지. 값 = 그 안 단지별 호가 차이의 가운데 값(단지마다 매물이 가장 많은 평형)
  const groups = home.data?.groups || [];
  const perZ = {};
  for (const r of rows) if (r.gap != null && (!perZ[r.zid] || r.askCount > perZ[r.zid].askCount)) perZ[r.zid] = r;
  const reps = Object.values(perZ);
  const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const stat = (key, name, list) => ({ key, name, n: list.length, g: med(list.map((r) => r.gap)) });
  let lv, items;
  if (!gapState.group) { lv = 1; items = groups.map((g) => stat(g.key, g.short, reps.filter((r) => g.members.includes(r.region)))); }
  else if (!gapState.gu) { lv = 2; const g = groups.find((x) => x.key === gapState.group); items = (g?.members || []).map((m) => stat(m, m.replace(/^서울 /, ''), reps.filter((r) => r.region === m))).filter((x) => x.n); }
  else lv = 3;
  gapState.lv = lv;
  const gname = groups.find((x) => x.key === gapState.group)?.short || '';
  $('#gapNav').innerHTML = lv === 1 ? '<p class="gexpl">숫자가 클수록 집주인이 부르는 값이 실제 팔린 값보다 높아요</p>'
    : `<button class="gback" id="gapBack">‹ ${lv === 2 ? '묶음 전체' : esc(gname)}</button><b class="gwhere">${lv === 2 ? esc(gname) : esc(gapState.gu.replace(/^서울 /, ''))}</b>`;
  $('#gapRegion').hidden = lv === 3; $('#gapCards').hidden = lv !== 3;
  if (lv < 3) {
    const ok = items.filter((x) => x.n >= 3 && x.g != null).sort((a, b) => b.g - a.g), few = items.filter((x) => !(x.n >= 3 && x.g != null));
    const gmax = Math.max(0.01, ...ok.map((x) => Math.abs(x.g)));
    $('#gapRegion').innerHTML = `<div class="card2 gregs">` + ok.map((x) => `<button class="greg" data-greg="${esc(x.key)}"><span class="gname">${esc(x.name)}<small>${x.n}곳</small></span><span class="gbar"><i style="width:${Math.round(Math.max(0, x.g) / gmax * 100)}%"></i></span><b>${x.g > 0 ? '+' : ''}${(x.g * 100).toFixed(1)}%</b></button>`).join('')
      + few.map((x) => `<button class="greg few" data-greg="${esc(x.key)}"><span class="gname">${esc(x.name)}<small>${x.n}곳</small></span><span class="gbar"></span><span class="gfew">자료 적음 (${x.n}곳)</span></button>`).join('') + '</div>';
  }
  if (lv === 3) rows = rows.filter((r) => r.region === gapState.gu);
  gapState.mapZ = lv === 1 ? null : new Set((lv === 2 ? reps.filter((r) => groups.find((x) => x.key === gapState.group)?.members.includes(r.region)) : reps.filter((r) => r.region === gapState.gu)).map((r) => r.zid));
  const sorted2 = [...rows].sort((a, b) => (b.gap ?? -9) - (a.gap ?? -9));
  if (phone) $('#gapCards').innerHTML = (!gap.run ? '<p class="empty">호가 수집 결과가 아직 없습니다.</p>' : !rows.length ? '<p class="empty">조건에 맞는 단지가 없어요.</p>' :
    `<p class="note">${rows.length}개 평형 · 호가가 실거래보다 많이 높은 순 · 누르면 단지 상세</p>` + sorted2.slice(0, 80).map((r) => `<div class="card2 click gcard" data-gopen="${r.zid}" data-area="${r.area}"><div class="wtop"><div><div class="wname">${watched.has(`${r.zid}|${Math.round(r.area)}`) ? '<span class="gstar">★</span> ' : ''}${esc(r.complex)}</div><div class="wsub">${esc(r.region)} · ${r.area}㎡ · 매물 ${r.askCount}개 · 실거래 ${r.tradeCount}건</div></div>${gapBadge(r.gap)}</div><div class="simnums"><b>${won(r.askMedian)}</b><span>${r.tradeMedian ? `실거래 ${won(r.tradeMedian)}` : '최근 실거래 없음'}</span></div></div>`).join(''));
  $('#gapTable').innerHTML = !gap.run ? '<tr><td class="empty">호가 수집 결과가 아직 없습니다.</td></tr>' :
    `<tr><th></th><th>단지</th><th>지역</th><th>전용㎡</th><th>직방·호갱노노</th><th>네이버(직접입력)</th><th>호가 수</th><th>호가 중앙값</th><th>실거래 수(3개월)</th><th>실거래 중앙값</th><th>괴리율</th><th>출처 일치</th><th>2027 초</th><th>2028 초</th></tr>` +
    rows.map((r) => `<tr><td>${watched.has(`${r.zid}|${Math.round(r.area)}`) ? '<span class="star" title="관심 평형">★</span>' : `<button class="star" data-gapadd="${r.zid}" data-area="${r.area}" title="이 평형을 관심에 넣기">☆</button>`}</td><td>${r.complex}</td><td class="l">${r.region}</td><td>${r.area}</td><td>${r.autoCount ? won(r.autoMedian) + ` (${r.autoCount})` : '–'}</td><td>${r.naverCount ? won(r.naverMedian) + ` (${r.naverCount})` : '–'}</td><td>${r.askCount}</td><td>${won(r.askMedian)}</td><td>${r.tradeCount}</td><td>${won(r.tradeMedian)}</td><td>${pct(r.gap)}</td><td>${r.reliable == null ? '<span class="note">출처 1곳</span>' : r.reliable ? '<span class="ok">믿을 만함</span>' : `차이 ${(r.sourceSpread * 100).toFixed(1)}%`}</td><td>${r.askMedian <= c27 ? '<span class="ok">가능</span>' : '–'}</td><td>${r.askMedian <= c28 ? '<span class="ok">가능</span>' : '–'}</td></tr>`).join('');
}

// ---------- 매수 신호 ----------
function line(series, opts = {}) {
  const sets = series.filter((x) => x.data.length);
  if (!sets.length) return `<p class="empty">${opts.empty || '자료 없음'}</p>`;
  const vals = sets.flatMap((x) => x.data.map((d) => d.value)); const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const W = 900, H = 160;
  const paths = sets.map((x) => { const n = x.data.length; return `<polyline fill="none" stroke="${x.color}" stroke-width="2" points="${x.data.map((d, i) => `${(i / Math.max(1, n - 1)) * W},${H - 10 - ((d.value - lo) / span) * (H - 30)}`).join(' ')}"/>`; }).join('');
  const legend = sets.map((x) => `<span style="color:${x.color}">■ ${x.name} ${+x.data.at(-1).value.toFixed(2)} (${x.data.at(-1).period})</span>`).join(' &nbsp; ');
  return `<svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${paths}</svg><div class="note">${legend} · 범위 ${+lo.toFixed(2)}~${+hi.toFixed(2)}</div>`;
}
async function loadSignals() {
  const d = await get('/api/signals?region=' + encodeURIComponent($('#sgRegion').value));
  const miss = [!cfg.hasRoneKey && 'R_ONE_KEY', !cfg.hasEcosKey && 'ECOS_KEY'].filter(Boolean);
  $('#sgKeys').textContent = miss.length ? `키 없음: ${miss.join(', ')} (.env에 넣으면 다음 갱신부터 채워짐)` : '';
  $('#sgSale').innerHTML = line([{ name: '매매', data: d.sale, color: '#c2410c' }, { name: '전세', data: d.jeonse, color: '#1d4ed8' }], { empty: 'R-ONE 키가 들어오면 채워집니다.' });
  $('#sgDemand').innerHTML = line([{ name: '매매수급', data: d.demand, color: '#15803d' }, { name: '전세수급', data: d.jeonseDemand, color: '#7c3aed' }], { empty: 'R-ONE 키가 들어오면 채워집니다.' });
  $('#sgZone').textContent = d.zone !== d.region ? `(구 단위 값이 없어 ${String(d.zone).split('>').pop()} 권역 값)` : '';
  const last = (a) => a?.[a.length - 1]; const sgn = (x) => x == null ? '–' : (x > 0 ? '+' : '') + x.toFixed(2) + '%';
  const s = last(d.sale), j = last(d.jeonse), dm = last(d.demand), b = last(d.baseRate), mo = last(d.mortgage);
  $('#sgSummary').innerHTML = s ? `<b>${d.region}</b> 최신 주(${s.period}) 매매 ${sgn(s.change)} · 전세 ${sgn(j?.change)} · 매매수급 ${dm ? dm.value.toFixed(1) : '–'}`
    + (b ? ` · 기준금리 ${b.value}% (${b.period})` : '') + (mo ? ` · 주담대 ${mo.value}% (${mo.period})` : '') : '';
  $('#sgRate').innerHTML = line([{ name: '기준금리', data: d.baseRate, color: '#1d2330' }, { name: '주담대', data: d.mortgage, color: '#c2410c' }], { empty: 'ECOS 키가 들어오면 채워집니다.' });
  $('#sgPresale').innerHTML = d.presales.length ? d.presales.map((p) => `<a class="card2 click sgpre" href="${p.url}" target="_blank" rel="noopener"><div class="wname">${esc(p.house_nm)}</div><div class="wsub">${esc(p.region)} · ${p.total_units}세대 · 청약 ${p.receipt_begin.slice(5).replace('-', '.')}~${p.receipt_end.slice(5).replace('-', '.')}</div><div class="simnums"><b>${won(p.min_price)} ~ ${won(p.max_price)}</b></div></a>`).join('') : '<p class="empty">최근 90일 분양 없음</p>';
  renderSignalCards(d);
}
// 매수 신호를 폰용으로: 큰 한 줄 + 지표 카드(지금 값, 화살표, 한 줄 설명)
function renderSignalCards(d) {
  const last = (a, k = 1) => a?.[a.length - k];
  const s = last(d.sale), dm = last(d.demand), dm4 = d.demand?.[d.demand.length - 5], j = last(d.jeonse), b = last(d.baseRate), b2 = last(d.baseRate, 2), mo = last(d.mortgage), mo2 = last(d.mortgage, 2);
  const sum4 = (a) => a?.slice(-4).reduce((t, x) => t + (x.change || 0), 0);
  const s4 = sum4(d.sale), j4 = sum4(d.jeonse);
  const wk = (p) => p ? weekLabel(weekDate(p)) : '';
  const mon = (p) => p ? `${+p.slice(4)}월` : '';
  const arrow = (x, eps = 0.0001) => x == null ? '' : x > eps ? '<span class="up">▲</span>' : x < -eps ? '<span class="down">▼</span>' : '<span class="flat">–</span>';
  const pc = (x) => x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(2)}%`;
  const up = s4 > 0.02, hot = dm && dm.value > 100;
  const hero = s4 == null ? '아직 자료가 없어요' : up && hot ? '집값이 오르고 있고, 사려는 사람이 더 많아요' : up ? '집값은 오르지만, 사려는 사람은 많지 않아요' : hot ? '집값은 멈췄지만, 사려는 사람은 많아요' : '집값이 멈추거나 내리고, 사려는 사람도 적어요';
  $('#sgHero').innerHTML = `<p class="kicker">${esc(d.region)} · 최근 4주 기준</p><h2 class="title">${hero}</h2>`;
  const card = (name, val, arr, desc, sub = '') => `<div class="sgcard"><div class="sgtop"><b>${name}</b><span class="sgsub">${sub}</span></div><div class="sgval">${arr} ${val}</div><p>${desc}</p></div>`;
  // 지역마다 달라지는 것(위 선택에 따라)과 모든 지역 같은 것(금리)을 나눠 보여 준다
  $('#sgCards').innerHTML = [
    s && card(`매매가격`, pc(s4), arrow(s4), `최근 4주 동안 ${s4 > 0 ? '올랐어요' : s4 < 0 ? '내렸어요' : '그대로예요'}. 지난주만 보면 ${pc(s.change)}`, wk(s.period)),
    dm && card('사려는 사람', dm.value.toFixed(0), arrow(dm4 ? dm.value - dm4.value : null, 0.5), `${d.zone !== d.region ? `구 단위 값이 없어 ${esc(String(d.zone).split('>').pop())} 권역 값. ` : ''}100보다 크면 사려는 사람이 더 많아요${dm4 ? `. 4주 전 ${dm4.value.toFixed(0)}` : ''}`, wk(dm.period)),
    j && card('전세가격', pc(j4), arrow(j4), '전세가 오르면 매매가를 밀어 올리는 경우가 많아요', wk(j.period)),
  ].filter(Boolean).join('');
  $('#sgCommon').innerHTML = [
    mo && card('주택담보대출 금리', `${mo.value.toFixed(2)}%`, arrow(mo2 ? mo.value - mo2.value : null, 0.005), `대출 이자가 ${mo2 && mo.value > mo2.value ? '올랐어요' : mo2 && mo.value < mo2.value ? '내렸어요' : '그대로예요'}. 기준금리 ${b ? b.value + '%' : '–'}${b2 && b && b.value !== b2.value ? (b.value > b2.value ? '(인상)' : '(인하)') : ''}`, mon(mo.period)),
  ].filter(Boolean).join('');
  $('#sgPreN').textContent = `${d.presales.length}곳`;
}

// ---------- 네이버 지도 JS API v3 (ncpKeyId). Client ID가 .env에 있을 때만 불러온다 ----------
let sdk = null, mapError = null;
function loadMapSdk() {
  if (!cfg.naverMapClientId) return Promise.resolve(false);
  return sdk ||= new Promise((resolve) => {
    // 네이버가 인증 실패 때 부르는 함수(허용 URL 미등록 등)
    window.navermap_authFailure = () => { mapError = '네이버 지도 인증 실패: 네이버 클라우드 콘솔 Maps Application의 Web 서비스 URL에 http://localhost:8743 과 http://127.0.0.1:8743 이 등록돼 있는지 확인'; showMapError(); resolve(false); };
    const s = document.createElement('script');
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(cfg.naverMapClientId)}`;
    s.onload = () => resolve(true);
    s.onerror = () => { mapError = '네이버 지도 스크립트를 불러오지 못했습니다'; showMapError(); resolve(false); };
    document.head.appendChild(s);
  });
}
function showMapError() { for (const id of ['#guMap', '#gapMap']) $(id).innerHTML = `<p>${mapError}</p>`; window.__mapError = mapError; }
const maps = {}; window._maps = maps; // 점검용
function getMap(id, center = [37.44, 127.02], zoom = 11) {
  if (maps[id]) return maps[id];
  $('#' + id).innerHTML = '';
  maps[id] = { map: new naver.maps.Map(id, { center: new naver.maps.LatLng(...center), zoom }), layers: [] };
  return maps[id];
}
function clearLayers(m) { m.layers.forEach((x) => x.setMap(null)); m.layers = []; }
// 변화율: 내림 파랑 ~ 오름 빨강
const changeColor = (x) => x == null ? '#9ca3af' : x >= 0 ? `hsl(8, ${Math.min(90, 35 + x * 400)}%, ${Math.max(40, 70 - x * 200)}%)` : `hsl(220, ${Math.min(90, 35 - x * 400)}%, ${Math.max(40, 70 + x * 200)}%)`;
// 괴리율: 낮음 초록 ~ 높음 빨강 (-10% ~ +30%)
const gapColor = (g) => g == null ? '#9ca3af' : `hsl(${Math.round(120 * (1 - Math.min(1, Math.max(0, (g + 0.1) / 0.4))))}, 75%, 45%)`;

async function drawGuMap(rows) {
  if (!(await loadMapSdk())) return;
  const m = getMap('guMap'); clearLayers(m);
  for (const r of rows) {
    if (!r.center) continue;
    const c = new naver.maps.Circle({ map: m.map, center: new naver.maps.LatLng(...r.center), radius: 1300, fillColor: changeColor(r.change), fillOpacity: 0.65, strokeColor: '#fff', strokeWeight: 1 });
    const label = new naver.maps.Marker({ map: m.map, position: new naver.maps.LatLng(...r.center), icon: { content: `<div class="lbl">${r.name.split(' ')[1]}<br><b>${r.change == null ? '–' : (r.change > 0 ? '+' : '') + (r.change * 100).toFixed(1) + '%'}</b></div>`, anchor: new naver.maps.Point(30, 16) } });
    m.layers.push(c, label);
  }
  fitTo(m, rows.filter((r) => r.center).map((r) => r.center));
  setTimeout(() => refreshMap('guMap'), 400); // 첫 그리기 직후 크기가 확정된 뒤 범위를 한 번 더 맞춤
}
// 표시한 점이 모두 보이게 지도 범위를 맞춘다
function refreshMap(id) { const m = maps[id]; if (!m) return; m.map.autoResize?.(); if (m.pts) fitTo(m, m.pts); }
function fitTo(m, pts) {
  if (!pts.length) return; m.pts = pts;
  const lats = pts.map((p) => p[0]), lngs = pts.map((p) => p[1]);
  m.map.fitBounds(new naver.maps.LatLngBounds(new naver.maps.LatLng(Math.min(...lats), Math.min(...lngs)), new naver.maps.LatLng(Math.max(...lats), Math.max(...lngs))), { top: 12, right: 12, bottom: 12, left: 12 });
}

// 호가 차이 지도: 카카오 지도(맥미니 주소·github.io 둘 다 등록됨). 점을 누르면 단지 상세
let gapMapObj = null, gapDots = [], gapMapItems = [];
async function drawGapMap(refit) {
  if (!gap) return;
  const box = $('#gapMap');
  try { await loadKakao(); } catch (e) { return mapFail(box, e); }
  const budget = Math.max(+$('#cash2027').value, +$('#cash2028').value);
  // 단지마다 매물이 가장 많은 평형을 대표로
  const best = {};
  for (const r of gap.rows) if (r.pos && (!$('#enoughOnly').checked || (r.askCount >= 3 && r.tradeCount >= 3)) && (!best[r.zid] || r.askCount > best[r.zid].askCount)) best[r.zid] = r;
  const list = Object.values(best).filter((r) => !gapState.mapZ || gapState.mapZ.has(r.zid));
  if (refit && gapMapObj) gapMapObj._fitted = false;
  if (!gapMapObj) { box.innerHTML = ''; gapMapObj = new kakao.maps.Map(box, { center: new kakao.maps.LatLng(37.44, 127.02), level: 9, draggable: false, scrollwheel: false, disableDoubleClickZoom: true }); }
  gapDots.forEach((o) => o.setMap(null)); gapDots = [];
  const bounds = new kakao.maps.LatLngBounds();
  for (const r of list) {
    const pos = new kakao.maps.LatLng(...r.pos); bounds.extend(pos);
    const el = document.createElement('div'); el.className = 'dot'; el.title = `${r.complex} ${r.area}㎡ 호가 ${won(r.askMedian)}`;
    el.style.cssText = `background:${gapColor(r.gap)};opacity:${r.askMedian > budget ? 0.25 : 1};cursor:pointer`;
    gapDots.push(new kakao.maps.CustomOverlay({ map: gapMapObj, position: pos, content: el, xAnchor: 0.5, yAnchor: 0.5 }));
  }
  gapMapObj.relayout();
  gapMapItems = list.map((r) => ({ key: 'z' + r.zid, area: r.area, name: r.complex, lat: r.pos[0], lng: r.pos[1], price: r.askMedian, count: r.askCount, sub: `호가 차이 ${r.gap == null ? '–' : (r.gap > 0 ? '+' : '') + (r.gap * 100).toFixed(1) + '%'}` }));
  if (list.length && !gapMapObj._fitted && box.offsetWidth) { gapMapObj.setBounds(bounds, 20, 20, 20, 20); gapMapObj._fitted = true; }
}
init();

// ---------- 표 머리글 설명(마우스를 올리면 보임) ----------
const TIPS = {
  '지역': '시·구 단위', 'A 거래': '기간 A의 거래 건수(해제 제외)', 'B 거래': '기간 B의 거래 건수(해제 제외)',
  'A 중위가': '기간 A 거래가의 한가운데 값(전월세는 보증금)', 'B 중위가': '기간 B 거래가의 한가운데 값(전월세는 보증금)',
  '변화': '(B 중위가 − A 중위가) ÷ A 중위가', 'B ㎡당 중위가': '거래마다 가격÷전용면적을 구한 뒤 한가운데 값(만원/㎡)',
  '계약일': '계약한 날짜(신고일 아님)', '전용㎡': '전용면적(실사용 면적)', '층': '해당 거래의 층',
  '매매가': '실거래 매매가', '보증금': '전월세 보증금', '월세': '월세(만원)',
  '직방·호갱노노': '자동 수집 호가 중앙값(건수). 두 곳은 같은 매물', '네이버(직접입력)': 'CSV로 올린 네이버 호가 중앙값(건수), 60일 이내',
  '호가 수': '이 평형의 매물 수(중복 제외)', '호가 중앙값': '매물 희망가격의 한가운데 값',
  '실거래 수(3개월)': '최근 3개월 같은 단지·같은 전용면적 매매 건수', '실거래 중앙값': '최근 3개월 매매가의 한가운데 값',
  '괴리율': '(호가 중앙값 − 실거래 중앙값) ÷ 실거래 중앙값. +면 호가가 더 비쌈',
  '출처 일치': '출처 2곳 이상·중앙값 차이 5% 이내면 믿을 만함', '2027 초': '호가 중앙값 ≤ 2027년 초 최대 매수가', '2028 초': '호가 중앙값 ≤ 2028년 초 최대 매수가',
  '청약 접수': '청약 접수 시작~마감일', '세대': '공급 세대 수', '분양가(최고가 기준)': '주택형별 최고 분양가의 범위',
};
new MutationObserver(() => { for (const th of document.querySelectorAll('th:not([title]):not(.ctable th)')) { const t = TIPS[th.textContent.trim()]; if (t) { th.title = t; th.classList.add('tip'); } } })
  .observe(document.querySelector('main'), { childList: true, subtree: true });

// ---------- 데이터 마지막 갱신 ----------
(async () => {
  const f = await get('/api/freshness');
  const t = (x) => x ? new Date(x).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '없음';
  const ym = (x) => x ? `${x.slice(0, 4)}.${x.slice(4, 6)}` : '–';
  const txt = `데이터 마지막 갱신 · 국토부 실거래 ${t(f.molit.at)} (최신 계약월 ${ym(f.molitLatest.ym)}) · 직방/호갱노노 호가 ${t(f.asking.at)} · 부동산원 ${t(f.rone.at)} (${f.rone.week || '–'} 주) · 한국은행 ${t(f.ecos.at)} (기준금리 ${ym(f.ecosBase.p)}, 주담대 ${ym(f.ecosMort.p)}) · 청약홈 ${t(f.applyhome.at)}`;
  for (const el of document.querySelectorAll('.fresh:not([id])')) el.textContent = txt;
})();

// ======================================================================
// 휴대폰 화면(목업 v3): 홈 · 비교하기 · 관심 단지 · 단지 상세 · 데이터 연결
// ======================================================================
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  'star-on': '<path fill="currentColor" d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  db: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>', scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>', bank: '<path d="M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  house: '<path d="M4 20V10l8-6 8 6v10M9 20v-6h6v6"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>', map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
};
const icon = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
function paintIcons(root = document) { root.querySelectorAll('i[data-ic]').forEach((el) => { el.outerHTML = icon(el.dataset.ic, el.className); }); }

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sgnPct = (x, d = 2) => { if (x == null) return '–'; const t = (x * 100).toFixed(d), z = +t === 0; return `<span class="${z ? '' : x > 0 ? 'up' : 'down'}">${z ? '' : x > 0 ? '+' : ''}${z ? (0).toFixed(d) : t}%</span>`; };
const eok = (v, d = 1) => v == null ? '–' : `${+(v / 10000).toFixed(d)}억`;
const goTab = (t) => (document.querySelector(`nav.bottom .tab[data-tab="${t}"]`) || document.querySelector(`.tab[data-tab="${t}"]`))?.click();
const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const WEEKN = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
const weekLabel = (w) => { if (!w) return ''; const [, m, d] = w.split('-').map(Number); return `${m}월 ${WEEKN[Math.ceil(d / 7) - 1]} 주(${m}.${d})`; };
// 받침이 있으면 '은', 없으면 '는'
const eun = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '은' : '는'; };
const shortName = (s) => s.replace(/구$/, '');
const floorTxt = (f) => /^\d+$/.test(String(f)) ? `${f}층` : f ? `${f}층` : '–';
const md = (d) => d ? `${+d.slice(5, 7)}.${+d.slice(8, 10)}` : '';
// 단지 이름은 어디서나 하나로: 짧고 흔한 이름(예: 동부)은 동 이름을 붙인다(2026-12-10)
const cname = (name, dong) => { name = String(name || ''); return dong && name.replace(/\(.*?\)/g, '').length <= 3 && !name.startsWith(dong) ? `${dong} ${name}` : name; };
// 같은 평형의 가장 싼 호가가 최근 실거래와 15% 이상 다르면 '확인 필요'(잘못 올라온 매물이거나 다른 조건일 수 있음)
// 2026-12-10 사용자: '확인 필요' 표시는 쓰지 않음(더 싼 매물도 있을 수 있음). 다시 켜려면 아래를 원래 조건으로
const CHK_ON = false;
const chkGap = (ask, trade) => CHK_ON && ask != null && trade ? Math.abs(ask / trade - 1) >= 0.15 : false;
const chkTag = (ask, trade) => chkGap(ask, trade) ? `<span class="chk" title="가장 싼 호가가 최근 실거래와 15% 넘게 달라요. 매물 조건을 확인해 보세요">확인 필요</span>` : '';
// 부동산원 주간 회차(YYYYWW) → 그 주 월요일 날짜
const weekDate = (p) => { if (!p) return null; const y = +p.slice(0, 4), w = +p.slice(4), j4 = new Date(Date.UTC(y, 0, 4)), mon = new Date(j4 - ((j4.getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5); return mon.toISOString().slice(0, 10); };

// 탭 버튼이 없는 화면(비교·상세·데이터 연결)을 연다
function showPanel(id, bottom) {
  // 뒤로 버튼이 있는 화면(단지 상세·묶음 상세 등)을 새로 열면 기록을 남겨, 휴대폰 뒤로 가기가 앱을 닫지 않고 이 화면만 닫게 한다
  const cur = document.querySelector('.panel.on')?.id, sub = !!document.querySelector(`#${id} > .topbar .back`);
  if (sub && cur !== id && !navPopping) history.pushState({ sub: id }, '');
  document.querySelectorAll('.panel').forEach((x) => x.classList.toggle('on', x.id === id));
  if (bottom) document.querySelectorAll('nav.bottom .tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === bottom));
  window.scrollTo(0, 0); updateCmpBar();
}
document.querySelectorAll('[data-back]').forEach((b) => b.onclick = () => showPanel(b.dataset.back, b.dataset.back));
// 화면의 ← 버튼은 브라우저 기록을 한 칸 되돌리고(popstate), 실제 화면 닫기는 popstate에서 한 번만 한다
let navPopping = false;
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.panel.on > .topbar .back'); if (!b || navPopping || !history.state?.sub) return;
  e.stopImmediatePropagation(); e.preventDefault(); history.back();
}, true);
window.addEventListener('popstate', () => {
  const b = document.querySelector('.panel.on > .topbar .back'); if (!b) return;
  navPopping = true; try { b.click(); } finally { navPopping = false; }
});

// ---------- 눈금 계산 ----------
function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw);
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, out = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
// 그래프는 실제 픽셀 크기로 그리고, 상자 크기가 바뀌면 다시 그린다
const observers = new Map();
function onResize(el, draw) { observers.get(el)?.disconnect(); const ro = new ResizeObserver(() => draw()); ro.observe(el); observers.set(el, ro); }

// ---------- '이 숫자는 어디서?' 아래 시트 (숫자를 길게 누르면) ----------
const src = (name, val, ...steps) => ` data-src="${esc(JSON.stringify({ name, val, steps }))}"`;
function openSheet(info) {
  $('#shName').textContent = `이 숫자는 어디서? · ${info.name}`;
  $('#shVal').textContent = info.val || '';
  $('#shFlow').innerHTML = info.steps.map((s) => `<span>${esc(s)}</span>`).join('<i>→</i>');
  $('#sheetBg').classList.add('on'); $('#sheet').classList.add('on');
}
const closeSheet = () => { $('#sheetBg').classList.remove('on'); $('#sheet').classList.remove('on'); };
$('#sheetBg').onclick = closeSheet; $('#shClose').onclick = closeSheet;
let pressT = null, pressed = false;
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest?.('[data-src]'); if (!el) return;
  pressed = false; clearTimeout(pressT);
  pressT = setTimeout(() => { pressed = true; openSheet(JSON.parse(el.dataset.src)); }, 450);
});
for (const ev of ['pointerup', 'pointercancel', 'pointermove']) document.addEventListener(ev, (e) => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; clearTimeout(pressT); });
document.addEventListener('contextmenu', (e) => { const el = e.target.closest?.('[data-src]'); if (el) { e.preventDefault(); clearTimeout(pressT); openSheet(JSON.parse(el.dataset.src)); } });
// 길게 눌러 시트가 열렸을 때 같은 손가락 떼기로 카드가 눌리지 않게
document.addEventListener('click', (e) => { if (pressed) { e.stopPropagation(); e.preventDefault(); pressed = false; } }, true);

// ---------- ① 홈 ----------
const home = { data: null, area: '', picked: [], weeks: 52, cmp: null, view: localStorage.getItem('homeView') || 'grp', open: new Set(), tw: 104, tsel: null };
const nameOf = (r) => (r.group ? r.short : shortName(r.short));   // 묶음 이름(강남4구 등)은 '구'를 떼지 않는다
const RONE = '한국부동산원 R-ONE';
async function loadHome() {
  const d = home.data = await get('/api/home');
  const s = d.summary, wk = weekLabel(d.week);
  $('#hKicker').textContent = `${wk} · 한국부동산원 주간 매매가격`;
  // 결론 한 문장: 서울 |변동| < 0.03%면 멈춤
  const st = (x) => x == null ? 'na' : Math.abs(x) < 0.0003 ? 'flat' : x > 0 ? 'up' : 'down';
  const a = st(s.seoul1w), b = st(s.gg1w);
  const first = { flat: '서울은 <em>멈췄고</em>', up: '서울은 <em class="up">오르고 있고</em>', down: '서울은 <em class="down">내리고 있고</em>', na: '서울은 자료가 없고' }[a];
  const second = { flat: '경기남부는 <em>멈췄어요</em>', up: '경기남부는 <em class="up">오르는 중</em>이에요', down: '경기남부는 <em class="down">내리는 중</em>이에요', na: '경기남부는 자료가 없어요' }[b];
  $('#hTitle').innerHTML = `${first}, ${second}`;
  const wkSteps = [RONE, '주간 아파트 매매가격지수', `${d.week} 주`];
  $('#hTiles').innerHTML = `
    <div class="tile"${src('서울 주간 변동', `${(s.seoul1w * 100).toFixed(2)}%`, ...wkSteps, '서울 전체', '이번 주 ÷ 지난주 − 1')}><small>서울</small><b>${sgnPct(s.seoul1w)}</b><span>지난주 대비</span></div>
    <div class="tile"${src(`경기남부 ${d.ggCount}곳 평균`, `${(s.gg1w * 100).toFixed(2)}%`, ...wkSteps, d.ggNames.join('·'), '동탄은 화성시 지수로 대신(동탄 단위가 없으면)', '구마다 지난주 대비', `지수가 있는 ${d.ggWithIndex}곳 평균`)}><small>경기남부 ${d.ggCount}곳</small><b>${sgnPct(s.gg1w)}</b><span>평균${d.ggWithIndex < d.ggCount ? ` · ${d.ggWithIndex}곳 자료` : ''}</span></div>
    <div class="tile"${src('오른 지역', `${s.up}/${s.total}`, ...wkSteps, `서울 25개 구 + 경기남부 ${d.ggCount}곳`, '지난주보다 지수가 오른 곳 수')}><small>오른 지역</small><b>${s.up}<em>/${s.total}</em></b><span>${s.total}곳 중</span></div>`;
  const m = d.rates.mortgage, mp = d.rates.mortgagePrev, diff = m && mp ? +(m.value - mp.value).toFixed(2) : null;
  $('#hRates').innerHTML = m ? `<span${src('주담대 신규 금리', `${m.value}%`, '한국은행 ECOS', '예금은행 주택담보대출', '신규취급액 기준', `${+m.period.slice(4)}월`, '전달과 비교')}>주담대 신규 <b>${m.value}%</b> (${+m.period.slice(4)}월, ${diff == null ? '–' : `<span class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${diff.toFixed(2)}%p</span>`})</span><span${src('기준금리', `${d.rates.base?.value}%`, '한국은행 ECOS', '기준금리', '월말 값')}>기준금리 <b>${d.rates.base?.value ?? '–'}%</b></span>` : '';
  get('/api/weekly-summary').then((w) => {
    const nw = w.cards[4];
    $('#hWatch').innerHTML = `<span><b>관심 단지 ${w.watch.length}곳</b>${PUB ? '' : ` · ${eok(w.budget)} 안 매물 ${nw.total}개`}</span>${icon('chev', 'chev')}`;
    $('#hWatch').onclick = () => goTab('watch');
  });
  $('#hHelp').innerHTML = `<li><b>결론 한 문장</b>: 서울(부동산원 서울 전체)과 경기남부 ${d.ggCount}곳(${d.ggNames.join('·')}) 평균의 주간 변동률. 동탄은 부동산원에 동탄 단위가 없으면 화성시 값을 씁니다. ±0.03% 안이면 '멈춤', 그보다 크면 오르는 중·내리는 중.</li>
    <li><b>막대</b>: 가운데 0선이 기준. 오른쪽 빨강 = 오름, 왼쪽 파랑 = 내림. 이번 주 변동이 큰 순서.</li>
    <li><b>묶음별</b>: 강남 4구(강남·서초·송파·강동), 마용성광, 서남 4구(영등포·동작·양천·강서), 도심·서북(종로·중구·서대문·은평), 동북 3구(동대문·성북·중랑), 노도강, 금관구, 신분당선 라인(분당·수지·영통), 4호선 라인(과천·안양 동안·의왕), 남부(기흥·동탄). 묶음 값은 구마다 주간 변동률을 단순 평균해 이어 붙인 값이에요(부동산원에는 묶음 지수가 없음). 묶음도 체크해서 구·묶음끼리 비교할 수 있어요.</li>
    <li><b>체크</b>: 최대 4곳을 고르면 아래 '비교하기' 바가 나옵니다. 색은 비교 그래프의 선 색입니다.</li>
    <li><b>주담대 신규 금리</b>: 한국은행, 예금은행 신규취급액 기준(한 달 늦게 발표).</li><li>${d.disclaimer}</li>`;
  renderHomeList();
}
function renderHomeList() {
  const d = home.data; if (!d) return;
  document.querySelectorAll('#hView button').forEach((x) => x.classList.toggle('on', x.dataset.v === home.view));
  const inArea = (r) => !home.area || (home.area === '서울' ? r.city === '서울' : r.city !== '서울');
  const byChange = (a, b) => (b.change1w ?? -1) - (a.change1w ?? -1);
  const span = Math.max(1e-9, ...d.regions.map((r) => Math.abs(r.change1w ?? 0)));
  const row = (r, cls = '') => {
    const k = home.picked.indexOf(r.label), v = r.change1w ?? 0, w = Math.abs(v) / span * 50;
    const open = home.open.has(r.key);
    return `<div class="rrow${cls}" data-r="${esc(r.label)}">
      <span class="cbox" style="${k >= 0 ? `background:${SERIES[k]};border-color:${SERIES[k]}` : ''}">${k >= 0 ? icon('check') : ''}</span>
      <span class="rname">${esc(r.short)}${r.group ? `<small>지역 ${r.members.length}곳</small>` : r.city !== '서울' ? `<small>${r.idxBasis ? `${esc(r.idxBasis)} 기준` : '경기'}</small>` : ''}</span>
      <span class="bar ${v >= 0 ? 'pos' : 'neg'}"><span style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${w}%"></span></span>
      <span class="rval"${r.group ? src(`${r.short} 주간 변동`, `${(v * 100).toFixed(2)}%`, RONE, '주간 아파트 매매가격지수', r.members.map((m) => m.split(' ')[1]).join('·'), '구마다 이번 주 ÷ 지난주', `${r.used}곳 단순 평균(묶음 지수는 부동산원에 없음)`)
        : src(`${r.short} 주간 변동`, `${(v * 100).toFixed(2)}%`, RONE, '주간 아파트 매매가격지수', r.idxBasis ? `${r.idxBasis}(${r.short} 단위가 없어 대신)` : r.label, '이번 주 ÷ 지난주 − 1')}>${r.change1w == null ? '<span class="note">자료 없음</span>' : sgnPct(r.change1w)}</span>
      ${r.group ? `<button class="gexp${open ? ' on' : ''}" data-exp="${esc(r.key)}" aria-label="${esc(r.short)} 구 펼치기" aria-expanded="${open}">${icon('chev')}</button>` : ''}</div>`;
  };
  if (home.view === 'grp') {
    const byLabel = Object.fromEntries(d.regions.map((r) => [r.label, r]));
    $('#hList').innerHTML = d.groups.filter(inArea).sort(byChange).map((g) => row({ ...g, group: true }, ' grow') +
      (home.open.has(g.key) ? `<div class="gsub">${g.members.map((m) => byLabel[m]).filter(Boolean).sort(byChange).map((r) => row(r, ' sub')).join('')}</div>` : '')).join('') +
      '<p class="gnote">묶음 값 = 구마다 변동률을 단순 평균(부동산원에는 묶음 지수가 없어요) · ▸ 누르면 구가 펼쳐져요</p>';
  } else {
    $('#hList').innerHTML = d.regions.filter(inArea).sort(byChange).map((r) => row(r)).join('');
  }
  renderTrend(inArea);
  document.querySelectorAll('#hList .gexp').forEach((b) => b.onclick = (e) => {
    e.stopPropagation(); const k = b.dataset.exp; home.open.has(k) ? home.open.delete(k) : home.open.add(k); renderHomeList();
  });
  document.querySelectorAll('#hList .rrow').forEach((el) => el.onclick = () => {
    const l = el.dataset.r, k = home.picked.indexOf(l);
    if (k >= 0) home.picked.splice(k, 1); else if (home.picked.length < 4) home.picked.push(l); else return;
    renderHomeList();
  });
  updateCmpBar();
}
$('#hView').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; home.view = b.dataset.v; localStorage.setItem('homeView', home.view); renderHomeList(); };
// 장기 흐름: 묶음마다 작은 선 그래프(기간 시작 = 100, 구마다 맞춘 뒤 단순 평균). 점선 = 서울 전체. 모든 그래프가 같은 눈금
const TW = [[13, '3개월'], [26, '6개월'], [52, '1년'], [104, '2년']];
const KC = [['change1w', '1주', 1], ['change4w', '4주', 4], ['change13w', '3개월', 13], ['change26w', '6개월', 26], ['change52w', '1년', 52], ['change104w', '2년', 104]];
function trendLine(labels, n) {
  const ser = labels.map((l) => home.data?.idxSeries?.[l]).filter(Boolean);   // 첫 화면은 시계열 없이(lite) 받으므로 없으면 선 없이
  if (!ser.length) return null;
  const maps = ser.map((s) => new Map(s.map(([p, , v]) => [p, v])));
  const weeks = ser[0].map(([p, u]) => [p, u]).filter(([p]) => maps.every((m) => m.has(p))).slice(-n - 1);
  if (weeks.length < 2) return null;
  const p0 = weeks[0][0];
  return weeks.map(([p, u]) => ({ p, u, v: maps.reduce((a, m) => a + m.get(p) / m.get(p0), 0) / maps.length * 100 }));
}
// 비교 차트에 넣을 수 있는 것: 서울 전체, 경기남부(8곳 평균), 묶음 10개, 구 33곳
function trendTargets() {
  const d = home.data, gg = d.regions.filter((r) => r.city !== '서울').map((r) => r.label);
  return [{ id: '서울', name: '서울 전체', labels: ['서울'], tot: d.groupTotals[0] }, { id: '경기남부', name: '경기남부', labels: gg, tot: d.groupTotals[1] },
    ...d.groups.map((g) => ({ id: g.label, name: g.key, labels: g.members, tot: g })),
    ...d.regions.map((r) => ({ id: r.label, name: r.short, labels: [r.label], tot: r }))];
}
function renderTrend(inArea) {
  const d = home.data, el = $('#hTrend');
  el.hidden = home.view !== 'grp';
  if (el.hidden) return;
  home.tpick ||= ['서울', 'G:강남 4구', 'G:노도강', 'G:신분당선 라인'];
  const n = home.tw, P = TW.find(([w]) => w === n)[1], kP = { 13: 'change13w', 26: 'change26w', 52: 'change52w', 104: 'change104w' }[n];
  const gs = d.groups.filter(inArea).map((g) => ({ ...g, line: trendLine(g.members, n) })).filter((g) => g.line);
  const seoul = trendLine(['서울'], n);
  const all = gs.flatMap((g) => g.line.map((x) => x.v)).concat(seoul ? seoul.map((x) => x.v) : []);
  const lo = Math.min(100, ...all), hi = Math.max(100, ...all), pad = (hi - lo) * 0.08 || 1;
  const Y = (v) => 40 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * 40;
  const path = (line) => line.map((x, i) => `${i ? 'L' : 'M'}${(i / (line.length - 1) * 100).toFixed(2)},${Y(x.v).toFixed(2)}`).join('');
  const end = (line) => line.at(-1).v / 100 - 1;
  gs.sort((a, b) => end(b.line) - end(a.line));
  const pct = (v, dg = 1) => (v == null ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(dg)}%`);
  const T = trendTargets(), byId = Object.fromEntries(T.map((t) => [t.id, t]));
  home.tpick = home.tpick.filter((id) => byId[id]);
  const sets = home.tpick.map((id, k) => ({ id, name: byId[id].name, color: SERIES[k], line: trendLine(byId[id].labels, n), tot: byId[id].tot }));
  const drawn = sets.filter((s) => s.line);
  // 결론 한 문장: 많이 오른 순
  const said = [...drawn].sort((a, b) => end(b.line) - end(a.line)).map((s) => `${s.name} <em class="${end(s.line) >= 0 ? 'up' : 'down'}">${pct(end(s.line), 0)}</em>`);
  el.innerHTML = `<div class="sec">장기 흐름 <small>${weekLabel(d.week)} 기준 · 기간 시작 = 100</small></div>
    <div class="seg small" id="hTw">${TW.map(([w, l]) => `<button data-w="${w}" class="${w === n ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="minis">${gs.map((g) => { const v = end(g.line), k = home.tpick.indexOf(g.label); return `<button class="mini${k >= 0 ? ' on' : ''}" data-g="${esc(g.label)}" style="${k >= 0 ? `--pc:${SERIES[k]}` : ''}" aria-label="${esc(g.key)} ${P} ${pct(v)}, 누르면 아래 비교 그래프에 ${k >= 0 ? '빼기' : '넣기'}">
      <span class="mt">${k >= 0 ? `<i style="background:${SERIES[k]}"></i>` : ''}${esc(g.key)}</span><b class="${v > 0.0005 ? 'up' : v < -0.0005 ? 'down' : ''}">${pct(v)}</b>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" x2="100" y1="${Y(100).toFixed(2)}" y2="${Y(100).toFixed(2)}" class="m100"/>
        ${seoul ? `<path d="${path(seoul)}" class="mseoul"/>` : ''}<path d="${path(g.line)}" class="mline"/></svg>
      <small class="ms">이번 주 ${pct(g.change1w, 2)}</small></button>`; }).join('')}</div>
    <p class="gnote"><span class="lg"><i class="l1"></i>묶음</span> <span class="lg"><i class="l2"></i>서울 전체</span> · ${P} 많이 오른 순 · 모든 칸 같은 눈금 · 칸을 누르면 아래 비교 그래프에 넣고 빼요</p>
    <div class="sec">겹쳐 보기 <small>최대 4개 · ${P}</small></div>
    <h3 class="ctitle">${drawn.length ? `${P} 동안 ${said.join(', ')}` : '고른 지역은 부동산원 지수가 아직 없어요'}</h3>
    <div class="chips" id="tChips">${sets.map((s) => `<button class="chip" data-x="${esc(s.id)}"><i style="background:${s.color}"></i>${esc(s.name)} ✕</button>`).join('')}
      ${sets.length < 4 ? `<select class="chip add" id="tAdd" aria-label="비교할 지역 넣기"><option value="">+ 넣기</option>
        <optgroup label="전체">${T.slice(0, 2).filter((t) => !home.tpick.includes(t.id)).map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>
        <optgroup label="묶음">${d.groups.filter((g) => !home.tpick.includes(g.label)).map((g) => `<option value="${esc(g.label)}">${esc(g.key)}</option>`).join('')}</optgroup>
        <optgroup label="구">${d.regions.filter((r) => !home.tpick.includes(r.label) && d.idxSeries[r.label]).map((r) => `<option value="${esc(r.label)}">${esc(r.short)}</option>`).join('')}</optgroup></select>` : ''}</div>
    <div class="fig" id="tChart"></div>
    <div class="ttable-wrap"><table class="ttable"><tr><th></th>${KC.map(([, l]) => `<th>${l}</th>`).join('')}</tr>
      ${sets.map((s) => `<tr><th><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</th>${KC.map(([, , w]) => { const l = trendLine(byId[s.id].labels, w), v = l && l.length === w + 1 ? end(l) : null; return `<td class="${v > 0.0002 ? 'up' : v < -0.0002 ? 'down' : ''}">${v == null ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1)}`}</td>`; }).join('')}</tr>`).join('')}</table></div>
    <p class="gnote">누적 변동률 %. 묶음·경기남부는 구마다 (기준 주 지수 ÷ 기간 시작 지수)를 단순 평균 · 한국부동산원 주간 아파트 매매가격지수 · 과천·동탄은 부동산원 지수가 생기면 자동으로 들어가요</p>`;
  if (drawn.length) lineChart($('#tChart'), drawn.map((s) => ({ name: s.name, color: s.color, pts: s.line.map((x) => ({ week: x.u, v: x.v })) })), { base: 100, fmt: (v) => v.toFixed(1) });
  else $('#tChart').innerHTML = '';
  const redraw = () => renderTrend(inArea);
  $('#hTw').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; home.tw = +b.dataset.w; redraw(); };
  el.querySelectorAll('.mini').forEach((b) => b.onclick = () => {
    const id = b.dataset.g, k = home.tpick.indexOf(id);
    if (k >= 0) home.tpick.splice(k, 1); else if (home.tpick.length < 4) home.tpick.push(id); else return alert('겹쳐 보기는 4개까지예요. 아래에서 하나를 빼 주세요');
    redraw();
  });
  el.querySelectorAll('#tChips [data-x]').forEach((b) => b.onclick = () => { home.tpick = home.tpick.filter((x) => x !== b.dataset.x); redraw(); });
  $('#tAdd') && ($('#tAdd').onchange = (e) => { if (e.target.value) { home.tpick.push(e.target.value); redraw(); } });
}
function updateCmpBar() {
  const onR = $('#region').classList.contains('on'), n = home.picked.length;
  $('#cmpBar').hidden = !(onR && n >= 2);
  document.body.classList.toggle('cmpon', onR && n >= 2);   // 띠가 보이면 목록 아래 여백을 늘려 맨 아래 줄도 누를 수 있게
  $('#cmpText').innerHTML = `<span class="dots">${home.picked.map((_, i) => `<i style="background:${SERIES[i]}"></i>`).join('')}</span>${n}곳 겹쳐서 비교하기`;
}
$('#hArea').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; home.area = b.dataset.a; document.querySelectorAll('#hArea button').forEach((x) => x.classList.toggle('on', x === b)); renderHomeList(); };
$('#cmpBar').onclick = openCompare;

// ---------- ② 비교하기 ----------
async function openCompare() {
  if (home.picked.length < 2) return;
  home.cmp = await get('/api/compare?r=' + encodeURIComponent(home.picked.join(','))); tried('compare');
  showPanel('compare', 'region'); renderCompare();
}
const PERIOD = { 13: '3개월', 52: '1년', 104: '2년' };
function renderCompare() {
  const list = home.cmp, d = home.data; if (!list) return;
  const P = PERIOD[home.weeks];
  const allSets = list.map((r, k) => {
    const s = r.index.slice(-home.weeks - 1); const b = s[0]?.value;
    if (r.memberIdx?.length) {   // 묶음: 구마다 기간 시작 = 100으로 맞춘 뒤 단순 평균
      const ms = r.memberIdx.map((m) => new Map(m.map((x) => [x.period, x.value]))), p0 = s[0]?.period;
      return { name: nameOf(r), color: SERIES[k], pts: s.map((x) => ({ week: x.week, v: p0 && ms.every((m) => m.has(x.period) && m.has(p0)) ? ms.reduce((a, m) => a + m.get(x.period) / m.get(p0), 0) / ms.length * 100 : null })) };
    }
    return { name: nameOf(r), color: SERIES[k], pts: s.map((x) => ({ week: x.week, v: b ? x.value / b * 100 : null })) };
  });
  // 부동산원 지수가 아직 없는 지역(예: 새로 넣은 지역, 금요일 수집 전)은 그래프·결론에서 빼고 표에만 둔다
  const sets0 = allSets.filter((x) => x.pts.length >= 2), noIdx = allSets.filter((x) => x.pts.length < 2);
  // 기간 전체 자료가 없는 곳(예: 남부 = 동탄 지수가 45주뿐)은 그래프엔 두되 결론 문장 비교에서는 뺀다(표의 '1년 –'과 맞춤, 2026-12-11)
  const full = sets0.filter((x) => x.pts.length >= home.weeks + 1), short = sets0.filter((x) => !full.includes(x));
  const sets = full.length ? full : sets0;
  const ch = sets.map((s) => (s.pts.at(-1)?.v ?? 100) / 100 - 1);
  // 결론 한 문장
  const max = Math.max(...ch), ups = sets.filter((s, i) => ch[i] > 0 && max - ch[i] <= 0.03), downs = sets.filter((s, i) => ch[i] < 0);
  const nm = (arr) => arr.map((s) => s.name).join('·');
  let t;
  if (ups.length) {
    const n1 = nm(ups); t = `${n1}${eun(n1)} ${P} 새 <em class="up">${Math.round(max * 100)}% 올랐고</em>`;
    if (downs.length) { const n2 = nm(downs); t += `, ${n2}${eun(n2)} <em class="down">${P} 전보다 낮아요</em>`; }
    else { const lo = sets[ch.indexOf(Math.min(...ch))]; t += lo && !ups.includes(lo) ? `, ${lo.name}${eun(lo.name)} ${(Math.min(...ch) * 100).toFixed(1)}%예요` : '요'; t = t.replace('올랐고요', '올랐어요').replace('올랐고</em>요', '올랐어요</em>'); }
  } else { const n2 = nm(downs.length ? downs : sets); t = `${n2}${eun(n2)} 모두 <em class="down">${P} 전보다 낮아요</em>`; }
  if (!sets.length) t = '고른 지역은 아직 부동산원 주간 지수가 없어요';
  $('#cTitle').innerHTML = t + (noIdx.length && sets.length ? `<small class="title-note">${esc(nm(noIdx))}: 부동산원 지수 아직 없음(표의 실거래만)</small>` : '')
    + (full.length && short.length ? `<small class="title-note">${esc(nm(short))}: ${P} 치 지수가 다 있지 않아 문장 비교에서 뺐어요(그래프는 있는 주부터)</small>` : '');
  $('#cKicker').textContent = `${weekLabel(d.week)} · 기간 시작 = 100`;
  $('#cChips').innerHTML = list.map((r, k) => `<span class="chip"><i style="background:${SERIES[k]}"></i>${esc(r.short)}</span>`).join('') + (list.length < 4 ? '<button class="chip add" id="cAdd">+ 추가</button>' : '');
  $('#cAdd') && ($('#cAdd').onclick = () => goTab('region'));
  if (sets0.length) lineChart($('#cChart'), sets0, { base: 100, fmt: (v) => v.toFixed(1) }); else $('#cChart').innerHTML = '<p class="note">매주 금요일 부동산원 수집 뒤에 그래프가 생겨요.</p>';
  const p84 = d.windows?.label.price, vl = d.windows?.label.volume;
  const st = (label, val, sub, srcAttr = '') => `<div${srcAttr}><small>${label}</small><b>${val}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  $('#cTable').innerHTML = list.map((r, k) => `<div class="card2 ccard"><div class="cch"><i style="background:${SERIES[k]}"></i><b>${esc(nameOf(r))}</b>${r.group ? `<small>${r.members.length}곳 평균</small>` : ''}</div><div class="ccgrid">
    ${st('이번 주', r.change1w == null ? '–' : sgnPct(r.change1w), r.idxBasis ? `${esc(r.idxBasis)} 기준` : '', src(`${r.short} 이번 주`, `${((r.change1w ?? 0) * 100).toFixed(2)}%`, RONE, '주간 매매가격지수', r.idxBasis ? `${r.idxBasis} 기준` : r.label, '이번 주 ÷ 지난주 − 1'))}
    ${st('1년', sgnPct(r.change52w, 1), '', src(`${r.short} 1년`, `${((r.change52w ?? 0) * 100).toFixed(1)}%`, RONE, '주간 매매가격지수', r.label, '이번 주 ÷ 52주 전 − 1'))}
    ${st('84㎡ 실거래', eok(r.median84), `${r.median84n}건`, src(`${r.short} 84㎡ 실거래 중위가`, eok(r.median84), '국토부 실거래', '아파트 매매', '전용 80~86㎡', `${p84} 계약`, '해제 제외', `${r.median84n}건의 가운데 값`))}
    ${st('거래량 작년 대비', sgnPct(r.volumeYoY, 0), '', src(`${r.short} 거래량`, `${Math.round((r.volumeYoY ?? 0) * 100)}%`, '국토부 실거래', '아파트 매매 건수', vl, `${r.volume}건 ÷ ${r.volumeLy}건 − 1`))}
    ${st('사려는 사람', r.demand == null ? '–' : r.demand.toFixed(0), r.demand == null ? '' : r.demand > 100 ? '사는 쪽 많음' : '파는 쪽 많음', src(`${r.short} 매수심리`, r.demand?.toFixed(1), RONE, '매매수급지수', r.demandZone, '100 초과 = 살 사람 많음'))}
  </div></div>`).join('');
  $('#cFoot').textContent = `84㎡ 실거래 = 전용 80~86㎡ ${p84} 계약 중위가 · 거래량 = ${vl} · 매수심리 = 부동산원 매매수급지수(권역 값, 100 초과면 살 사람 많음). 숫자를 길게 누르면 계산 순서가 보여요. ${d.disclaimer}`;
}
$('#cPeriod').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; home.weeks = +b.dataset.w; document.querySelectorAll('#cPeriod button').forEach((x) => x.classList.toggle('on', x === b)); renderCompare(); };
$('#cBack').onclick = () => goTab('region');

// 기간 시작 = 100 선 그래프: 2px 선, 100 점선 기준선, 끝점 + 오른쪽 이름표(겹치면 위아래로 밀기), 누르면 그 주 값
function lineChart(el, sets, o = {}) {
  el.innerHTML = '<svg></svg><div class="tip"></div>';
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip');
  let geo = null;
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight; if (!W) return;
    const n = Math.max(...sets.map((s) => s.pts.length));
    const vals = sets.flatMap((s) => s.pts.map((p) => p.v)).filter((v) => v != null);
    const ticks = niceTicks(Math.min(...vals, o.base), Math.max(...vals, o.base), 4);
    const lo = ticks[0], hi = ticks.at(-1);
    const labW = Math.max(...sets.map((s) => (s.name.length * 12) + 34));
    const m = { l: 30, r: Math.min(96, labW), t: 10, b: 24 };
    const X = (i) => m.l + i / Math.max(1, n - 1) * (W - m.l - m.r), Y = (v) => m.t + (hi - v) / (hi - lo || 1) * (H - m.t - m.b);
    let g = ticks.map((t) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${+t.toFixed(1)}</text>`).join('');
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(o.base)}" y2="${Y(o.base)}" stroke="var(--faint)" stroke-dasharray="3 3"/>`;
    const ref = sets.find((s) => s.pts.length === n) || sets[0];
    g += `<text x="${m.l}" y="${H - 6}">${ref.pts[0]?.week.slice(2).replace(/-/g, '.') || ''}</text><text x="${W - m.r}" y="${H - 6}" text-anchor="end">${ref.pts.at(-1)?.week.slice(2).replace(/-/g, '.') || ''}</text>`;
    g += sets.map((s) => { const off = n - s.pts.length; return `<path d="${s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(i + off).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ' stroke-dasharray="4 4"' : ''}/>`; }).join('');
    // 끝점 이름표: 실제 위치로 줄 세운 뒤 14px 간격이 안 되면 아래로 밀고, 넘치면 위로 당긴다
    const ends = sets.map((s, k) => ({ k, y: Y(s.pts.at(-1).v), s })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].ly = Math.max(ends[i].y, (ends[i - 1].ly ?? ends[i - 1].y) + 15);
    ends[0].ly = ends[0].y; for (let i = 1; i < ends.length; i++) ends[i].ly ??= ends[i].y;
    const over = (ends.at(-1).ly) - (H - m.b); if (over > 0) ends.forEach((e) => e.ly -= over);
    g += ends.map((e) => `<circle cx="${X(n - 1)}" cy="${e.y}" r="4" fill="${e.s.color}" stroke="var(--bg)" stroke-width="2"/>
      ${Math.abs(e.ly - e.y) > 2 ? `<line x1="${X(n - 1) + 6}" x2="${X(n - 1) + 12}" y1="${e.y}" y2="${e.ly}" stroke="var(--faint)"/>` : ''}
      <text class="lab" x="${X(n - 1) + 14}" y="${e.ly + 4}">${esc(e.s.name)} ${o.fmt(e.s.pts.at(-1).v)}</text>`).join('');
    g += '<g id="xh"></g>';
    svg.innerHTML = g; geo = { X, Y, n, m, W, H };
  };
  const hover = (e) => {
    if (!geo) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left;
    const i = Math.max(0, Math.min(geo.n - 1, Math.round((x - geo.m.l) / (geo.W - geo.m.l - geo.m.r) * (geo.n - 1))));
    const rows = sets.map((s) => ({ s, p: s.pts[i - (geo.n - s.pts.length)] })).filter((z) => z.p);
    if (!rows.length) return;
    svg.querySelector('#xh').innerHTML = `<line x1="${geo.X(i)}" x2="${geo.X(i)}" y1="${geo.m.t}" y2="${geo.H - geo.m.b}" stroke="var(--faint)"/>` +
      rows.map((z) => `<circle cx="${geo.X(i)}" cy="${geo.Y(z.p.v)}" r="4" fill="${z.s.color}" stroke="var(--bg)" stroke-width="2"/>`).join('');
    tip.innerHTML = `<b>${rows[0].p.week}</b><br>` + rows.sort((a, b) => b.p.v - a.p.v).map((z) => `<i style="background:${z.s.color}"></i>${esc(z.s.name)} ${o.fmt(z.p.v)}`).join('<br>');
    tip.style.display = 'block';
    const tw = tip.offsetWidth; tip.style.left = `${Math.max(0, Math.min(geo.W - tw, geo.X(i) - tw / 2))}px`; tip.style.top = `${-tip.offsetHeight - 6}px`;
  };
  el.onpointermove = hover; el.onpointerdown = hover;
  el.onpointerleave = () => { tip.style.display = 'none'; svg.querySelector('#xh') && (svg.querySelector('#xh').innerHTML = ''); };
  onResize(el, draw); draw();
}

// ---------- ③ 관심 단지 ----------
const watchState = { data: null, sort: 'budget', scale: null };
async function loadScope() {
  const s = await get('/api/scope').catch(() => null); if (!s) return;
  $('#wScope').textContent = `수집 범위 단지 ${s.complexes.toLocaleString()}곳(대장 ${s.byTier.leader || 0}곳)${s.todo ? ` · 직방 번호 찾는 중 ${s.todo.toLocaleString()}곳` : ''} · ${PUB ? '대장 단지는' : '★ 단지와 대장은'} 매일, 나머지는 1주일에 한 번 호가를 모아요`;
}
async function loadWatch() {
  loadScope();
  const d = watchState.data = await get('/api/weekly-summary');
  for (const w of d.watch) { w.budget = budgetFor(w.region); w.inBudget = countIn(w.askPrices, w.askBins, w.budget, w.askMin); }
  d.budget = budgetFor(d.watch[0]?.region || '서울');
  const B = eok(d.budget, 1), withAsk = d.watch.filter((w) => w.askCount);
  const inb = withAsk.filter((w) => w.inBudget);
  $('#wBud').innerHTML = d.budget == null ? '예산 없음 · <b>내 돈 넣기</b>' : `예산 ${B} · <b>내 돈으로 바꾸기</b>`;
  $('#wBud').onclick = () => goTab('money');
  $('#wTitle').innerHTML = !d.watch.length ? '관심 단지를 ★해 보세요' : d.budget == null ? `★ ${d.watch.length}곳 · 내 돈을 넣으면 예산 안 매물을 세어 줘요` : `예산 ${B} 안 매물이 <em class="down">${inb.length}개 단지에 ${APX}${inb.reduce((a, w) => a + w.inBudget, 0)}개</em> 있어요`;
  $('#wCount').textContent = `★ ${d.watch.length}개`;
  $('#wSortBudget').textContent = `${B} 안 매물순`;
  $('#wLegend').innerHTML = `<span><i style="background:var(--s1)"></i>최근 실거래</span><span><i class="bandk"></i>호가 범위</span><span><i class="redline"></i>호가 중앙</span><span><i class="dash"></i>예산 ${B}</span>`;
  // 모든 카드가 같은 눈금(억 단위로 반올림)
  const vals = withAsk.flatMap((w) => [w.askMin, w.askMax, w.tradeMedian]).filter(Boolean).concat(d.budget ?? []);
  const lo = Math.floor(Math.min(...vals) / 10000) * 10000, hi = Math.ceil(Math.max(...vals) / 10000) * 10000;
  watchState.scale = [lo, hi];
  if (!changes) changes = await get('/api/changes').catch(() => null);
  renderWatch(); renderRec(); renderWatchChanges(); renderWatchReq();
}
const gapBadge = (g) => g == null ? '<span class="badge2">실거래 없음</span>' : `<span class="badge2 ${g >= 0.05 ? 'hi' : g <= -0.02 ? 'lo' : ''}">호가 ${g > 0 ? '+' : ''}${(g * 100).toFixed(1)}%</span>`;
// 공통 눈금 막대: 분홍 = 호가 범위, 빨간 짧은 선 = 호가 중앙, 파란 점 = 실거래, 점선 = 예산(또는 기준값)
function scaleBar([lo, hi], { min, max, med, trade, ref }, axis = true) {
  const P = (v) => `${((v - lo) / (hi - lo) * 100).toFixed(2)}%`;
  return `<div class="scale"><div class="track"></div>
    ${min != null ? `<div class="band" style="left:${P(min)};width:calc(${P(max)} - ${P(min)})"></div>` : ''}
    ${ref != null && ref >= lo && ref <= hi ? `<div class="bud" style="left:${P(ref)}"></div>` : ''}
    ${med != null ? `<div class="med" style="left:${P(med)}"></div>` : ''}
    ${trade != null ? `<div class="tr" style="left:${P(trade)}"></div>` : ''}
    ${axis ? `<span class="ax l" style="left:0">${eok(lo)}</span><span class="ax r" style="left:100%">${eok(hi)}</span>` : ''}</div>`;
}
// 어제 이후 이 관심 평형에 바뀐 것(카드 안 한 줄)
function whyOf(id) {
  const x = changes?.items?.find((i) => String(i.id) === String(id)); if (!x || !(x.pricesBefore || x.hadPrev || changes.prevTradeDay)) return '';
  const out = [], t = x.newTrades || [], c = (x.moved || []).filter((m) => m.to < m.from), n = chgN(x);
  if (t.length) out.push(`새 실거래: ${eok(t[0].price)} (${md(t[0].date)} 계약${t[0].floor != null ? `, ${t[0].floor}층` : ''})${t.length > 1 ? ` 외 ${t.length - 1}건` : ''}`);
  if (n.a) out.push(`새 매물 ${n.a}`);
  if (c.length) out.push(`값 내림 ${eok(c[0].from)} → ${eok(c[0].to)}`); else if (n.c) out.push(`값 내린 매물 ${n.c}`);
  if (n.u) out.push(`값 올림 ${n.u}`);
  if (x.gone) out.push(`매물 ${x.gone}개 빠짐`);
  return out.join(' · ');
}
// 세대수·준공·매물 수(2026-12-11): 없는 값은 빼고 이어 붙인다
const hhTxt = (x) => x.households ? `${Number(x.households).toLocaleString()}세대` : '';
const infoLine = (...a) => a.filter(Boolean).join(' · ');
const areaPlace = (x) => `${(x.region || '').split(' ').slice(1).join(' ') || x.region || ''} ${x.dong || ''}`.trim();
function watchCard(w, d) {
  const gapTxt = w.gap == null ? '최근 3개월 실거래가 없어 비교할 수 없어요' : w.gap > 0.005 ? `부르는 값이 실제 거래보다 <em class="up">${(w.gap * 100).toFixed(1)}% 높아요</em>` : w.gap < -0.005 ? `부르는 값이 실제 거래보다 <em class="down">${(-w.gap * 100).toFixed(1)}% 낮아요</em>` : '부르는 값이 실제 거래와 비슷해요';
  const why = whyOf(w.id);
  return `<div class="card2 click wcard" data-open="${w.id}">
    <div class="wtop"><div><div class="wname">${why ? '<span class="cdot"></span>' : ''}${esc(cname(w.name, w.dong))}</div><div class="wsub">${(() => { const ps = [`${w.area ?? '–'}㎡`, w.station || w.region, hhTxt(w), w.askTotal != null ? `매물 ${w.askTotal}개` : ''].filter(Boolean), last = ps.pop();   // 마지막 말과 📍는 한 줄로
      return `${esc(ps.join(' · '))}${ps.length ? ' · ' : ''}<span style="white-space:nowrap">${esc(last)}${w.lat ? ` <button class="pinbtn" data-map="w:${w.id}" aria-label="${esc(w.name)} 위치 지도">📍</button>` : ''}</span>`; })()}</div></div>
      ${w.budget == null ? '' : `<span class="inb${w.inBudget ? '' : ' none'}">예산 안 ${APX}${w.inBudget}개</span>`}</div>
    <div class="w3">
      <div${src(`${w.name} 가장 싼 매물`, eok(w.askMin), '직방 매물(+네이버 CSV)', `${w.name} ${w.area}㎡`, `${d.askingRun} 수집`, `${w.askCount}개 중 가장 낮은 값`)}><small>가장 싼 매물</small><b>${eok(w.askMin)}</b>${chkTag(w.askMin, w.lastTrade?.price_manwon ?? w.tradeMedian)}<em>이 평형 ${w.askCount}개</em></div>
      <div><small>호가 가운데</small><b>${eok(w.askMedian)}</b><em>중앙값</em></div>
      <div${src(`${w.name} 실거래`, eok(w.tradeMedian), '국토부 실거래', `${w.name} ${w.area}㎡`, `${d.tradeWindow?.from}~${d.tradeWindow?.to} 계약`, '해제 제외', `${w.tradeCount}건의 가운데 값`)}><small>실제 거래</small><b>${w.tradeCount ? eok(w.tradeMedian) : '–'}</b><em>최근 3개월 ${w.tradeCount}건</em></div>
    </div>
    <p class="wtr">${gapTxt}</p>${why ? `<p class="wwhy">${why}</p>` : ''}</div>`;
}
function renderWatch() {
  const d = watchState.data; if (!d) return;
  const withAsk = d.watch.filter((w) => w.askCount), none = d.watch.filter((w) => !w.askCount);
  const [lo, hi] = watchState.scale;
  let html;
  if (watchState.sort === 'station') {
    const by = {}; for (const w of withAsk) (by[w.station || '기타'] ||= []).push(w);
    html = Object.entries(by).map(([st, rows]) => `<div class="sec">${esc(st)} <small>${rows.length}곳</small></div>` + rows.sort((a, b) => b.inBudget - a.inBudget).map((w) => watchCard(w, d)).join('')).join('');
  } else {
    const rows = [...withAsk].sort(watchState.sort === 'budget' ? (a, b) => b.inBudget - a.inBudget || (a.gap ?? 9) - (b.gap ?? 9) : (a, b) => (a.gap ?? 9) - (b.gap ?? 9));
    html = rows.map((w) => watchCard(w, d)).join('');
  }
  $('#wCards').innerHTML = html;
  const nw = none.filter((w) => whyOf(w.id)).length;
  $('#wEmpty').hidden = !none.length;
  $('#wEmpty').innerHTML = `<summary>${nw ? '<span class="cdot"></span>' : ''}지금 매물 없는 관심 평형 ${none.length}개${nw ? ` · 바뀐 것 ${nw}` : ''}</summary>` + none.map((w) => { const why = whyOf(w.id); return `<div class="row" data-open="${w.id}"><span>${why ? '<span class="cdot"></span>' : ''}${esc(w.name)} <b class="areatag">${w.area ?? '–'}㎡</b><small>${esc(w.station || '')}${why ? ` · <b class="wwhy2">${why}</b>` : ''}</small></span><small>${w.tradeCount ? `실거래 ${eok(w.tradeMedian)}` : '실거래 없음'}</small></div>`; }).join('');
  document.querySelectorAll('#watch [data-open]').forEach((el) => el.onclick = () => openDetail(el.dataset.open));
}
$('#wSortSel').onchange = (e) => { watchState.sort = e.target.value; renderWatch(); };
$('#wSort').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; watchState.sort = b.dataset.s; document.querySelectorAll('#wSort button').forEach((x) => x.classList.toggle('on', x === b)); renderWatch(); };
let searchT2; $('#wSearch').oninput = () => { clearTimeout(searchT2); searchT2 = setTimeout(searchComplex, 300); };
async function searchComplex() {
  const q = $('#wSearch').value.trim(); if (!q) { $('#wResults').innerHTML = ''; return; }
  const { found: list, pending } = await get('/api/complex-search?v=2&q=' + encodeURIComponent(q));
  if ($('#wSearch').value.trim() !== q) return;
  const line = (c) => { const asks = c.areas.reduce((t, a) => t + (a.asks || 0), 0), meds = c.areas.map((a) => a.askMedian).filter(Boolean), mine = c.areas.filter((a) => a.watchId);
    return `<button class="srow1" data-zopen="${c.zigbang_id}"><span><b>${mine.length ? '<span class="gstar">★</span> ' : ''}${esc(c.name)}</b><small>${esc(c.region)} ${esc(c.dong)}${c.households ? ` · ${Number(c.households).toLocaleString()}세대` : ''}</small></span>
      <span class="r">${asks ? `<b>${eok(Math.min(...meds))}~</b><small>매물 ${asks}개</small>` : '<small>매물 없음</small>'}</span></button>`; };
  $('#wResults').innerHTML = list.length ? `<p class="note">누르면 단지가 열리고, 평형을 고른 뒤 ★해요</p>` + list.map(line).join('') : '<p class="note">찾지 못했어요. 이름 일부나 동 이름으로 찾아보세요.</p>';
  document.querySelectorAll('#wResults [data-add]').forEach((b) => b.onclick = async () => {
    const r = await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: b.dataset.add, area: b.dataset.area }) }).then((x) => x.json());
    $('#wMsg').textContent = r.error || (PUB ? `★ ${b.dataset.area}㎡ 넣었어요(이 기기에 저장).` : `★ ${b.dataset.area}㎡ 넣었어요. 다음 수집(매일 새벽)부터 이 단지 호가를 매일 모아요.`); searchComplex(); loadWatch();
  });
  document.querySelectorAll('#wResults [data-del]').forEach((b) => b.onclick = async () => {
    if (!confirm(`${b.dataset.name}을(를) 관심에서 뺄까요? (이 평형의 날짜별 기록도 지워집니다)`)) return;
    await fetch('/api/watch/' + b.dataset.del, { method: 'DELETE' });
    $('#wMsg').textContent = `${b.dataset.name} 뺐어요.`; searchComplex(); loadWatch();
  });
  document.querySelectorAll('#wResults [data-zopen]').forEach((b) => b.onclick = () => openDetail('z' + b.dataset.zopen));
}

// ---------- ④ 단지 상세 ----------
const det = { d: null, key: null, from: 'watch', simAll: false, sim: null };
async function openDetail(key, area) {
  const cur = document.querySelector('.panel.on')?.id;
  if (cur !== 'detail') det.from = ['rdetail', 'today', 'region', 'commute'].includes(cur) ? cur : 'watch';
  det.key = String(key); det.simAll = false;
  const d = det.d = await get(`/api/watch/${encodeURIComponent(det.key)}/detail${area ? `?area=${area}` : ''}`);
  if (d.error) return alert(d.error);
  d.budget = budgetFor(d.region); d.askN = d.asks ? d.asks.length : d.askCount || 0; d.inBudget = countIn(d.asks?.map((a) => a.price), d.askBins, d.budget, d.askMin);
  showPanel('detail', ['rdetail', 'region'].includes(det.from) ? 'region' : det.from === 'today' ? 'today' : 'watch'); renderDetail();
  det.sim = null; $('#dSim').innerHTML = '<p class="note">찾는 중…</p>';
  det.sim = await get(`/api/similar?complex=${encodeURIComponent(d.watched ? d.id : 'z' + d.zid)}&area=${d.area}`);
  renderSimilar();
}
function renderDetail() {
  const d = det.d, B = eok(d.budget);
  $('#dName').textContent = cname(d.name, d.dong);
  $('#dStar').classList.toggle('off', !d.watched); $('#dStar').setAttribute('aria-label', d.watched ? `${d.area}㎡ 관심에서 빼기` : `${d.area}㎡ 관심에 넣기`);
  $('#dStarNote').textContent = d.watched ? `★ ${d.area}㎡ 관심` : `☆ ${d.area}㎡`;
  const first = d.trades[0], last = d.trades.at(-1);
  $('#dKicker').innerHTML = `${esc(infoLine(areaPlace(d), hhTxt(d), d.built ? `${d.built}년 준공` : ''))}<br>${esc(infoLine(d.trades2y != null ? `실거래 ${d.trades2y}건(2년)` : '', d.askTotal != null ? `매물 ${d.askTotal}개` : ''))}`;
  // 문장은 쉼표에서만 줄바꿈(덩어리마다 inline-block), 숫자+%+높아요는 한 덩어리
  const gapT = d.gap == null ? '' : Math.abs(d.gap) < 0.005 ? ' <span class="cl">호가는 실거래와 비슷해요</span>' : ` <span class="cl">호가가 실거래보다 <em class="${d.gap >= 0 ? 'up' : 'down'}">${(Math.abs(d.gap) * 100).toFixed(1)}% ${d.gap >= 0 ? '높아요' : '낮아요'}</em></span>`;
  $('#dTitle').innerHTML = !d.askN ? `<span class="cl">지금 매물이 없어요${last ? '.' : ''}</span>${last ? ` <span class="cl">최근 실거래 <em>${eok(last.price)}</em></span>` : ''}` : d.budget == null ? `<span class="cl">매물 <em>${d.askN}개</em>${gapT ? ',' : ''}</span>${gapT}` : `<span class="cl">예산 안 매물 <em class="${d.inBudget ? 'down' : ''}">${APX}${d.inBudget}개</em>${gapT ? ',' : ''}</span>${gapT}`;
  $('#dChk').innerHTML = chkGap(d.askMin, last?.price) ? `${chkTag(d.askMin, last.price)} 가장 싼 호가 ${eok(d.askMin)}이 최근 실거래 ${eok(last.price)}과 15% 넘게 달라요. 매물 조건(층·수리·전세 낀 집 등)을 확인해 보세요.` : '';
  $('#dTiles').innerHTML = `
    <div class="tile"${src('최근 실거래', last ? eok(last.price) : '–', '국토부 실거래', `${d.name} ${d.area}㎡`, '해제 제외', '가장 최근 계약')}><small>최근 실거래</small><b>${last ? eok(last.price) : '–'}</b><span>${last ? `${md(last.date)} · ${floorTxt(last.floor)}` : '2년 안 거래 없음'}</span></div>
    <div class="tile"${src('호가 중앙', eok(d.askMedian), '직방 매물(+네이버 CSV)', `${d.name} ${d.area}㎡`, `${d.askingRun} 수집`, `${d.askN}개의 가운데 값`)}><small>호가 중앙</small><b>${eok(d.askMedian)}</b><span>매물 ${d.askN}개</span></div>
    <div class="tile"${src(`${B} 이하 매물`, `${d.inBudget}개`, '직방 매물(+네이버 CSV)', `${d.name} ${d.area}㎡`, `예산 ${B} 이하`, '개수')}><small>${d.budget == null ? '예산 안 매물' : B + ' 이하 매물'}</small><b class="${d.inBudget ? 'down' : ''}">${d.budget == null ? '–' : APX + d.inBudget}<em>${d.budget == null ? '' : '개'}</em></b><span>${d.budget == null ? '내 돈을 넣으면 보여요' : PUB ? '5천만원 단위로 셈' : '예산 기준'}</span></div>`;
  $('#dAreaNote').textContent = d.areas.length > 1 ? '평형마다 따로 ★할 수 있어요' : ''; $('#dAreaNote').parentElement.hidden = d.areas.length < 2; $('#dAreas').hidden = d.areas.length < 2;
  $('#dAreas').innerHTML = d.areas.length > 1 ? d.areas.map((a) => `<button class="${a.area === d.area ? 'on' : ''}" data-area="${a.area}"${a.asks ? '' : ' style="opacity:.5"'}>${a.watchId ? '★ ' : ''}${a.area}㎡${a.asks ? ` <small>${a.asks}개</small>` : ''}</button>`).join('') : '';
  document.querySelectorAll('#dAreas [data-area]').forEach((b) => b.onclick = () => openDetail(det.key, b.dataset.area));
  // 고른 평형 칩이 보이게 가로로 옮기고, 오른쪽에 더 있으면 흐리게
  const ch = $('#dAreas'), on = ch.querySelector('.on');
  const fade = () => ch.classList.toggle('more', ch.scrollLeft + ch.clientWidth < ch.scrollWidth - 4);
  if (on) ch.scrollLeft = Math.max(0, on.offsetLeft - ch.offsetLeft - (ch.clientWidth - on.offsetWidth) / 2);
  ch.onscroll = fade; requestAnimationFrame(fade);
  $('#dLegend').innerHTML = `<span><i style="background:var(--s1)"></i>6층 이상</span><span><i class="hollow"></i>1~5층</span><span><i class="bandk"></i>지금 호가</span><span><i class="redline"></i>호가 중앙</span>${(() => { const v = (d.trades || []).map((t) => t.price).concat(d.asks ? d.asks.map((x) => x.price) : [d.askMin, d.askMedian].filter((x) => x != null)); return d.budget && v.length && d.budget >= Math.min(...v) * 0.8 && d.budget <= Math.max(...v) * 1.2 ? '<span><i class="dash"></i>예산</span>' : d.budget ? `<span>예산 ${eok(d.budget)}은 그래프 밖</span>` : ''; })()}`;
  dotChart($('#dChart'), d);
  renderMiniMap(d);
  $('#dTradesT').innerHTML = `최근 거래 ${d.trades.length}건 <small>${last ? `마지막 ${eok(last.price)} (${md(last.date)})` : ''}</small>`;
  $('#dTradesBox').open = false; $('#dAsksBox').open = false;
  $('#dTrades').innerHTML = d.trades.length ? [...d.trades].reverse().slice(0, 30).map((t) => `<div class="trow"><span>${t.date.replace(/-/g, '.').slice(2)}</span><span>${floorTxt(t.floor)}</span><span class="p">${won(t.price)}</span></div>`).join('') : '<p class="note">최근 2년 이 평형 실거래가 없습니다.</p>';
  // 지금 매물: 같은 층·가격은 ×n, 예산 이하 파란 칩
  const g = {}; for (const a of d.asks || []) { const k = `${a.floor}|${a.price}`; (g[k] ||= { ...a, n: 0 }).n++; }
  $('#dAsksT').innerHTML = `지금 매물 ${d.askN}개 <small>${d.budget == null ? '' : `예산 안 ${APX}${d.inBudget}개 · `}${md(d.askingRun || '')} 수집</small>`;
  $('#dAsks').innerHTML = !d.asks ? (d.askN ? `<p class="note">가장 싼 매물 <b>${eok(d.askMin)}</b> · 호가 가운데 <b>${eok(d.askMedian)}</b>${d.gap == null ? '' : ` · 실거래보다 ${(Math.abs(d.gap) * 100).toFixed(1)}% ${d.gap >= 0 ? '높음' : '낮음'}`}<br>이 주소에서는 매물 하나하나(층·가격)는 보여 주지 않고 요약만 보여요.</p>` : '<p class="note">이 평형은 지금 직방 매물이 없습니다.</p>')
    : d.asks.length ? Object.values(g).map((a) => `<span class="askchip${a.price <= d.budget ? ' in' : ''}"><b>${won(a.price)}</b><small>${floorTxt(a.floor)}${a.n > 1 ? ` ×${a.n}` : ''}</small></span>`).join('') : '<p class="note">이 평형은 지금 직방 매물이 없습니다.</p>';
  $('#dNearB').style.display = d.nearby.length ? '' : 'none';
  $('#dNearT').innerHTML = `같은 역 관심 단지 <small>${esc(d.station || '')}</small>`;
  $('#dNear').innerHTML = d.nearby.map((r) => `<div class="card2 click" data-open="${r.id}"><div class="wtop"><div><div class="wname">${esc(r.name)}</div><div class="wsub">${r.area ?? '–'}㎡ · 매물 ${r.askCount}개</div></div>${gapBadge(r.gap)}</div><div class="simnums"><b>${eok(r.askMedian)}</b>${chkTag(r.askMin, r.tradeMedian)}<span>${r.tradeMedian ? `실거래 ${eok(r.tradeMedian)}` : '최근 실거래 없음'}</span></div></div>`).join('');
  document.querySelectorAll('#dNear [data-open]').forEach((el) => el.onclick = () => openDetail(el.dataset.open));
  $('#dSrc').textContent = `출처: 국토교통부 실거래(계약일, 해제 제외), 직방 매물 ${d.askingRun || ''} 수집. 숫자를 길게 누르면 계산 순서가 보여요. ${d.disclaimer}`;
}
function renderSimilar() {
  const s = det.sim, d = det.d;
  if (!s || s.error) { $('#dSimT').innerHTML = '비슷한 가격의 다른 지역'; $('#dSim').innerHTML = `<p class="note">${esc(s?.error || '자료 없음')}</p>`; return; }
  const [a, b] = s.base.range;
  $('#dSimT').innerHTML = `비슷한 가격, 다른 동네 <small>${s.total}곳 · <button class="linkbtn" id="dSimAll">${det.simAll ? '접기' : '모두 보기 ›'}</button></small>`;
  $('#dSimAll').onclick = () => { det.simAll = !det.simAll; renderSimilar(); };
  if (!det.simAll) {
    $('#dSim').innerHTML = `<div class="hscroll">${s.items.slice(0, 10).map((x) => `<div class="hcard click" data-sim="${x.watchId ?? 'z' + x.zid}" data-area="${x.area}"><div class="wname">${esc(x.name)}</div><div class="wsub">${esc((x.region || '').split(' ')[1] || x.region || '')} · ${x.area}㎡</div><b>${eok(x.askMedian)}</b>${gapBadge(x.gap)}</div>`).join('')}</div><p class="note" style="margin:6px 0 0">이 단지 호가 ${eok(s.base.askMedian)} ±1억 · 면적 가까운 순</p>`;
    document.querySelectorAll('#dSim [data-sim]').forEach((el) => el.onclick = () => openDetail(el.dataset.sim, el.dataset.area));
    return;
  }
  const show = s.items;
  const vals = show.flatMap((x) => [x.askMedian, x.tradeMedian]).filter(Boolean).concat(s.base.askMedian, a, b);
  const sc = [Math.floor(Math.min(...vals) / 5000) * 5000, Math.ceil(Math.max(...vals) / 5000) * 5000];
  $('#dSim').innerHTML = `<p class="note" style="margin:0 0 8px">기준: ${esc(d.name)} ${s.base.area}㎡ 호가 중앙 ${eok(s.base.askMedian)} ±1억 · 내 평형과 가까운 순 · 점선 = 기준 단지 호가</p>` +
    show.map((x) => `<div class="card2 click" data-sim="${x.watchId ?? 'z' + x.zid}" data-area="${x.area}">
      <div class="wtop"><div><div class="wname">${esc(x.name)}${x.lat ? `<button class="pinbtn" data-map="s:${s.items.indexOf(x)}" aria-label="${esc(x.name)} 위치 지도">📍</button>` : ''}</div><div class="wsub">${esc(x.region || '')} · ${x.area}㎡ · 매물 ${x.askCount}개${x.fewListings ? ' <span class="y1">매물 적음</span>' : ''}${x.askAgeDays >= 2 ? ` <span class="y1">${x.askAgeDays}일 전 호가</span>` : ''}</div></div>${gapBadge(x.gap)}</div>
      <div class="simnums"><b>${eok(x.askMedian)}</b><span>${x.tradeCount ? `실거래 ${eok(x.tradeMedian)}${x.tradeCount === 1 ? '<span class="y1">1건</span>' : ` · ${x.tradeCount}건`}` : '최근 실거래 없음'}</span></div>
      ${scaleBar(sc, { med: x.askMedian, trade: x.tradeMedian, ref: s.base.askMedian })}</div>`).join('') +
    '' +
''; 
  $('#dSimMore') && ($('#dSimMore').onclick = () => { det.simAll = true; renderSimilar(); });
  document.querySelectorAll('#dSim [data-sim]').forEach((el) => el.onclick = () => openDetail(el.dataset.sim, el.dataset.area));
}
$('#dBack').onclick = () => { if (det.from === 'rdetail') { showPanel('rdetail', 'region'); renderRegionDetail(); } else if (det.from === 'region') { showPanel('region', 'region'); renderRegion(); } else if (det.from === 'today') goTab('today'); else if (det.from === 'commute') { showPanel('commute', 'watch'); renderCommute(); } else { showPanel('watch', 'watch'); loadWatch(); } };
$('#dStar').onclick = async () => {
  const d = det.d;
  if (d.watched) {
    if (!confirm(`${d.name} ${d.area}㎡를 관심에서 뺄까요? (이 평형의 날짜별 기록도 지워집니다)`)) return;
    await fetch('/api/watch/' + d.id, { method: 'DELETE' }); openDetail('z' + d.zid, d.area);
  } else {
    const r = await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: d.zid, area: d.area }) }).then((x) => x.json());
    if (r.error) return alert(r.error);
    openDetail('z' + d.zid, d.area);
  }
};

// 2년 실거래 점(6층 이상 채운 점, 1~5층 속 빈 점) + 오른쪽 끝 '지금 호가' 칸(분홍 띠 + 중앙 빨간 선) + 예산 점선
function dotChart(el, d) {
  el.innerHTML = '<svg></svg><div class="tip"></div>';
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip');
  const T = d.trades.map((t) => ({ ...t, x: Date.parse(t.date) }));
  let pts = [];
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight; if (!W) return;
    const now = Date.now(), x0 = T.length ? Math.min(T[0].x, now - 730 * 864e5) : now - 730 * 864e5;
    const askW = d.askN ? 46 : 0, aTop = d.askMax ?? d.askMedian;
    const m = { l: 34, r: 10 + askW, t: 12, b: 24 };
    const vals = T.map((t) => t.price).concat(d.asks ? d.asks.map((a) => a.price) : [d.askMin, d.askMedian].filter((v) => v != null));
    if (d.budget && vals.length && d.budget >= Math.min(...vals) * 0.8 && d.budget <= Math.max(...vals) * 1.2) vals.push(d.budget);
    if (!vals.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">이 평형은 2년 실거래·매물이 없습니다</text>`; return; }
    const ticks = niceTicks(Math.min(...vals) / 10000, Math.max(...vals) / 10000, 4).map((v) => v * 10000);
    const lo = ticks[0], hi = ticks.at(-1);
    const X = (t) => m.l + (t - x0) / (now - x0) * (W - m.l - m.r), Y = (v) => m.t + (hi - v) / (hi - lo || 1) * (H - m.t - m.b);
    let g = ticks.map((t) => `<line x1="${m.l}" x2="${W - 10}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${+(t / 10000).toFixed(1)}억</text>`).join('');
    // x축: 6개월마다
    const d0 = new Date(x0); d0.setDate(1); d0.setMonth(Math.ceil(d0.getMonth() / 6) * 6);
    for (let dt = new Date(d0); dt.getTime() <= now; dt.setMonth(dt.getMonth() + 6)) g += `<text x="${X(dt.getTime())}" y="${H - 6}" text-anchor="middle">${String(dt.getFullYear()).slice(2)}.${dt.getMonth() + 1}</text>`;
    if (d.askN) {
      const ax = W - 10 - askW + 8, aw = askW - 8;
      g += `<rect x="${ax}" y="${Y(aTop)}" width="${aw}" height="${Math.max(4, Y(d.askMin) - Y(aTop))}" rx="4" fill="var(--pink)"/>
        <line x1="${ax - 2}" x2="${ax + aw + 2}" y1="${Y(d.askMedian)}" y2="${Y(d.askMedian)}" stroke="var(--up)" stroke-width="2"/>
        <text x="${ax + aw / 2}" y="${H - 6}" text-anchor="middle">지금</text>`;
    }
    if (vals.includes(d.budget)) {
      const by = Y(d.budget), label = `내 예산 ${eok(d.budget)}`;
      g += `<line x1="${m.l}" x2="${W - 10}" y1="${by}" y2="${by}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3"/>
        <rect class="pill" x="${m.l + 2}" y="${by - 20}" width="${label.length * 9 + 16}" height="18" rx="9" fill="var(--ink)"/><text class="pilltx" x="${m.l + 9}" y="${by - 7}" style="fill:var(--bg);font-weight:700">${label}</text>`;
    }
    pts = T.map((t) => ({ ...t, cx: X(t.x), cy: Y(t.price) }));
    const hi6 = (f) => !/^\d+$/.test(String(f)) || +f >= 6;
    g += pts.map((p) => `<circle cx="${p.cx}" cy="${p.cy}" r="4.5" fill="${hi6(p.floor) ? 'var(--s1)' : 'var(--bg)'}" stroke="${hi6(p.floor) ? 'var(--bg)' : 'var(--s1)'}" stroke-width="2"/>`).join('');
    const L = pts.at(-1);
    if (L) {
      const lab = `${md(L.date)} · ${eok(L.price)}`, right = L.cx > W - m.r - 80;
      g += `<circle cx="${L.cx}" cy="${L.cy}" r="6" fill="none" stroke="var(--ink)" stroke-width="2"/><text class="lab" x="${right ? L.cx - 10 : L.cx + 10}" y="${L.cy - 10}" text-anchor="${right ? 'end' : 'start'}">${lab}</text>`;
    }
    svg.innerHTML = g + '<g id="hl"></g>';
    const tx = svg.querySelector('.pilltx'); if (tx) svg.querySelector('.pill').setAttribute('width', tx.getBBox().width + 14);
  };
  const hover = (e) => {
    if (!pts.length) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 1e9; for (const p of pts) { const dd = (p.cx - x) ** 2 + (p.cy - y) ** 2; if (dd < bd) { bd = dd; best = p; } }
    if (!best || bd > 40 ** 2) { tip.style.display = 'none'; return; }
    svg.querySelector('#hl').innerHTML = `<circle cx="${best.cx}" cy="${best.cy}" r="7" fill="none" stroke="var(--s1)" stroke-width="2"/>`;
    tip.innerHTML = `<b>${best.date.replace(/-/g, '.')}</b> · ${floorTxt(best.floor)} · <b>${won(best.price)}</b>`;
    tip.style.display = 'block';
    const tw = tip.offsetWidth; tip.style.left = `${Math.max(0, Math.min(el.clientWidth - tw, best.cx - tw / 2))}px`; tip.style.top = `${Math.max(-30, best.cy - 40)}px`;
  };
  el.onpointermove = hover; el.onpointerdown = hover; el.onpointerleave = () => { tip.style.display = 'none'; };
  onResize(el, draw); draw();
}

// ---------- 더보기 · ⑤ 데이터 연결 ----------
document.querySelectorAll('#more [data-go]').forEach((b) => b.onclick = () => {
  if (b.dataset.go === 'sources') return loadSources();
  goTab(b.dataset.go); document.querySelectorAll('nav.bottom .tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === 'more'));
});
const SRC_BADGE = { ok: '받는 중', pending: '승인 대기', none: '아직 없음', error: '수집 실패', unavailable: '제공 안 됨', manual: '직접 올리기', weekly: '주 1회' };
const SRC_IC = [['doc', '#257de0'], ['trend', '#00b894'], ['bank', '#6a4ce2'], ['house', '#f47230'], ['tag', '#e42939'], ['map', '#00a06b']];
const kdate = (s) => { if (!s) return '–'; const d = new Date(s.includes('T') || s.includes(' ') ? s.replace(' ', 'T') : s); return isNaN(d) ? s : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
async function loadSources() {
  showPanel('sources', 'more');
  const d = await get('/api/sources');
  const all = d.groups.flatMap((g) => g.items), n = (st) => all.filter((x) => st.includes(x.status)).length;
  $('#srcTitle').innerHTML = `자료 ${all.length}가지 중 <em class="down">${n(['ok'])}가지</em>를 매일 받고 있어요`;
  $('#srcSum').innerHTML = `<div class="tile"><small>받는 중</small><b style="color:var(--good)">${n(['ok'])}</b></div><div class="tile"><small>대기·수동</small><b style="color:var(--warn)">${n(['pending', 'weekly', 'manual'])}</b></div><div class="tile"><small>제공 안 됨·없음</small><b>${n(['none', 'error', 'unavailable'])}</b></div>`;
  $('#srcList').innerHTML = d.groups.map((g, gi) => `<div class="src-group">${esc(g.group)}</div>` + g.items.map((x) => `<div class="src-row">
    <span class="ic" style="background:${SRC_IC[gi % SRC_IC.length][1]}">${icon(SRC_IC[gi % SRC_IC.length][0])}</span>
    <div><div class="h"><b>${esc(x.name)}</b><span class="st ${x.status}">${SRC_BADGE[x.status] || x.status}</span></div>
    <div class="meta">${[x.count ? `${x.count.toLocaleString()}건` : null, x.range, `갱신 ${x.schedule}`, x.lastAt ? `마지막 ${kdate(x.lastAt)}` : null].filter(Boolean).map(esc).join(' · ')}</div>
    <div class="what">${esc(x.what)}</div>
    ${x.reason ? `<div class="reason">${esc(x.reason)}</div>` : ''}
    ${x.uses.length ? `<div class="uses">${x.uses.map(([t, l]) => `<button data-t="${t}">${esc(l)}</button>`).join('')}</div>` : ''}</div></div>`).join('')).join('');
  $('#srcChecked').textContent = `확인 ${kdate(d.checkedAt)}`;
}
$('#srcList').onclick = (e) => { const b = e.target.closest('.uses button'); if (!b) return; const t = b.dataset.t === 'compare' ? 'home' : b.dataset.t; goTab(t); if (!['home', 'watch'].includes(t)) document.querySelectorAll('nav.bottom .tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === 'more')); };
$('#srcBack').onclick = () => showPanel('more', 'more');

// ── 카카오맵: 단지 상세 작은 지도 + 전체 화면 지도(이 단지 + 비슷한 가격 추천 단지 가격 핀) ──
let kakaoP = null;
function loadKakao() {
  if (kakaoP) return kakaoP;
  const p = kakaoP = new Promise((ok, no) => {
    if (!cfg?.kakaoJsKey) return no(new Error('KAKAO_JS_KEY가 .env에 없어요'));
    const s = document.createElement('script');
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(cfg.kakaoJsKey)}&libraries=services,clusterer&autoload=false`;
    s.onload = () => (window.kakao?.maps?.load ? kakao.maps.load(() => ok(window.kakao)) : no(new Error('지도 SDK가 비어 있어요(도메인 미등록 또는 카카오맵 OFF)')));
    s.onerror = () => no(new Error('지도 SDK를 받지 못했어요(도메인 미등록·카카오맵 OFF·네트워크)'));
    document.head.append(s);
  });
  p.catch((e) => { if (cfg?.kakaoJsKey) console.error('[kakao]', e.message); if (kakaoP === p) kakaoP = null; });
  return p;
}
const mapFail = (el, e) => { el.innerHTML = `<div class="kmap-fail">지도를 불러오지 못했어요<small>${esc(e.message)}</small></div>`; };
const mapLinks = (n, la, lo) => { const q = `${encodeURIComponent(n)},${la},${lo}`;
  return `<a class="mlink" href="https://map.kakao.com/link/map/${q}" target="_blank" rel="noopener">카카오맵에서 열기</a><a class="mlink" href="https://map.kakao.com/link/to/${q}" target="_blank" rel="noopener">길찾기</a>`; };
function pinEl(html, cls = '') { const d = document.createElement('div'); d.className = 'kpin ' + cls; d.innerHTML = html; return d; }
// 가장 가까운 지하철역(카카오 장소 검색, 직선거리)
const stCache = {};
function nearStation(lat, lng) {
  const k = `${lat},${lng}`; if (k in stCache) return Promise.resolve(stCache[k]);
  return new Promise((ok) => { try {
    new kakao.maps.services.Places().categorySearch('SW8', (r, st) => ok(stCache[k] = st === kakao.maps.services.Status.OK ? r[0] : null),
      { location: new kakao.maps.LatLng(lat, lng), radius: 2000, sort: kakao.maps.services.SortBy.DISTANCE });
  } catch (e) { console.error('[kakao] 역 찾기', e.message); ok(null); } });
}
const stText = (st) => `가까운 역 <b>${esc(st.place_name)}</b> · 직선 ${(+st.distance).toLocaleString()}m(걸어서 약 ${Math.max(1, Math.round(st.distance / 67))}분)`;
const stPin = (map, st) => new kakao.maps.CustomOverlay({ map, position: new kakao.maps.LatLng(st.y, st.x), content: pinEl(`🚇 ${esc(st.place_name.split(' ')[0])}`, 'st'), yAnchor: 1.3, zIndex: 2 });

async function renderMiniMap(d) {
  const box = $('#dMap'), inn = $('#dMapIn');
  $('#dStation').innerHTML = ''; $('#dMapLinks').innerHTML = d.lat ? mapLinks(d.name, d.lat, d.lng) : '';
  box.style.display = d.lat && cfg?.kakaoJsKey ? '' : 'none'; if (!d.lat || !cfg?.kakaoJsKey) return;   // 지도 키가 없으면(공개판) 링크만
  inn.innerHTML = '';
  try { await loadKakao(); } catch (e) { return mapFail(inn, e); }
  if (det.d !== d) return;
  const c = new kakao.maps.LatLng(d.lat, d.lng);
  const map = new kakao.maps.Map(inn, { center: c, level: 4, draggable: false, scrollwheel: false, disableDoubleClickZoom: true });
  new kakao.maps.CustomOverlay({ map, position: c, content: pinEl(esc(d.name), 'base'), yAnchor: 1.3, zIndex: 5 });
  const st = await nearStation(d.lat, d.lng);
  if (!st || det.d !== d) return;
  stPin(map, st); $('#dStation').innerHTML = stText(st);
  const b = new kakao.maps.LatLngBounds(); b.extend(c); b.extend(new kakao.maps.LatLng(st.y, st.x)); map.setBounds(b, 50, 60, 30, 60);
}
$('#dMap').addEventListener('click', () => openBigMap(detailItems(), null, `${det.d.name} · 비슷한 가격`), true);

// 상세 화면 지도에 올릴 단지들: 이 단지(기준) + 비슷한 가격 추천 전체
function detailItems() {
  const d = det.d, s = det.sim && !det.sim.error ? det.sim.items : [];
  return [{ key: det.key, area: d.area, name: d.name, lat: d.lat, lng: d.lng, price: d.askMedian, count: d.askN, sub: d.station || d.region, base: true, current: true },
    ...s.map((x) => ({ key: x.watchId ?? 'z' + x.zid, area: x.area, name: x.name, lat: x.lat, lng: x.lng, price: x.askMedian, count: x.askCount,
      sub: `${x.region || ''} · ${x.diffEok ? `기준보다 ${x.diff > 0 ? '+' : ''}${x.diffEok}억` : '기준과 같은 가격대'}` }))];
}
const ms = { map: null, ovs: [], sel: null, items: [], st: null, cl: null };
async function openBigMap(items, focus, title) {
  const keep = items.map((x, i) => ({ ...x, i })).filter((x) => x.lat);
  if (!keep.length) return; tried('bigmap');
  const f = Math.max(0, keep.findIndex((x) => x.i === (focus ?? 0)));
  $('#msTitle').textContent = title; $('#msCard').innerHTML = '';
  $('#mapSheet').classList.add('on'); document.body.style.overflow = 'hidden';
  const box = $('#msMap'); box.innerHTML = '';
  try { await loadKakao(); } catch (e) { return mapFail(box, e); }
  await new Promise(requestAnimationFrame);
  const map = ms.map = new kakao.maps.Map(box, { center: new kakao.maps.LatLng(keep[f].lat, keep[f].lng), level: 5 });
  Object.assign(ms, { items: keep, ovs: [], sel: null, st: null });
  const bounds = new kakao.maps.LatLngBounds();
  keep.forEach((x, j) => {
    const pos = new kakao.maps.LatLng(x.lat, x.lng); bounds.extend(pos);
    const el = pinEl(`${x.base ? '<i>기준</i>' : ''}${x.price ? eok(x.price) : esc(x.name)}`, x.base ? 'base' : '');
    el.addEventListener('click', (ev) => { ev.stopPropagation(); selectPin(j); });
    ms.ovs.push({ el, ov: new kakao.maps.CustomOverlay({ map: x.base ? map : null, position: pos, content: el, yAnchor: 1.3, zIndex: x.base ? 5 : 1 }) });
  });
  // 멀리서 보면 핀이 겹치므로 묶어서 'N곳'으로(누르면 확대), 기준 단지는 묶지 않음
  if (ms.cl) ms.cl.clear();
  ms.cl = new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel: 7, gridSize: 56, minClusterSize: 2, texts: (n) => `${n}곳`, calculator: [999],
    styles: [{ width: '46px', height: '46px', lineHeight: '46px', borderRadius: '23px', background: 'rgba(37,125,224,.92)', color: '#fff', textAlign: 'center', fontWeight: '700', fontSize: '13px', border: '2px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,.25)' }] });
  ms.cl.addMarkers(ms.ovs.filter((o, j) => !keep[j].base).map((o) => o.ov));
  if (focus == null && keep.length > 1) map.setBounds(bounds, 70, 40, 40, 40);
  selectPin(f, focus != null);
}
async function selectPin(j, pan = true) {
  const x = ms.items[j];
  if (ms.sel === j) return openFromMap(x);
  ms.sel = j;
  ms.ovs.forEach((o, k) => { o.el.classList.toggle('on', k === j); o.ov.setZIndex(k === j ? 10 : ms.items[k].base ? 5 : 1); });
  if (pan) ms.map.panTo(new kakao.maps.LatLng(x.lat, x.lng));
  $('#msCard').innerHTML = `<div class="mc-top"><div><div class="wname">${esc(x.name)}${x.base ? ' <span class="y1">기준</span>' : ''}</div><div class="wsub">${esc(x.sub || '')}</div></div><b>${eok(x.price)}</b></div>
    <p class="mc-row">${x.area ? `전용 ${x.area}㎡ · ` : ''}호가 중앙 ${eok(x.price)} · 매물 ${x.count ?? 0}개</p><p class="stline" id="msSt"></p>
    <div class="maplinks">${mapLinks(x.name, x.lat, x.lng)}${x.current ? '' : '<button class="mlink pri" id="msOpen">상세 보기</button>'}</div>
    ${x.current ? '' : '<p class="note" style="margin:8px 0 0">핀을 한 번 더 눌러도 상세로 가요</p>'}`;
  $('#msOpen') && ($('#msOpen').onclick = () => openFromMap(x));
  const st = await nearStation(x.lat, x.lng);
  if (ms.sel !== j || !st) return;
  ms.st?.setMap(null); ms.st = stPin(ms.map, st); $('#msSt').innerHTML = stText(st);
}
function openFromMap(x) { closeBigMap(); if (!x.current) openDetail(x.key, x.area); }
function closeBigMap() { $('#mapSheet').classList.remove('on'); document.body.style.overflow = ''; }
$('#msClose').onclick = closeBigMap;
// 카드의 📍: 관심 단지(w:번호) → 관심 단지 전체 지도에서 그 단지, 추천(s:순번) → 상세 지도에서 그 단지
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-map]'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  const [t, v] = b.dataset.map.split(':');
  if (t === 's') return openBigMap(detailItems(), Number(v) + 1, `${det.d.name} · 비슷한 가격`);
  const W = (watchState.data?.watch || []).filter((w) => w.lat);
  const items = W.map((w) => ({ key: w.id, area: w.area, name: w.name, lat: w.lat, lng: w.lng, price: w.askMedian, count: w.askCount, sub: w.station || w.region }));
  openBigMap(items, Math.max(0, W.findIndex((w) => String(w.id) === v)), '관심 단지 지도');
}, true);

// ---------- 사용법·홈 화면 추가 안내: 처음 한 번 자동으로(잠금판은 비밀번호 푼 직후), 더보기에서 다시 ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if ($('#guide').classList.contains('on')) openGuide(); });
// 처음 열 때: 홈 화면 추가 → 내 돈 3칸 → 관심 지역 묶음 → 추천 단지 ☆ → 오늘. 다 보면 flowDone(ⓘ에서 다시 열면 홈 화면 추가 → 사용법)
const G_STEPS = { 1: 'gStep1', 2: 'gStep2', money: 'gMoney', groups: 'gGroups', rec: 'gRec' };
const flowMode = () => !localStorage.getItem('flowDone');
function guideStep(n) {
  if (n === 2 && flowMode()) n = 'money';
  for (const [k, id] of Object.entries(G_STEPS)) $('#' + id).hidden = String(k) !== String(n);
  $('#guide').scrollTop = 0;
  if (n === 'money') flowMoney(); else if (n === 'groups') flowGroups(); else if (n === 'rec') flowRec();
}
function openGuide() {
  const ua = navigator.userAgent, standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  $('#gWatch').textContent = PUB ? '★ 단지마다 예산 안 매물과 실거래를 봐요. 검색해서 ★를 누르면 이 기기에 저장돼요.' : '★ 단지마다 예산 안 매물과 실거래를 봐요. 검색해서 ★를 누르면 매일 호가를 모아요.';
  let steps = [], tip = '';
  if (ios) steps = /CriOS|FxiOS|EdgiOS/.test(ua) ? ['이 주소를 <b>사파리</b>로 열어요', '아래 가운데 <b>공유 버튼</b> 누르기', '<b>홈 화면에 추가</b> → <b>추가</b>'] : ['아래 가운데 <b>공유 버튼</b> 누르기', '<b>홈 화면에 추가</b> 누르기', '오른쪽 위 <b>추가</b> 누르기'];
  else if (android) { if (installEvt) tip = '버튼이 안 되면: 오른쪽 위 ⋮ → 홈 화면에 추가'; else steps = ['오른쪽 위 <b>⋮</b>(삼성 인터넷은 아래 <b>≡</b>) 누르기', '<b>홈 화면에 추가</b>(또는 현재 페이지 추가 → 홈 화면)']; }
  $('#gSteps').innerHTML = steps.map((x) => `<li><span>${x}</span></li>`).join('');
  $('#gInstall').hidden = !(android && installEvt);
  $('#gTip').textContent = tip;
  $('#gNext').className = android && installEvt ? 'gsec' : 'gpri';
  $('#gNext').textContent = flowMode() ? '다음' : '다음: 사용법 보기';
  guideStep(standalone || (!ios && !android) ? 2 : 1);
  $('#guideBg').classList.add('on'); $('#guide').classList.add('on');
}
function closeGuide() { $('#guideBg').classList.remove('on'); $('#guide').classList.remove('on'); localStorage.setItem('guideSeen', '1'); if (flowMode()) { localStorage.setItem('flowDone', '1'); goTab('today'); } }
$('#gClose').onclick = closeGuide; $('#gLater').onclick = () => (flowMode() ? guideStep('money') : closeGuide()); $('#guideBg').onclick = closeGuide;
$('#gNext').onclick = () => guideStep(2);
$('#openGuide').onclick = () => { closeInfo(); openGuide(); };
$('#gInstall').onclick = async () => { if (!installEvt) return; installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); installEvt = null; if (r?.outcome === 'accepted') guideStep(2); else openGuide(); };
if (!localStorage.getItem('guideSeen')) setTimeout(openGuide, 900);
else if (flowMode()) setTimeout(() => { $('#guideBg').classList.add('on'); $('#guide').classList.add('on'); guideStep('money'); }, 900);   // 홈 화면 추가는 이미 본 사람: 내 돈부터

// ---------- 더보기 메뉴에서 숨길 항목(화면·API는 그대로 둠). 되살리려면 여기서 빼면 된다 ----------
const MORE_HIDDEN = ['gu', 'trades', 'sources', 'help'];
MORE_HIDDEN.forEach((k) => { const b = document.querySelector(`#more [data-go="${k}"]`); if (b) b.hidden = true; });
document.addEventListener('click', (e) => { const c = e.target.closest?.('[data-gopen]'); if (c) openDetail('z' + c.dataset.gopen, c.dataset.area); });
// 숨은 화면에서 만든 지도는 크기가 0이라, 화면을 열 때 다시 맞춘다
document.querySelector('#more [data-go="gap"]')?.addEventListener('click', () => setTimeout(() => { if (gapMapObj) gapMapObj._fitted = false; drawGapMap(); }, 300));
$('#gapBig').onclick = () => openBigMap(gapMapItems, 0, '호가와 실거래 차이 지도');
// ---------- 자료 출처 시트(데이터 연결·도움말 대신) ----------
const ago = (t) => { if (!t) return '–'; const h = (Date.now() - new Date(t)) / 3600e3; return h < 1 ? '방금' : h < 24 ? `${Math.floor(h)}시간 전` : `${Math.floor(h / 24)}일 전`; };
$('#srcOpen').onclick = async () => {
  closeInfo();
  $('#guideBg').classList.add('on'); $('#srcSheet').classList.add('on'); $('#srcList').innerHTML = '<p class="note">불러오는 중…</p>';
  const d = await get('/api/sources').catch(() => null);
  $('#srcList').innerHTML = !d?.groups ? '<p class="empty">불러오지 못했어요</p>' : d.groups.map((g) => `<h5>${esc(g.group.replace(/\s*\(.*\)$/, ''))}</h5>` + g.items.map((x) => `<div class="srow"><div><b>${esc(x.name)}</b><small>${esc(x.schedule || '')}</small></div><span class="${x.status === 'ok' ? 'ok' : 'note'}">${x.status === 'ok' ? ago(x.lastAt) : '안 받음'}</span></div>`).join('')).join('');
};
const closeSrc = () => { $('#srcSheet').classList.remove('on'); };
$('#srcClose').onclick = () => { closeSrc(); $('#guideBg').classList.remove('on'); };
$('#guideBg').addEventListener('click', () => { closeSrc(); closeInfo(); });
// 호가 차이: 묶음 → 구 → 단지, 뒤로
document.addEventListener('click', (e) => {
  const g = e.target.closest?.('[data-greg]');
  if (g) { if (gapState.lv === 1) gapState.group = g.dataset.greg; else gapState.gu = g.dataset.greg; renderGap(); drawGapMap(true); $('#gapNav').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (e.target.closest?.('#gapBack')) { if (gapState.gu) gapState.gu = null; else gapState.group = null; renderGap(); drawGapMap(true); }
});

// ======================================================================
// v6 (12/8 사용자 확정): 아래 탭 4개 = 오늘 / 지역 / 관심 / 내 돈, 오른쪽 위 ⓘ = 안내 시트
// ======================================================================
const RO_SITE = false;   // 공개판도 ★·내 돈을 이 기기에 저장하므로 보기 전용 아님
let srvBudget = PUB ? null : 150000;   // 맥미니: 서버에 저장된 예산(내 돈을 안 넣었을 때 씀). 공개판: 내 돈을 넣기 전엔 예산 없음
ICONS.search = '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>';
ICONS.info = '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>';
ICONS.wallet = '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M16 13.5h.01"/>';
// 예산: '내 돈'에서 계산한 값(기기마다, 지역마다). 아직 안 넣었으면 서버 예산
const moneyBudget = (region) => { const m = moneyInputs(); return m ? afford(m, region).price : null; };
const budgetFor = (region) => moneyBudget(region) ?? srvBudget;

// ---------- 처음 해 볼 것(해 보면 체크, 셋 다 하면 사라짐) ----------
const TRY = [['compare', '지역 두 곳 겹쳐 비교하기', '지역 탭에서 두 곳을 체크해요', 'region'],
  ['bigmap', '단지 지도 크게 열어 보기', '단지를 열고 그래프 아래 지도를 눌러요', 'watch'],
  ['money', '내 돈 넣어 보기', '살 수 있는 집값을 계산해요', 'money'],
  ['groups', '관심 지역 고르기', '추천 단지를 그 지역부터 보여 줘요', '__fav']];
const triedSet = () => { try { return new Set(JSON.parse(localStorage.getItem('tried') || '[]')); } catch { return new Set(); } };
function tried(k) { const t = triedSet(); if (t.has(k)) return; t.add(k); localStorage.setItem('tried', JSON.stringify([...t])); renderStart(); }
function renderStart() {
  const t = triedSet(), el = $('#tStart'); if (!el) return;
  el.hidden = TRY.every(([k]) => t.has(k));
  el.innerHTML = `<div class="chgh"><b>처음 해 볼 것</b><small>${TRY.filter(([k]) => t.has(k)).length}/${TRY.length}</small></div>` + TRY.map(([k, a, b, go]) =>
    `<button class="tryrow${t.has(k) ? ' done' : ''}" data-try="${go}"><span class="tick">${t.has(k) ? icon('check') : ''}</span><span><b>${a}</b><small>${b}</small></span>${icon('chev', 'chev')}</button>`).join('');
  el.querySelectorAll('[data-try]').forEach((b) => b.onclick = () => (b.dataset.try === '__fav' ? openFav() : goTab(b.dataset.try)));
}

// ---------- ① 오늘 ----------
let changes = null;
// 지역 탭 표(작은 판)는 오늘 탭이 뜬 뒤 미리 받아 둔다
const gapLite = () => (region.gp ||= get('/api/gap?lite=1').catch((e) => { region.gp = null; throw e; }));
function addFont() {
  if (document.getElementById('fontCss')) return;
  const l = document.createElement('link'); l.id = 'fontCss'; l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css'; document.head.append(l);
}
setTimeout(addFont, 4000);   // 자료가 늦어도 4초 뒤에는 글꼴을 붙인다
async function loadToday() {
  renderStart();
  if (cfg) {   // 시장 신호(서울+경기남부)를 한 번의 요청으로 첫 자료와 동시에 받기 시작
    const rs = ['서울', ...ggRegions()].filter((r) => !SIG[r]);
    if (rs.length) { const all = get('/api/signals?regions=' + encodeURIComponent(rs.join(','))); for (const r of rs) SIG[r] = all.then((m) => m[r]); }
  }
  const [hd, ch] = await Promise.all([home.data ? Promise.resolve(home.data) : get('/api/home?lite=1'), get('/api/changes').catch(() => null)]);
  home.data ||= hd; changes = ch; renderChanges();
  await renderMarket();
}
// 지역 묶음 신호: 서울은 서울 값 그대로, 여러 구는 주간 변동률 평균, 사려는 사람은 권역 값(여러 권역이면 평균)
const SIG = {};
const sigOf = (r) => (SIG[r] ||= get('/api/signals?region=' + encodeURIComponent(r)));
const zoneName = (z) => String(z || '').split('>').pop();
function avgSeries(list, k, valKey) {
  const by = new Map();
  for (const a of list) for (const x of a[k] || []) { const v = x[valKey]; if (v == null) continue; const e = by.get(x.period) || []; e.push(v); by.set(x.period, e); }
  return [...by.entries()].filter(([, v]) => v.length >= Math.ceil(list.length / 2)).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([period, v]) => ({ period, [valKey]: v.reduce((t, x) => t + x, 0) / v.length }));
}
async function regionSignal(regions) {
  const list = await Promise.all(regions.map(sigOf));
  if (list.length === 1) { const d = list[0]; return { ...d, zones: d.zone !== d.region ? [zoneName(d.zone)] : [] }; }
  const byZone = new Map(); for (const d of list) if (!byZone.has(d.zone)) byZone.set(d.zone, d);
  return { sale: avgSeries(list, 'sale', 'change'), jeonse: avgSeries(list, 'jeonse', 'change'), demand: avgSeries([...byZone.values()], 'demand', 'value'), zones: [...byZone.keys()].map(zoneName), baseRate: list[0].baseRate, mortgage: list[0].mortgage };
}
const sum4 = (a) => (a?.length >= 4 ? a.slice(-4).reduce((t, x) => t + (x.change || 0), 0) : null);
function judge(d) {
  const s4 = sum4(d.sale), dm = d.demand?.[d.demand.length - 1], up = s4 > 0.02, hot = dm && dm.value > 100;
  return s4 == null ? '아직 자료가 없어요' : up && hot ? '집값이 <em class="up">오르고</em>, 사려는 사람이 더 많아요' : up ? '집값은 <em class="up">오르지만</em>, 사려는 사람은 많지 않아요' : hot ? '집값은 멈췄지만, 사려는 사람은 많아요' : '집값이 멈추거나 <em class="down">내리고</em>, 사려는 사람도 적어요';
}
const ggRegions = () => Object.values(cfg.regions).filter((r) => !r.startsWith('서울'));
const favRegions = () => { const gs = home.data?.groups || []; return [...new Set(favGroups().flatMap((k) => gs.find((g) => g.key === k)?.members || []))]; };
const mkt = { pick: '서울' };
async function renderMarket() {
  const [seoul, gg] = await Promise.all([regionSignal(['서울']), regionSignal(ggRegions())]);
  const s = seoul.sale?.[seoul.sale.length - 1], wk = home.data?.groups?.[0]?.week;
  $('#tKicker').textContent = '지금 시장 · 최근 4주';
  const js = judge(seoul), jg = judge(gg);   // 같은 판정이면 한 문장으로
  $('#tConc').innerHTML = js === jg ? `<p class="one"><span>서울·경기남부 모두 ${js}</span></p>` : `<p><b>서울</b><span>${js}</span></p><p><b>경기남부</b><span>${jg}</span></p>`;
  $('#tDate').textContent = `${weekLabel(wk || weekDate(s?.period))} 기준 · 매주 지수 갱신`;
  // 전국 공통: 금리
  const last = (a, k = 1) => a?.[a.length - k];
  const b = last(seoul.baseRate), b2 = last(seoul.baseRate, 2), mo = last(seoul.mortgage), mo2 = last(seoul.mortgage, 2);
  const arr = (x) => (x == null || Math.abs(x) < 0.005 ? '' : x > 0 ? '<span class="up">▲</span> ' : '<span class="down">▼</span> ');
  const dmo = mo && mo2 ? +(mo.value - mo2.value).toFixed(2) : null, db_ = b && b2 ? +(b.value - b2.value).toFixed(2) : null;
  $('#tComTiles').innerHTML = `
    <div class="tile"${src('기준금리', b ? b.value + '%' : '–', '한국은행 ECOS', '한국은행 기준금리', '전국', '')}><small>기준금리</small><b>${arr(db_)}${b ? b.value.toFixed(2) + '%' : '–'}</b><span>${b ? `${+b.period.slice(4)}월${db_ ? ` · ${db_ > 0 ? '인상' : '인하'}` : ' · 그대로'}` : ''}</span></div>
    <div class="tile"${src('주담대 금리', mo ? mo.value + '%' : '–', '한국은행 ECOS', '예금은행 주택담보대출', '신규취급액 기준', '한 달 늦게 발표')}><small>주택담보대출 금리</small><b>${arr(dmo)}${mo ? mo.value.toFixed(2) + '%' : '–'}</b><span>${mo ? `${+mo.period.slice(4)}월${dmo == null ? '' : dmo === 0 ? ' · 전달과 같음' : ` · 전달 ${dmo > 0 ? '+' : ''}${dmo}%p`}` : ''}</span></div>`;
  $('#tComGo').onclick = () => goTab('money');
  $('#tRegGo').onclick = () => { region.metric = 'w1'; goTab('region'); };
  renderRegTiles();
}
async function renderRegTiles() {
  const fav = favRegions(), opts = [['서울', ['서울']], ['경기남부', ggRegions()], ...(fav.length ? [['내 관심 지역', fav]] : [])];
  if (!opts.some(([k]) => k === mkt.pick)) mkt.pick = '서울';
  $('#tRegSeg').innerHTML = opts.map(([k]) => `<button data-k="${k}" class="${k === mkt.pick ? 'on' : ''}">${k}</button>`).join('');
  $('#tRegSeg').onclick = (e) => { const x = e.target.closest('button'); if (!x) return; mkt.pick = x.dataset.k; renderRegTiles(); };
  const regs = opts.find(([k]) => k === mkt.pick)[1], d = await regionSignal(regs);
  if (mkt.pick !== opts.find(([, r]) => r === regs)[0]) return;
  const s = d.sale?.[d.sale.length - 1], j = d.jeonse?.[d.jeonse.length - 1], dm = d.demand?.[d.demand.length - 1];
  const s4 = sum4(d.sale), j4 = sum4(d.jeonse);
  const cls = (x, e = 0.0001) => (x > e ? 'up' : x < -e ? 'down' : '');
  const pc = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(2)}%`);
  const scope = regs.length > 1 ? `${mkt.pick} ${regs.length}곳 평균` : regs[0];
  const zl = d.zones?.length === 1 ? `(${d.zones[0]} 권역 값)` : d.zones?.length > 1 ? (d.zones.length <= 3 ? `(${d.zones.join('·')} 권역 평균)` : `(권역 ${d.zones.length}곳 평균)`) : '';
  $('#tRegTiles').innerHTML = `
    <div class="tile"${src(`${mkt.pick} 집값 4주`, pc(s4), RONE, '주간 아파트 매매가격지수', scope, '최근 4주 주간 변동률 합')}><small>집값 4주</small><b class="${cls(s4)}">${pc(s4)}</b><span>지난주는 ${pc(s?.change)}</span></div>
    <div class="tile"${src(`${mkt.pick} 전세 4주`, pc(j4), RONE, '주간 아파트 전세가격지수', scope, '최근 4주 주간 변동률 합')}><small>전세 4주</small><b class="${cls(j4)}">${pc(j4)}</b><span>지난주는 ${pc(j?.change)}</span></div>
    <div class="tile"${src('사려는 사람 지수', dm ? dm.value.toFixed(1) : '–', RONE, '매매수급지수', zl || scope, '100 초과 = 사려는 사람이 많음')}><small>사려는 사람</small><b>${dm ? dm.value.toFixed(0) : '–'}</b><span>100 넘으면 사는 쪽이 많음${zl ? `<em class="zl">${zl}</em>` : ''}</span></div>`;
}
// 어제 이후 바뀐 것(최대 3줄). 예산은 기기마다라서 여기서 센다
function changeLines(ch) {
  const out = [];
  for (const x of ch.items) {
    const B = budgetFor(x.region), nm = `<b>${esc(x.name)}</b> ${x.area}㎡`;
    const L = Array.isArray(x.newAsks) ? x.newAsks : [], nIn = L.filter((a) => B != null && a.price <= B), nOut = L.filter((a) => B == null || a.price > B), n = chgN(x);
    if (!L.length && n.a) out.push({ p: 5, id: x.id, h: `${nm} 새 매물 ${n.a}개` });
    const minP = (a) => Math.min(...a.map((v) => v.price));
    if (nIn.length) out.push({ p: 1, id: x.id, h: `${nm} 예산 안 새 매물 ${nIn.length}개 · <em class="down">${eok(minP(nIn))}</em>부터` });
    const cuts = (x.moved || []).filter((m) => m.to < m.from);
    if (!x.moved && n.c) out.push({ p: 2, id: x.id, h: `${nm} 호가 내린 매물 ${n.c}개` });
    if (cuts.length) out.push({ p: 2, id: x.id, h: `${nm} 호가 내림 ${eok(cuts[0].from)} → <em class="down">${eok(cuts[0].to)}</em>${cuts.length > 1 ? ` 외 ${cuts.length - 1}개` : ''}` });
    if (x.newTrades?.length) { const t = x.newTrades[0]; out.push({ p: 3, id: x.id, h: `${nm} 실거래 신고 ${x.newTrades.length}건 · ${eok(t.price)} (${md(t.date)} 계약)` }); }
    if (nOut.length) out.push({ p: 5, id: x.id, h: `${nm} 새 매물 ${nOut.length}개 · ${eok(minP(nOut))}부터` });
    const ups = (x.moved || []).filter((m) => m.to > m.from);
    if (!x.moved && n.u) out.push({ p: 6, id: x.id, h: `${nm} 호가 올린 매물 ${n.u}개` });
    if (ups.length) out.push({ p: 6, id: x.id, h: `${nm} 호가 올림 ${eok(ups[0].from)} → <em class="up">${eok(ups[0].to)}</em>` });
    if (x.gone) out.push({ p: 7, id: x.id, h: `${nm} 매물 ${x.gone}개 빠짐` });
  }
  const both = ch.items.filter((x) => x.pricesBefore || x.hadPrev);
  const cnt = (k) => both.reduce((a, x) => a + countIn(x['prices' + k], x['bins' + k], budgetFor(x.region)), 0);
  if (both.length && both.some((x) => budgetFor(x.region) != null) && cnt('Before') !== cnt('Now')) out.push({ p: 4, h: `예산 안 매물 ${APX}${cnt('Before')}개 → <b>${cnt('Now')}개</b>` });
  return out.sort((a, b) => a.p - b.p);
}
function changeState(ch) {
  if (!ch?.items?.length || !(ch.items.some((x) => x.pricesBefore || x.hadPrev) || ch.prevTradeDay)) return null;
  const n = { ask: 0, cut: 0, up: 0, trade: 0, gone: 0 }, ids = new Set();
  for (const x of ch.items) {
    const { a, c, u, t, g } = chgN(x);
    n.ask += a; n.cut += c; n.up += u; n.trade += t; n.gone += g;
    if (a || c || u || t || g) ids.add(String(x.id));
  }
  return { n, ids, lines: changeLines(ch) };
}
function renderChanges() {
  const st = changeState(changes);
  dotWatch(!!st?.ids.size && localStorage.getItem('chgSeen') !== changes.latestRun);
}
// 관심 탭 맨 위 한 줄: 어제 이후 새 매물 2 · 값 내림 1 (없으면 숨김). 바뀐 단지 카드에 빨간 점
function renderWatchChanges() {
  const st = changeState(changes), el = $('#wChg');
  el.hidden = !st?.ids.size; if (el.hidden) return;
  const { n } = st, parts = [n.ask && `새 매물 ${n.ask}`, n.cut && `값 내림 ${n.cut}`, n.up && `값 올림 ${n.up}`, n.trade && `실거래 ${n.trade}`, n.gone && `빠짐 ${n.gone}`].filter(Boolean);
  $('#wChgS').innerHTML = `<span class="ndot2"></span>어제 이후 ${parts.join(' · ')}<small>${md(changes.prevRun)} → ${md(changes.latestRun)}</small>`;
  $('#wChgList').innerHTML = st.lines.map((x) => `<button class="chgline"${x.id ? ` data-open="${x.id}"` : ''}><span>${x.h}</span>${icon('chev', 'chev')}</button>`).join('');
  $('#wChgList').querySelectorAll('[data-open]').forEach((b) => b.onclick = () => openDetail(b.dataset.open));
}
function dotWatch(on) { $('#watchDot').hidden = !on; }
function seenChanges() { if (changes?.latestRun) localStorage.setItem('chgSeen', changes.latestRun); dotWatch(false); }
$('#tMore').addEventListener('toggle', () => { if ($('#tMore').open && !loaded.signals) { loaded.signals = true; loadSignals(); } });

// ---------- ⓘ 안내 시트 ----------
function injectBrand() {
  const NAMES = { today: '오늘', region: '지역', watch: '관심', money: '내 돈' };
  for (const id of ['today', 'region', 'watch', 'money']) {
    const p = $('#' + id); if (!p || p.querySelector(':scope > .brandrow')) continue;
    p.insertAdjacentHTML('afterbegin', `<div class="brandrow"><img src="icon.svg" alt="집사고 싶다"><span class="bname">${NAMES[id]}</span>${id === 'watch' ? `<button class="infobtn srchbtn" id="wSearchBtn" aria-label="단지 찾기">${icon('search')}</button>` : ''}<button class="infobtn" aria-label="안내 열기">${icon('info')}</button></div>`);
  }
  document.querySelectorAll('.infobtn:not(.srchbtn)').forEach((b) => b.onclick = openInfo);
  $('#wSearchBtn') && ($('#wSearchBtn').onclick = () => { const bx = $('#wSearchBox'); bx.hidden = !bx.hidden; if (!bx.hidden) $('#wSearch').focus(); });
}
function openInfo() { $('#csvBox').hidden = true; $('#guideBg').classList.add('on'); $('#infoSheet').classList.add('on'); }
function closeInfo() { $('#infoSheet').classList.remove('on'); $('#guideBg').classList.remove('on'); }
$('#infoClose').onclick = closeInfo;
if ($('#csvOpen')) $('#csvOpen').hidden = PUB;   // 공개판에는 버튼 자체가 없음
if ($('#csvOpen')) $('#csvOpen').onclick = () => { $('#csvBox').hidden = !$('#csvBox').hidden; if (!$('#csvBox').hidden) loadUnmatched(); };
$('#csvGo').onclick = uploadCsv;

// ---------- ④ 내 돈: 살 수 있는 집값 = 현금 + 기타 대출 + 주담대 − 부대비용 (모든 입력은 이 기기 localStorage에만) ----------
// 규정(2026-12-08 확인, 신문·정부 정리 기준):
// - 10.15 대책(2025.10.16~): 수도권·규제지역 주택구입 주담대 한도 시가 15억 이하 6억, 15~25억 4억, 25억 초과 2억
// - 규제지역 무주택자 LTV 40%, 생애최초는 70%(6개월 안 전입). 비규제 수도권 70%
// - 규제지역: 서울 전역·분당·수지·영통·과천·안양 동안·의왕(2025.10.16~), 동탄구·기흥구(2026.7.1~) → 이 앱 33곳 모두 규제지역
// - DSR 40%(은행), 수도권·규제지역 주담대 스트레스 금리 +3%p
const RULE_DATE = '2026.12.8';
const isRegulated = (r) => !r || /^서울|분당|수지|영통|과천|동안|의왕|동탄|기흥/.test(r);
const capOf = (p) => (p <= 150000 ? 60000 : p <= 250000 ? 40000 : 20000);
const RULE_SRC = [['10.15 대책 주담대 한도·LTV', 'https://www.newsis.com/view/NISX20251015_0003363513'], ['생애최초 LTV 70%·스트레스 금리 3%', 'https://www.korea.kr/multi/visualNewsView.do?newsId=148952183'],
  ['동탄·기흥·구리 규제지역 지정(2026.7.1~)', 'https://www.fnnews.com/news/202606300833121478'], ['생애최초 취득세 감면(2028년까지 200만원)', 'https://www.lawtimes.co.kr/news/articleView.html?idxno=216496']];
// 부대비용(추정): 취득세+지방교육세(1주택), 생애최초 감면, 중개보수(상한, 부가세 10%), 등기·법무사·채권 약 0.3%
function costsOf(p, first) {
  const e = p / 10000;   // 억
  const rate = e <= 6 ? 0.01 : e <= 9 ? (e * 2 / 3 - 3) / 100 : 0.03;
  const acq = p * rate, edu = acq * 0.1, cut = first && p <= 120000 ? Math.min(200, acq) : 0;
  const brk = p * (e < 9 ? 0.004 : e < 12 ? 0.005 : e < 15 ? 0.006 : 0.007) * 1.1;
  const etc = p * 0.003;
  return { acq, edu, cut, brk, etc, total: acq + edu - cut + brk + etc, rate };
}
const mortRate = () => home.data?.rates?.mortgage?.value ?? 4.5;
const pmt = (L, yr, n = 360) => { const i = yr / 100 / 12; return i ? L * i / (1 - (1 + i) ** -n) : L / n; };   // 월 원리금(만원)
const loanFromPay = (pay, yr, n = 360) => { const i = yr / 100 / 12; return pay <= 0 ? 0 : i ? pay * (1 - (1 + i) ** -n) / i : pay * n; };
function loanFor(m, p, region) {
  const ltv = isRegulated(region) ? (m.first ? 0.7 : 0.4) : 0.7;
  let L = Math.min(capOf(p), p * ltv), why = L === capOf(p) ? 'cap' : 'ltv';
  if (m.income > 0) {   // DSR 40%: 스트레스 금리(+3%p)로 30년 원리금, 기타 대출은 5년 나눠 갚는다고 보고 뺌(근사)
    const other = (m.other || 0) > 0 ? pmt(m.other, mortRate() + 1, 60) * 12 : 0;
    const dsr = loanFromPay((m.income * 0.4 - other) / 12, mortRate() + 3);
    if (dsr < L) { L = dsr; why = 'dsr'; }
  }
  return { L: Math.max(0, L), why, ltv };
}
const affCache = new Map();
function afford(m, region) {
  const k = JSON.stringify([m, isRegulated(region), mortRate()]);
  if (affCache.has(k)) return affCache.get(k);
  const ok = (p) => (m.cash || 0) + (m.other || 0) + loanFor(m, p, region).L >= p + costsOf(p, m.first).total;
  let lo = 0, hi = 1000000;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
  const price = Math.floor(lo / 100) * 100, ln = loanFor(m, price, region);
  const r = { price, loan: ln.L, why: ln.why, ltv: ln.ltv, costs: costsOf(price, m.first), monthly: pmt(ln.L, mortRate()) };
  affCache.set(k, r); return r;
}
const WHEN_L = { 2027: '2027년 말', 2028: '2028년 초' };   // 저장 키는 그대로(cash2027 = 2027년 말, cash2028 = 2028년 초)
const eok2 = (v) => v == null ? '–' : v >= 10000 ? `${+(v / 10000).toFixed(2)}억` : `${Math.round(v).toLocaleString()}만`;
function loadMoney() {
  const m = moneyInputs() || { cash: null, other: 0, income: null, first: true, when: '2027' };
  const v = (x) => (x == null ? '' : +(x / 10000).toFixed(2));
  $('#mTitle').textContent = '얼마까지 살 수 있을까요?';
  $('#mBody').innerHTML = `
    <div class="mform">
      <label><span>모은 현금</span><input id="mCash" type="number" inputmode="decimal" step="0.1" min="0" placeholder="예: 5" value="${v(m.cash)}"><em>억</em></label>
      <label><span>신용·회사 대출<small>주담대 말고 더 빌릴 돈</small></span><input id="mOther" type="number" inputmode="decimal" step="0.1" min="0" placeholder="0" value="${v(m.other)}"><em>억</em></label>
      <label><span>부부 연소득<small>넣으면 소득 기준 한도(DSR)도 봐요</small></span><input id="mInc" type="number" inputmode="numeric" step="100" min="0" placeholder="안 넣어도 돼요" value="${m.income ?? ''}"><em>만원</em></label>
      <div class="mrow"><span>생애 첫 집</span><div class="seg" id="mFirst"><button data-v="1" class="${m.first ? 'on' : ''}">네</button><button data-v="0" class="${m.first ? '' : 'on'}">아니요</button></div></div>
      <div class="mrow"${PUB ? ' hidden' : ''}><span>사는 시점</span><div class="seg" id="mWhen"><button data-v="2027" class="${m.when !== '2028' ? 'on' : ''}">2027년 말</button><button data-v="2028" class="${m.when === '2028' ? 'on' : ''}">2028년 초</button></div></div>
    </div>
    <div id="mOut"></div>`;
  const read = () => {
    const n = (id, k = 10000) => { const x = parseFloat($(id).value); return isFinite(x) && x >= 0 ? Math.round(x * k) : null; };
    return { cash: n('#mCash'), other: n('#mOther') || 0, income: n('#mInc', 1), first: $('#mFirst .on')?.dataset.v === '1', when: $('#mWhen .on')?.dataset.v || '2027' };
  };
  const save = () => {
    const x = read();
    if (x.cash == null) { localStorage.removeItem('money-v1'); } else { localStorage.setItem('money-v1', JSON.stringify(x)); tried('money'); }
    affCache.clear(); renderMoneyOut(x);
  };
  ['#mCash', '#mOther', '#mInc'].forEach((id) => $(id).oninput = save);
  ['#mFirst', '#mWhen'].forEach((id) => $(id).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); save(); });
  renderMoneyOut(read());
}
function renderMoneyOut(m) {
  const el = $('#mOut');
  if (m.cash == null) { el.innerHTML = '<div class="card2 mempty"><b>모은 현금부터 넣어 보세요</b><p class="note">넣은 숫자는 이 기기에만 저장돼요. 서버나 다른 곳에는 올라가지 않아요.</p></div>'; return; }
  const a = afford(m, '서울'), c = a.costs, rate = mortRate();
  const whyT = { cap: `집값 ${a.price <= 150000 ? '15억 이하라 최대 6억' : a.price <= 250000 ? '15~25억이라 최대 4억' : '25억 넘어 최대 2억'}`, ltv: `LTV ${Math.round(a.ltv * 100)}%`, dsr: '소득 기준(DSR 40%)' }[a.why];
  const near15 = a.price >= 135000 && a.price <= 150000, over15 = a.price > 150000;
  el.innerHTML = `
    <div class="mbig"><small>살 수 있는 집값 (최대)</small><b>${eok(a.price)}</b><span>${WHEN_L[m.when]} · 서울·경기남부 지역 33곳 기준</span></div>
    <div class="tiles two">
      <div class="tile"><small>주담대</small><b>${eok2(a.loan)}</b><span>${whyT}</span></div>
      <div class="tile"><small>월 상환 (30년)</small><b>${Math.round(a.monthly).toLocaleString()}만</b><span>금리 ${rate}% 원리금 같게</span></div>
    </div>
    <p class="mcalc">현금 ${eok2(m.cash)}${m.other ? ` + 기타 대출 ${eok2(m.other)}` : ''} + 주담대 ${eok2(a.loan)} − 세금·중개비 등 ${eok2(c.total)}</p>
    ${near15 || over15 ? `<div class="mwarn">⚠️ 15억을 넘는 집은 주담대 한도가 6억 → <b>4억</b>으로 줄어요. ${over15 ? '지금 계산은 4억 기준이에요.' : '14~15억 집은 1억 차이로 한도가 2억 줄 수 있어요.'}</div>` : ''}
    <div class="mnote">규제지역이라 LTV ${m.first ? '<b>70%</b>(생애 첫 집, 6개월 안에 전입)' : '<b>40%</b>'} · 이 앱 지역 33곳은 모두 규제지역이에요(동탄·기흥은 2026.7.1부터)${m.income ? '' : ' · 연소득을 넣으면 소득 기준 한도도 같이 봐요'}</div>
    ${!PUB ? `<button class="mlink pri msave" id="mSave">맥미니 예산(${WHEN_L[m.when]})으로 저장</button><p class="note" id="mSaved"></p>` : ''}
    <details class="help"><summary>세금·중개비 자세히</summary><ul>
      <li><b>취득세</b> ${eok2(c.acq)} (${(c.rate * 100).toFixed(2)}%) + <b>지방교육세</b> ${eok2(c.edu)}${c.cut ? ` − <b>생애최초 감면</b> ${eok2(c.cut)}` : ''}. 1주택 기준 6억 이하 1%, 6~9억 1~3%, 9억 넘으면 3%. 85㎡ 넘으면 농어촌특별세 0.2%가 더 붙어요(여기엔 안 넣음).</li>
      <li><b>중개보수</b> ${eok2(c.brk)}: 상한 요율(9억 미만 0.4%, 9~12억 0.5%, 12~15억 0.6%, 15억 이상 0.7%) + 부가세 10%. 협의로 낮출 수 있어요.</li>
      <li><b>등기·법무사·채권 등</b> ${eok2(c.etc)}: 약 0.3%로 어림한 값(추정).</li>
      <li><b>대출</b>: 수도권·규제지역 주담대 한도는 시가 15억 이하 6억, 15~25억 4억, 25억 넘으면 2억(2025.10.16~). 소득을 넣으면 DSR 40%를 스트레스 금리(+3%p)·30년으로 계산하고, 기타 대출은 5년에 나눠 갚는다고 보고 빼요(근사).</li>
      <li><b>규정 기준일</b> ${RULE_DATE} 확인. 은행 심사·시가(KB 등) 기준이라 실제 한도는 달라질 수 있어요. 투자 조언이 아니에요.</li>
      <li>출처: ${RULE_SRC.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' · ')}</li>
    </ul></details>`;
  $('#mSave') && ($('#mSave').onclick = async () => {
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ['cash' + m.when]: a.price }) }).then((x) => x.json()).catch(() => null);
    if (r) { srvBudget = Math.max(r.cash2027, r.cash2028); $('#mSaved').textContent = `저장했어요: ${WHEN_L[m.when]} 예산 ${eok(a.price)}`; }
  });
}
// 지역 탭 상태(②에서 채움)
const region = { metric: 'w1', gap: null, watched: new Set(), cur: null, gu: null, all: false };

// ---------- ② 지역 ----------
const ga = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이' : '가'; };
const GAP_OK = (r) => r.askCount >= 3 && r.tradeCount >= 3;   // 호가 차이 가운데 값에 쓰는 평형(매물 3개·실거래 3건 이상)
const medOf = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
async function loadRegion() {
  if (!home.data) home.data = await get('/api/home');
  if (!region.gap) {
    const [g, wl] = await Promise.all([gapLite(), get('/api/watch/list')]);
    region.gap = g; region.watched = new Set(wl.flatMap((w) => w.zids.map((z) => `${z}|${w.area}`)));
  }
  renderRegion(); updateCmpBar();
}
// 단지마다 대표 평형(매물이 가장 많은 평형) 하나
function regionReps(filter) {
  const per = {};
  for (const r of region.gap.rows) if ((!filter || filter(r)) && (!per[r.zid] || r.askCount > per[r.zid].askCount)) per[r.zid] = r;
  return Object.values(per);
}
// 예산 안 단지: 그 단지 어느 평형이든 예산 안 매물이 하나라도 있으면
function inBudgetZids() {
  const z = new Set(); for (const r of region.gap?.rows || []) { const B = budgetFor(r.region); if (B != null && r.askMin != null && r.askMin <= B) z.add(r.zid); } return z;
}
function gapStat(members) {
  const reps = regionReps((r) => GAP_OK(r) && r.gap != null && members.includes(r.region));
  return { n: reps.length, g: reps.length >= 3 ? medOf(reps.map((r) => r.gap)) : null };
}
const METRIC = { w1: ['이번 주', '부동산원 주간 매매가격지수, 지난주 대비'], y2: ['2년', '부동산원 주간 지수, 2년 전 대비(구마다 구해 평균)'], gap: ['호가 차이', '집주인이 부르는 값이 최근 3개월 실거래보다 얼마나 높은지(단지별 가운데 값)'] };
function renderRegion() {
  const d = home.data, m = region.metric, okZ = inBudgetZids();
  document.querySelectorAll('#rMetric button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
  const rows = d.groups.map((g) => {
    const gs = gapStat(g.members);
    const v = m === 'w1' ? g.change1w : m === 'y2' ? g.change104w : gs.g;
    const nB = regionReps((r) => g.members.includes(r.region)).filter((r) => okZ.has(r.zid)).length;
    return { g, v, gs, nB };
  });
  const wait = (x) => m !== 'gap' && x.g.excluded?.length;   // 구 일부가 아직 자료 모으는 중이면 지수 순위에서 뺀다
  const ok = rows.filter((x) => x.v != null && !wait(x)).sort((a, b) => b.v - a.v), few = rows.filter((x) => x.v == null || wait(x));
  const span = Math.max(1e-9, ...ok.map((x) => Math.abs(x.v)));
  const fmt = (v) => sgnPct(v, m === 'w1' ? 2 : 1);
  $('#rKicker').textContent = `묶음 ${d.groups.length}개 · ${weekLabel(d.week)}`;
  const top = ok[0];
  $('#rTitle').innerHTML = !top ? '아직 자료가 없어요' : m === 'gap' ? `호가가 실거래보다 가장 높은 곳은 <em class="up">${esc(top.g.key)}</em>이에요` : `${m === 'y2' ? '2년 동안' : '이번 주'} <em class="${top.v >= 0 ? 'up' : 'down'}">${esc(top.g.key)}</em>${ga(top.g.key)} ${top.v >= 0 ? '가장 많이 올랐어요' : '가장 덜 내렸어요'}`;
  $('#rExpl').hidden = true;   // 지표 설명은 ⓘ > 자료 출처에서
  const row = (x) => {
    const k = home.picked.indexOf(x.g.label), w = x.v == null ? 0 : Math.abs(x.v) / span * (m === 'gap' ? 100 : 50);
    const bar = x.v == null || wait(x) ? '<span class="bar"></span>' : m === 'gap' ? `<span class="bar gapb"><span style="left:0;width:${x.v > 0 ? w : 0}%"></span></span>` : `<span class="bar ${x.v >= 0 ? 'pos' : 'neg'}"><span style="${x.v >= 0 ? 'left:50%' : 'right:50%'};width:${w}%"></span></span>`;
    return `<div class="rrow rg" data-rg="${esc(x.g.key)}">
      <button class="cbhit" data-pick="${esc(x.g.label)}" role="checkbox" aria-checked="${k >= 0}" aria-label="${esc(x.g.key)} 겹쳐 보기"><span class="cbox" style="${k >= 0 ? `background:${SERIES[k]};border-color:${SERIES[k]}` : ''}">${k >= 0 ? icon('check') : ''}</span></button>
      <span class="rname">${esc(x.g.key)}<small class="gmem">${esc(x.g.members.map((r) => r.split(' ').slice(1).join(' ').replace(/(구|시)$/, '')).join('·'))}${x.g.excluded?.length ? ` <em class="wait">${x.g.excluded.length === x.g.members.length ? '' : esc(x.g.excluded.map((n) => n.replace(/(구|시)$/, '')).join('·')) + ' '}자료 모으는 중</em>` : ''}</small></span>
      ${bar}<span class="rval">${wait(x) ? '<span class="note">자료 모으는 중</span>' : x.v == null ? `<span class="note">자료 적음${m === 'gap' ? ` (${x.gs.n}곳)` : ''}</span>` : fmt(x.v)}</span></div>`;
  };
  $('#rList').innerHTML = ok.map(row).join('') + few.map(row).join('');
  document.querySelectorAll('#rList [data-pick]').forEach((b) => b.onclick = (e) => {
    e.stopPropagation(); const l = b.dataset.pick, k = home.picked.indexOf(l);
    if (k >= 0) home.picked.splice(k, 1); else if (home.picked.length < 4) home.picked.push(l); else return alert('겹쳐 보기는 4곳까지예요');
    renderRegion(); updateCmpBar();
  });
  document.querySelectorAll('#rList [data-rg]').forEach((el) => el.onclick = () => openRegion(el.dataset.rg));
}
$('#rMetric').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; region.metric = b.dataset.m; renderRegion(); };
function openRegion(key) { region.cur = key; region.gu = null; region.all = false; showPanel('rdetail', 'region'); renderRegionDetail(); }
function renderRegionDetail() {
  const d = home.data, g = d.groups.find((x) => x.key === region.cur); if (!g) return;
  const gs = gapStat(g.members), okZ = inBudgetZids();
  $('#rdName').textContent = g.key;
  $('#rdKicker').textContent = g.members.map((m) => m.split(' ')[1]).join('·');
  $('#rdTitle').innerHTML = `1년 새 <em class="${(g.change52w ?? 0) >= 0 ? 'up' : 'down'}">${sgnPct(g.change52w, 1)}</em>, ` + (gs.g == null ? `호가 차이는 자료가 적어요(${gs.n}곳)` : `호가는 실거래보다 <em class="${gs.g >= 0 ? 'up' : 'down'}">${sgnPct(gs.g, 1)}</em>`);
  const gl = trendLine(g.members, 104), sl = trendLine(['서울'], 104);
  const sets = [gl && { name: g.key, color: 'var(--brand)', pts: gl.map((x) => ({ week: x.u, v: x.v })) }, sl && { name: '서울', color: 'var(--faint)', dash: true, pts: sl.map((x) => ({ week: x.u, v: x.v })) }].filter(Boolean);
  if (sets.length) lineChart($('#rdChart'), sets, { base: 100, fmt: (v) => v.toFixed(1) }); else $('#rdChart').innerHTML = '<p class="note">부동산원 지수가 아직 없어요.</p>';
  const byL = Object.fromEntries(d.regions.map((r) => [r.label, r]));
  $('#rdGus').innerHTML = g.members.map((mb) => {
    const r = byL[mb] || {}, st = gapStat([mb]), on = region.gu === mb;
    return `<button class="rrow gurow${on ? ' on' : ''}" data-gu="${esc(mb)}"><span class="rname">${esc(mb.split(' ')[1])}${r.idxBasis ? `<small>${esc(r.idxBasis)} 기준</small>` : ''}</span>
      <span class="gv"><small>이번 주</small>${r.change1w == null ? '<span class="note">자료 모으는 중</span>' : sgnPct(r.change1w)}</span><span class="gv"><small>호가 차이</small>${st.g == null ? `<span class="note">자료 적음</span>` : sgnPct(st.g, 1)}</span></button>`;
  }).join('');
  document.querySelectorAll('#rdGus [data-gu]').forEach((b) => b.onclick = () => { region.gu = region.gu === b.dataset.gu ? null : b.dataset.gu; region.all = false; renderRegionDetail(); });
  const where = region.gu ? [region.gu] : g.members;
  const reps = regionReps((r) => where.includes(r.region)).sort((a, b) => (b.gap ?? -9) - (a.gap ?? -9));
  region.items = reps;
  $('#rdCT').innerHTML = `${region.gu ? esc(region.gu.split(' ')[1]) + ' ' : ''}단지 <small>${reps.length}곳 · 호가 차이 큰 순</small>`;
  const show = region.all ? reps : reps.slice(0, 12);
  $('#rdCards').innerHTML = (reps.length ? show.map((r) => {
    const on = region.watched.has(`${r.zid}|${Math.round(r.area)}`), nIn = region.gap.rows.filter((x) => x.zid === r.zid).reduce((t, x) => t + countIn(x.prices, x.askBins, budgetFor(x.region), x.askMin), 0);
    return `<div class="card2 click gcard" data-gopen="${r.zid}" data-area="${r.area}"><div class="wtop"><div><div class="wname">${esc(cname(r.complex, r.dong))}</div><div class="wsub">${esc(r.region.split(' ')[1])} · ${r.area}㎡ · 매물 ${r.askCount}개${okZ.has(r.zid) ? ` · <b class="down">예산 안 ${APX}${nIn}개</b>` : ''}</div></div>
      <button class="addbtn${on ? ' on' : ''}" data-radd="${r.zid}" data-area="${r.area}" aria-label="${esc(r.complex)} ${r.area}㎡ 관심 ${on ? '' : '넣기'}">${on ? '★' : '☆'}</button></div>
      <div class="simnums"><b>${eok(r.askMedian)}</b>${chkTag(r.askMin, r.tradeMedian)}<span>${r.tradeMedian ? `실거래 ${eok(r.tradeMedian)}` : '최근 실거래 없음'}</span>${gapBadge(r.gap)}</div></div>`;
  }).join('') : '<p class="empty">자료 모으는 중이에요. 매일 새벽 단지를 찾아 매물을 모아요.</p>') + (!region.all && reps.length > 12 ? `<button class="more-btn" id="rdMore">${reps.length - 12}곳 더 보기</button>` : '');
  $('#rdMore') && ($('#rdMore').onclick = () => { region.all = true; renderRegionDetail(); });
  document.querySelectorAll('#rdCards [data-radd]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation(); if (b.classList.contains('on')) return;
    const r = await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: b.dataset.radd, area: b.dataset.area }) }).then((x) => x.json()).catch(() => null);
    if (!r) return; if (r.error) return alert(r.error);
    region.watched.add(`${b.dataset.radd}|${Math.round(b.dataset.area)}`); b.classList.add('on'); b.textContent = '★';
  });
}
$('#rdBack').onclick = () => { showPanel('region', 'region'); renderRegion(); };
$('#rdMap').onclick = () => openBigMap((region.items || []).filter((r) => r.pos).map((r) => ({ key: 'z' + r.zid, area: r.area, name: r.complex, lat: r.pos[0], lng: r.pos[1], price: r.askMedian, count: r.askCount, sub: `${r.region} · 호가 차이 ${r.gap == null ? '–' : sgnPct(r.gap, 1).replace(/<[^>]+>/g, '')}` })), null, `${region.cur}${region.gu ? ' ' + region.gu.split(' ')[1] : ''} 단지 지도`);

// ---------- ③ 관심: 내 예산으로 볼 만한 단지(가로 카드, ☆ 한 번에) ----------
// 2026-12-08 묶음 이름 바뀜: 강남4구 → 강남 4구, 준강남·남부 4곳 → 신분당선 라인·4호선 라인·남부
const FAV_MAP = { '강남4구': ['강남 4구'], '준강남': ['신분당선 라인', '4호선 라인'], '남부 4곳': ['신분당선 라인', '남부'] };
const favGroups = () => { try { const a = JSON.parse(localStorage.getItem('favGroups') || '[]'); const b = [...new Set(a.flatMap((k) => FAV_MAP[k] || [k]))]; if (b.join() !== a.join()) localStorage.setItem('favGroups', JSON.stringify(b)); return b; } catch { return []; } };
// 짧고 흔한 단지 이름(예: 동부)은 동 이름을 붙인다
const recName = (r) => cname(r.complex, r.dong);
async function recList(limit) {
  if (!region.gap) { const [g, wl] = await Promise.all([gapLite(), get('/api/watch/list')]); region.gap = g; region.watched = new Set(wl.flatMap((w) => w.zids.map((z) => `${z}|${w.area}`))); }
  const wz = new Set((watchState.data?.watch || []).map((w) => w.zid));
  const groups = home.data?.groups || (home.data = await get('/api/home')).groups;
  const fav = new Set(favGroups().flatMap((k) => groups.find((g) => g.key === k)?.members || []));
  const wAreas = (watchState.data?.watch || []).map((w) => w.area).filter(Boolean);
  const near = (a) => wAreas.some((x) => Math.abs(x - a) <= 15);
  const per = {};
  for (const r of region.gap.rows) {
    if (wz.has(r.zid) || r.area < 59) continue;   // 관심 평형과 비슷한 크기만(59㎡ 이상)
    const B = budgetFor(r.region), n = B == null ? r.askCount : countIn(r.prices, r.askBins, B, r.askMin); if (!n) continue;   // 예산이 없으면(공개판 처음) 매물 많은 순
    if (!per[r.zid] || n > per[r.zid].n) per[r.zid] = { ...r, n };
  }
  const all = Object.values(per);
  return { fav, total: all.length, list: all.sort((a, b) => (fav.has(b.region) - fav.has(a.region)) || (near(b.area) - near(a.area)) || b.n - a.n || (a.gap ?? 9) - (b.gap ?? 9)).slice(0, limit) };
}
async function renderRec() {
  const { fav, list, total } = await recList(5);
  // 관심 단지에 예산 안 매물이 없으면: 제목을 추천 쪽으로, 추천 칸을 관심 목록 위로(2026-12-10)
  const wd = watchState.data, zero = wd?.watch?.length && wd.budget != null && !wd.watch.some((w) => w.inBudget) && total > 0;
  if (zero) { $('#wTitle').innerHTML = `관심 단지엔 없지만 <em class="down">예산 안 단지가 ${APX}${total}곳</em> 있어요`; $('#wCards').before($('#wRecT'), $('#wRec')); }
  else $('#wEmpty').after($('#wRecT'), $('#wRec'));
  $('#wRecT').hidden = !list.length;
  $('#wRec').innerHTML = list.map((r) => `<div class="hcard click" data-gopen="${r.zid}" data-area="${r.area}"><div class="hh"><div class="wname">${esc(recName(r))}</div><button class="addbtn" data-recadd="${r.zid}" data-area="${r.area}" aria-label="${esc(r.complex)} ${r.area}㎡ 관심 넣기">☆</button></div>
    <div class="wsub">${esc(r.region.split(' ')[1])} · ${r.area}㎡${fav.has(r.region) ? ' · 관심 지역' : ''}</div><b>${eok(r.askMin)}부터</b><span class="inb">${budgetFor(r.region) == null ? `매물 ${r.n}개` : `예산 안 ${APX}${r.n}개`}</span></div>`).join('');
  document.querySelectorAll('#wRec [data-recadd]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    const r = await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: b.dataset.recadd, area: b.dataset.area }) }).then((x) => x.json()).catch(() => null);
    if (!r) return; if (r.error) return alert(r.error);
    b.textContent = '★'; b.classList.add('on'); region.watched.add(`${b.dataset.recadd}|${Math.round(b.dataset.area)}`); setTimeout(loadWatch, 400);
  });
}
// '내 돈' 입력값(이 기기에만). ④에서 채움
function moneyInputs() { try { const m = JSON.parse(localStorage.getItem('money-v1') || 'null'); return m && m.cash != null ? m : null; } catch { return null; } }

// ---------- 처음 열 때 흐름(내 돈 → 지역 묶음 → 추천 단지) ----------
function flowMoney() {
  const m = moneyInputs();
  if (m) { $('#fCash').value = +(m.cash / 10000).toFixed(2); $('#fInc').value = m.income ?? ''; $('#fFirst').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === !!m.first)); }
  const read = () => { const c = parseFloat($('#fCash').value), i = parseFloat($('#fInc').value), o = moneyInputs() || {};
    return { cash: isFinite(c) && c >= 0 ? Math.round(c * 10000) : null, other: o.other || 0, income: isFinite(i) && i > 0 ? Math.round(i) : null, first: $('#fFirst .on')?.dataset.v === '1', when: o.when || '2027' }; };
  const show = () => { const x = read(); $('#fRes').innerHTML = x.cash == null ? '' : `살 수 있는 집값 약 <b>${eok(afford(x, '서울').price)}</b> · 자세한 건 내 돈 탭에서`; };
  $('#fCash').oninput = show; $('#fInc').oninput = show;
  $('#fFirst').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('#fFirst').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); show(); };
  $('#fMoneyNext').onclick = () => { const x = read(); if (x.cash != null) { localStorage.setItem('money-v1', JSON.stringify(x)); affCache.clear(); tried('money'); } flowMode() ? guideStep('groups') : closeGuide(); };
  $('#fMoneySkip').onclick = () => (flowMode() ? guideStep('groups') : closeGuide());
  show();
}
async function flowGroups() {
  if (!home.data) home.data = await get('/api/home');
  const fav = new Set(favGroups());
  $('#fGroups').innerHTML = home.data.groups.map((g) => `<button class="gchip${fav.has(g.key) ? ' on' : ''}" data-k="${esc(g.key)}"><b>${esc(g.key)}</b><small>${esc(g.members.map((m) => m.split(' ').slice(1).join(' ').replace(/(구|시)$/, '')).slice(0, 4).join('·'))}${g.members.length > 4 ? ' 등' : ''}</small></button>`).join('');
  $('#fGroups').onclick = (e) => { const b = e.target.closest('.gchip'); if (b) b.classList.toggle('on'); };
  $('#fGroupsNext').onclick = () => { localStorage.setItem('favGroups', JSON.stringify([...document.querySelectorAll('#fGroups .gchip.on')].map((b) => b.dataset.k))); tried('groups'); guideStep('rec'); };
  $('#fGroupsSkip').onclick = () => guideStep('rec');
}
async function flowRec() {
  $('#fRec').innerHTML = '<p class="note">고르는 중…</p>';
  if (!watchState.data) watchState.data = await get('/api/weekly-summary').catch(() => null);
  const { fav, list } = await recList(5);
  $('#fRecSub').textContent = PUB ? '☆를 누르면 이 기기의 관심에 넣어요. 관심 탭에서 다시 볼 수 있어요.' : '☆를 누르면 관심에 넣고 매일 호가를 모아요.';
  $('#fRec').innerHTML = list.length ? list.map((r) => `<div class="grow"><div><b>${esc(recName(r))}</b><small>${esc(r.region.split(' ')[1])} · ${r.area}㎡ · ${eok(r.askMin)}부터 · ${budgetFor(r.region) == null ? `매물 ${r.n}개` : `예산 안 ${APX}${r.n}개`}${fav.has(r.region) ? ' · 관심 지역' : ''}</small></div>${RO_SITE ? '' : `<button class="addbtn" data-fadd="${r.zid}" data-area="${r.area}" aria-label="${esc(r.complex)} 관심 넣기">☆</button>`}</div>`).join('')
    : '<p class="note">예산 안 매물이 있는 단지가 아직 없어요. 내 돈 탭에서 예산을 바꿔 볼 수 있어요.</p>';
  document.querySelectorAll('#fRec [data-fadd]').forEach((b) => b.onclick = async () => {
    if (b.classList.contains('on')) return;
    const r = await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: b.dataset.fadd, area: b.dataset.area }) }).then((x) => x.json()).catch(() => null);
    if (!r) return; if (r.error) return alert(r.error);
    b.textContent = '★'; b.classList.add('on'); region.watched.add(`${b.dataset.fadd}|${Math.round(b.dataset.area)}`);
  });
  $('#fDone').onclick = () => { closeGuide(); if ($('#watch').classList.contains('on')) loadWatch(); if ($('#today').classList.contains('on')) renderRegTiles(); };
}

// 관심 지역 고르기(처음 해 볼 것 · ⓘ에서): 지역 묶음 → 추천 단지
function openFav() { $('#guideBg').classList.add('on'); $('#guide').classList.add('on'); guideStep('groups'); }
$('#favOpen').onclick = () => { closeInfo(); openFav(); };

// 단지 상세의 작은 지도 위치(2026-12-08 사용자: 아래로 내리기). 'chart' = 2년 그래프 아래, 'top' = 맨 위, 'none' = 숨김
const DETAIL_MAP_POS = 'chart';
(() => {
  const blk = $('#dMapBlock'); if (!blk) return;
  if (DETAIL_MAP_POS === 'none') blk.hidden = true;
  else if (DETAIL_MAP_POS === 'chart') $('#dChart').after(blk);
  else { blk.querySelector('.sec').hidden = true; $('#detail .topbar').after(blk); }
})();

// ======================================================================
// 관심 탭 '목록 / 지도'(2026-12-09 사용자 결정): 수집 중인 단지를 가격 핀으로, 핀 카드에서 평형별 ☆
// - 핀 값: 84㎡에 가까운 평형의 가장 싼 호가(없으면 실거래, '실' 표시). 내 돈을 넣었으면 예산 안 매물이 있는 단지는 파란 핀. ★ 단지는 노란 테두리
// - 맥미니 앱만: 확대하면 자료 없는 아파트(카카오 장소)도 회색 핀 → 단지 단위 ☆ → 다음 새벽부터 직방 번호 찾기·호가 수집
// ======================================================================
const wm = { map: null, data: null, ovs: [], cl: null, gray: [], grayKey: '', me: null, sel: null, st: null };
const wmNorm = (s) => String(s || '').replace(/\s|아파트|APT|[()\[\]·,.-]|단지|마을|주공|타운/gi, '').toLowerCase();
const wmNums = (s) => (String(s || '').match(/\d+/g) || []).map(Number).join(',');
function setWatchView(v) {
  localStorage.setItem('watchView', v);
  $('#watch').classList.toggle('mapmode', v === 'map');
  $('#wMapView').hidden = v !== 'map';
  document.querySelectorAll('#wView button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'map') openWatchMap(); else loadWatch();
}
$('#wView').onclick = (e) => { const b = e.target.closest('button'); if (b) setWatchView(b.dataset.v); };
// 단지 핀 값: 84㎡에 가장 가까운 평형
function wmPrice(c) {
  const by84 = (arr) => [...arr].sort((a, b) => Math.abs(a.area - 84) - Math.abs(b.area - 84))[0];
  const a = by84(c.areas.filter((x) => x.askMin != null));
  if (a) return { v: a.askMin, trade: false };
  const t = by84(c.areas.filter((x) => x.tradeMedian != null || x.lastTrade));
  return t ? { v: t.tradeMedian ?? t.lastTrade.price, trade: true } : null;
}
const wmInB = (c) => { const B = budgetFor(c.region); return B != null && c.areas.some((a) => a.askMin != null && a.askMin <= B); };
const wmStar = (c) => c.areas.some((a) => a.watchId);
async function openWatchMap() {
  const box = $('#wMapIn');
  $('#wMapLegend').innerHTML = `<span><b style="color:#257de0">파란 핀</b> = 예산 안 · ★ = 관심</span> <button class="wminfo" id="wmInfo" aria-label="지도 핀 설명" aria-expanded="false">ⓘ</button><span class="wmmore" hidden>핀 값은 84㎡에 가까운 평형의 가장 싼 호가예요(<i>실</i> = 매물이 없어 실거래). 노란 테두리 = ★ 단지.${PUB ? '' : ' 더 확대하면 자료 없는 아파트도 회색 핀으로 보여요.'} 역을 검색하면 그 둘레 아직 자료 모으는 단지 수를 알려 줘요. 찾은 뒤 300세대 미만 단지는 모으지 않을 수 있어요.</span>`;
  $('#wmInfo').onclick = () => { const m = $('#wMapLegend .wmmore'); m.hidden = !m.hidden; $('#wmInfo').setAttribute('aria-expanded', String(!m.hidden)); };
  if (!cfg?.kakaoJsKey) return mapFail(box, new Error('지도 키가 없어요'));
  try { [wm.data] = await Promise.all([get('/api/map-complexes'), loadKakao()]); } catch (e) { return mapFail(box, e); }
  await new Promise(requestAnimationFrame);
  if (!wm.map) {
    const c0 = wmStart() || JSON.parse(localStorage.getItem('wmCenter') || 'null');
    wm.map = new kakao.maps.Map(box, { center: new kakao.maps.LatLng(c0?.[0] ?? 37.47, c0?.[1] ?? 127.06), level: c0?.[2] ?? 8 });
    kakao.maps.event.addListener(wm.map, 'idle', () => { const c = wm.map.getCenter(); localStorage.setItem('wmCenter', JSON.stringify([c.getLat(), c.getLng(), wm.map.getLevel()])); wmGray(); });
    kakao.maps.event.addListener(wm.map, 'click', () => wmClose());
  } else wm.map.relayout();
  wmPins(); wmGray(true); tried('bigmap');
}
// 지도 시작 위치(2026-12-10): ★ 단지가 있으면 ★가 가장 많이 모인 곳, 없으면 관심 지역 단지들 가운데, 둘 다 없으면 마지막 위치. 가격 핀이 보이는 단계(5)로
function wmStart() {
  const cs = wm.data?.complexes || [], km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 88.8);
  let pts = cs.filter(wmStar);
  if (pts.length) { const best = pts.map((p) => pts.filter((q) => km(p, q) <= 3)).sort((a, b) => b.length - a.length)[0]; pts = best; }
  else { const fr = new Set(favRegions()); pts = fr.size ? cs.filter((c) => fr.has(c.region)) : []; }
  if (!pts.length) return null;
  const mid = (k) => { const v = pts.map((p) => p[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  return [mid('lat'), mid('lng'), pts.length > 1 && pts.some((p) => km(p, pts[0]) > 1.2) ? 5 : 4];
}
function wmPins() {
  wm.cl?.clear(); wm.ovs.forEach((o) => o.ov.setMap(null)); wm.ovs = [];
  for (const c of wm.data.complexes) {
    const p = wmPrice(c), star = wmStar(c);
    const el = pinEl(`${star ? '★ ' : ''}${p ? eok(p.v) + (p.trade ? '<i>실</i>' : '') : esc(c.name.slice(0, 6))}`, `wp${wmInB(c) ? ' inb' : ''}${star ? ' star' : ''}`);
    el.addEventListener('click', (ev) => { ev.stopPropagation(); wmSelect({ kind: 'c', c }); });
    wm.ovs.push({ el, key: 'c' + c.zid, ov: new kakao.maps.CustomOverlay({ position: new kakao.maps.LatLng(c.lat, c.lng), content: el, yAnchor: 1.3, zIndex: star ? 3 : 1 }) });
  }
  // 지도에서 ★한 '자료 없는' 아파트(맥미니): 노란 테두리 회색 핀
  for (const r of (wm.data.requests || []).filter((x) => x.state !== 'done')) {
    const el = pinEl(`★ ${esc(r.name.slice(0, 8))}`, 'gray star');
    el.addEventListener('click', (ev) => { ev.stopPropagation(); wmSelect({ kind: 'r', r }); });
    wm.ovs.push({ el, key: 'r' + r.place_id, ov: new kakao.maps.CustomOverlay({ map: wm.map, position: new kakao.maps.LatLng(r.lat, r.lng), content: el, yAnchor: 1.3, zIndex: 3 }) });
  }
  wm.cl = new kakao.maps.MarkerClusterer({ map: wm.map, averageCenter: true, minLevel: 6, gridSize: 60, minClusterSize: 2, texts: (n) => `${n}곳`, calculator: [999],
    styles: [{ width: '46px', height: '46px', lineHeight: '46px', borderRadius: '23px', background: 'rgba(37,125,224,.92)', color: '#fff', textAlign: 'center', fontWeight: '700', fontSize: '13px', border: '2px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,.25)' }] });
  wm.cl.addMarkers(wm.ovs.filter((o) => o.key[0] === 'c').map((o) => o.ov));
}
// 자료 없는 아파트(맥미니 앱만): 충분히 확대했을 때 화면 안 '아파트'를 카카오 장소에서 찾아 회색 핀
function wmGray(force) {
  if (!wm.data?.canRequest || !wm.map) return;
  const lv = wm.map.getLevel(), tip = $('#wMapTip');
  if (lv > 5) { wm.gray.forEach((g) => g.ov.setMap(null)); wm.gray = []; wm.grayKey = ''; tip.hidden = false; tip.textContent = '더 확대하면 자료 없는 아파트도 보여요'; return; }
  tip.hidden = true;
  const b = wm.map.getBounds(), key = b.toString();
  if (!force && key === wm.grayKey) return; wm.grayKey = key;
  const ps = new kakao.maps.services.Places(), found = [];
  const done = () => {
    if (wm.grayKey !== key) return;
    wm.gray.forEach((g) => g.ov.setMap(null)); wm.gray = [];
    const have = wm.data.complexes, reqs = new Set((wm.data.requests || []).map((r) => r.place_id));
    const near = (p, c, m) => { const dy = (p.y - c.lat) * 111000, dx = (p.x - c.lng) * 88000; return dx * dx + dy * dy < m * m; };
    for (const p of found) {
      if (reqs.has(p.id)) continue;
      const n = wmNorm(p.place_name);
      if (have.some((c) => near(p, c, 70) || (near(p, c, 250) && n && wmNums(c.name) === wmNums(p.place_name) && (wmNorm(c.name).includes(n) || n.includes(wmNorm(c.name)))))) continue;
      const el = pinEl(esc(p.place_name.slice(0, 8)), 'gray');
      el.addEventListener('click', (ev) => { ev.stopPropagation(); wmSelect({ kind: 'p', p }); });
      wm.gray.push({ p, ov: new kakao.maps.CustomOverlay({ map: wm.map, position: new kakao.maps.LatLng(p.y, p.x), content: el, yAnchor: 1.3, zIndex: 0 }) });
    }
  };
  const page = (pg) => ps.keywordSearch('아파트', (res, st, pag) => {
    if (wm.grayKey !== key) return;
    if (st === kakao.maps.services.Status.OK) for (const p of res) if (/(^|> )아파트$/.test(p.category_name) && !found.some((x) => x.id === p.id)) found.push(p);
    if (st === kakao.maps.services.Status.OK && pag?.hasNextPage && pg < 3) page(pg + 1); else done();
  }, { bounds: b, page: pg, size: 15 });
  page(1);
}
function wmClose() { $('#wMapCard').hidden = true; wm.sel = null; wm.st?.setMap(null); }
async function wmSelect(x) {
  wm.sel = x; const card = $('#wMapCard');
  const lat = x.c?.lat ?? x.r?.lat ?? +x.p.y, lng = x.c?.lng ?? x.r?.lng ?? +x.p.x, name = x.c?.name ?? x.r?.name ?? x.p.place_name;
  let body;
  if (x.kind === 'c') {
    const c = x.c, rows = c.areas.filter((a) => a.askCount || a.tradeMedian != null || a.lastTrade || a.watchId);
    body = `<div class="wname">${esc(cname(c.name, c.dong))}</div><div class="wsub">${esc(areaPlace(c))}</div><p class="stline" id="wmSt"></p>${infoLine(hhTxt(c), c.askTotal != null ? `매물 ${c.askTotal}개` : '') ? `<div class="wsub wminfo2">${esc(infoLine(hhTxt(c), c.askTotal != null ? `매물 ${c.askTotal}개` : ''))}</div>` : ''}
      <div class="wmrows">${rows.map((a) => `<div class="wmrow"><b>${a.area}㎡</b><span><small>가장 싼 호가</small>${a.askMin != null ? `<b class="${budgetFor(c.region) != null && a.askMin <= budgetFor(c.region) ? 'down' : ''}">${eok(a.askMin)}</b>${chkTag(a.askMin, a.lastTrade?.price ?? a.tradeMedian)} <small style="display:inline;white-space:nowrap">부터 · ${a.askCount}개</small>` : '<span class="faint">매물 없음</span>'}</span>
        <span><small>실거래</small>${a.tradeMedian != null ? eok(a.tradeMedian) : a.lastTrade ? `${eok(a.lastTrade.price)} <small style="display:inline">${md(a.lastTrade.date)}</small>` : '–'}</span>
        <button class="addbtn${a.watchId ? ' on' : ''}" data-wmstar="${c.zid}|${a.area}" data-wid="${a.watchId ?? ''}" aria-label="${a.area}㎡ 관심 ${a.watchId ? '빼기' : '넣기'}">${a.watchId ? '★' : '☆'}</button></div>`).join('') || '<p class="note">이 단지는 아직 매물·실거래 자료가 없어요.</p>'}</div>
      <button class="mlink pri wmopen" id="wmOpen">단지 자세히 보기 ›</button>`;
  } else if (x.kind === 'r') {
    const r = x.r, msg = { waiting: '★ 했어요 · 내일 새벽 05:30부터 직방에서 찾아 호가를 모아요', matched: '직방에서 찾았어요 · 매물이 모이면 관심 목록에 84㎡에 가까운 평형으로 들어가요', nomatch: '매물 자료를 못 찾았어요 · 실거래만 볼 수 있어요', done: '관심 목록에 들어갔어요' }[r.state] || '';
    body = `<div class="wname">${esc(r.name)}</div><div class="wsub">${esc(r.address || r.region || '')}</div><p class="stline" id="wmSt"></p>
      <p class="wmstate">${msg}</p><button class="mlink" id="wmReqDel">★ 빼기</button>`;
  } else {
    const p = x.p;
    body = `<div class="wname">${esc(p.place_name)}</div><div class="wsub">${esc(p.road_address_name || p.address_name)}</div><p class="stline" id="wmSt"></p>
      <p class="wmstate">아직 자료 없음 · ★하면 내일 새벽부터 모아요</p><button class="mlink pri" id="wmReqAdd">☆ 관심에 넣기</button>`;
  }
  card.innerHTML = `<button class="mc-x" id="wmX" aria-label="닫기">×</button>${body}`; card.hidden = false;
  $('#wmX').onclick = wmClose;
  $('#wmOpen') && ($('#wmOpen').onclick = () => openDetail('z' + x.c.zid));
  card.querySelectorAll('[data-wmstar]').forEach((b) => b.onclick = async () => {
    const [z, area] = b.dataset.wmstar.split('|');
    const r = b.dataset.wid ? await fetch('/api/watch/' + b.dataset.wid, { method: 'DELETE' }).then((y) => y.json()).catch(() => null)
      : await fetch('/api/watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zigbang_id: z, area }) }).then((y) => y.json()).catch(() => null);
    if (!r || r.error) return alert(r?.error || '저장하지 못했어요');
    await wmRefresh(); const c = wm.data.complexes.find((y) => y.zid === Number(z)); if (c) wmSelect({ kind: 'c', c });
    watchState.data = null; region.watched?.[b.dataset.wid ? 'delete' : 'add'](`${z}|${area}`);
  });
  $('#wmReqAdd') && ($('#wmReqAdd').onclick = () => {
    const p = x.p, btn = $('#wmReqAdd'); btn.disabled = true; btn.textContent = '넣는 중…';
    new kakao.maps.services.Geocoder().coord2RegionCode(p.x, p.y, async (res, st) => {
      const b = st === kakao.maps.services.Status.OK && res.find((y) => y.region_type === 'B');
      if (!b) { btn.disabled = false; btn.textContent = '☆ 관심에 넣기'; return alert('위치(법정동)를 찾지 못했어요'); }
      const r = await fetch('/api/watch-requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ place_id: p.id, name: p.place_name, address: p.road_address_name || p.address_name, lat: +p.y, lng: +p.x, b_code: b.code, r1: b.region_1depth_name, r2: b.region_2depth_name, r3: b.region_3depth_name }) }).then((y) => y.json()).catch(() => null);
      if (!r || r.error) { btn.disabled = false; btn.textContent = '☆ 관심에 넣기'; return alert(r?.error || '저장하지 못했어요'); }
      await wmRefresh(); wmGray(true); const q = wm.data.requests.find((y) => y.place_id === p.id); if (q) wmSelect({ kind: 'r', r: q });
    });
  });
  $('#wmReqDel') && ($('#wmReqDel').onclick = async () => {
    if (!confirm(`${x.r.name}을(를) 관심에서 뺄까요?`)) return;
    await fetch('/api/watch-requests/' + x.r.id, { method: 'DELETE' }); await wmRefresh(); wmGray(true); wmClose();
  });
  const st = await nearStation(lat, lng);
  if (wm.sel !== x || !st) return;
  wm.st?.setMap(null); wm.st = stPin(wm.map, st); $('#wmSt') && ($('#wmSt').innerHTML = stText(st));
}
// 지도 검색칸(2026-12-11): 역(카카오 장소, 지하철역) 먼저, 단지(지도에 있는 단지 이름) 다음. 최근 3개는 이 기기에 저장
const WMR = 'wmRecent-v1';
const wmRecent = () => { try { return JSON.parse(localStorage.getItem(WMR) || '[]'); } catch { return []; } };
function wmResShow(items, head) {
  const box = $('#wmRes');
  if (!items.length) { box.innerHTML = head ? `<p class="note">${head}</p>` : ''; box.hidden = !head; return; }
  box.innerHTML = (head ? `<p class="wmrh">${head}</p>` : '') + items.map((x, i) => `<button class="wmri" role="option" data-i="${i}"><span class="wmrk">${x.t === 's' ? '역' : '단지'}</span><b>${esc(x.name)}</b><small>${esc(x.sub || '')}</small></button>`).join('');
  box.hidden = false;
  box.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => wmGo(items[+b.dataset.i]));
}
let wmQT = 0;
function wmSearch() {
  const q = $('#wmQ').value.trim(); clearTimeout(wmQT);
  if (!q) return wmResShow(wmRecent(), wmRecent().length ? '최근 검색' : '');
  wmQT = setTimeout(() => {
    const n = wmNorm(q), cs = n ? (wm.data?.complexes || []).filter((c) => wmNorm(c.name).includes(n)).slice(0, 6).map((c) => ({ t: 'c', name: cname(c.name, c.dong), sub: areaPlace(c), zid: c.zid, lat: c.lat, lng: c.lng })) : [];
    const fin = (st) => { if ($('#wmQ').value.trim() !== q) return; const all = [...st, ...cs]; wmResShow(all, all.length ? '' : '찾는 역이나 단지가 없어요'); };
    if (!window.kakao?.maps?.services) return fin([]);
    new kakao.maps.services.Places().keywordSearch(q.endsWith('역') ? q : q + '역', (res, s) => fin(s === kakao.maps.services.Status.OK
      ? res.filter((p) => p.category_group_code === 'SW8').slice(0, 5).map((p) => ({ t: 's', name: p.place_name, sub: (p.road_address_name || p.address_name || '').split(' ').slice(0, 3).join(' '), lat: +p.y, lng: +p.x })) : []),
      { category_group_code: 'SW8', size: 10 });
  }, 250);
}
async function wmWait(x) {
  const el = $('#wmWait'); el.hidden = true;
  const r = await fetch('/api/station-priority', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: x.name, lat: x.lat, lng: x.lng }) }).then((y) => y.json()).catch(() => null);
  if (!r?.waiting || $('#wmQ').value !== x.name) return;
  el.textContent = `이 역 둘레 아직 자료 모으는 단지 ${r.waiting}곳 · ${r.prio ? '내일 새벽부터 찾아요' : '12월 중 차례로'}`; el.hidden = false;
}
function wmGo(x) {
  $('#wmWait').hidden = true;
  if (!wm.map) return;
  localStorage.setItem(WMR, JSON.stringify([x, ...wmRecent().filter((y) => !(y.t === x.t && y.name === x.name))].slice(0, 3)));
  $('#wmRes').hidden = true; $('#wmQ').value = x.name; $('#wmQ').blur();
  const at = new kakao.maps.LatLng(x.lat, x.lng);
  wm.circle?.setMap(null); wm.circle = null;
  if (x.t === 's') {   // 역: 가격 핀이 보이는 단계로 옮기고 둘레 500m 옅은 원
    wmClose(); wm.map.setLevel(4); wm.map.setCenter(at);
    wmWait(x);
    wm.circle = new kakao.maps.Circle({ map: wm.map, center: at, radius: 500, strokeWeight: 1.5, strokeColor: '#257de0', strokeOpacity: 0.55, strokeStyle: 'dash', fillColor: '#257de0', fillOpacity: 0.07 });
  } else {
    wm.map.setLevel(3); wm.map.setCenter(at);
    const c = wm.data.complexes.find((y) => y.zid === x.zid); if (c) wmSelect({ kind: 'c', c });
  }
}
$('#wmQ').addEventListener('input', wmSearch);
$('#wmQ').addEventListener('focus', wmSearch);
$('#wmQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const f = $('#wmRes [data-i]'); if (f) f.click(); } });
document.addEventListener('click', (e) => { if (!e.target.closest('.wmsearch')) $('#wmRes').hidden = true; });
async function wmRefresh() { wm.data = await get('/api/map-complexes'); wmPins(); }
$('#wMapMe').onclick = () => {
  if (!navigator.geolocation || !wm.map) return alert('이 기기에서는 위치를 알 수 없어요');
  navigator.geolocation.getCurrentPosition((p) => {
    const ll = new kakao.maps.LatLng(p.coords.latitude, p.coords.longitude);
    wm.me?.setMap(null); wm.me = new kakao.maps.CustomOverlay({ map: wm.map, position: ll, content: pinEl('', 'me'), zIndex: 9 });
    wm.map.setLevel(5); wm.map.panTo(ll);
  }, () => alert('위치 사용을 허락하면 내 주변을 보여 줘요'), { enableHighAccuracy: false, timeout: 10000 });
};
// 관심 목록 아래: 지도에서 ★한 '자료 모으는 중' 아파트(맥미니)
async function renderWatchReq() {
  if (PUB) return;
  const rq = (await get('/api/watch-requests').catch(() => [])).filter((r) => r.state !== 'done');
  const L = { waiting: '내일 새벽부터 찾아요', matched: '직방에서 찾음 · 매물 모으는 중', nomatch: '매물 자료를 못 찾음 · 실거래만' };
  $('#wReq').innerHTML = rq.length ? `<div class="sec">지도에서 ★한 곳 <small>자료 모으는 중 ${rq.length}곳</small></div>` + rq.map((r) => `<div class="row"><span>${esc(r.name)} <small>${esc(r.region || '')}</small></span><span class="note">${L[r.state] || ''}</span></div>`).join('') : '';
}

// ======================================================================
// 출퇴근으로 집 찾기(2026-12-13, 맥미니 앱 전용): 회사까지 대중교통 시간을 카카오에 그때그때 물어봄(결과는 저장 안 함)
// 입력(회사·예산·최대 분·자가용)은 이 기기에만 저장
// ======================================================================
const CM_KEY = 'commute-v1', CM_DEF = { name: '역삼역', x: 127.0365, y: 37.5006, budget: null, max: 60, car: false, minArea: 59 };
const cm = { s: null, rows: null, busy: false };
window.__cm = cm;   // 확인 스크립트용
const cmLoad = () => { try { return { ...CM_DEF, ...JSON.parse(localStorage.getItem(CM_KEY) || '{}') }; } catch { return { ...CM_DEF }; } };
const cmSave = () => localStorage.setItem(CM_KEY, JSON.stringify(cm.s));
const cmKm = (la1, lo1, la2, lo2) => Math.hypot((la1 - la2) * 111, (lo1 - lo2) * 88.8);
if (!PUB) $('#cmGo').hidden = false;
$('#cmGo').onclick = () => openCommute();
$('#cmBack').onclick = () => { showPanel('watch', 'watch'); loadWatch(); };
function openCommute() {
  cm.s = cmLoad();
  $('#cmWork').value = cm.s.name; $('#cmPlaces').innerHTML = '';
  $('#cmBud').value = cm.s.budget ? +(cm.s.budget / 10000).toFixed(2) : '';
  $('#cmBud').placeholder = '내 돈 기준';
  $('#cmBudNote').textContent = cm.s.budget ? '직접 넣은 예산이에요. 비우면 내 돈 탭 기준(지역마다 대출 규칙 반영)으로 봐요.' : '비워 두면 내 돈 탭 기준(지역마다 대출 규칙 반영)으로 봐요.';
  $('#cmCar').checked = !!cm.s.car;
  $('#cmArea').innerHTML = [40, 59, 84].map((a) => `<button data-a="${a}" class="${a === cm.s.minArea ? 'on' : ''}">전용 ${a}㎡+</button>`).join('');
  showPanel('commute', 'watch');
  if (cm.rows) renderCommute(); else runCommute();
}
let cmT = null;
$('#cmWork').oninput = () => { clearTimeout(cmT); const q = $('#cmWork').value.trim(); if (!q || q === cm.s.name) { $('#cmPlaces').innerHTML = ''; return; }
  cmT = setTimeout(async () => { const r = await get('/api/commute/place?q=' + encodeURIComponent(q)).catch(() => ({ error: '장소를 찾지 못했어요' }));
    $('#cmPlaces').innerHTML = r.error ? `<p class="note">${esc(r.error)}</p>` : r.places.map((p, i) => `<button data-i="${i}">${esc(p.name)}<small>${esc(p.addr)}</small></button>`).join('');
    $('#cmPlaces').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const p = r.places[+b.dataset.i];
      Object.assign(cm.s, { name: p.name, x: p.x, y: p.y }); cmSave(); $('#cmWork').value = p.name; $('#cmPlaces').innerHTML = ''; runCommute(); };
  }, 400); };
$('#cmBud').onchange = () => { const v = parseFloat($('#cmBud').value); cm.s.budget = v > 0 ? Math.round(v * 10000) : null; cmSave(); openCommute(); cm.rows = null; };
$('#cmCar').onchange = () => { cm.s.car = $('#cmCar').checked; cmSave(); };
$('#cmRun').onclick = () => runCommute();
$('#cmArea').onclick = (e) => { const b = e.target.closest('button'); if (!b || cm.busy) return; cm.s.minArea = +b.dataset.a; cmSave();
  document.querySelectorAll('#cmArea button').forEach((x) => x.classList.toggle('on', x === b)); runCommute(); };
async function runCommute() {
  if (cm.busy) return; cm.busy = true; cm.rows = null;
  $('#cmTitle').textContent = ''; $('#cmMax').innerHTML = ''; $('#cmList').innerHTML = '';
  $('#cmMsg').textContent = `${cm.s.name}까지 가는 길을 카카오에 물어보는 중이에요(5~10초)…`;
  try {
    const data = wm.data || (wm.data = await get('/api/map-complexes'));
    const groups = (home.data || await get('/api/home?lite=1')).groups || [];
    const grpOf = new Map(groups.flatMap((g) => g.members.map((m) => [m, g.key])));
    const cands = [];
    for (const c of data.complexes) {
      const b = cm.s.budget || budgetFor(c.region); if (!b) continue;
      const ok = c.areas.filter((a) => a.askMin != null && a.askMin <= b && a.area >= cm.s.minArea - 0.5); if (!ok.length) continue;   // 고른 최소 평형 이상만
      const a = ok.slice().sort((p, q) => Math.abs(p.area - 84) - Math.abs(q.area - 84))[0];
      cands.push({ c, a, grp: grpOf.get(c.region) || null, star: c.areas.some((x) => x.watchId != null), km: cmKm(c.lat, c.lng, cm.s.y, cm.s.x), budget: b });
    }
    cands.sort((p, q) => p.km - q.km);
    // 지역 묶음(지역 탭 10곳)마다 회사에서 가까운 4곳씩 + 예산 안 ★ 단지(최대 44곳): 멀어도 빠른 곳(예: 신분당선)을 놓치지 않게
    const per = new Map(), pick = [];
    for (const x of cands) { if (!x.grp || (per.get(x.grp) || 0) >= 4) continue; per.set(x.grp, (per.get(x.grp) || 0) + 1); pick.push(x); }
    for (const x of cands) if (x.star && !pick.includes(x)) pick.push(x);
    pick.splice(44);
    if (!pick.length) { $('#cmMsg').textContent = '예산 안 매물이 있는 단지가 없어요. 예산을 바꿔 보세요.'; return; }
    const r = await fetch('/api/commute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ x: cm.s.x, y: cm.s.y, car: cm.s.car, zids: pick.map((x) => x.c.zid) }) }).then((x) => x.json());
    if (r.error) { $('#cmMsg').textContent = r.error; return; }
    cm.rows = pick.map((x) => ({ ...x, r: r.routes[x.c.zid] || {} })).filter((x) => x.r.min != null).sort((p, q) => p.r.min - q.r.min);
    cm.car = cm.s.car; renderCommute();
  } catch (e) { $('#cmMsg').textContent = '길을 못 받아 왔어요. 잠시 뒤 다시 눌러 주세요.'; }
  finally { cm.busy = false; }
}
function renderCommute() {
  const max = cm.s.max, rows = (cm.rows || []).filter((x) => x.r.min <= max);
  $('#cmMax').innerHTML = [40, 50, 60, 70].map((m) => `<button data-m="${m}" class="${m === max ? 'on' : ''}">${m}분 안</button>`).join('');
  $('#cmMax').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cm.s.max = +b.dataset.m; cmSave(); renderCommute(); };
  $('#cmTitle').textContent = `${cm.s.name}까지 ${max}분 안 단지 ${rows.length}곳`;
  $('#cmMsg').textContent = rows.length ? `대중교통 시간이 짧은 순 · 지역 묶음마다 회사에서 가까운 예산 안 단지 4곳씩(★ 포함, ${cm.rows.length}곳)을 물어봤어요` : `${max}분 안에 가는 단지가 없어요. 위에서 시간을 늘려 보세요.`;
  $('#cmList').innerHTML = rows.map((x, i) => `<div class="card2 click cmcard" data-i="${i}">
    <div class="cmL"><div class="cmN">${x.star ? '★ ' : ''}${esc(x.c.name)}</div>
      <div class="cmS">${esc(areaPlace(x.c))} · ${x.a.area}㎡ ${eok(x.a.askMin)}부터</div>
      <div class="cmR">${esc(x.r.line || '')}${x.r.transfers ? ` · 환승 ${x.r.transfers}번` : ' · 환승 없음'}</div>
      ${cm.car && x.r.carMin != null ? `<div class="cmC">🚗 자가용 ${x.r.carMin}분</div>` : ''}
      ${x.r.link ? `<a href="${esc(x.r.link)}" target="_blank" rel="noopener">카카오맵에서 길 보기</a>` : ''}</div>
    <div class="cmM"><b>${x.r.min}분</b><small>대중교통</small></div></div>`).join('');
  $('#cmList').onclick = (e) => { if (e.target.closest('a')) return; const el = e.target.closest('.cmcard'); if (!el) return; const x = rows[+el.dataset.i]; openDetail('z' + x.c.zid, x.a.area); };
}
