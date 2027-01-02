// 공개판(https://shinshdoit-cmd.github.io/budongsan, 비밀번호 없음)의 '작은 서버'
// - data.json(매일 아침 만든 자료)을 받아 앱의 /api/* 요청에 브라우저 안에서 답한다
// - ★ 관심(단지·평형)은 이 기기 localStorage('stars-v1')에만 저장한다. 맥미니를 연결한 기기는 맥미니 별과 맞춘다
// - 매물은 낱개가 없고 (단지, 평형) 요약만 있다(매물 수·가장 싼·가운데·5천만원 단위 누적 개수)
(() => {
  window.__PUB = true;
  const STAR = 'stars-v1';
  const realFetch = window.fetch.bind(window);
  const J = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
  const nospace = (s) => String(s || '').replace(/\s/g, '');
  const median = (xs) => { const a = xs.filter((x) => x != null).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
  let S = null, cBy = {}, gapRows = null;
  const chunks = {}, partP = {}, fileP = {};
  // 조각 파일(2026-12-10): 단지·평형 요약(pairs), 비교 그래프, 지역 신호, 그 밖의 표는 필요할 때 받는다
  const file = (f) => (fileP[f] ||= realFetch(f, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(f); return r.json(); }).catch((e) => { delete fileP[f]; throw e; }));   // 못 받은 것은 기억하지 않는다(다시 불러오기가 되게)
  const needPairs = () => (partP.pairs ||= file(S.parts.pairs).then((d) => { S.complexes = d.complexes; S.pairs = d.pairs; S.pending = d.pending; cBy = Object.fromEntries(S.complexes.map((c) => [Number(c.zigbang_id), c])); }).catch((e) => { delete partP.pairs; throw e; }));
  const rawStars = () => { try { return JSON.parse(localStorage.getItem(STAR) || '[]'); } catch { return []; } };
  const PAIR_API = /^\/api\/(watch|weekly-summary|changes|gap|map-complexes|complex-search|similar)/;
  const chunk = (zid) => (chunks[zid] ||= realFetch(`c/${zid}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok && r.status !== 404) throw new Error('단지 자료'); return r.ok ? r.json() : null; }).catch((e) => { delete chunks[zid]; throw e; }));   // 못 받았는데 '거래 없음'으로 보이지 않게

  // 평형 이름은 전용면적의 소수점 아래를 버린 값(src/area.js). 예전 이름(반올림)으로 저장된 별은 그 이름의 집이 가장 많은 평형으로 잇는다
  // o: 그 평형의 집들이 예전에 불리던 이름과 수(지금 이름과 같기만 하면 생략). 새로 누른 별(x)은 지금 이름 그대로
  const has = (zid, area) => (cBy[zid]?.areas || []).some((a) => a.area === area);
  const named = (a, t) => (a.o ? a.o[t] || 0 : a.area === t ? a.asks + a.trades : 0);
  const resolve = (zid, t) => (cBy[zid]?.areas || []).filter((a) => named(a, t)).sort((p, q) => named(q, t) - named(p, t) || Math.abs(p.area - t) - Math.abs(q.area - t))[0]?.area ?? (cBy[zid]?.areas || []).map((a) => a.area).filter((k) => Math.abs(k - t) <= 1).sort((p, q) => Math.abs(p - t) - Math.abs(q - t))[0] ?? t;
  const viewArea = (zid, a) => (has(zid, a) ? a : resolve(zid, a));
  const eff = (s) => (s.x ? s.area : resolve(s.zid, s.area));
  // ★ 목록: [{ zid, area }]. 번호 = 단지번호×1000 + 평형(같은 단지·평형은 하나)
  const stars = () => { const by = new Map(); for (const s of rawStars()) if (cBy[s.zid]) { const area = eff(s); by.set(`${s.zid}|${area}`, { zid: s.zid, area }); } return [...by.values()]; };
  const saveStars = (a) => localStorage.setItem(STAR, JSON.stringify(a));
  // ---------- 맥미니에 별 보내기 ----------
  // 맥미니 주소는 이 기기에만 둔다. q: 보낼 별(같은 별은 마지막 것만), base: 지난번에 맥미니에서 본 별
  // 맥미니에 있었다가(base) 없어진 별만 이 기기에서도 뺀다. 그래서 처음 연결할 때는 합치기만 한다
  const MAC = 'mac-v1', MACURL = /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net(:\d{1,5})?$/, kk = (s) => `${s.zid}|${s.area}`;
  const mac = () => { let m; try { m = JSON.parse(localStorage.getItem(MAC)); } catch {} return { addr: null, q: [], base: [], ...m }; };
  const setMac = (m) => localStorage.setItem(MAC, JSON.stringify(m));
  let macOk = null, busy = false, again = false;
  const tell = (changed, miss) => window.dispatchEvent(new CustomEvent('mac', { detail: { changed, miss } }));
  const queue = (...list) => { const m = mac(); if (!m.addr) return; const ks = new Set(list.map(kk)); setMac({ ...m, q: [...m.q.filter((x) => !ks.has(kk(x))), ...list.map((x) => ({ ...x, t: Date.now() + Math.random() }))] }); };
  async function call(addr, q) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 4000);
    try {
      const r = await realFetch(addr + '/api/star-sync', { cache: 'no-store', credentials: 'omit', signal: c.signal, ...(q.length && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes: q.map(({ zid, area, on }) => ({ zid, area, on })) }) }) });
      const d = r.ok ? await r.json() : null, n = (x) => Number.isInteger(x) && x > 0;
      if (!Array.isArray(d?.stars) || !d.stars.every((s) => Array.isArray(s?.zids) && s.zids.length && s.zids.every(n) && n(s.area))) throw new Error('답이 이상함');
      return d.stars;
    } finally { clearTimeout(t); }
  }
  function mirror(m, list) {   // 맥미니 목록에 맞춘다. 바뀌었으면 true
    const theirs = new Set(list.flatMap((s) => s.zids.map((zid) => kk({ zid, area: s.area })))), base = new Set(m.base), mine = stars(), had = new Set(mine.map(kk));
    const gone = new Set(mine.map(kk).filter((k) => base.has(k) && !theirs.has(k)));
    if (!list.length && gone.size > 1) throw new Error('빈 목록');
    const add = list.filter((s) => !s.zids.some((zid) => had.has(kk({ zid, area: s.area })))).map((s) => ({ zid: s.zids.find((z) => cBy[z]), area: s.area, x: 1 })).filter((s) => s.zid);
    if (gone.size || add.length) saveStars([...rawStars().filter((s) => !(cBy[s.zid] && gone.has(kk({ zid: s.zid, area: eff(s) })))), ...add]);
    setMac({ ...m, base: [...theirs] });
    return gone.size + add.length > 0;
  }
  // 못 보낸 별이 남으면 앱이 열려 있는 동안 1분 뒤부터 다시 보낸다. 실패가 이어지면 간격을 두 배씩(가장 길게 16분) 늘린다
  let fails = 0, timer = 0, pressed = false;
  const later = () => { clearTimeout(timer); if (macOk === false && mac().addr && mac().q.length) timer = setTimeout(() => { if (!document.hidden) sendStars(); }, 6e4 * 2 ** Math.min(fails - 1, 4)); };
  const press = () => { pressed = true; fails = 0; sendStars(); };   // 방금 누른 별: 못 보내면 한 번 알린다
  async function sendStars() {
    if (!mac().addr) return; if (busy) { again = true; return; }
    busy = true; let changed = false;
    try {
      await ready; await needPairs();
      do {
        again = false; const { addr, q } = mac(), sent = q.slice(0, 100), list = await call(addr, sent), m = mac();
        if (m.addr !== addr) { again = !!m.addr; continue; }   // 그사이 연결을 끊었거나 바꿨다
        const done = new Set(sent.map((x) => x.t)); m.q = m.q.filter((x) => !done.has(x.t)); setMac(m); macOk = true;
        if (m.q.length) again = true; else changed = mirror(m, list) || changed;
      } while (again);
      fails = 0; pressed = false;
    } catch { macOk = false; fails++; } finally { busy = false; const miss = pressed && macOk === false && mac().q.length > 0; pressed = false; tell(changed, miss); later(); }
  }
  window.macStars = {
    label() { const m = mac(); return !m.addr ? '맥미니 연결' : macOk == null || (macOk && m.q.length) ? '맥미니 연결 중' : macOk ? '맥미니 연결됨' : '맥미니 연결 끊김'; },
    wait: () => (macOk === false && mac().addr ? mac().q.length : 0),   // 못 보내고 남은 별 수
    addr: () => mac().addr,
    async set(text) {   // 이름만 넣어도 되게 https://와 포트를 채운다
      let a = 'https://' + String(text || '').trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/.*$/, '');
      if (!/:\d+$/.test(a)) a += ':8743'; if (!MACURL.test(a)) return false;
      if (a !== mac().addr) { await ready; await needPairs(); setMac({ addr: a, q: [], base: [] }); macOk = null; fails = 0; queue(...stars().map((s) => ({ ...s, on: true }))); }
      tell(false); sendStars(); return true;
    },
    off() { localStorage.removeItem(MAC); macOk = null; tell(false); },
  };
  const back = () => { fails = 0; sendStars(); };
  window.addEventListener('online', back);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) back(); });

  const sid = (zid, area) => zid * 1000 + area;
  const starOf = (zid, area) => (stars().some((s) => s.zid === zid && s.area === area) ? sid(zid, area) : null);
  const pair = (zid, area) => S.pairs[`${zid}|${area}`] || null;
  // 평형을 안 골랐으면 84㎡에 가장 가까운 평형(매물 있는 평형 먼저, ±12 안에서 먼저)
  function pick84(zid) {
    const A = cBy[zid]?.areas || [];
    const near = (arr, lim) => arr.filter((a) => Math.abs(a.area - 84) <= lim).sort((a, b) => Math.abs(a.area - 84) - Math.abs(b.area - 84))[0]?.area;
    const L = A.filter((a) => a.asks), T = A.filter((a) => a.trades);
    return near(L, 12) ?? near(T, 12) ?? near(L, 999) ?? near(T, 999) ?? 84;
  }
  const keyOf = (key) => { key = String(key); if (key.startsWith('z')) return { zid: Number(key.slice(1)) }; const n = Number(key); return n > 1000 ? { zid: Math.floor(n / 1000), area: n % 1000 } : null; };

  function row(s) {
    const c = cBy[s.zid], p = pair(s.zid, s.area) || {};
    return { id: sid(s.zid, s.area), name: c.name, station: '', region: c.region, dong: c.dong, area: s.area, py: p.py ?? null, zid: s.zid, lat: c.lat, lng: c.lng, households: c.households, built: c.built, opens: c.opens || null, askTotal: c.askTotal, askRun: c.run || null,
      askCount: p.askCount || 0, askMedian: p.askMedian ?? null, askMin: p.askMin ?? null, askMax: null, askBins: p.askBins || null,
      tradeCount: p.tradeCount || 0, tradeMedian: p.tradeMedian ?? null, lastTrade: p.lastTrade || null, oldTrade: p.oldTrade || null, gap: p.gap ?? null,
      prevDate: p.prevDate || null, prevAskMedian: p.prevAskMedian ?? null, askChange: p.askChange ?? null };
  }
  function similar(zid, area) {
    const c = cBy[zid], base = pair(zid, area);
    const baseAreas = (c?.areas || []).filter((a) => a.asks).map((a) => a.area);
    if (!c) return J({ error: '기준 단지를 찾지 못했습니다' }, 404);
    if (!base || !base.askCount) return J({ error: '기준 단지의 그 평형에 지금 매물이 없습니다', base: { name: c.name, zids: [zid], area, areas: baseAreas } }, 404);
    const target = base.askMedian, items = [];
    for (const p of Object.values(S.pairs)) {
      if (!p.askCount || p.zid === zid || Math.abs(p.askMedian - target) > 10000) continue;
      const x = cBy[p.zid];
      items.push({ name: x.name, region: x.region, dong: x.dong, station: null, zid: p.zid, lat: x.lat, lng: x.lng, watchId: starOf(p.zid, p.area), area: p.area,
        askMedian: p.askMedian, askCount: p.askCount, fewListings: p.askCount === 1, tradeMedian: p.tradeMedian, tradeCount: p.tradeCount, gap: p.gap,
        askRun: p.askRun, areaDiff: p.area - area, diff: p.askMedian - target, diffEok: Math.round((p.askMedian - target) / 1000) / 10 });
    }
    items.sort((a, b) => Math.abs(a.areaDiff) - Math.abs(b.areaDiff) || Math.abs(a.diff) - Math.abs(b.diff) || b.askCount - a.askCount);
    const byRegion = {}; for (const x of items) byRegion[x.region || '알 수 없음'] = (byRegion[x.region || '알 수 없음'] || 0) + 1;
    return J({ base: { name: c.name, lat: c.lat, lng: c.lng, region: c.region, station: null, zids: [zid], area, askMedian: target, askCount: base.askCount, range: [target - 10000, target + 10000], areas: baseAreas },
      askingRun: S.askingRun, tradeWindow: S.tradeWindow, total: items.length, byRegion, sameRegion: items.filter((x) => x.region === c.region).length, items,
      rule: '호가 중앙값 ±1억(평형 무관), 최근 호가가 있는 단지 전체, 같은 단지 제외, 내 평형과 가까운 순 → 가격 차이 작은 순 → 매물 많은 순' });
  }
  async function detail(key, wantArea) {
    const k = keyOf(key); const c = k && cBy[k.zid]; if (!c) return J({ error: '없는 단지' }, 404);
    const zid = k.zid, area = viewArea(zid, Number(wantArea) || k.area || pick84(zid));
    const ch = await chunk(zid);
    const areas = c.areas.map((a) => ({ ...a, watchId: starOf(zid, a.area) }));
    if (!areas.some((a) => a.area === area)) areas.push({ area, trades: 0, asks: 0, lastTrade: null, askMedian: null, watchId: starOf(zid, area) });
    areas.sort((a, b) => a.area - b.area);
    const p = pair(zid, area) || {}, id = starOf(zid, area);
    return J({ id, watched: id != null, zid, lat: c.lat, lng: c.lng, households: c.households, built: c.built, opens: c.opens || null, askTotal: c.askTotal, trades2y: c.trades2y, name: c.name, station: '', region: c.region, dong: c.dong, area,
      areas, watchedAreas: areas.filter((a) => a.watchId).map((a) => a.area), budget: null, askingRun: c.run || null, tradeWindow: S.tradeWindow,
      trades: (ch?.trades || []).filter((t) => t.area === area).map(({ area: _, ...t }) => t),
      asks: null, askCount: p.askCount || 0, askBins: p.askBins || null, askMin: p.askMin ?? null, askMedian: p.askMedian ?? null, askMax: null,
      tradeMedian: p.tradeMedian ?? null, tradeCount: p.tradeCount || 0, lastTrade: p.lastTrade || null, oldTrade: p.oldTrade || null, m2: p.m2 ?? null, gap: p.gap ?? null, inBudget: null, nearby: [], disclaimer: S.disclaimer });
  }

  async function answer(url, opt) {
    const u = new URL(url, location.href), p = u.pathname.replace(/^.*?\/api\//, '/api/'), q = u.searchParams, method = (opt.method || 'GET').toUpperCase();
    // ★가 없으면 '어제 이후 바뀐 것'은 단지 자료 없이 바로 답한다(첫 화면이 기다리지 않게)
    if (p === '/api/changes' && !rawStars().length) return J({ ...S.changes, items: [] });
    if (PAIR_API.test(p)) await needPairs();
    if (p === '/api/compare') S.compare ||= await file(S.parts.compare);
    if (p === '/api/station-priority') { const b = JSON.parse(opt.body || '{}'), w = S.parts.wait ? await file(S.parts.wait) : [];
      return J({ waiting: w.filter(([a, c]) => ((a - b.lat) * 111) ** 2 + ((c - b.lng) * 88.8) ** 2 < 0.25).length, prio: false }); }
    if (p === '/api/signals') { if (q.get('regions')) { const rs = q.get('regions').split(','); return J(Object.fromEntries(await Promise.all(rs.map(async (r) => [r, await file(S.sigFiles[r] || S.sigFiles['서울'])])))); }
      const r = q.get('region') || '서울'; return J(await file(S.sigFiles[r] || S.sigFiles['서울'])); }
    if (p === '/api/watch' && method === 'POST') {
      let b = {}; try { b = JSON.parse(opt.body || '{}'); } catch {}
      const zid = Number(b.zigbang_id); if (!cBy[zid]) return J({ error: '수집 대상 단지가 아니에요' }, 400);
      const area = viewArea(zid, Math.round(Number(b.area)) || pick84(zid));
      if (!stars().some((s) => s.zid === zid && s.area === area)) { saveStars([...rawStars(), { zid, area, x: 1 }]); queue({ zid, area, on: true }); press(); }
      return J({ ok: true, id: sid(zid, area) });
    }
    let m = p.match(/^\/api\/watch\/(\d+)$/);
    if (m && method === 'DELETE') { const k = keyOf(m[1]); saveStars(rawStars().filter((s) => !(k && s.zid === k.zid && eff(s) === k.area))); if (k) { queue({ ...k, on: false }); press(); } return J({ ok: true }); }
    if (method !== 'GET') return J({ error: '이 주소에서는 할 수 없는 일이에요' }, 400);
    if (p === '/api/watch/list') return J(stars().map((s) => ({ id: sid(s.zid, s.area), name: cBy[s.zid].name, zids: [s.zid], area: s.area })));
    if (p === '/api/weekly-summary') return J({ generatedAt: S.generatedAt, budget: null, askingRun: S.askingRun, tradeWindow: S.tradeWindow,
      cards: [{}, {}, {}, {}, { total: 0 }], watch: stars().map(row), disclaimer: S.disclaimer });
    if (p === '/api/changes') return J({ ...S.changes, items: stars().map((s) => { const c = cBy[s.zid]; return { id: sid(s.zid, s.area), name: c.name, area: s.area, region: c.region, zid: s.zid, ...(pair(s.zid, s.area)?.chg || {}) }; }) });
    if (p === '/api/gap') {
      gapRows ||= Object.values(S.pairs).filter((x) => x.askCount).map((x) => { const c = cBy[x.zid];
        return { zid: x.zid, pos: c.lat ? [c.lat, c.lng] : null, complex: c.name, region: c.region, dong: c.dong, area: x.area, autoCount: x.askCount, autoMedian: x.askMedian,
          naverCount: 0, naverMedian: null, askCount: x.askCount, askMedian: x.askMedian, askMin: x.askMin, askBins: x.askBins, sourceSpread: null, reliable: null,
          tradeCount: x.tradeCount, tradeMedian: x.tradeMedian, gap: x.gap }; }).sort((a, b) => (b.gap ?? -9) - (a.gap ?? -9));
      return J({ run: S.askingRun, tradeLatest: S.tradeWindow?.to || null, rows: gapRows });
    }
    if (p === '/api/lows') return J(S.parts.lows ? await file(S.parts.lows) : {});   // 다른 출처(네이버 등) 최저가
    if (p === '/api/manual-unmatched') return J([]);
    // 관심 탭 지도: 수집 중인 단지의 평형별 가장 싼 호가·실거래·★(이 기기). 공개판은 자료 없는 아파트 ★(회색 핀)은 없음
    if (p === '/api/map-complexes') return J({ canRequest: false, requests: [], complexes: S.complexes.filter((c) => c.lat).map((c) => { const zid = Number(c.zigbang_id);
      return { zid, name: c.name, region: c.region, dong: c.dong, lat: c.lat, lng: c.lng, households: c.households, built: c.built, opens: c.opens || null, askTotal: c.askTotal, run: c.run || null, areas: c.areas.map((a) => { const x = pair(zid, a.area) || {};
        return { area: a.area, py: a.py ?? null, askCount: x.askCount || 0, askMin: x.askMin ?? null, tradeMedian: x.tradeMedian ?? null, lastTrade: x.lastTrade || null, oldTrade: x.oldTrade || null, watchId: starOf(zid, a.area) }; }) }; }) });
    if (p === '/api/watch-requests') return J([]);
    if (p === '/api/compare') return J((q.get('r') || '').split(',').filter(Boolean).slice(0, 4).map((l) => S.compare[l]).filter(Boolean));
    if (p === '/api/complex-search') {
      const ws = String(q.get('q') || '').split(/\s+/).filter(Boolean), from = Math.max(0, Math.floor(Number(q.get('from'))) || 0), all = (s) => ws.every((w) => s.includes(w));   // 띄어 쓴 말은 말마다 모두
      const hit = q.get('zids') ? q.get('zids').split(',').slice(0, 20).map((z) => cBy[z]).filter(Boolean) : !ws.length ? [] : S.complexes.filter((c) => all(nospace(c.name + c.molit_name + c.dong + c.region)));
      const found = hit.slice(from, from + 20).map((c) => ({ ...c, areas: c.areas.map((a) => { const z = Number(c.zigbang_id), x = pair(z, a.area) || {}; return { ...a, askMin: x.askMin ?? null, askBins: x.askBins || null, watchId: starOf(z, a.area) }; }) }));
      const pending = ws.length && !from ? S.pending.filter((x) => all(nospace((x.molit_name || '') + (x.dong || '')))).slice(0, 5) : [];
      return J(q.get('v') === '2' ? { found, pending, total: hit.length } : found);
    }
    m = p.match(/^\/api\/watch\/([^/]+)\/detail$/);
    if (m) return detail(decodeURIComponent(m[1]), q.get('area'));
    if (p === '/api/similar') { const k = keyOf(q.get('complex')); if (!k) return J({ error: '기준 단지를 찾지 못했습니다' }, 404); return similar(k.zid, viewArea(k.zid, Number(q.get('area')) || k.area || pick84(k.zid))); }
    if (p === '/api/home') return J(S.api['/api/home']);
    const key = p + (u.search || '');
    if (key in S.api) return J(S.api[key]);
    if (key in S.apiFiles) return J(await file(S.apiFiles[key]));
    if (p in S.api && !u.search) return J(S.api[p]);
    return J({ error: '이 조건은 미리 만들어 두지 않았어요' }, 404);
  }

  window.fetch = (input, opt = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!new URL(url, location.href).pathname.includes('/api/')) return realFetch(input, opt);
    return S ? answer(url, opt) : ready.then(() => answer(url, opt));
  };
  const ready = realFetch('data.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('자료 파일 없음'); return r.json(); }).then((d) => {
    S = d;
    setTimeout(() => needPairs().catch(() => {}).then(sendStars), 1200);   // 첫 화면이 뜬 뒤 단지 자료를 미리 받아 둔다
    const when = new Date(S.generatedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    document.querySelectorAll('.gsub').forEach((el) => { if (/비밀번호/.test(el.textContent)) el.textContent = '★·내 돈은 이 폰에만 저장돼요'; });
    const foot = document.getElementById('moreFoot'); if (foot) foot.textContent = `${when} 자료 · 매일 아침 바뀌어요`;
    const s = document.createElement('script'); s.type = 'module'; s.src = 'app.js?v=' + encodeURIComponent(S.generatedAt); document.body.appendChild(s);
  }).catch((e) => { document.body.insertAdjacentHTML('afterbegin', `<p style="padding:24px;font:16px system-ui">자료를 받지 못했어요: ${String(e.message || e)}. 잠시 뒤 새로고침해 주세요.</p>`); });
})();
