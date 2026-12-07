// 서울·경기남부 아파트 흐름(공개). 자료는 data.json, 매일 아침 새로 만든다
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sgnPct = (x, d = 2) => { if (x == null) return '–'; const t = (x * 100).toFixed(d), z = +t === 0; return `<span class="${z ? '' : x > 0 ? 'up' : 'down'}">${z ? '' : x > 0 ? '+' : ''}${z ? (0).toFixed(d) : t}%</span>`; };
const eok = (v, d = 1) => v == null ? '–' : `${+(v / 10000).toFixed(d)}억`;
const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const WEEKN = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
const weekLabel = (w) => { if (!w) return ''; const [, m, d] = w.split('-').map(Number); return `${m}월 ${WEEKN[Math.ceil(d / 7) - 1]} 주`; };
function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw);
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, out = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
const observers = new Map();
function onResize(el, draw) { observers.get(el)?.disconnect(); const ro = new ResizeObserver(() => draw()); ro.observe(el); observers.set(el, ro); }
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
    g += sets.map((s) => { const off = n - s.pts.length; return `<path d="${s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(i + off).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; }).join('');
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
const $ = (s) => document.querySelector(s);
const pct = (v, dg = 1) => (v == null ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(dg)}%`);
const S = { d: null, area: '', view: 'grp', open: new Set(), tw: 104, tpick: ['서울', 'G:강남4구', 'G:노도강', 'G:남부 4곳'] };
const TW = [[13, '3개월'], [26, '6개월'], [52, '1년'], [104, '2년']];
const KC = [['1주', 1], ['4주', 4], ['3개월', 13], ['6개월', 26], ['1년', 52], ['2년', 104]];
const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
function trendLine(labels, n) {
  const ser = labels.map((l) => S.d.idxSeries[l]).filter(Boolean);
  if (!ser.length) return null;
  const maps = ser.map((s) => new Map(s.map(([p, , v]) => [p, v])));
  const weeks = ser[0].map(([p, u]) => [p, u]).filter(([p]) => maps.every((m) => m.has(p))).slice(-n - 1);
  if (weeks.length < 2) return null;
  const p0 = weeks[0][0];
  return weeks.map(([p, u]) => ({ p, u, v: maps.reduce((a, m) => a + m.get(p) / m.get(p0), 0) / maps.length * 100 }));
}
const endOf = (l) => l.at(-1).v / 100 - 1;
const inArea = (r) => !S.area || (S.area === '서울' ? r.city === '서울' : r.city !== '서울');
function targets() {
  const d = S.d, gg = d.regions.filter((r) => r.city !== '서울').map((r) => r.label);
  return [{ id: '서울', name: '서울 전체', labels: ['서울'] }, { id: '경기남부', name: '경기남부', labels: gg },
    ...d.groups.map((g) => ({ id: g.label, name: g.key, labels: g.members })), ...d.regions.map((r) => ({ id: r.label, name: r.short, labels: [r.label] }))];
}
function head() {
  const d = S.d, s = d.summary;
  $('#kicker').textContent = `${weekLabel(d.week)} · 한국부동산원 주간 아파트 매매가격지수`;
  const st = (x) => x == null ? 'na' : Math.abs(x) < 0.0003 ? 'flat' : x > 0 ? 'up' : 'down';
  const a = { flat: '서울은 <em>멈췄고</em>', up: '서울은 <em class="up">오르고 있고</em>', down: '서울은 <em class="down">내리고 있고</em>', na: '서울은 자료가 없고' }[st(s.seoul1w)];
  const b = { flat: '경기남부는 <em>멈췄어요</em>', up: '경기남부는 <em class="up">오르는 중</em>이에요', down: '경기남부는 <em class="down">내리는 중</em>이에요', na: '경기남부는 자료가 없어요' }[st(s.gg1w)];
  $('#title').innerHTML = `${a}, ${b}`;
  $('#tiles').innerHTML = `<div class="tile"><small>서울</small><b>${sgnPct(s.seoul1w)}</b><span>지난주 대비</span></div>
    <div class="tile"><small>경기남부 ${d.ggCount}곳</small><b>${sgnPct(s.gg1w)}</b><span>평균${d.ggWithIndex < d.ggCount ? ` · ${d.ggWithIndex}곳 자료` : ''}</span></div>
    <div class="tile"><small>오른 지역</small><b>${s.up}<em>/${s.total}</em></b><span>${s.total}곳 중</span></div>`;
  const m = d.rates.mortgage, mp = d.rates.mortgagePrev, diff = m && mp ? +(m.value - mp.value).toFixed(2) : null;
  $('#rates').innerHTML = m ? `<span>주담대 신규 <b>${m.value}%</b> (${+m.period.slice(4)}월, ${diff == null ? '–' : `<span class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${diff.toFixed(2)}%p</span>`})</span><span>기준금리 <b>${d.rates.base?.value ?? '–'}%</b></span>` : '';
}
function list() {
  const d = S.d;
  document.querySelectorAll('#view button').forEach((x) => x.classList.toggle('on', x.dataset.v === S.view));
  const by = (a, b) => (b.change1w ?? -1) - (a.change1w ?? -1);
  const span = Math.max(1e-9, ...d.regions.map((r) => Math.abs(r.change1w ?? 0)));
  const row = (r, cls = '') => { const v = r.change1w ?? 0, w = Math.abs(v) / span * 50; return `<div class="rrow${cls}" style="grid-template-columns:${r.group ? '92px minmax(0,1fr) 60px 28px' : '74px minmax(0,1fr) 64px'}">
      <span class="rname">${esc(r.short)}${r.group ? `<small>${r.members.length}곳</small>` : r.city !== '서울' ? `<small>${r.idxBasis ? esc(r.idxBasis) + ' 기준' : '경기'}</small>` : ''}</span>
      <span class="bar ${v >= 0 ? 'pos' : 'neg'}"><span style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${w}%"></span></span>
      <span class="rval">${r.change1w == null ? '<span class="note">자료 없음</span>' : sgnPct(r.change1w)}</span>
      ${r.group ? `<button class="gexp${S.open.has(r.key) ? ' on' : ''}" data-exp="${esc(r.key)}" aria-label="${esc(r.short)} 구 펼치기">${CHEV}</button>` : ''}</div>`; };
  if (S.view === 'grp') {
    const L = Object.fromEntries(d.regions.map((r) => [r.label, r]));
    $('#list').innerHTML = d.groups.filter(inArea).sort(by).map((g) => row({ ...g, group: true }, ' grow') +
      (S.open.has(g.key) ? `<div class="gsub">${g.members.map((m) => L[m]).filter(Boolean).sort(by).map((r) => row(r, ' sub')).join('')}</div>` : '')).join('') +
      '<p class="gnote">묶음 값 = 구마다 변동률을 단순 평균(부동산원에는 묶음 지수가 없어요) · 화살표를 누르면 구가 펼쳐져요</p>';
  } else $('#list').innerHTML = d.regions.filter(inArea).sort(by).map((r) => row(r)).join('');
  document.querySelectorAll('#list .gexp').forEach((b) => b.onclick = () => { const k = b.dataset.exp; S.open.has(k) ? S.open.delete(k) : S.open.add(k); list(); });
  trend();
}
function trend() {
  const d = S.d, el = $('#trend'), n = S.tw, P = TW.find(([w]) => w === n)[1];
  const gs = d.groups.filter(inArea).map((g) => ({ ...g, line: trendLine(g.members, n) })).filter((g) => g.line).sort((a, b) => endOf(b.line) - endOf(a.line));
  const seoul = trendLine(['서울'], n);
  const all = gs.flatMap((g) => g.line.map((x) => x.v)).concat(seoul ? seoul.map((x) => x.v) : []);
  const lo = Math.min(100, ...all), hi = Math.max(100, ...all), pad = (hi - lo) * 0.08 || 1;
  const Y = (v) => 40 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * 40;
  const path = (line) => line.map((x, i) => `${i ? 'L' : 'M'}${(i / (line.length - 1) * 100).toFixed(2)},${Y(x.v).toFixed(2)}`).join('');
  const T = targets(), byId = Object.fromEntries(T.map((t) => [t.id, t]));
  S.tpick = S.tpick.filter((id) => byId[id]);
  const sets = S.tpick.map((id, k) => ({ id, name: byId[id].name, color: SERIES[k], line: trendLine(byId[id].labels, n) }));
  const drawn = sets.filter((s) => s.line);
  const said = [...drawn].sort((a, b) => endOf(b.line) - endOf(a.line)).map((s) => `${esc(s.name)} <em class="${endOf(s.line) >= 0 ? 'up' : 'down'}">${pct(endOf(s.line), 0)}</em>`);
  const st = d.stats, W = d.windows;
  el.innerHTML = `<div class="sec">장기 흐름 <small>${weekLabel(d.week)} 기준 · 기간 시작 = 100</small></div>
    <div class="seg small" id="tw">${TW.map(([w, l]) => `<button data-w="${w}" class="${w === n ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="minis">${gs.map((g) => { const v = endOf(g.line), k = S.tpick.indexOf(g.label); return `<button class="mini${k >= 0 ? ' on' : ''}" data-g="${esc(g.label)}" style="${k >= 0 ? `--pc:${SERIES[k]}` : ''}" aria-label="${esc(g.key)} ${P} ${pct(v)}">
      <span class="mt">${k >= 0 ? `<i style="background:${SERIES[k]}"></i>` : ''}${esc(g.key)}</span><b class="${v > 0.0005 ? 'up' : v < -0.0005 ? 'down' : ''}">${pct(v)}</b>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" x2="100" y1="${Y(100).toFixed(2)}" y2="${Y(100).toFixed(2)}" class="m100"/>${seoul ? `<path d="${path(seoul)}" class="mseoul"/>` : ''}<path d="${path(g.line)}" class="mline"/></svg>
      <small class="ms">이번 주 ${pct(g.change1w, 2)}</small></button>`; }).join('')}</div>
    <p class="gnote"><span class="lg"><i class="l1"></i>묶음</span> <span class="lg"><i class="l2"></i>서울 전체</span> · ${P} 많이 오른 순 · 모든 칸 같은 눈금 · 칸을 누르면 아래 그래프에 넣고 빼요</p>
    <div class="sec">겹쳐 보기 <small>최대 4개 · ${P}</small></div>
    <h3 class="ctitle">${drawn.length ? `${P} 동안 ${said.join(', ')}` : '고른 지역은 부동산원 지수가 아직 없어요'}</h3>
    <div class="chips" id="tChips">${sets.map((s) => `<button class="chip" data-x="${esc(s.id)}"><i style="background:${s.color}"></i>${esc(s.name)} ✕</button>`).join('')}
      ${sets.length < 4 ? `<select class="chip add" id="tAdd" aria-label="비교할 지역 넣기"><option value="">+ 넣기</option>
        <optgroup label="전체">${T.slice(0, 2).filter((t) => !S.tpick.includes(t.id)).map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>
        <optgroup label="묶음">${d.groups.filter((g) => !S.tpick.includes(g.label)).map((g) => `<option value="${esc(g.label)}">${esc(g.key)}</option>`).join('')}</optgroup>
        <optgroup label="구">${d.regions.filter((r) => !S.tpick.includes(r.label) && d.idxSeries[r.label]).map((r) => `<option value="${esc(r.label)}">${esc(r.short)}</option>`).join('')}</optgroup></select>` : ''}</div>
    <div class="fig" id="tChart"></div>
    <div class="ttable-wrap"><table class="ttable"><tr><th></th>${KC.map(([l]) => `<th>${l}</th>`).join('')}</tr>
      ${sets.map((s) => `<tr><th><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</th>${KC.map(([, w]) => { const l = trendLine(byId[s.id].labels, w), v = l && l.length === w + 1 ? endOf(l) : null; return `<td class="${v > 0.0002 ? 'up' : v < -0.0002 ? 'down' : ''}">${v == null ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1)}`}</td>`; }).join('')}</tr>`).join('')}</table></div>
    <div class="ttable-wrap" style="margin-top:10px"><table class="ttable"><tr><th></th><th>84㎡<br>실거래</th><th>거래량<br>작년 대비</th><th>매수<br>심리</th></tr>
      ${sets.map((s) => { const x = st[s.id] || {}; return `<tr><th><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</th><td>${eok(x.median84)}<small>${x.median84n ?? 0}건</small></td><td class="${x.volumeYoY > 0 ? 'up' : x.volumeYoY < 0 ? 'down' : ''}">${pct(x.volumeYoY, 0)}<small>${x.volume ?? '–'}건</small></td><td>${x.demand == null ? '–' : x.demand.toFixed(0)}<small>${x.demand == null ? '' : x.demand > 100 ? '살 사람 많음' : '팔 사람 많음'}</small></td></tr>`; }).join('')}</table></div>
    <p class="gnote">위 표: 누적 변동률 %, 묶음·경기남부는 구마다 (기준 주 지수 ÷ 기간 시작 지수)를 단순 평균. 아래 표: 84㎡ 실거래 = 전용 80~86㎡ ${W?.price || ''} 계약 중위가, 거래량 = ${W?.volume || ''}, 매수심리 = 부동산원 매매수급지수(권역 값, 100 초과면 살 사람 많음). 과천·동탄은 부동산원 지수가 생기면 자동으로 들어가요.</p>`;
  if (drawn.length) lineChart($('#tChart'), drawn.map((s) => ({ name: s.name, color: s.color, pts: s.line.map((x) => ({ week: x.u, v: x.v })) })), { base: 100, fmt: (v) => v.toFixed(1) });
  $('#tw').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.tw = +b.dataset.w; trend(); };
  el.querySelectorAll('.mini').forEach((b) => b.onclick = () => { const id = b.dataset.g, k = S.tpick.indexOf(id); if (k >= 0) S.tpick.splice(k, 1); else if (S.tpick.length < 4) S.tpick.push(id); else return alert('겹쳐 보기는 4개까지예요. 아래에서 하나를 빼 주세요'); trend(); });
  el.querySelectorAll('#tChips [data-x]').forEach((b) => b.onclick = () => { S.tpick = S.tpick.filter((x) => x !== b.dataset.x); trend(); });
  $('#tAdd') && ($('#tAdd').onchange = (e) => { if (e.target.value) { S.tpick.push(e.target.value); trend(); } });
}
fetch('data.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  S.d = d; head(); list();
  const g = new Date(d.generatedAt);
  $('#foot').innerHTML = `자료: 한국부동산원 R-ONE 주간 아파트 매매가격지수·매매수급지수, 국토교통부 아파트 매매 실거래(계약일, 해제 제외), 한국은행 ECOS 금리. 서울 25개 구 + 경기남부 6곳(분당·수지·기흥·영통·동탄·과천). 동탄은 부동산원에 동탄 단위가 없으면 화성시 값을 씁니다.<br>매일 아침 자동 갱신 · 마지막 갱신 ${g.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}<br>공개 통계를 모아 보여 주는 페이지이며 투자 조언이 아닙니다.`;
});
$('#area').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.area = b.dataset.a; document.querySelectorAll('#area button').forEach((x) => x.classList.toggle('on', x === b)); list(); };
$('#view').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.view = b.dataset.v; list(); };
