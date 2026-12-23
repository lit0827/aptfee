// aptfee(전기·난방 부과) 앱의 계산 엔진을 옮긴 것입니다.
/* 요금 계산 엔진 — 화면과 분리된 순수 계산 함수 */
(function (root) {
  const fl = x => Math.floor(x + 1e-9);
  const tr = x => (x < 0 ? -fl(-x) : fl(x));
  const r10 = x => fl(x / 10) * 10;

  const DEFAULT_RATES = {
    elec: {
      low:  { base: [910, 1600, 7300], rate: [120.0, 214.6, 307.3], sup: 736.2 },
      high: { base: [730, 1260, 6060], rate: [105.0, 174.0, 242.3], sup: 601.3 },
      normal: [200, 400], summer: [300, 450], supKwh: 1000,
      climate: 9.0, fuel: 5.0, vat: 10, fund: 2.7,
      note: '한전 주택용 요금표(2023.5.16 시행, 2026년 4분기까지 동결), 연료비조정 +5원, 기금 2.7%'
    },
    heat: {
      base: 52.40, single: 112.32, winter: 115.59, mid: 110.04, summer: 99.02, vat: 10,
      note: '한국지역난방공사 주택용 2024.7.1 적용 단가 — 고지서와 꼭 대조'
    }
  };

  function isFirstFloor(ho) { const h = String(ho).replace(/\D/g, ''); return h.length >= 3 && +h.slice(0, -2) === 1; }
  function isSummer(m) { return m === 7 || m === 8; }
  function superMonth(m) { return m === 7 || m === 8 || m === 12 || m === 1 || m === 2; }

  // 한 세대(또는 평균 세대)의 요금 구성 — 소수 그대로 반환
  function elecParts(kwh, type, month, E) {
    const t = isSummer(month) ? E.summer : E.normal;
    const b = E[type];
    const k = Math.max(0, +kwh || 0);
    let energy = Math.min(k, t[0]) * b.rate[0]
      + Math.max(0, Math.min(k, t[1]) - t[0]) * b.rate[1];
    if (superMonth(month) && k > E.supKwh) {
      energy += (E.supKwh - t[1]) * b.rate[2] + (k - E.supKwh) * b.sup;
    } else {
      energy += Math.max(0, k - t[1]) * b.rate[2];
    }
    const base = k <= t[0] ? b.base[0] : k <= t[1] ? b.base[1] : b.base[2];
    const step = k <= t[0] ? 1 : k <= t[1] ? 2 : (superMonth(month) && k > E.supKwh ? 4 : 3);
    return { base, energy, climate: k * E.climate, fuel: k * E.fuel, step };
  }

  function finish(sub, E) {
    const vat = Math.round(sub * E.vat / 100);
    const fund = r10(sub * E.fund / 100);
    return { sub, vat, fund, total: r10(sub + vat + fund) };
  }

  // 세대 1곳 전기요금 (한전 끝수 처리)
  // disc: 복지할인·보장공제 등 — 한전처럼 부가세·기금 앞에서 뺀다
  function elecBill(kwh, type, month, E, disc) {
    const p = elecParts(kwh, type, month, E);
    const energy = fl(p.energy), climate = tr(p.climate), fuel = tr(p.fuel);
    const gross = Math.max(p.base + energy + climate + fuel, 1000); // 월 최저요금 1,000원
    const d = Math.min(Math.max(0, +disc || 0), gross);
    return Object.assign({ base: p.base, energy, climate, fuel, step: p.step, gross, disc: d }, finish(gross - d, E));
  }

  // 단일계약 단지 전체 추정: 평균사용량 요금 × 세대수
  function singleContractTotal(totalKwh, n, month, E) {
    if (!n) return null;
    const avg = totalKwh / n;
    const p = elecParts(avg, 'high', month, E);
    const base = p.base * n, energy = fl(p.energy * n), climate = tr(p.climate * n), fuel = tr(p.fuel * n);
    const sub = base + energy + climate + fuel;
    return Object.assign({ avg, step: p.step, base, energy, climate, fuel }, finish(sub, E));
  }

  // 가중치 배분 — 단위(1 또는 10원) 절사, 남는 금액은 단수차이로 반환
  // mode: 'round10' 10원 반올림(관리비 부과표 방식), 'floor10' 10원 버림, 'won' 1원 반올림
  function alloc(total, weights, mode) {
    const sw = weights.reduce((a, b) => a + b, 0);
    if (!sw || !total) return { amounts: weights.map(() => 0), rem: total || 0, price: 0 };
    const price = total / sw;
    const amounts = weights.map(w => {
      const v = price * w;
      if (!w) return 0;
      if (mode === 'won') return Math.round(v);
      if (mode === 'floor10') return v >= 0 ? fl(v / 10) * 10 : -fl(-v / 10) * 10;
      return Math.round(v / 10) * 10;
    });
    return { amounts, rem: total - amounts.reduce((a, b) => a + b, 0), price };
  }

  function heatRate(plan, month, H) {
    if (plan === 'single') return H.single;
    if (month === 12 || month <= 2) return H.winter;
    if (month >= 6 && month <= 8) return H.summer;
    return H.mid;
  }

  function heatBill(area, mcal, plan, month, H) {
    const rate = heatRate(plan, month, H);
    const base = fl(area * H.base);
    const use = fl(mcal * rate);
    const vat = fl((base + use) * H.vat / 100);
    return { rate, base, use, vat, total: base + use + vat };
  }

  /* 월 전체 계산
     units: [{id, dong, ho, area}]
     m: 월 기록 객체, R: 단가 */
  function computeMonth(units, m, R) {
    const month = +String(m.month).slice(5, 7);
    const E = R.elec, H = R.heat;
    const e = m.elec || {}, h = m.heat || {};
    const unitRound = m.roundMode || 'round10';
    const floor1 = !!m.elevSkip1F;
    const n = units.length;
    const out = { month, n, elec: {}, heat: {}, rows: [] };

    /* ---------- 전기 ---------- */
    const type = e.mode === 'combined' || e.hhRate === 'low' ? 'low' : 'high'; // 단일계약이라도 세대에는 저압 단가를 쓰는 단지가 있음
    const kwh = units.map(u => +((e.usage || {})[u.id]) || 0);
    const disc = units.map(u => +((e.discount || {})[u.id]) || 0);
    const hh = kwh.map((k, i) => elecBill(k, type, month, E, disc[i]));
    const hhSum = hh.reduce((a, b) => a + b.total, 0);
    const discSum = hh.reduce((a, b) => a + b.disc, 0);
    // TV수신료: 'TV없음' 표시가 없는 세대마다 같은 금액
    const tvFee = +e.tvFee || 0;
    const tvOn = units.map(u => tvFee && !u.noTV ? 1 : 0);
    const tvSum = tvOn.reduce((a, b) => a + b, 0) * tvFee;
    // 승강기 전기료: 승강기를 쓰는 세대만
    const elevBill = +e.elevBill || 0;
    const elevOn = units.map(u => (u.noElev || (floor1 && isFirstFloor(u.ho))) ? 0 : 1);
    const kwhSum = kwh.reduce((a, b) => a + b, 0);
    const totalKwh = +e.totalKwh || 0;
    const bill = +e.bill || 0;
    const EL = out.elec;
    EL.tvSum = tvSum; EL.tvFee = tvFee; EL.tvCount = tvOn.reduce((a, b) => a + b, 0);
    const etcBill = +e.etcBill || 0; // 통신중계기처럼 업체가 따로 내는 전기료
    const subBill = +e.subBill || 0; // 산업용(급수), 가로등처럼 따로 온 고지서
    EL.subBill = subBill; EL.etcBill = etcBill; EL.elevBill = elevBill; EL.elevCount = elevOn.reduce((a, b) => a + b, 0);
    EL.type = type; EL.kwhSum = kwhSum; EL.totalKwh = totalKwh; EL.hhSum = hhSum; EL.discSum = discSum; EL.bill = bill;
    EL.commonKwh = totalKwh ? totalKwh - kwhSum : null;
    if (e.mode === 'combined') {
      const cb = +e.commonBill || 0;
      EL.estimate = hhSum + cb ? { total: hhSum + cb + tvSum, note: '세대 저압요금 합계(할인 후) + 공용 고지금액 + TV수신료' } : null;
    } else {
      const s = totalKwh ? singleContractTotal(totalKwh, n, month, E) : null;
      EL.single = s;
      EL.estimate = s ? { total: s.total + tvSum, note: '단지 평균사용량 기준 주택용 고압 × 세대수 + TV수신료 (할인 전)' } : null;
    }
    const billUse = bill || (EL.estimate ? EL.estimate.total : 0);
    EL.billUse = billUse; EL.billFromInput = !!bill;
    EL.diff = bill && EL.estimate ? bill - EL.estimate.total : null;
    // 공용 = 고지액 + 산업용·가로등 고지액 − 세대사용료(할인 후) 합계 − TV수신료 − 업체 부담 − 승강기 전기료
    EL.commonAll = billUse ? billUse + subBill - hhSum - tvSum - etcBill : 0;
    EL.common = billUse ? EL.commonAll - elevBill : 0;
    const ew = units.map((u, i) => e.commonMethod === 'equal' ? 1 : e.commonMethod === 'usage' ? kwh[i] : (+u.area || 0));
    const ea = alloc(EL.common, ew, unitRound);
    const elw = units.map((u, i) => elevOn[i] * (e.elevMethod === 'area' ? (+u.area || 0) : 1));
    const la_ = alloc(elevBill, elw, unitRound);
    EL.commonRem = ea.rem; EL.commonPrice = ea.price; EL.elevRem = la_.rem; EL.elevPrice = la_.price;

    /* ---------- 난방 ---------- */
    const HT = out.heat;
    const k = +h.waterFactor >= 0 && h.waterFactor !== '' && h.waterFactor != null ? +h.waterFactor : 0;
    const hm = units.map(u => +((h.heat || {})[u.id]) || 0);
    const wm = units.map(u => (+((h.water || {})[u.id]) || 0));
    const wMcal = wm.map(x => x * k);
    const H_ = hm.reduce((a, b) => a + b, 0), W_ = wMcal.reduce((a, b) => a + b, 0);
    const areaSum = units.reduce((a, u) => a + (+u.area || 0), 0);
    const cArea = +h.area || areaSum;
    const tM = +h.totalMcal || 0;
    const calc = (cArea || tM) ? heatBill(cArea, tM || (H_ + W_), h.plan || 'single', month, H) : null;
    HT.calc = calc; HT.areaUsed = cArea; HT.heatSum = H_; HT.waterSum = wm.reduce((a, b) => a + b, 0);
    HT.waterMcal = W_; HT.totalMcal = tM; HT.factor = k;
    const hb = +h.bill || 0;
    HT.bill = hb; HT.billUse = hb || (calc ? calc.total : 0); HT.billFromInput = !!hb;
    HT.diff = hb && calc ? hb - calc.total : null;
    let baseShare = 0, useShare = 0;
    if (calc && calc.base + calc.use > 0) {
      baseShare = Math.round(HT.billUse * calc.base / (calc.base + calc.use));
      useShare = HT.billUse - baseShare;
    }
    HT.baseShare = baseShare; HT.useShare = useShare;
    const denom = tM || (H_ + W_);
    const p = denom ? useShare / denom : 0;
    HT.unitPrice = p;
    HT.lossMcal = tM ? tM - H_ - W_ : 0;
    HT.lossRate = tM ? HT.lossMcal / tM : 0;
    const lossWon = useShare - (H_ + W_) * p;
    HT.lossWon = lossWon;
    const ba = alloc(baseShare, units.map(u => +u.area || 0), unitRound);
    const ha = alloc(fl(H_ * p), hm, unitRound);
    const wa = alloc(fl(W_ * p), wMcal, unitRound);
    const lw = units.map((u, i) => h.lossMethod === 'usage' ? hm[i] + wMcal[i] : h.lossMethod === 'equal' ? 1 : (+u.area || 0));
    const la = alloc(Math.round(lossWon), lw, unitRound);
    HT.rem = HT.billUse - [ba, ha, wa, la].reduce((s, a) => s + a.amounts.reduce((x, y) => x + y, 0), 0);

    /* ---------- 세대 행 ---------- */
    units.forEach((u, i) => {
      const eOwn = hh[i].total, tv = tvOn[i] * tvFee, el = la_.amounts[i];
      out.rows.push({
        id: u.id, dong: u.dong, ho: u.ho, area: +u.area || 0,
        kwh: kwh[i], step: hh[i].step, eOwn, disc: hh[i].disc, tv, eElev: el, eCommon: ea.amounts[i], eTotal: eOwn + tv + el + ea.amounts[i],
        mcal: hm[i], water: wm[i], hBase: ba.amounts[i], hUse: ha.amounts[i], hWater: wa.amounts[i], hLoss: la.amounts[i],
        hTotal: ba.amounts[i] + ha.amounts[i] + wa.amounts[i] + la.amounts[i]
      });
    });
    out.eChargeSum = out.rows.reduce((a, r) => a + r.eTotal, 0);
    out.hChargeSum = out.rows.reduce((a, r) => a + r.hTotal, 0);
    return out;
  }

  const api = { DEFAULT_RATES, elecBill, elecParts, singleContractTotal, alloc, heatRate, heatBill, computeMonth };
  if (typeof module !== 'undefined') module.exports = api; else root.Calc = api;
})(this);
