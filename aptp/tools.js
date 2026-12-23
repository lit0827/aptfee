// 받은 엑셀(전기요금 계산, CT비 계산)의 식을 옮긴 계산기입니다. 요금은 요즘 단가를 씁니다.
const T = {
  // 메인 검침에서 공용 사용량까지
  main(o) {
    const all = (o.cur - o.prev) * o.mult, sub = o.ind + o.lamp + o.out, home = all - sub, common = home - o.use, avg = home / o.n;
    const lim = o.month === 7 || o.month === 8 ? [300, 450] : [200, 400], t = avg <= lim[0] ? 0 : avg <= lim[1] ? 1 : 2, b = Calc.DEFAULT_RATES.elec.high.base;
    return { all, sub, home, common, avg, t: t + 1, lim, left: t < 2 ? (lim[t] - avg) * o.n : null, jump: t < 2 ? (b[t + 1] - b[t]) * o.n * 1.127 : 0 };
  },
  season: m => m >= 6 && m <= 8 ? 0 : [3, 4, 5, 9, 10].includes(m) ? 1 : 2,
  // 종합계약과 단일계약 비교. low, high = 세대 요금 합계
  contract(o, E = Calc.DEFAULT_RATES.elec) {
    const tot = o.use + o.common, kw = Math.max(o.peak, o.cap * .3), my = Math.round(kw * o.common / tot);
    const base = my * o.base, energy = Math.round(o.common * o.rate[T.season(o.month)]), cf = Math.trunc(o.common * E.climate) + Math.trunc(o.common * E.fuel), s = base + energy + cf;
    const gen = Math.floor((s + Math.round(s * E.vat / 100) + Math.floor(s * E.fund / 1000) * 10) / 10) * 10;
    const one = Calc.singleContractTotal(tot, o.n, o.month, E);
    return { kw, my, base, energy, cf, gen, multi: o.low + gen, one: one.total, avg: one.avg, step: one.step, diff: o.low + gen - one.total, cMulti: gen, cLow: one.total - o.low, cHigh: o.high ? one.total - o.high : null };
  },
  lines(text, min) {
    const rows = [], bad = [];
    text.split('\n').forEach((l, i) => { if (!l.trim()) return; const p = l.trim().split(/\s+/), v = p.slice(1).map(x => Number(x.replace(/,/g, ''))); v.length < min || v.some(x => !isFinite(x)) ? bad.push(i + 1) : rows.push([p[0], ...v]); });
    return { rows, bad };
  },
  lift(text, price) {
    const { rows, bad } = T.lines(text, 3), out = [];
    rows.forEach(([id, a, b, n], i) => { const kwh = b - a; if (kwh < 0 || !(n > 0)) { bad.push(id); return; } const won = kwh * price, per = Math.round(won / n / 10) * 10; out.push({ id, kwh, won, n, per, sum: per * n }); });
    const s = k => out.reduce((a, r) => a + r[k], 0); return { out, bad, kwh: s('kwh'), won: s('won'), sum: s('sum') };
  },
  firms(text, how, price, month) {
    const { rows, bad } = T.lines(text, 1), out = [];
    rows.forEach(([id, a, b, fix = 0]) => { const kwh = b === undefined ? a : b - a + fix; if (kwh < 0) { bad.push(id); return; } out.push({ id, kwh, won: how === 'low' ? Calc.elecBill(kwh, 'low', month, Calc.DEFAULT_RATES.elec).total : Math.floor(kwh * price / 10) * 10 }); });
    return { out, bad, kwh: out.reduce((a, r) => a + r.kwh, 0), sum: out.reduce((a, r) => a + r.won, 0) };
  },
  // 이사 정산: 날짜로 나누는 관리비 + 쓴 만큼 내는 사용료
  move(o) { const [y, m, d] = o.date.split('-').map(Number), len = new Date(y, m, 0).getDate(), part = Math.round(o.fee * d / len / 10) * 10, pay = part + o.use + o.owe; return { d, len, part, pay, back: o.keep, rest: pay - o.keep, fund: o.fund * o.months }; },
  // 과세와 비과세를 나눈 청구: 부가세는 세대마다 10원 단위로 반올림
  tax(text) {
    const { rows, bad } = T.lines(text, 1), out = rows.map(([id, a, b = 0]) => { const vat = Math.sign(a) * Math.round(Math.abs(a) * .1 / 10) * 10; return { id, a, vat, b, sum: a + vat + b }; }), s = k => out.reduce((x, r) => x + r[k], 0);
    return { out, bad, a: s('a'), vat: s('vat'), b: s('b'), sum: s('sum') };
  },
  // 용역비 청구서: 계약 단가 × 실제 인원보다 많이 청구했는지
  svc(o) {
    const { rows, bad } = T.lines(o.text, 4), out = rows.map(([id, n, amt, m, ask]) => { const fit = n > 0 ? Math.round(amt / n * m) : 0; return { id, n, amt, m, ask, fit, over: ask - fit }; }), sum = out.reduce((a, r) => a + r.ask, 0), cut = o.cut > 1 ? Math.floor(sum / o.cut) * o.cut : sum, vat = Math.round(cut * .1);
    return { out, bad, sum, cut, vat, total: cut + vat, fit: out.reduce((a, r) => a + r.fit, 0) };
  },
  amp: (kva, v) => kva * 1000 / (Math.sqrt(3) * v),
  ct(o) { const ratio = o.ct / 5, a = o.tap * ratio, full = T.amp(o.kva, o.kv * 1000); return { ratio, a, kva: Math.sqrt(3) * o.kv * a, full, sec: full / ratio, pct: a / full * 100, max: Math.sqrt(3) * o.kv * o.ct }; },
  power(o) { const kw = o.kw * ({ kw: 1, hp: .746, ps: .7355 })[o.unit], k = (o.ph === '3' ? Math.sqrt(3) : 1) * o.v * o.pf / 1000; return { kw, a: kw / k, rev: o.a * k }; },
  unbal(x) { const max = Math.max(...x), min = Math.min(...x), avg = x.reduce((a, b) => a + b, 0) / x.length; return { max, min, avg, pct: avg ? (max - min) / avg * 100 : 0 }; }
};
// 화면. app.js의 계산기 목록에 더해집니다.
const Tools = ({ inp, sel, F, N, num, won, esc, rowsT, need, EX }) => {
  const n0 = new Date(), iso0 = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, '0')}-${String(n0.getDate()).padStart(2, '0')}`;
  const nowM = new Date().getMonth() || 12, months = [...Array(12)].map((_, i) => [i + 1, i + 1 + '월']);
  Object.assign(EX, {
    main: { prev: 4210.5, cur: 4298.1, mult: 1800, ind: 5600, lamp: 850, out: 0, use: 118000, n: 660, month: nowM },
    contract: { use: 118000, common: 33230, n: 660, month: nowM, peak: 420, cap: 1500, low: 16560000, high: 14300000, base: 8230, r0: 138.6, r1: 94.3, r2: 125 },
    lift: { text: '101-1 51200 51530 20\n101-2 48310 48525 20\n102-1 60040 60395 22\n102-2 59870 60210 22', price: 130 },
    firms: { text: 'A통신 3200 3480 500\nB통신 12050 12290 150\nC통신 600', how: 'low', price: 130, month: nowM },
    svc: { text: '관리 2 8000000 2 8000000\n시설 3 10500000 2.5 10500000\n미화 2 5000000 2 5000000', cut: 1000, bill: 25850000 },
    open: { all: 500, live: 320, today: 4, dep: 60000000, got: 41000000, gotn: 340, agree: 260 },
    move: { date: iso0, fee: 185000, use: 42000, owe: 0, keep: 0, fund: 15000, months: 24 },
    tax: { text: '201 200000 8000\n202 150000 6000\n301 62450 3000' },
    ct: { ct: 100, tap: 4, kv: 22.9, kva: 2000 },
    ins: { v: 220, m: 1.0, i: 0.05 },
    unbal: { a: 120, b: 95, c: 110, n: 28 },
    power: { ph: '3', v: 380, unit: 'kw', kw: 15, pf: 0.85, a: 30 }
  });
  const area = (k, l, rows = 6) => `<label class="f">${l}<textarea id="c-${k}-text" data-c="${k}.text" rows="${rows}">${esc(F(k).text)}</textarea></label>`;
  const badT = b => b.length ? `<p class="fix">읽지 못해 뺀 줄: ${esc(b.join(', '))}. 지침이 거꾸로이거나 숫자가 모자랍니다.</p>` : '';
  const g2 = (k, a) => `<div class="g2">${a.map(([n, l]) => inp(k, n, l)).join('')}</div>`;
  return {
    main: { g: 1, n: '메인 검침', d: '전기실 한전 계량기(메인) 지침에서 단지 사용량과 공용 사용량을 구합니다.',
      f: () => g2('main', [['prev', '메인 전월 지침'], ['cur', '메인 당월 지침'], ['mult', '계기배수(배율)'], ['n', '세대수'], ['use', '세대 사용량 합계(kWh)'], ['ind', '산업용(급수 등) kWh'], ['lamp', '가로등 kWh'], ['out', '외부 자수용 kWh']]) + sel('main', 'month', '사용한 달', months),
      o() { const f = F('main'), v = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, N(x)])); if (!(v.n > 0 && v.mult > 0)) return need('세대수와 배율을 넣어 주세요.'); if (v.cur < v.prev) return need('당월 지침이 전월보다 작습니다. 지침이나 계량기 교체 기록을 확인하세요.'); const r = T.main(v);
        return `<div class="out"><span>주택용 고압에 든 공용 사용량</span><span class="big">${num(r.common)}kWh</span><span>세대당 ${num(r.common / v.n, 1)}kWh</span></div>${r.common < 0 ? '<p class="fix">공용이 마이너스입니다. 배율, 세대 합계, 검침 날짜를 확인하세요.</p>' : ''}${rowsT([['메인 전체 사용량', num(r.all) + 'kWh'], ['따로 계약한 자수용', num(r.sub) + 'kWh'], ['주택용 사용량 (부과 메뉴의 단지 총 사용량)', num(r.home) + 'kWh'], ['세대당 평균 사용량', `${num(r.avg, 1)}kWh, ${r.t}단계`], r.left !== null ? [`${r.t + 1}단계까지 남은 양`, num(r.left) + 'kWh'] : null, r.left !== null ? [`${r.t + 1}단계가 되면 늘어나는 기본요금`, `약 ${won(Math.round(r.jump / 10) * 10)}`] : null].filter(Boolean))}`; },
      t: '배율은 계기용 변성기함(MOF) 명판이나 한전 고지서에 있습니다. 단일계약은 평균 사용량으로 누진 단계가 정해지므로, 경계 가까이면 검침일 전에 공용 전기를 줄이는 것이 효과가 큽니다. 외부 자수용은 어린이집, 전기차 충전기처럼 따로 요금을 내는 곳입니다.' },
    contract: { g: 1, n: '계약방식 비교', d: '종합계약과 단일계약 가운데 어느 쪽이 싼지 비교합니다. TV 수신료, 복지할인, 산업용과 가로등 요금은 양쪽이 같아 뺐습니다.',
      f: () => `<div class="row" style="margin-bottom:12px"><button data-load>부과 메뉴의 자료 넣기</button></div>` + g2('contract', [['use', '세대 사용량 합계(kWh)'], ['common', '공용 사용량(kWh)'], ['n', '세대수'], ['peak', '최대수요전력(kW)'], ['cap', '계약전력(kW)'], ['low', '세대 저압 요금 합계(원)'], ['high', '세대 고압 요금 합계(원)']]) + sel('contract', 'month', '사용한 달', months) + `<details><summary>공용에 쓰는 일반용(갑) 단가</summary><div>${g2('contract', [['base', '기본요금(원/kW)'], ['r0', '6~8월(원/kWh)'], ['r1', '3~5월, 9~10월'], ['r2', '11~2월']])}<p class="mut sm">일반용(갑)Ⅰ 고압A 선택Ⅱ의 2024년 4월 단가입니다. 그 뒤 바뀌었는지 한전 요금표를 직접 확인하지 못했으니, 결정하기 전에 꼭 대조하세요.</p></div></details>`,
      o() { const f = F('contract'), v = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, N(x)])); if (!(v.n > 0 && v.use > 0 && v.low > 0 && v.peak > 0)) return need('세대 사용량, 세대수, 최대수요전력, 세대 저압 요금 합계를 넣어 주세요.'); const r = T.contract({ ...v, rate: [v.r0, v.r1, v.r2] });
        return `<div class="out"><span>이 달은 ${r.diff >= 0 ? '단일계약' : '종합계약'}이 유리</span><span class="big">${won(Math.abs(r.diff))}</span><span>세대당 ${won(Math.round(Math.abs(r.diff) / v.n))} 차이</span></div>${rowsT([['종합계약 합계', won(r.multi)], ['단일계약 합계', won(r.one)], ['단일계약 평균 사용량', `${num(r.avg, 1)}kWh, ${r.step}단계`], ['공용에 걸린 요금적용전력', num(r.my) + 'kW']])}<h3 style="margin-top:20px">세대가 나눠 낼 공용 전기료</h3>${rowsT([['종합계약', won(r.cMulti)], ['단일계약, 세대에 저압 단가', won(r.cLow)], r.cHigh !== null ? ['단일계약, 세대에 고압 단가', won(r.cHigh)] : null].filter(Boolean))}`; },
      t: '한 달만 보고 바꾸지 마세요. 1년치를 달마다 비교한 표를 만들어 입주자대표회의에 올립니다. 한 번 바꾸면 보통 1년은 유지해야 하니 한전에 조건을 먼저 물어보세요. 최대수요전력은 한전 고지서의 요금적용전력을 쓰면 되고, 계약전력의 30%보다 작으면 30%로 계산합니다. 검침 기간이 두 계절에 걸치면 실제와 조금 다릅니다.' },
    lift: { g: 1, n: '승강기 라인별', d: '승강기 계량기가 라인마다 있을 때 씁니다. 한 줄에 라인, 전월 지침, 당월 지침, 부과 세대수를 적습니다.',
      f: () => area('lift', '라인별 지침') + inp('lift', 'price', '적용 단가(원/kWh)'),
      o() { const f = F('lift'), r = T.lift(f.text, N(f.price)); return `<div class="out"><span>${num(r.out.length)}개 라인, ${num(r.kwh)}kWh</span><span class="big">${won(r.sum)}</span><span>끝전 차액 ${won(r.sum - r.won)}</span></div><table><thead><tr><th scope="col">라인</th><th scope="col">사용량</th><th scope="col">세대당</th></tr></thead>${r.out.map(x => `<tr><td>${esc(x.id)}</td><td>${num(x.kwh)}kWh</td><td>${won(x.per)}</td></tr>`).join('')}</table>${badT(r.bad)}`; },
      t: '1층처럼 승강기를 쓰지 않아 빼는 세대는 세대수에서 미리 뺍니다. 적용 단가와 빼는 기준은 관리규약과 대표회의 의결을 따릅니다. 나온 합계를 부과 메뉴의 승강기전기료와 맞춥니다.' },
    firms: { g: 1, n: '통신업체 전기료', d: '단지 전기를 쓰는 통신 장비의 요금을 계산합니다. 한 줄에 업체, 전월 지침, 당월 지침, 고정 사용량을 적습니다. 고정 사용량이 없으면 비우고, 사용량만 알면 숫자 하나만 적습니다.',
      f: () => area('firms', '업체별 지침', 5) + sel('firms', 'how', '계산 방법', [['low', '주택용 저압 요금표'], ['unit', '정해진 단가']]) + `<div class="g2">${inp('firms', 'price', '정해진 단가(원/kWh)')}${sel('firms', 'month', '사용한 달', months)}</div>`,
      o() { const f = F('firms'), r = T.firms(f.text, f.how, N(f.price), +f.month); return `<div class="out"><span>${num(r.out.length)}개 업체, ${num(r.kwh)}kWh</span><span class="big">${won(r.sum)}</span><span>부과 메뉴의 업체 부담에 넣습니다</span></div><table><thead><tr><th scope="col">업체</th><th scope="col">사용량</th><th scope="col">청구액</th></tr></thead>${r.out.map(x => `<tr><td>${esc(x.id)}</td><td>${num(x.kwh)}kWh</td><td>${won(x.won)}</td></tr>`).join('')}</table>${badT(r.bad)}<button data-letter style="margin-top:12px">청구 공문 복사</button>`; },
      t: '계산 방법은 업체와 맺은 협약서가 기준입니다. 고정 사용량은 계량기 없이 쓰는 장비의 약속한 양입니다. 공문의 밑줄 친 곳은 직접 채우세요.' },
    svc: { g: 1, n: '용역비 청구서 검산', d: '경비, 미화, 시설 용역비 청구서가 계약과 실제 인원대로 왔는지 봅니다. 한 줄에 구분, 계약 인원, 계약 금액, 실제 인원, 청구 금액을 적습니다. 반달만 근무했으면 0.5명으로 적습니다.',
      f: () => area('svc', '용역비 내역', 6) + sel('svc', 'cut', '끝전 처리', [[1, '그대로'], [100, '100원 미만 버림'], [1000, '1,000원 미만 버림']]) + inp('svc', 'bill', '청구서 총액, 부가세 포함(원)'),
      o() { const f = F('svc'), r = T.svc({ text: f.text, cut: N(f.cut) }), d = N(f.bill) - r.total, O = r.out.filter(x => x.over > 10);
        return `<div class="out"><span>${O.length ? '인원보다 많이 청구한 금액' : '계산한 청구액(부가세 포함)'}</span><span class="big">${won(O.length ? O.reduce((a, x) => a + x.over, 0) : r.total)}</span><span>${O.length ? O.map(x => esc(x.id)).join(', ') + ' 항목을 업체에 물어보세요.' : Math.abs(d) < 1 ? '청구서 총액과 맞습니다.' : `청구서 총액과 ${won(Math.abs(d))} 다릅니다.`}</span></div><table><thead><tr><th scope="col">구분</th><th scope="col">실제/계약</th><th scope="col">맞는 금액</th><th scope="col">차이</th></tr></thead>${r.out.map(x => `<tr><td>${esc(x.id)}</td><td>${num(x.m, x.m % 1 ? 1 : 0)}/${num(x.n)}명</td><td>${won(x.fit)}</td><td>${won(x.over)}</td></tr>`).join('')}</table>${rowsT([['청구 소계', won(r.sum)], ['끝전 정리한 금액', won(r.cut)], ['부가세 10%', won(r.vat)], ['합계', won(r.total)], ['청구서 총액과 차이', won(d)]])}${badT(r.bad)}`; },
      t: '빈자리가 있던 기간은 빼고 청구해야 합니다. 청구서에 퇴직금과 연차수당 적립분이 들어 있으면 실제로 지급했는지 해마다 확인하세요. 지급하지 않고 남은 돈을 돌려주라고 한 판결이 있지만 계약 내용에 따라 달라집니다. 지난달 못 낸 금액이 청구서와 우리 장부에서 같은 달로 적혔는지도 맞춰 봅니다.' },
    open: { g: 1, n: '입주와 예치금 현황', d: '새 단지에서 매주 보고하는 입주율, 관리비예치금 수납률, 관리규약 동의율을 계산합니다.',
      f: () => g2('open', [['all', '전체 세대'], ['live', '지난주까지 입주'], ['today', '이번 주 입주'], ['dep', '예치금 총액(원)'], ['got', '받은 예치금(원)'], ['gotn', '예치금 낸 세대'], ['agree', '관리규약 동의 세대']]),
      o() { const f = F('open'), a = N(f.all); if (!(a > 0)) return need('전체 세대를 넣어 주세요.'); const l = N(f.live) + N(f.today), p = x => num(x / a * 100, 1) + '%'; return `<div class="out"><span>입주율</span><span class="big">${p(l)}</span><span>${num(l)}세대 입주, ${num(a - l)}세대 남음</span></div>${rowsT([['예치금 받은 금액', won(N(f.got))], ['예치금 못 받은 금액', won(N(f.dep) - N(f.got))], ['예치금 낸 세대', `${num(N(f.gotn))}세대 (${p(N(f.gotn))})`], ['예치금 안 낸 세대', `${num(a - N(f.gotn))}세대`], ['관리규약 동의', `${num(N(f.agree))}세대 (${p(N(f.agree))})`]])}`; },
      t: '새 관리규약은 입주예정자 동의가 모여야 효력이 생깁니다. 그래서 입주할 때 동의서를 함께 받습니다.' },
    move: { g: 1, n: '이사 정산', d: '이사 나가는 날까지의 관리비를 계산합니다. 입주할 때도 같은 방법으로 남은 날을 뺍니다.',
      f: () => `<label class="f">이사 나가는 날<input id="c-move-date" type="date" data-c="move.date" value="${esc(F('move').date)}"></label>` + g2('move', [['fee', '한 달 관리비, 사용료 빼고(원)'], ['use', '이달 세대 사용료(원)'], ['owe', '밀린 관리비와 연체료(원)'], ['keep', '돌려줄 관리비예치금(원)'], ['fund', '한 달 장기수선충당금(원)'], ['months', '세입자가 산 달수']]),
      o() { const f = F('move'); if (!/^\d{4}-\d\d-\d\d$/.test(f.date)) return need('이사 나가는 날을 골라 주세요.'); const r = T.move({ date: f.date, ...Object.fromEntries(['fee', 'use', 'owe', 'keep', 'fund', 'months'].map(k => [k, N(f[k])])) });
        return `<div class="out"><span>관리사무소에 ${r.rest < 0 ? '돌려받을' : '낼'} 돈</span><span class="big">${won(Math.abs(r.rest))}</span><span>${r.len}일 가운데 ${r.d}일치</span></div>${rowsT([['날짜로 나눈 관리비', won(r.part)], ['세대 사용료', won(N(f.use))], ['밀린 금액', won(N(f.owe))], ['관리비예치금', (r.back ? '-' : '') + won(r.back)], ['집주인에게 따로 받을 장기수선충당금', won(r.fund)]])}<button data-movecopy style="margin-top:12px">정산서 복사</button>`; },
      t: '세대 사용료는 이사하는 날 전기, 수도, 난방 지침을 읽어 계산합니다. 관리비예치금(선수관리비)은 소유자가 바뀔 때만 정산하고, 밀린 돈이 있으면 빼고 줍니다. 장기수선충당금은 소유자 부담이라 세입자가 낸 만큼 집주인에게 받습니다. 관리사무소는 납부확인서를 떼어 줍니다. 이사한 날을 하루로 칠지는 관리규약을 따릅니다.' },
    tax: { g: 1, n: '세금계산서 정리', d: '오피스텔이나 상가처럼 부가세가 붙는 관리비를 한 업체에 모아 청구할 때 씁니다. 한 줄에 호실, 공급가액, 비과세 금액을 적습니다.',
      f: () => area('tax', '호실별 금액', 7),
      o() { const r = T.tax(F('tax').text); return `<div class="out"><span>${num(r.out.length)}개 호실 청구액</span><span class="big">${won(r.sum)}</span></div>${rowsT([['세금계산서 공급가액', won(r.a)], ['세금계산서 세액', won(r.vat)], ['세금계산서 합계', won(r.a + r.vat)], ['계산서(비과세)', won(r.b)]])}<h3 style="margin-top:20px">호실별</h3><table><thead><tr><th scope="col">호실</th><th scope="col">부가세</th><th scope="col">청구액</th></tr></thead>${r.out.map(x => `<tr><td>${esc(x.id)}</td><td>${won(x.vat)}</td><td>${won(x.sum)}</td></tr>`).join('')}</table>${badT(r.bad)}`; },
      t: '부가세는 호실마다 10원 단위로 반올림해 더합니다. 그래서 공급가액 합계의 10%와 몇십 원 다를 수 있습니다. 어떤 항목이 과세인지는 관리 방식과 건물 종류에 따라 다르니 세무사가 정해 준 구분을 따릅니다.' },
    ct: { g: 2, n: 'CT비와 OCR', d: '과전류계전기(OCR) 탭이 실제로 몇 A에서 움직이는지 봅니다. 2차 5A짜리 CT 기준입니다.',
      f: () => g2('ct', [['ct', 'CT 1차 전류(A)'], ['tap', 'OCR 탭(A)'], ['kv', '선간전압(kV)'], ['kva', '변압기 합계(kVA)']]),
      o() { const f = F('ct'), v = { ct: N(f.ct), tap: N(f.tap), kv: N(f.kv), kva: N(f.kva) }; if (Object.values(v).some(x => !(x > 0))) return need('모든 칸에 0보다 큰 숫자를 넣어 주세요.'); const r = T.ct(v);
        return `<div class="out"><span>이 전류부터 계전기가 움직임</span><span class="big">1차 ${num(r.a, 1)}A</span><span>약 ${num(r.kva)}kVA에 해당</span></div>${rowsT([['CT비', `${num(v.ct)}/5 = ${num(r.ratio, 1)}배`], ['변압기 정격전류(1차)', num(r.full, 1) + 'A'], ['정격일 때 CT 2차 전류', num(r.sec, 2) + 'A'], ['설정값 ÷ 정격전류', num(r.pct) + '%'], ['CT가 잴 수 있는 정격 용량', num(r.max) + 'kVA']])}${r.pct < 100 ? '<p class="fix">설정값이 변압기 정격보다 작습니다. 부하가 늘면 정상인데도 떨어질 수 있으니 전기안전관리자에게 확인을 부탁하세요.</p>' : ''}`; },
      t: '1차 전류 = 탭 × CT비입니다. 보내 주신 자료에는 한시 탭을 정격의 130~150%로 두는 예가 나오지만, 실제 값은 한전 변전소와의 보호협조 계산으로 정합니다. 숫자를 읽고 이해하는 데 쓰고, 계전기 설정은 임의로 바꾸지 마세요. 전기가 흐르는 CT의 2차 쪽은 절대 열지 않습니다.' },
    ins: { g: 2, n: '절연저항과 누설전류', d: '절연저항값과 새는 전류를 서로 바꿔 봅니다.',
      f: () => g2('ins', [['v', '전압(V)'], ['m', '절연저항(MΩ)'], ['i', '저항성 누설전류(mA)']]),
      o() { const f = F('ins'), v = N(f.v), m = N(f.m), i = N(f.i); if (!(v > 0)) return need('전압을 넣어 주세요.'); return `<div class="out"><span>${num(m, 2)}MΩ이면 새는 전류</span><span class="big">${m > 0 ? num(v / m / 1000, 3) + 'mA' : '-'}</span><span>${m > 0 ? m >= 1 ? '500V 이하 전로 기준 1.0MΩ 이상을 채웁니다.' : '기준 1.0MΩ보다 작습니다. 회로를 나눠 원인을 찾으세요.' : ''}</span></div>${rowsT([[`${num(i, 3)}mA가 새면 절연저항`, i > 0 ? num(v / i / 1000, 2) + 'MΩ' : '-'], ['누설전류 판정', i <= 1 ? '1mA 이하' : '1mA 초과, 점검 필요']])}`; },
      t: '500V 이하 저압 전로는 직류 500V로 재서 1.0MΩ 이상이어야 합니다. 정전이 어려워 절연저항을 못 재면 저항성 누설전류가 1mA 이하인지 봅니다. 후크미터에 보이는 전체 누설전류에는 정전용량 성분이 섞여 있어, 저항성분을 따로 재는 계측기가 필요합니다. 절연저항은 전원을 끊고 검전한 뒤 잽니다.' },
    unbal: { g: 2, n: '상별 불평형', d: '저압반 세 상의 전류가 고른지 봅니다.',
      f: () => g2('unbal', [['a', 'R상(A)'], ['b', 'S상(A)'], ['c', 'T상(A)'], ['n', '중성선 N(A)']]),
      o() { const f = F('unbal'), x = [N(f.a), N(f.b), N(f.c)], r = T.unbal(x); if (!(r.avg > 0)) return need('세 상의 전류를 넣어 주세요.'); return `<div class="out"><span>전류 불평형률</span><span class="big">${num(r.pct, 1)}%</span><span>${r.pct > 30 ? '30%를 넘었습니다. 부하를 옮길 방법을 찾으세요.' : r.pct > 20 ? '30%에 가까워지고 있습니다. 시간대별로 기록하세요.' : '고른 편입니다.'}</span></div>${rowsT([['평균 전류', num(r.avg, 1) + 'A'], ['가장 큰 상', ['R상', 'S상', 'T상'][x.indexOf(r.max)] + ' ' + num(r.max, 1) + 'A'], ['가장 작은 상', ['R상', 'S상', 'T상'][x.indexOf(r.min)] + ' ' + num(r.min, 1) + 'A'], ['중성선 ÷ 평균', num(N(f.n) / r.avg * 100, 1) + '%']])}`; },
      t: '(가장 큰 상 - 가장 작은 상) ÷ 평균입니다. 3상 4선식은 30% 이하로 맞추는 것이 일반적인 기준입니다. 상이 고른데 중성선 전류만 크면 LED나 인버터에서 나온 고조파를 의심합니다.' },
    power: { g: 2, n: '전력과 전류', d: '설비 명판의 kW나 마력으로 전류를 어림합니다.',
      f: () => sel('power', 'ph', '전기 방식', [['3', '3상'], ['1', '단상']]) + sel('power', 'unit', '용량 단위', [['kw', 'kW'], ['hp', '영국마력(HP)'], ['ps', '미터마력(PS)']]) + g2('power', [['kw', '용량'], ['v', '전압(V)'], ['pf', '역률 (0~1)'], ['a', '잰 전류(A)']]),
      o() { const f = F('power'), v = { ...f, kw: N(f.kw), v: N(f.v), pf: N(f.pf), a: N(f.a) }; if (!(v.v > 0 && v.pf > 0 && v.pf <= 1)) return need('전압과 0~1 사이 역률을 넣어 주세요.'); const r = T.power(v); return `<div class="out"><span>${num(r.kw, 2)}kW가 쓰는 전류</span><span class="big">${num(r.a, 1)}A</span></div>${rowsT([[`${num(v.a, 1)}A가 흐를 때 전력`, num(r.rev, 2) + 'kW']])}`; },
      t: '전동기는 효율 때문에 실제 전류가 이보다 10~20%쯤 큽니다. 명판에 정격전류가 있으면 그 값을 먼저 믿으세요. 이 값만으로 전선 굵기나 차단기를 고르지 말고 설계 기준을 확인합니다.' }
  };
};
const MOVE = (f, r, won) => `관리비 이사 정산서\n\n호실: ____\n이사 나가는 날: ${f.date}\n\n1. 날짜로 나눈 관리비 (${r.d}일/${r.len}일): ${won(r.part)}\n2. 세대 사용료: ${won(r.pay - r.part - (+String(f.owe).replace(/,/g, '') || 0))}\n3. 밀린 관리비와 연체료: ${won(+String(f.owe).replace(/,/g, '') || 0)}\n4. 관리비예치금 반환: ${won(r.back)}\n\n${r.rest < 0 ? '돌려드릴 금액' : '내실 금액'}: ${won(Math.abs(r.rest))}\n\n지침: 전기 ____ / 수도 ____ / 난방 ____\n확인: ____ (서명)\n\n____ 관리사무소`;
const LETTER = (r, month) => `문서번호: ____\n시행일자: ____년 __월 __일\n수신: ____\n제목: 통신장비 전기요금 청구\n\n1. 귀사의 발전을 기원합니다.\n2. 우리 단지에 설치된 통신장비의 ${month}월 사용 전기요금을 아래와 같이 청구하오니 __월 __일까지 납부하여 주시기 바랍니다.\n\n${r.out.map(x => `- ${x.id}: ${x.kwh.toLocaleString()}kWh, ${x.won.toLocaleString()}원`).join('\n')}\n\n입금 계좌: ____ (예금주: ____)\n사용 기간: __월 __일 ~ __월 __일\n\n3. 장비를 늘리거나 바꿀 때에는 설치 위치와 용량을 관리사무소에 미리 알려 주시기 바랍니다.\n\n____아파트 관리사무소장`;
if (typeof module !== 'undefined') module.exports = T;
