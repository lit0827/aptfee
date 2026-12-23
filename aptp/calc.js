// 계산식. 화면과 분리해 두어 따로 시험할 수 있습니다.
const C = {
  r10: x => Math.round(x / 10) * 10,
  // 공용비 배분: rows=[면적, 세대수, 승강기세대수]
  share(total, area, liftTotal, rows) {
    const unit = total / area, ln = rows.reduce((s, r) => s + r[2], 0), lu = ln ? liftTotal / ln : 0;
    const out = rows.map(r => ({ a: r[0], n: r[1], fee: C.r10(unit * r[0]) }));
    const billed = out.reduce((s, r) => s + r.fee * r.n, 0), lf = C.r10(lu);
    return { unit, lu, lf, ln, out, billed, diff: billed - total, ldiff: lf * ln - liftTotal };
  },
  // 관리비 총괄: rows=[항목, 총액, 'a'면적|'h'세대], types=[면적, 세대수]
  sheet(area, home, rows, types) {
    const out = rows.map(([n, total, by]) => { const unit = total / (by === 'h' ? home : area), fee = types.map(t => C.r10(unit * (by === 'h' ? 1 : t[0]))); return { n, unit, fee, diff: fee.reduce((s, f, i) => s + f * types[i][1], 0) - total }; });
    return { rows: out, types, per: types.map((_, j) => out.reduce((s, r) => s + r.fee[j], 0)), diff: out.reduce((s, r) => s + r.diff, 0) };
  },
  RATE: { h: { b: [730, 1260, 6060], e: [105, 174, 242.3], s: 601.3 }, l: { b: [910, 1600, 7300], e: [120, 214.6, 307.3], s: 736.2 } },
  // 주택용 전기요금(감면 전). fuel, clim: 원/kWh
  elec(kwh, type, month, fuel, clim) {
    const R = C.RATE[type], lim = month === 7 || month === 8 ? [300, 450] : [200, 400];
    const t = kwh <= lim[0] ? 0 : kwh <= lim[1] ? 1 : 2;
    const sup = [7, 8, 12, 1, 2].includes(month) ? Math.max(0, kwh - 1000) : 0;
    const q = [Math.min(kwh, lim[0]), Math.max(0, Math.min(kwh, lim[1]) - lim[0]), Math.max(0, kwh - lim[1] - sup)];
    const base = R.b[t], use = Math.floor(q.reduce((s, x, i) => s + x * R.e[i], 0) + sup * R.s);
    const cl = Math.floor(kwh * clim), fu = Math.floor(kwh * fuel), sum = Math.max(base + use + cl + fu, 1000);
    const vat = Math.round(sum * .1), fund = Math.floor(sum * .027 / 10) * 10;
    return { t: t + 1, lim, q, sup, base, use, cl, fu, sum, vat, fund, total: Math.floor((sum + vat + fund) / 10) * 10 };
  },
  // 검침: 한 줄에 "호수 전월지침 당월지침 [전월사용량]"
  meter(text) {
    const rows = [], bad = [];
    text.split('\n').forEach((l, i) => {
      if (!l.trim()) return;
      const p = l.trim().split(/[\s\t]+/), n = p.slice(1).map(x => Number(x.replace(/,/g, '')));
      if (n.length < 2 || n.slice(0, 3).some(x => !isFinite(x))) { bad.push(i + 1); return; }
      const use = n[1] - n[0], last = n[2]; let f = '';
      if (use < 0) f = '지침이 거꾸로 감. 오검침이나 계량기 교체 확인';
      else if (use === 0) f = last === 0 ? '두 달 연속 0. 빈집인지 확인' : '사용량 0. 빈집이나 계량기 고장 확인';
      else if (last > 0 && use >= last * 2) f = '지난달의 2배 이상. 다시 검침';
      else if (last > 0 && use <= last * .5) f = '지난달의 절반 이하. 다시 확인';
      rows.push({ id: p[0], use, last, f });
    });
    return { rows, bad, total: rows.reduce((s, r) => s + r.use, 0), flags: rows.filter(r => r.f) };
  },
  heat(prev, cur, unit, area, base, price, water, wprice) {
    const mcal = (cur - prev) * ({ Gcal: 1000, MWh: 860, Mcal: 1 })[unit];
    const b = area * base, u = mcal * price, w = water * wprice;
    return { mcal, b, u, w, vat: (b + u + w) * .1, total: C.r10((b + u + w) * 1.1) };
  },
  trans(v, a, pf, kva, target) {
    const s = Math.sqrt(3) * v * a / 1000, p = s * pf, tan = x => Math.sqrt(1 - x * x) / x;
    return { s, p, rate: s / kva * 100, kvar: Math.max(0, p * (tan(pf) - tan(target))) };
  },
  late: (amt, rate, days) => Math.floor(amt * rate / 100 * days / 365 / 10) * 10
};
if (typeof module !== 'undefined') module.exports = C;
