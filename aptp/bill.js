// 부과 메뉴: 세대 등록, 검침, 청구액, 부과표, 월별 기록, 단가
const Bill = X => {
  const { S, get, put, putSoon, esc, won, num, toast } = X, E = window.Calc, $ = s => document.querySelector(s);
  const clone = o => JSON.parse(JSON.stringify(o)), n = v => { const x = Number(String(v ?? '').replace(/[,\s원]/g, '')); return isFinite(x) ? x : 0; };
  const TABS = [['xl', '엑셀 올리기'], ['in', '청구액'], ['read', '검침'], ['out', '부과표'], ['hist', '기록'], ['unit', '세대 등록'], ['rate', '단가']];
  const ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, step = (k, i) => { const [y, m] = k.split('-').map(Number); return ym(new Date(y, m - 1 + i, 1)); };
  const say = k => k.replace('-', '년 ').replace(/ 0/, ' ') + '월', lab = u => `${u.dong}동 ${u.ho}호`, natural = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true });
  const lastMonth = step(ym(new Date()), -1);
  let xl = null, undo = null, pick = null, msg = '', sure = 0, shown = 40;

  // 예시 단지: 세대를 등록하기 전까지만 보이고 저장하지 않습니다
  const demo = (() => {
    const units = [], mk = () => ({ usage: {}, discount: {} }), A = mk(), P = mk(), h = {}, w = {}; let s = 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    ['101', '102'].forEach(d => [1, 2, 3, 4, 5].forEach(f => [1, 2].forEach(k => { const id = `${d}-${f}0${k}`, big = k === 1; units.push({ id, dong: d, ho: `${f}0${k}`, area: big ? 84.97 : 59.92 });
      P.usage[id] = Math.round((big ? 310 : 230) + r() * 100); A.usage[id] = Math.round((big ? 330 : 240) + r() * 110); h[id] = Math.round((big ? 720 : 520) + r() * 220); w[id] = (4 + r() * 4).toFixed(1); })));
    A.usage['102-301'] = 812; A.usage['101-402'] = 0;
    const m = (k, e, o) => ({ month: k, elec: { mode: 'single', commonMethod: 'area', elevMethod: 'equal', tvFee: 2500, elevBill: 9600, ...e, ...o }, heat: { plan: 'single', lossMethod: 'area', waterFactor: 50, totalMcal: 23500, heat: h, water: w } });
    return { conf: { units, heatOn: true, elevSkip1F: true }, months: { [lastMonth]: m(lastMonth, A, { totalKwh: 8300 }), [step(lastMonth, -1)]: m(step(lastMonth, -1), P, { totalKwh: 7600 }) } };
  })();
  const isDemo = () => !(get('fee-config').units || []).length;
  const conf = () => isDemo() ? { ...demo.conf, ...get('fee-config'), units: demo.conf.units, heatOn: demo.conf.heatOn } : get('fee-config');
  const setConf = o => put('fee-config', { ...get('fee-config'), ...o });
  const keys = () => (isDemo() ? Object.keys(demo.months) : Object.keys(S.docs).filter(k => /^fee-\d{4}-\d\d$/.test(k)).map(k => k.slice(4))).sort();
  const cur = () => { const f = X.form().month; return !isDemo() && f ? f : keys().at(-1) || lastMonth; };
  const stored = k => isDemo() ? demo.months[k] : S.docs['fee-' + k];
  function month(k) {
    const m = stored(k); if (m) return m; const p = stored(keys().filter(x => x < k).at(-1)) || {}, e = p.elec || {}, h = p.heat || {};
    return { month: k, elec: { mode: e.mode || 'single', commonMethod: e.commonMethod || 'area', elevMethod: e.elevMethod || 'equal', hhRate: e.hhRate || 'high', tvFee: e.tvFee ?? '', usage: {}, discount: {} }, heat: { plan: h.plan || 'single', lossMethod: h.lossMethod || 'area', waterFactor: h.waterFactor ?? '', area: h.area || '', heat: {}, water: {} } };
  }
  const keep = (k, m) => { if (isDemo()) demo.months[k] = m; else putSoon('fee-' + k, m); };
  const heatOn = () => { const c = conf(); return c.heatOn ?? keys().some(k => { const h = stored(k).heat || {}; return n(h.totalMcal) || n(h.bill); }); };
  // 단가는 달마다 따로 남깁니다. 고친 달부터 뒤로만 이어집니다
  const rates = k => { const f = keys().filter(x => x <= k && stored(x).rates && !(oldRate(x) && !oldRate(k))).at(-1), r = f ? stored(f).rates : get('fee-config').rates || {}; return { elec: { ...clone(E.DEFAULT_RATES.elec), ...r.elec }, heat: { ...E.DEFAULT_RATES.heat, ...r.heat } }; };
  function compute(k) {
    const c = conf(), m = clone(month(k)); for (const f of ['totalKwh', 'bill', 'commonBill', 'tvFee', 'elevBill', 'etcBill', 'subBill']) m.elec[f] = n(m.elec[f]);
    for (const f of ['area', 'totalMcal', 'bill', 'waterFactor']) m.heat[f] = heatOn() ? n(m.heat[f]) : 0; if (!heatOn()) m.heat.heat = m.heat.water = {};
    return E.computeMonth(c.units || [], { ...m, roundMode: c.roundMode || 'round10', elevSkip1F: c.elevSkip1F !== false }, rates(k));
  }
  function odd(k) {
    const m = month(k), p = stored(step(k, -1)), out = [];
    const any = o => Object.values(o || {}).some(v => v !== '');
    for (const u of conf().units) for (const [nm, a, b, un] of [['전기', 'elec', 'usage', 'kWh'], ...(heatOn() ? [['난방', 'heat', 'heat', 'Mcal']] : [])]) {
      const bag = m[a][b] || {}; if (!any(bag)) continue; const now = n(bag[u.id]), old = p ? n(p[a]?.[b]?.[u.id]) : 0;
      const why = bag[u.id] === undefined || bag[u.id] === '' ? '검침값 없음' : !now ? '사용량 0. 빈집이나 계량기 고장 확인' : old && now >= old * 2 ? '지난달의 2배 이상' : old && now <= old / 2 ? '지난달의 절반 이하' : '';
      if (why) out.push([lab(u), nm, old ? num(old, 1) : '-', num(now, 1) + un, why]);
    }
    return out;
  }
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`, tbl = r => `<table>${r.join('')}</table>`;
  const fld = (g, f, l, m) => `<label class="f">${l}<input id="b-${g}-${f}" data-b="${g}.${f}" inputmode="decimal" autocomplete="off" value="${esc(m[g][f])}"></label>`;
  const sel = (g, f, l, m, o) => `<label class="f">${l}<select id="b-${g}-${f}" data-b="${g}.${f}">${o.map(x => `<option value="${x[0]}" ${m[g][f] === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>`;
  const HOW = [['area', '면적 비례'], ['equal', '세대 균등'], ['usage', '사용량 비례']];
  const gap = (d, t) => d == null ? '' : row(`${t}과 예상액 차이`, `<b class="${Math.abs(d) > 5000 ? 'fix' : ''}">${won(d)}</b>`);

  function sumE() {
    const o = compute(cur()), e = o.elec;
    return `<div class="out"><span>공동전기로 나눌 금액</span><span class="big">${won(e.common)}</span><span>${e.billFromInput ? '한전 청구액 기준' : '청구액을 넣기 전이라 예상액 기준'}</span></div>
    ${e.common < 0 ? '<p class="fix">공동전기가 마이너스입니다. 청구액, 검침값, 할인액, 계약방식을 차례로 확인하세요. 모두 맞다면 차액 처리 방법을 관리규약에서 찾습니다.</p>' : ''}${e.commonKwh !== null && e.commonKwh < 0 ? '<p class="fix">세대 사용량 합계가 단지 사용량보다 큽니다. 검침값을 확인하세요.</p>' : ''}
    ${tbl([row(e.billFromInput ? '한전 청구액' : '예상 청구액', won(e.billUse)), row('세대 전기료 합계', won(e.hhSum)), e.tvSum ? row(`TV 수신료 ${num(e.tvCount)}세대`, won(e.tvSum)) : '', e.subBill ? row('산업용·가로등 청구액', won(e.subBill)) : '', e.etcBill ? row('업체 부담 전기료', won(e.etcBill)) : '', e.elevBill ? row(`승강기전기 ${num(e.elevCount)}세대`, won(e.elevBill)) : '', e.discSum ? row('반영한 세대 할인', won(e.discSum)) : '', e.commonKwh !== null ? row('공용 사용량', `${num(e.commonKwh)}kWh (${num(e.commonKwh / e.totalKwh * 100, 1)}%)`) : '', gap(e.diff, '한전 청구액')])}`;
  }
  function sumH() {
    const h = compute(cur()).heat; if (!h.calc) return '<div class="out">단지 열량계 사용량을 넣으면 계산합니다.</div>';
    return `<div class="out"><span>난방 청구액</span><span class="big">${won(h.billUse)}</span><span>${h.billFromInput ? '공급사 청구액 기준' : '단가로 계산한 예상액'}</span></div>${h.lossMcal < 0 ? '<p class="fix">세대 열량 합계가 단지 열량계보다 큽니다. 검침값이나 온수 환산값을 확인하세요.</p>' : ''}
    ${tbl([row('기본요금', won(h.calc.base)), row('사용요금', won(h.calc.use)), row('부가가치세', won(h.calc.vat)), row('세대 난방 열량', num(h.heatSum) + 'Mcal'), h.factor ? row('온수 환산 열량', num(h.waterMcal) + 'Mcal') : '', h.totalMcal ? row('손실과 공용 열량', `${num(h.lossMcal)}Mcal (${num(h.lossRate * 100, 1)}%)`) : '', gap(h.diff, '공급사 청구액')])}`;
  }
  const find = q => { const w = String(q || '').replace(/동|호/g, ' ').trim().split(/[\s-]+/).filter(Boolean); return u => w.length < 2 ? !w[0] || u.dong.includes(w[0]) || u.ho.includes(w[0]) : u.dong.includes(w[0]) && u.ho.includes(w[1]); };
  const search = `<label class="f">동·호 찾기<input id="b-q" data-bq type="search" placeholder="예: 101동 또는 101-502" value=""></label>`;
  const more = c => c > shown ? `<button data-bmore style="margin-top:14px">${num(Math.min(40, c - shown))}세대 더 보기 (모두 ${num(c)}세대)</button>` : '';
  function listRead(q) {
    const m = month(cur()), us = conf().units.filter(find(q)), hh = heatOn();
    const I = (g, f, u, l) => `<td><input id="r-${f}-${esc(u.id)}" data-rd="${g}.${f}" data-u="${esc(u.id)}" inputmode="decimal" aria-label="${esc(lab(u))} ${l}" value="${esc(m[g][f]?.[u.id])}"></td>`;
    return `<div class="scroll"><table class="rd"><thead><tr><th scope="col">세대</th><th scope="col">전기 kWh</th>${hh ? '<th scope="col">난방 Mcal</th><th scope="col">온수 ㎥</th>' : ''}<th scope="col">전기 할인(원)</th></tr></thead>${us.slice(0, shown).map(u => `<tr><td>${esc(u.dong)}-${esc(u.ho)}</td>${I('elec', 'usage', u, '전기')}${hh ? I('heat', 'heat', u, '난방') + I('heat', 'water', u, '온수') : ''}${I('elec', 'discount', u, '할인')}</tr>`).join('')}</table></div>${more(us.length)}`;
  }
  function listOut(q) {
    const o = compute(cur()), f = find(q), rs = o.rows.filter(f), hh = heatOn();
    return `<table><thead><tr><th scope="col">세대</th><th scope="col">전기</th>${hh ? '<th scope="col">난방</th>' : ''}<th scope="col">합계</th></tr></thead>${rs.slice(0, shown).map(r => `<tr><td><button class="lk" data-pick="${esc(r.id)}">${esc(r.dong)}-${esc(r.ho)}</button></td><td>${num(r.eTotal)}</td>${hh ? `<td>${num(r.hTotal)}</td>` : ''}<td><b>${num(r.eTotal + r.hTotal)}</b></td></tr>`).join('')}</table>${more(rs.length)}`;
  }
  function explain(id) {
    const o = compute(cur()), r = o.rows.find(x => x.id === id); if (!r) return null; const b = E.elecBill(r.kwh, o.elec.type, o.month, rates(cur()).elec, r.disc);
    const L = [['세대 전기료', r.eOwn, `${num(r.kwh, 1)}kWh, 누진 ${r.step}단계. 기본 ${num(b.base)} + 전력량 ${num(b.energy)} + 기후환경 ${num(b.climate)} + 연료비 ${num(b.fuel)}${b.disc ? ` - 할인 ${num(b.disc)}` : ''} + 부가세 ${num(b.vat)} + 기금 ${num(b.fund)}`]];
    if (r.tv) L.push(['TV 수신료', r.tv, '']); if (r.eElev) L.push(['승강기전기', r.eElev, `${num(o.elec.elevCount)}세대가 나눔`]);
    L.push(['공동전기', r.eCommon, { equal: '모든 세대가 똑같이 나눔', usage: '세대 사용량에 비례' }[month(cur()).elec.commonMethod] || `${num(r.area, 2)}㎡ × ${num(o.elec.commonPrice, 2)}원`]);
    if (heatOn()) L.push(['난방 기본', r.hBase, `${num(r.area, 2)}㎡ 기준`], ['난방 사용', r.hUse, `${num(r.mcal, 1)}Mcal × ${num(o.heat.unitPrice, 2)}원`], ['온수', r.hWater, `${num(r.water, 1)}㎥`], ['열손실·공용', r.hLoss, '']);
    return { r, L, total: r.eTotal + r.hTotal };
  }
  const HEAD = ['세대', '면적', '전기 kWh', '누진단계', '할인', '세대전기', 'TV수신료', '승강기전기', '공동전기', '전기 합계', '난방 Mcal', '온수 ㎥', '난방 기본', '난방 사용', '온수', '손실·공용', '난방 합계', '전기+난방'];
  const sheet = () => [HEAD, ...compute(cur()).rows.map(r => [r.dong + '동 ' + r.ho + '호', r.area, r.kwh, r.step, r.disc, r.eOwn, r.tv, r.eElev, r.eCommon, r.eTotal, r.mcal, r.water, r.hBase, r.hUse, r.hWater, r.hLoss, r.hTotal, r.eTotal + r.hTotal])];
  const backup = () => { const months = {}; keys().forEach(k => months[k] = stored(k)); return JSON.stringify({ app: 'aptfee', v: 1, config: { rates: clone(E.DEFAULT_RATES), ...conf() }, months }); };
  const file = (name, data) => X.file(name, data);

  function parse(l) {
    const t = l.trim().replace(/(\d),(?=\d{3}(\D|$))/g, '$1').split(/[\s,]+/).filter(Boolean); if (!t.length) return null; let d, h, rest; const a = t[0].replace(/동|호/g, '');
    if (/^\w+[-_/]\w+$/.test(a)) { [d, h] = a.split(/[-_/]/); rest = t.slice(1); } else { const x = t[0].match(/^(\w+)동(\w+)호?$/); if (x) { d = x[1]; h = x[2]; rest = t.slice(1); } else { d = a; h = (t[1] || '').replace(/호/g, ''); rest = t.slice(2); } }
    return { d, h, nums: rest.map(x => x.replace(/(㎡|원|kWh|Mcal|㎥)$/i, '')).filter(x => /^-?\d+(\.\d+)?$/.test(x)) };
  }
  function pasteRead(text, kind) {
    const k = cur(), m = month(k), by = new Map(conf().units.map(u => [u.dong + '-' + u.ho, u])); let ok = 0; const miss = [], bad = [];
    text.split(/\r?\n/).forEach(l => { const p = parse(l); if (!p || !p.nums.length) return; const u = by.get(p.d + '-' + p.h); if (!u) { miss.push(p.d + '-' + p.h); return; }
      if (kind === 'meter') { if (p.nums.length < 2) { bad.push(lab(u)); return; } const v = p.nums[1] - p.nums[0]; if (v < 0) { bad.push(lab(u)); return; } m.elec.usage[u.id] = String(+v.toFixed(3)); }
      else { const [e, ...z] = p.nums, [a, w, c] = heatOn() ? z : [undefined, undefined, z[0]]; m.elec.usage[u.id] = e; if (a !== undefined) m.heat.heat[u.id] = a; if (w !== undefined) m.heat.water[u.id] = w; if (c !== undefined) (m.elec.discount ||= {})[u.id] = c; }
      ok++; });
    if (ok) keep(k, m);
    msg = `${ok}세대에 넣었습니다.` + (bad.length ? ` 지침이 거꾸로거나 숫자가 모자라 뺀 세대: ${bad.slice(0, 8).join(', ')}${bad.length > 8 ? ` 외 ${bad.length - 8}세대` : ''}.` : '') + (miss.length ? ` 등록되지 않은 세대: ${miss.slice(0, 8).join(', ')}${miss.length > 8 ? ` 외 ${miss.length - 8}세대` : ''}.` : '');
  }
  function saveUnits(text) {
    const old = get('fee-config').units || [], by = new Map(old.map(u => [u.dong + '-' + u.ho, u])), seen = new Set(), out = [], bad = [];
    text.split(/\r?\n/).forEach((l, i) => { if (!l.trim()) return; const p = parse(l), key = p && p.d + '-' + p.h; if (!p?.d || !p.h || !/\d/.test(p.h) || !(+p.nums[0] > 0)) { bad.push(i + 1); return; } if (seen.has(key)) return; seen.add(key);
      out.push({ id: by.get(key)?.id || key, dong: p.d, ho: p.h, area: +p.nums[0], noElev: /승강기\s*(제외|없)/.test(l), noTV: /TV\s*(없|제외)/i.test(l) }); });
    if (!out.length) { toast('읽을 수 있는 세대가 없습니다'); return; }
    if (out.length < old.length && !sure) { sure = 1; msg = `지금 ${old.length}세대가 ${out.length}세대로 줄어듭니다. 맞으면 저장을 한 번 더 누르세요.`; return $('#b-msg').textContent = msg; }
    sure = 0; if (!old.length) delete X.form().month; setConf({ units: out }); msg = `${out.length}세대를 저장했습니다.` + (bad.length ? ` 읽지 못한 줄: ${bad.slice(0, 10).join(', ')}번째.` : ''); X.render(true);
  }
  const aptfee = () => { if (!X.local) return ''; try { const o = JSON.parse(localStorage.getItem('aptfee-v1')); return o?.config?.units?.length ? JSON.stringify({ app: 'aptfee', v: 1, ...o }) : ''; } catch { return ''; } };
  function restore(text) {
    let d; try { d = JSON.parse(text); } catch {} const okM = d?.months && Object.entries(d.months).every(([k, m]) => /^\d{4}-\d\d$/.test(k) && m?.elec && m?.heat), okU = Array.isArray(d?.config?.units) && d.config.units.length && d.config.units.every(u => u && u.id && u.dong && u.ho);
    if (d?.app !== 'aptfee' || !okM || !okU) return toast('부과 앱의 백업 내용이 아닙니다');
    if (!isDemo() && !sure) { sure = 1; msg = '같은 달의 자료와 세대 목록이 백업 내용으로 바뀝니다. 맞으면 가져오기를 한 번 더 누르세요.'; return $('#b-msg').textContent = msg; }
    sure = 0; const c = d.config; if (c.round && !c.roundMode) c.roundMode = c.round == 1 ? 'won' : 'floor10'; delete X.form().month;
    put('fee-config', { ...get('fee-config'), ...c, units: c.units.map(u => ({ ...u, dong: String(u.dong), ho: String(u.ho), area: +u.area || 0 })) });
    for (const [k, m] of Object.entries(d.months)) { m.month = k; m.elec.usage ||= {}; m.elec.discount ||= {}; m.heat.heat ||= {}; m.heat.water ||= {}; put('fee-' + k, m); }
    msg = `${c.units.length}세대와 ${Object.keys(d.months).length}개월 자료를 가져왔습니다.`; X.render();
  }
  const RE = [['저압 기본요금(원)', 'low.base', 3], ['저압 전력량요금(원/kWh)', 'low.rate', 3], ['저압 1,000kWh 초과', 'low.sup'], ['고압 기본요금(원)', 'high.base', 3], ['고압 전력량요금(원/kWh)', 'high.rate', 3], ['고압 1,000kWh 초과', 'high.sup'], ['누진 경계(kWh)', 'normal', 2], ['7~8월 누진 경계(kWh)', 'summer', 2], ['기후환경요금(원/kWh)', 'climate'], ['연료비조정(원/kWh)', 'fuel'], ['부가가치세(%)', 'vat'], ['전력산업기반기금(%)', 'fund']];
  const RH = [['기본요금(원/㎡)', 'base'], ['단일요금제(원/Mcal)', 'single'], ['12~2월(원/Mcal)', 'winter'], ['3~5월, 9~11월(원/Mcal)', 'mid'], ['6~8월(원/Mcal)', 'summer'], ['부가가치세(%)', 'vat']];
  const rf = (g, [l, p, c]) => { const v = p.split('.').reduce((a, k) => a[k], rates(cur())[g]); return `<fieldset style="border:0;padding:0;margin:0 0 14px"><legend style="padding:0;font-weight:600">${l}</legend><div style="display:grid;grid-template-columns:repeat(${c || 1},minmax(0,1fr));gap:8px">${(c ? v : [v]).map((x, i) => `<input class="fld" id="rt-${g}-${p.replace('.', '-')}-${i}" data-rt="${g}.${p}" ${c ? `data-i="${i}"` : ''} inputmode="decimal" aria-label="${l}${c ? ` ${i + 1}단계` : ''}" value="${x}">`).join('')}</div></fieldset>`; };

  // ---------- 엑셀 올리기 ----------
  const cnt = (us, f) => us.filter(u => u[f] !== null && u[f] !== undefined && (f !== 'area' || u.area > 0) && (f !== 'disc' || u.disc)).length, tot = (us, f) => us.reduce((a, u) => a + (u[f] || 0), 0);
  const reg = () => new Map((get('fee-config').units || []).map(u => [Excel.dong(u.dong) + '-' + String(u.ho).replace(/^0+(?=\d)/, ''), u]));
  async function openFiles(files) {
    const list = [...files]; if (!list.length) return; xl = { busy: true, name: list.map(f => f.name).join(', ') }; undo = null; X.render(true);
    try {
      const lib = await Excel.load(), sheets = []; for (const f of list) { if (f.size > 3e7) throw new Error('big'); sheets.push(...Excel.sheets(await f.arrayBuffer(), f.name, lib)); }
      const r = Excel.analyze(sheets); xl = { name: xl.name, sheets, r, month: r.month || (isDemo() ? lastMonth : cur()), found: !!r.month };
    } catch (e) {
      const t = String(e?.message || e); xl = { name: xl.name, err: t === 'kind' ? '엑셀 파일이 아닙니다. 사진, PDF, 한글 파일은 읽을 수 없으니 엑셀(xlsx, xls)이나 CSV 파일을 골라 주세요.' : t === 'lib' ? '엑셀 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 올려 주세요.' : t === 'big' ? '파일이 30MB보다 큽니다. 필요한 시트만 남겨 다시 올려 주세요.' : /password|encrypt/i.test(t) ? '암호가 걸린 파일입니다. 엑셀에서 암호를 풀고 다시 올려 주세요.' : '파일을 열지 못했습니다. 엑셀에서 다시 저장한 뒤 올려 주세요.' };
    }
    X.render(true); $('#x-out')?.scrollIntoView({ block: 'start' });
  }
  const colName = c => { let s = ''; for (c++; c; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };
  function mapH() {
    const si = xl.fix?.si ?? xl.r.main?.si ?? 0, m = xl.fix?.m || xl.r.main?.m || {}, R = xl.sheets[si].rows, w = Math.min(60, Math.max(0, ...R.slice(0, 200).map(r => r.length))), from = xl.r.main?.si === si ? xl.r.main.from : 0;
    const cols = [...Array(w)].map((_, c) => { const h = R.slice(0, Math.max(from, 6)).map(r => r[c]).filter(v => typeof v === 'string' && v.trim()).at(-1), v = R.slice(Math.max(from, 1)).find(r => r[c] != null && r[c] !== '')?.[c]; return [c, `${colName(c)}열 ${String(h ?? '').replace(/\s+/g, ' ').slice(0, 14)}${v != null ? ` (${String(v).slice(0, 10)})` : ''}`]; }).filter((_, c) => R.some(r => r[c] != null && r[c] !== ''));
    return `<label class="f">시트<select id="x-sheet">${xl.sheets.map((s, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(s.name)}${new Set(xl.sheets.map(q => q.file)).size > 1 ? ' - ' + esc(s.file) : ''}</option>`).join('')}</select></label><div class="g2">${Excel.FIELDS.map(([f, l]) => `<label class="f">${l}<select id="x-${f}" data-xf="${f}"><option value="">없음</option>${cols.map(([c, t]) => `<option value="${c}" ${m[f] === c ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('')}</div>`;
  }
  function xlH() {
    if (!xl) return ''; if (xl.busy) return '<div class="out">파일을 읽고 있습니다...</div>'; if (xl.err) return `<p class="fix">${xl.err}</p>`;
    const { units: us, bill: b } = xl.r, old = reg(), fresh = us.filter(u => !old.has(u.k)).length, back = us.filter(u => u.back), w = [], has = f => cnt(us, f) > 0, oldArea = us.some(u => old.get(u.k)?.area > 0);
    if (xl.r.pays?.length) return `<div class="out"><span>${esc(xl.name)}</span><span class="big">지출 ${num(xl.r.pays.length)}건을 찾았습니다</span><span>검침 자료가 아니라 지출결의서입니다</span></div><button class="go" data-xpay style="width:100%">지출 관리에 넣기</button>`;
    if (!us.length && xl.r.vendors.length) return `<div class="out"><span>${esc(xl.name)}</span><span class="big">업체 ${num(xl.r.vendors.length)}건을 찾았습니다</span><span>검침 자료가 아니라 업체 목록입니다</span></div><button class="go" data-xbiz style="width:100%">업체와 계약에 넣기</button>`;
    if (!us.length) return `<p class="fix">세대별 자료를 찾지 못했습니다. 아래에서 시트를 고르고 호와 사용량이 어느 열인지 알려 주세요.</p>${mapH()}`;
    if (!xl.found) w.push('파일에서 몇 월분인지 찾지 못했습니다. 사용한 달을 확인하세요.');
    if (back.length) w.push(`지침이 거꾸로 간 세대는 비워 둡니다: ${back.slice(0, 6).map(u => `${u.d}-${u.h}`).join(', ')}${back.length > 6 ? ` 외 ${back.length - 6}세대` : ''}`);
    if (!has('area') && !oldArea) w.push('면적이 없어 공동전기를 세대마다 똑같이 나눕니다. 면적이 든 파일을 함께 올리면 면적으로 나눕니다.');
    if (has('e') && !has('disc')) w.push('세대별 할인액이 없습니다. 복지할인 세대가 있으면 공동전기가 실제보다 적게 나오니 검침 탭에서 할인액을 넣어 주세요.');
    if (!b) w.push('한전 청구액은 찾지 못했습니다. 고지서를 보고 청구액 탭에 넣어 주세요. 그전에는 예상액으로 계산합니다.');
    if (b && has('e') && b.kwh < tot(us, 'e')) w.push('한전 사용량이 세대 합계보다 작습니다. 서로 다른 달의 자료인지 확인하세요.');
    if (!has('e') && !has('heat')) w.length = xl.found ? 0 : 1, w.push(has('area') ? '사용량은 없고 면적만 있습니다. 누르면 세대 면적만 저장합니다.' : '사용량을 찾지 못했습니다. 아래 읽은 칸 고치기에서 골라 주세요.');
    if (oldRate(xl.month)) w.push(`${xl.month.slice(0, 4)}년 자료라 그 당시 요금표(2016년 12월 시행)로 계산합니다. 필수사용량 공제는 반영하지 않아 200kWh 이하 세대는 조금 다릅니다.`);
    else if (xl.month < '2023-05') w.push('오래된 자료입니다. 앱은 요즘 단가로 계산하므로 그때 고지서와 금액이 다릅니다. 시험해 보는 데만 쓰세요.');
    if (!isDemo() && stored(xl.month) && (has('e') || has('heat') || b)) w.push(`${say(xl.month)} 자료가 이미 있습니다. 엑셀에서 찾은 숫자로 바뀝니다.`);
    return `<div class="out"><span>${esc(xl.name)}</span><span class="big">${num(us.length)}세대를 찾았습니다</span><span>${fresh ? `새로 등록할 세대 ${num(fresh)}` : '모두 등록된 세대입니다'}</span></div>
    ${tbl([has('e') ? row('전기 사용량 합계', num(tot(us, 'e')) + 'kWh') : '', has('area') ? row('면적 합계', num(tot(us, 'area'), 2) + '㎡') : '', has('disc') ? row('전기 할인 합계', won(Math.abs(tot(us, 'disc')))) : '', has('tv') ? row('TV 수신료', `${num(us.filter(u => u.tv > 0).length)}세대`) : '', has('heat') ? row('난방 사용량 합계', num(tot(us, 'heat'), 1) + 'Mcal') : '', has('water') ? row('온수 사용량 합계', num(tot(us, 'water'), 1) + '㎥') : '', b ? row('한전 주택용 청구액', won(b.bill)) + row('주택용 사용량', num(b.kwh) + 'kWh') : '', b?.ind || b?.lamp ? row('산업용·가로등', won((b.ind || 0) + (b.lamp || 0))) : '', b?.elev ? row('승강기전기료', won(b.elev)) : '', b?.etc ? row('통신업체 부담', won(b.etc)) : ''])}
    <label class="f" style="margin-top:16px">사용한 달<input id="x-month" type="month" value="${xl.month}"></label>${w.map(t => `<p class="fix">${esc(t)}</p>`).join('')}
    ${xl.r.sheet ? `<h3 style="margin-top:16px">관리비 항목별 합계</h3>${tbl(xl.r.sheet.items.map(i => row(esc(i.n) + (i.by === 'own' ? ' <span class="mut sm">세대별 사용료</span>' : ''), won(i.won))))}<button class="go" data-xsum style="margin:14px 0 0;width:100%">관리비 총괄표로 보기</button><p class="mut sm" style="margin-top:8px">조정명세서입니다. 전기기본요금이 따로 있으면 일반용 전기를 쓰는 건물이라, 아래 주택용 부과표와는 금액이 다릅니다.</p>` : ''}
    <button class="${xl.r.sheet ? '' : 'go'}" data-xapply style="margin:12px 0;width:100%">${has('e') || has('heat') ? '이대로 부과표 만들기' : '세대 정보 저장하기'}</button><details><summary>읽은 칸 고치기</summary><div><p class="sm">숫자가 이상할 때만 고치세요. 고치면 위 결과가 바로 바뀝니다.</p>${mapH()}</div></details>`;
  }
  // 2016년 12월부터 2020년까지의 주택용 요금 (받은 엑셀의 요금표와 같은 값)
  const oldRate = k => k >= '2016-12' && k <= '2020-12';
  const RATE16 = () => { const r = clone(E.DEFAULT_RATES), x = r.elec; x.low.rate = [93.3, 187.9, 280.6]; x.low.sup = 709.5; x.high.rate = [78.3, 147.3, 215.6]; x.high.sup = 574.6; x.climate = x.fuel = 0; x.fund = 3.7; return r; };
  function sumXl() {
    const s = xl.r.sheet, g = new Map(); xl.r.units.forEach(u => { const a = +(u.area || 0).toFixed(2); if (a) g.set(a, (g.get(a) || 0) + 1); });
    X.form().sum = { area: +s.area.toFixed(3), home: xl.r.units.length, rows: s.items.filter(i => i.by !== 'own').map(i => [i.n, i.won, i.by]), types: [...g].sort((a, b) => a[0] - b[0]) }; X.form().tab = 'sum'; X.keepForm(); location.hash = 'calc';
  }
  function applyXl() {
    const { units: us, bill: b } = xl.r, k = xl.month, old = reg(), has = f => cnt(us, f) > 0; if (!/^\d{4}-\d\d$/.test(k)) return toast('사용한 달을 골라 주세요');
    const was = { conf: get('fee-config').units ? clone(get('fee-config')) : null, month: !isDemo() && stored(k) ? clone(stored(k)) : null, k }, list = (get('fee-config').units || []).map(u => ({ ...u })), by = new Map(list.map(u => [u.id, u])), ids = new Map();
    for (const u of us) {
      let o = old.has(u.k) ? by.get(old.get(u.k).id) : null; if (!o) { o = { id: u.k, dong: u.d, ho: u.h, area: 0 }; list.push(o); }
      if (u.area > 0) o.area = u.area; if (has('tv')) o.noTV = !(u.tv > 0); ids.set(u.k, o.id);
    }
    setConf({ units: list, ...(has('heat') || has('water') ? { heatOn: true } : {}) });
    const m = clone(month(k)), e = m.elec, fee = {};
    for (const u of us) { const id = ids.get(u.k), v = x => x === null || x === undefined ? '' : String(x); if (has('e')) e.usage[id] = v(u.e); if (has('disc')) (e.discount ||= {})[id] = u.disc ? String(Math.abs(u.disc)) : ''; if (has('heat')) m.heat.heat[id] = v(u.heat); if (has('water')) m.heat.water[id] = v(u.water); if (u.tv > 0) fee[u.tv] = (fee[u.tv] || 0) + 1; }
    const f = Object.entries(fee).sort((x, y) => y[1] - x[1])[0]; if (f) e.tvFee = f[0];
    if (b) { e.bill = String(b.bill); e.totalKwh = String(Math.round(b.kwh)); if (b.ind || b.lamp) e.subBill = String((b.ind || 0) + (b.lamp || 0)); if (b.elev) e.elevBill = String(b.elev); if (b.etc) e.etcBill = String(b.etc); }
    if (oldRate(k) && !m.rates) m.rates = RATE16();
    if (!list.some(u => u.area > 0)) e.commonMethod = 'equal';
    if (!has('e') && !has('heat') && !b) { xl = null; X.render(true); return toast('세대 정보를 저장했습니다'); }
    keep(k, m); undo = was; undo.n = us.length; xl = null; X.form().month = k; X.form().bt = 'out'; X.keepForm(); X.render(); toast('부과표를 만들었습니다');
  }
  function undoXl() {
    const u = undo; undo = null; if (u.conf) put('fee-config', u.conf); else X.drop('fee-config'); if (u.month) put('fee-' + u.k, u.month); else X.drop('fee-' + u.k);
    delete X.form().month; X.form().bt = 'xl'; X.keepForm(); X.render(); toast('올리기 전으로 되돌렸습니다');
  }

  const P = {
    xl() {
      return `<div class="two"><div><h2>엑셀 파일만 올리세요</h2><p>검침 자료나 전기요금 엑셀을 고르면 앱이 세대, 사용량, 면적, 한전 청구액을 찾아 부과표를 만듭니다. 여러 파일을 한꺼번에 골라도 됩니다.</p><label class="go up">엑셀 파일 고르기<input id="x-file" type="file" multiple></label><p class="mut sm" style="margin-top:12px">파일은 이 기기 안에서만 읽습니다. 저장되는 것은 동·호, 면적, 사용량, 할인액 같은 숫자뿐입니다. 엑셀이 없으면 검침 탭과 청구액 탭에 직접 넣어도 됩니다.</p></div><div id="x-out" aria-live="polite">${xlH()}</div></div>`;
    },
    in() {
      const m = month(cur()), e = m.elec, hh = heatOn();
      return `<div class="two"><div><h2>한전 전기요금</h2>${sel('elec', 'mode', '계약방식', m, [['single', '단일계약 (주택용 고압)'], ['combined', '종합계약 (세대 저압 + 공용 일반용)']])}${e.mode === 'combined' ? '' : sel('elec', 'hhRate', '세대에 적용하는 요금', m, [['high', '주택용 고압'], ['low', '주택용 저압']])}<div class="g2">${fld('elec', 'totalKwh', '단지 총 사용량(kWh)', m)}${fld('elec', 'bill', '한전 주택용 청구액(원)', m)}${fld('elec', 'subBill', '산업용·가로등 청구액(원)', m)}${e.mode === 'combined' ? fld('elec', 'commonBill', '공용분 고지액(원)', m) : ''}${fld('elec', 'elevBill', '승강기전기료(원)', m)}${fld('elec', 'tvFee', 'TV 수신료(세대당)', m)}${fld('elec', 'etcBill', '중계기 등 업체 부담(원)', m)}</div>${sel('elec', 'commonMethod', '공동전기 나누는 기준', m, HOW)}${sel('elec', 'elevMethod', '승강기전기 나누는 기준', m, [['equal', '타는 세대 균등'], ['area', '타는 세대 면적 비례']])}</div><div id="b-e" aria-live="polite">${sumE()}</div></div>
      <label class="task opt"><input type="checkbox" id="b-heat" data-heat ${hh ? 'checked' : ''}><span><b>지역난방 단지입니다</b><span>세대마다 가스보일러를 쓰면 꺼 두세요.</span></span></label>
      ${hh ? `<div class="two" style="margin-top:28px"><div><h2>지역난방</h2>${sel('heat', 'plan', '요금제', m, [['single', '단일요금제'], ['seasonal', '계절별 요금제']])}<div class="g2">${fld('heat', 'totalMcal', '단지 열량(Mcal)', m)}${fld('heat', 'bill', '공급사 청구액(원)', m)}${fld('heat', 'area', '계약면적(㎡)', m)}${fld('heat', 'waterFactor', '온수 1㎥당 열량(Mcal)', m)}</div>${sel('heat', 'lossMethod', '열손실 나누는 기준', m, HOW)}<p class="mut sm">계약면적을 비우면 세대 면적 합계를 씁니다. 1Gcal는 1,000Mcal, 1MWh는 약 860Mcal입니다.</p></div><div id="b-h" aria-live="polite">${sumH()}</div></div>` : ''}`;
    },
    read() {
      const o = odd(cur()), hh = heatOn();
      return `<div class="two"><div><h2>검침값 붙여넣기</h2><label class="f">붙여넣을 자료<select id="b-kind"><option value="use">사용량${hh ? ' (전기, 난방, 온수, 할인)' : ' (전기, 할인)'}</option><option value="meter" ${X.form().kind === 'meter' ? 'selected' : ''}>전기 계량기 지침 (전월, 당월)</option></select></label><p>엑셀에서 동, 호, 숫자 칸을 복사해 넣습니다. 한 줄에 한 세대입니다.</p><textarea class="fld" id="b-paste" rows="6" aria-label="검침 자료" placeholder="${hh ? '101 502 312 640 5.2' : '101 502 312'}"></textarea><button class="go" data-bpaste style="margin:12px 0">검침값 넣기</button><p class="mut" id="b-msg" role="status">${esc(msg)}</p></div>
      <div id="b-odd">${oddH(o)}</div></div><h2 style="margin-top:28px">세대별 검침값</h2>${search}<div id="b-list">${listRead('')}</div>`;
    },
    out() {
      const o = compute(cur()), x = pick && explain(pick), chk = (t, b, s) => row(t, `${won(b)} 중 ${won(s)}`) + row('끝전 차액', won(b - s));
      return `${undo ? `<div class="out" style="margin-bottom:24px"><span>엑셀에서 ${num(undo.n)}세대를 읽어 ${say(cur())} 부과표를 만들었습니다.</span><button data-xundo style="margin-top:10px">올리기 전으로 되돌리기</button></div>` : ''}${x ? `<div class="out"><span>${esc(lab(x.r))} ${say(cur())} 사용분</span><span class="big">${won(x.total)}</span></div><table>${x.L.map(l => `<tr><td><b>${l[0]}</b>${l[2] ? `<br><span class="mut sm">${l[2]}</span>` : ''}</td><td>${won(l[1])}</td></tr>`).join('')}</table><div class="row" style="margin:14px 0 32px"><button data-bexp>설명 복사</button><button data-pick="">닫기</button></div>` : ''}
      <h2>세대별 부과표</h2>${tbl([chk('전기 청구액 중 부과', o.elec.billUse + o.elec.subBill - o.elec.etcBill, o.eChargeSum), heatOn() ? chk('난방 청구액 중 부과', o.heat.billUse, o.hChargeSum) : ''])}<div class="row" style="margin:16px 0"><button class="go" data-btsv>엑셀용 표 복사</button><button data-bcsv>CSV 파일 받기</button></div><p>세대를 누르면 금액이 나온 이유를 볼 수 있습니다. 민원 전화가 왔을 때 그대로 읽어 주세요.</p>${search}<div id="b-list">${listOut('')}</div>`;
    },
    hist() {
      const ks = keys().slice(-12), cs = ks.map(k => [k, compute(k)]), bar = f => { const mx = Math.max(1, ...cs.map(c => f(c[1]))); return `<div class="bars">${cs.map(c => `<div><span>${c[0].replace('-', '.')}</span><i style="width:${Math.max(0, f(c[1])) / mx * 100}%"></i><b>${won(f(c[1]))}</b></div>`).join('')}</div>`; };
      const us = conf().units, id = us.some(u => u.id === X.form().hu) ? X.form().hu : us[0]?.id;
      return `${ks.length ? `<div class="two"><div><h2>전기 청구액</h2>${bar(o => o.elec.billUse)}</div><div>${heatOn() ? `<h2>난방 청구액</h2>${bar(o => o.heat.billUse)}` : `<h2>공동전기</h2>${bar(o => o.elec.common)}`}</div></div>` : '<p>저장한 달이 없습니다.</p>'}
      <h2>세대별 추이</h2><label class="f">세대<select id="b-hu">${us.map(u => `<option value="${esc(u.id)}" ${u.id === id ? 'selected' : ''}>${esc(lab(u))}</option>`).join('')}</select></label><table><thead><tr><th scope="col">사용한 달</th><th scope="col">kWh</th><th scope="col">전기</th>${heatOn() ? '<th scope="col">난방</th>' : ''}</tr></thead>${cs.slice().reverse().map(([k, o]) => { const r = o.rows.find(r => r.id === id); return r ? `<tr><td><button class="lk" data-goto="${k}">${k.replace('-', '.')}</button></td><td>${num(r.kwh, 1)}</td><td>${won(r.eTotal)}</td>${heatOn() ? `<td>${won(r.hTotal)}</td>` : ''}</tr>` : ''; }).join('')}</table>`;
    },
    unit() {
      const c = get('fee-config'), us = c.units || [];
      return `<div class="two"><div><h2>우리 단지 세대</h2><p>한 줄에 동, 호, 관리비 부과 면적을 씁니다. 승강기전기를 안 내면 뒤에 승강기제외, TV 수신료가 없으면 TV없음을 붙입니다. 입주자 이름은 넣지 마세요.</p><textarea class="fld" id="b-units" rows="10" aria-label="세대 목록" placeholder="101 101 84.97 승강기제외&#10;101 201 84.97&#10;101 202 59.92 TV없음">${esc(us.map(u => `${u.dong} ${u.ho} ${u.area}${u.noElev ? ' 승강기제외' : ''}${u.noTV ? ' TV없음' : ''}`).join('\n'))}</textarea><button class="go" data-bunits style="margin:12px 0">세대 목록 저장</button><p class="mut" id="b-msg" role="status">${esc(msg)}</p>
      <label class="task opt"><input type="checkbox" id="b-1f" data-1f ${c.elevSkip1F !== false ? 'checked' : ''}><span><b>1층은 승강기전기에서 빼기</b><span>관리규약을 확인하고 정하세요.</span></span></label><label class="f" style="margin-top:16px">부과 끝수<select id="b-round">${[['round10', '10원 단위 반올림'], ['floor10', '10원 미만 버림'], ['won', '1원 단위']].map(x => `<option value="${x[0]}" ${(c.roundMode || 'round10') === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label></div>
      <div><h2 class="m2">전에 쓰던 부과 앱 자료 가져오기</h2><ol><li>전에 만든 부과 앱에서 세대 등록 화면을 엽니다.</li><li>백업 내용 복사를 누릅니다.</li><li>아래 칸에 붙여 넣고 가져오기를 누릅니다.</li></ol><label class="f" style="margin-top:12px">백업 내용<textarea id="b-restore" rows="3"></textarea></label><label class="f">또는 백업 파일<input id="b-file" type="file" accept=".json,application/json,text/plain"></label><button data-brestore>가져오기</button>${aptfee() ? '<button data-baptfee>이 휴대폰의 부과 앱에서 바로 가져오기</button>' : ''}
      ${isDemo() ? '' : '<h2 style="margin-top:32px">백업</h2><p>한 달에 한 번 부과를 마친 뒤 따로 보관하세요.</p><div class="row"><button data-bbak>백업 복사</button><button data-bbakf>백업 파일 받기</button></div>'}</div></div>`;
    },
    rate() { return `<p>${say(cur())} 사용분에 쓰는 단가입니다. 고치면 이 달과 그 뒤 달에만 적용되고, 지난 달 부과액은 바뀌지 않습니다. 연료비조정단가는 석 달마다 확인하세요.</p><div class="two"><div><h2>한전 주택용</h2>${RE.map(r => rf('elec', r)).join('')}</div><div>${heatOn() ? `<h2>지역난방</h2>${RH.map(r => rf('heat', r)).join('')}<p class="mut sm">한국지역난방공사 2024년 7월 단가입니다. 다른 공급사는 청구서 단가로 바꾸세요.</p>` : ''}<button data-brate>기본 단가로 되돌리기</button></div></div>`; }
  };
  const oddH = o => `<h2>다시 확인할 세대 ${o.length}건</h2>${o.slice(0, 30).map(r => `<div class="ci"><h3>${esc(r[0])} ${r[1]} ${r[3]}</h3><span class="mut">지난달 ${r[2]}</span><div class="fix" style="margin:0">${r[4]}</div></div>`).join('') || '<p>눈에 띄는 세대가 없습니다.</p>'}${o.length > 30 ? `<p>외 ${o.length - 30}건</p>` : ''}`;
  const tab = () => P[X.form().bt] ? X.form().bt : 'xl';
  const upd = () => { if ($('#b-e')) $('#b-e').innerHTML = sumE(); if ($('#b-h')) $('#b-h').innerHTML = sumH(); if ($('#b-odd')) $('#b-odd').innerHTML = oddH(odd(cur())); };
  const list = () => { const q = $('#b-q')?.value; $('#b-list').innerHTML = tab() === 'read' ? listRead(q) : listOut(q); };

  // 계약방식 비교 계산기에 넘길 이 달의 자료
  function forContract() {
    const k = cur(), o = compute(k), e = o.elec, R = rates(k).elec; if (!(e.totalKwh > e.kwhSum && e.kwhSum > 0)) return null;
    const sum = t => o.rows.reduce((a, r) => a + E.elecBill(r.kwh, t, o.month, R).total, 0);
    return { use: e.kwhSum, common: e.totalKwh - e.kwhSum, n: o.n, month: o.month, low: sum('low'), high: sum('high'), demo: isDemo() };
  }

  return {
    forContract,
    view() {
      const t = tab(), h = P[t]();
      return `<section class="band b"><div class="in"><h1>전기·난방 부과</h1><div class="row" style="margin-top:12px" ${t === 'xl' ? 'hidden' : ''}><label class="f" style="margin:0">사용한 달<input id="b-month" type="month" value="${cur()}" ${isDemo() ? 'disabled' : ''}></label><p class="mut sm" style="margin:0;flex:1 1 220px">고지서가 12월분이어도 11월에 쓴 전기면 11월을 고릅니다. 누진 구간과 난방 단가가 이 달을 따릅니다.</p></div><div class="seg" role="group" aria-label="부과 단계">${TABS.map(([k, x]) => `<button data-bt="${k}" aria-pressed="${k === t}">${x}</button>`).join('')}</div></div></section>
      ${isDemo() && t !== 'unit' && t !== 'xl' ? '<section class="band y" style="padding-block:16px"><div class="in row"><span style="flex:1 1 240px">지금은 20세대 예시 자료입니다. 바꾼 숫자는 저장되지 않습니다.</span><button data-bt="unit">우리 단지 등록하기</button></div></section>' : ''}<section class="band"><div class="in">${h}<p class="mut sm" id="sync" style="margin-top:24px">${isDemo() ? '' : S.state}</p></div></section>`;
    },
    click(b, ev) {
      const d = b.dataset;
      if (d.bt) { X.form().bt = d.bt; X.keepForm(); pick = null; msg = ''; sure = 0; shown = 40; X.render(true); }
      else if ('pick' in d) { pick = d.pick || null; X.render(!pick); }
      else if ('bmore' in d) { shown += 40; list(); }
      else if (d.goto) { if (!isDemo()) X.form().month = d.goto; X.form().bt = 'in'; X.keepForm(); X.render(); }
      else if ('bpaste' in d) { const t = $('#b-paste').value; if (!t.trim()) toast('검침 자료를 붙여 넣어 주세요'); else { pasteRead(t, $('#b-kind').value); X.render(true); } }
      else if ('xapply' in d) applyXl();
      else if ('xsum' in d) sumXl();
      else if ('xpay' in d) { const n = X.office().took(xl.r.pays); xl = null; location.hash = 'pay'; toast(`${n}건을 새로 넣었습니다`); }
      else if ('xbiz' in d) { const n = X.biz().add(xl.r.vendors); xl = null; location.hash = 'biz'; toast(`${n}건을 새로 넣었습니다`); }
      else if ('xundo' in d) undoXl();
      else if ('bunits' in d) saveUnits($('#b-units').value);
      else if ('baptfee' in d) restore(aptfee());
      else if ('brestore' in d) restore($('#b-restore').value);
      else if ('btsv' in d) X.copy(sheet().map(r => r.join('\t')).join('\n'));
      else if ('bcsv' in d) file(`부과표_${cur()}.csv`, '\ufeff' + sheet().map(r => r.join(',')).join('\r\n'));
      else if ('bbak' in d) X.copy(backup());
      else if ('bbakf' in d) file(`부과자료_백업_${ym(new Date())}.json`, backup());
      else if ('bexp' in d) { const x = explain(pick); X.copy(`${lab(x.r)} ${say(cur())} 사용분\n${x.L.map(l => `- ${l[0]} ${won(l[1])}${l[2] ? ` (${l[2]})` : ''}`).join('\n')}\n합계 ${won(x.total)}`); }
      else if ('brate' in d) { const m = month(cur()); m.rates = clone(E.DEFAULT_RATES); keep(cur(), m); X.render(true); toast('기본 단가로 되돌렸습니다'); }
      else return false;
      return true;
    },
    input(t) {
      const d = t.dataset;
      if (d.b && t.tagName === 'INPUT') { const [g, f] = d.b.split('.'), k = cur(), m = month(k); m[g][f] = t.value.replace(/,/g, ''); keep(k, m); upd(); }
      else if (d.rd) { const [g, f] = d.rd.split('.'), k = cur(), m = month(k); (m[g][f] ||= {})[d.u] = t.value.replace(/,/g, '').trim(); keep(k, m); }
      else if (d.rt) { const v = n(t.value); if (t.value.trim() === '' || !isFinite(Number(t.value))) return true; const k = cur(), m = month(k), p = d.rt.split('.'); m.rates = clone(m.rates ? rates(k) : rates(k)); const l = p.pop(), o = p.reduce((a, x) => a[x], m.rates); d.i ? o[l][+d.i] = v : o[l] = v; keep(k, m); }
      else if ('bq' in d) { shown = 40; list(); }
      else if (/^b-(paste|units|restore)$/.test(t.id)) sure = 0;
      else return false;
      return true;
    },
    change(t) {
      const d = t.dataset;
      if (t.id === 'b-month') { if (/^\d{4}-\d\d$/.test(t.value)) { X.form().month = t.value; X.keepForm(); pick = null; msg = ''; X.render(true); } }
      else if (d.b && t.tagName === 'SELECT') { const [g, f] = d.b.split('.'), k = cur(), m = month(k); m[g][f] = t.value; keep(k, m); f === 'mode' ? X.render(true) : upd(); }
      else if (d.rd) upd();
      else if (t.id === 'x-file') openFiles(t.files);
      else if (t.id === 'x-month') { if (/^\d{4}-\d\d$/.test(t.value)) { xl.month = t.value; xl.found = true; X.render(true); } }
      else if (t.id === 'x-sheet' || d.xf) {
        const mn = xl.r.main; xl.fix ||= { si: mn?.si ?? 0, m: { ...mn?.m }, mul: mn?.mul }; if (d.xf) t.value === '' ? delete xl.fix.m[d.xf] : xl.fix.m[d.xf] = +t.value; else { const g = Excel.tables(xl.sheets[+t.value], +t.value)[0]; xl.fix = { si: +t.value, m: { ...g?.m }, mul: g?.mul }; }
        const r = Excel.analyze(xl.sheets, xl.fix); xl.r = r; X.render(true); document.querySelectorAll('#x-out details').forEach(q => q.open = true);
      }
      else if ('heat' in d) { if (isDemo()) demo.conf.heatOn = t.checked; else setConf({ heatOn: t.checked }); X.render(true); }
      else if ('1f' in d) setConf({ elevSkip1F: t.checked });
      else if (t.id === 'b-round') setConf({ roundMode: t.value });
      else if (t.id === 'b-kind') { X.form().kind = t.value; X.keepForm(); }
      else if (t.id === 'b-hu') { X.form().hu = t.value; X.keepForm(); X.render(true); }
      else if (t.id === 'b-file') t.files[0]?.text().then(x => { $('#b-restore').value = x; restore(x); });
      else return false;
      return true;
    }
  };
};
