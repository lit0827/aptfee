// 엑셀 파일에서 세대, 검침값, 한전 청구액을 찾아냅니다. 파일은 이 기기 안에서만 읽고 밖으로 보내지 않습니다.
const Excel = {
  FIELDS: [['dong', '동'], ['ho', '호'], ['ep', '전기 전월 지침'], ['ec', '전기 당월 지침'], ['eu', '전기 사용량'], ['area', '면적'], ['tv', 'TV 수신료'], ['disc', '전기 할인액'], ['hp', '난방 전월 지침'], ['hc', '난방 당월 지침'], ['hu', '난방 사용량'], ['wp', '온수 전월 지침'], ['wc', '온수 당월 지침'], ['wu', '온수 사용량']],
  lib: null,
  load() {
    return Excel.lib ||= new Promise((ok, no) => { if (window.XLSX) return ok(window.XLSX); const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => { Excel.lib = null; no(new Error('lib')); }; document.head.append(s); });
  },
  // 파일 내용을 시트별 표로 바꿉니다
  sheets(buf, name, XLSX) {
    const b = new Uint8Array(buf), head = String.fromCharCode(...b.slice(0, 5));
    if (head === '%PDF-' || (b[0] === 0xff && b[1] === 0xd8) || head.slice(1, 4) === 'PNG' || /\.(hwp|hwpx|pdf|docx?|jpe?g|png)$/i.test(name)) throw new Error('kind');
    const bin = (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf) || (b[0] === 9 && b[1] < 16); let wb;
    if (bin) wb = XLSX.read(b, { type: 'array', cellFormula: false, cellHTML: false, cellText: false, dense: true });
    else { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('euc-kr').decode(b); } wb = XLSX.read(t, { type: 'string', raw: true, dense: true }); }
    return wb.SheetNames.map(n => {
      const ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return null;
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: { s: { r: 0, c: 0 }, e: XLSX.utils.decode_range(ws['!ref']).e } });
      for (const { s, e } of ws['!merges'] || []) { const v = rows[s.r]?.[s.c]; if (v == null || (e.r - s.r) * (e.c - s.c) > 5000) continue; for (let r = s.r; r <= e.r; r++) for (let c = s.c; c <= e.c; c++) if (rows[r]) rows[r][c] ??= v; }
      return { name: n, file: name, rows: Array.from(rows, r => Array.from(r || [], v => v ?? null)) };
    }).filter(Boolean);
  },
  num(v) { if (typeof v === 'number') return isFinite(v) ? v : null; if (v == null) return null; const t = String(v).replace(/[,\s원]|kWh|㎡|m2|Mcal/gi, ''); return /^-?\d+(\.\d+)?$/.test(t) ? +t : null; },
  dong(v) { return String(v ?? '').trim().replace(/동$/, '').replace(/^0+(?=\d)/, '').replace(/\s+/g, ''); },
  // 한 줄의 동과 호. 호가 숫자가 아니면 합계 줄로 보고 건너뜁니다
  key(row, m, last) {
    let d = m.dong == null ? '' : Excel.dong(row[m.dong]), h = String(row[m.ho] ?? '').trim();
    const x = h.match(/^(\w+)\s*(?:동|[-_/]|\s)\s*(\w+)\s*호?$/); if (x) { d = Excel.dong(x[1]); h = x[2]; }
    h = h.replace(/호$/, '').replace(/^0+(?=\d)/, ''); if (!/^[A-Za-z]?\d{1,5}$/.test(h)) return null;
    if (!d) d = m.dong == null && !x ? '1' : last; if (!d || /계$/.test(d)) return null;
    return { d, h, k: d + '-' + h };
  },
  field(own, up) {
    const t = String(own ?? '').replace(/\s/g, ''), a = String(up ?? '').replace(/\s/g, ''), all = (a.length <= 12 ? a : '') + t;
    if (!t || t.length > 24) return null;
    if (/TV|수신료/i.test(t)) return /면제|검산|제외/.test(t) ? null : 'tv';
    if (/할인|감면/.test(t)) return /율|내역|구분|적용|전$/.test(t) ? null : 'disc';
    if (/요금|금액|단가|원\)|평균|대비|공용|검산|비교|전년|누적/.test(t) || /수도|냉수|상수|가스/.test(all)) return null;
    if (/면적|평형|㎡/.test(t)) return 'area';
    const g = /온수|급탕/.test(all) ? 'w' : /난방|열량|Mcal|Gcal/i.test(all) ? 'h' : 'e';
    if (/사용량|검침량|kwh/i.test(t)) return /전월|전회|직전/.test(t) ? null : g + 'u';
    if (/^(전월|전회|이전|전지침)/.test(t)) return g + 'p';
    if (/^(당월|금월|현월|금회|당회|현재|현지침)/.test(t)) return g + 'c';
    return /^(전기|난방|온수|급탕)(량)?(\(.*\))?$/.test(t) ? g + 'u' : null;
  },
  // 시트 안에서 "동, 호" 머리글이 있는 표를 모두 찾습니다
  tables(sheet, si) {
    const out = [], R = sheet.rows, norm = v => String(v ?? '').replace(/[\s.·,/()-]/g, '');
    const HO = /^(호|호수|호실|호번호|동호|동호수|세대|세대번호|동호번호)$/, DO = /^(동|동명|동번호)$/;
    for (let r = 0; r < Math.min(R.length, 80); r++) {
      const row = R[r] || [], hos = row.map((v, c) => HO.test(norm(v)) ? c : -1).filter(c => c >= 0); if (!hos.length || hos.length > 12) continue;
      // 머리글이 두 줄이면 아랫줄에서 전월, 당월, 사용량을 읽고 윗줄에서 전기, 난방을 읽습니다
      const nx = R[r + 1] || [], ho0 = hos[0], two = (nx[ho0] == null || nx[ho0] === '' || nx[ho0] === row[ho0]) && nx.some((v, c) => c > ho0 && v !== row[c] && Excel.field(v, '')); let fill = null;
      const lab = two ? nx : row, up = two ? row.map(v => v == null || v === '' ? fill : fill = v) : R[r - 1] || [];
      const start = hos.map(c => { for (let i = c - 1; i >= Math.max(0, c - 3); i--) if (DO.test(norm(row[i]))) return i; return c; });
      hos.forEach((ho, i) => {
        const m = { dong: start[i] < ho ? start[i] : null, ho }, mul = {}, end = hos.slice(i + 1).map((_, j) => start[i + 1 + j]).find(x => x > ho) ?? row.length;
        for (let c = ho + 1; c < end; c++) { const f = Excel.field(lab[c] ?? row[c], lab[c] === row[c] ? '' : up[c]); if (!f || m[f] != null) continue; if (f === 'disc' && !R.slice(r + 1 + two).some(x => Excel.num(x?.[c]))) continue; m[f] = c; if (f[0] === 'h') { const t = String(lab[c]) + (up[c] ?? ''); mul.h = /MWh/i.test(t) ? 860 : /Gcal/i.test(t) ? 1000 : mul.h || 1; } }
        // 전용, 공용, 주차장을 나눠 적은 표는 모두 더한 칸이 관리비 부과 면적입니다
        const full = [...Array(end)].map((_, c) => c).filter(c => c > ho && /^(계약면적|관리면적|부과면적|합계|계)$/.test(norm(lab[c] ?? row[c]))).at(-1); if (full != null && [...Array(end)].some((_, c) => c > ho && c < full && /주차장|기타공용|공급면적/.test(norm(lab[c] ?? row[c])))) m.area = full;
        const t = { si, from: r + 1 + two, m, mul }; t.data = Excel.read(sheet, t); if (t.data.size >= 2) out.push(t);
      });
    }
    return out;
  },
  // 머리글이 없는 표: 첫 두 칸이 동과 호이고 나머지가 숫자
  bare(sheet, si) {
    const R = sheet.rows.filter(r => r?.some(v => v != null)), w = Math.max(0, ...R.slice(0, 50).map(r => r.length));
    for (let c = 0; c < Math.min(w, 4); c++) {
      const ok = R.filter(r => /^0*\d{3,4}동?$/.test(String(r[c] ?? '').trim()) && /^0*\d{3,4}호?$/.test(String(r[c + 1] ?? '').trim())); if (ok.length < 2 || ok.length < R.length * .7 || new Set(ok.map(r => r[c] + '-' + r[c + 1])).size < ok.length * .95) continue;
      const cols = []; for (let i = c + 2; i < w; i++) if (ok.filter(r => Excel.num(r[i]) !== null).length > ok.length * .8) cols.push(i); if (!cols.length) continue;
      const [a, b] = cols, m = { dong: c, ho: c + 1 }; if (b != null && ok.filter(r => Excel.num(r[b]) >= Excel.num(r[a])).length > ok.length * .95 && ok.some(r => Excel.num(r[a]) > 1000)) { m.ep = a; m.ec = b; } else m.eu = a;
      const t = { si, from: 0, m, mul: {}, guess: true }; t.data = Excel.read(sheet, t); return [t];
    }
    return [];
  },
  read(sheet, t) {
    const map = new Map(), { m, mul } = t; let last = '';
    for (const row of sheet.rows.slice(t.from)) {
      if (!row) continue; const k = Excel.key(row, m, last); if (!k) continue; last = k.d; if (map.has(k.k)) continue;
      const v = f => m[f] == null ? null : Excel.num(row[m[f]]), o = { ...k, area: v('area'), tv: v('tv'), disc: v('disc') };
      for (const g of 'ehw') { const p = v(g + 'p'), c = v(g + 'c'); let u = v(g + 'u'); if (u === null && p !== null && c !== null) u = c - p; if (u !== null && u < 0) { o.back = true; u = null; } if (u !== null) u = +(u * (g === 'h' ? mul.h || 1 : 1)).toFixed(3); o[{ e: 'e', h: 'heat', w: 'water' }[g]] = u; }
      if (!o.area && !o.e && !o.heat && m.eu != null) continue; // 자리만 잡아 둔 빈 줄
      map.set(k.k, o);
    }
    return map;
  },
  // 관리비 조정명세서: 호가 가로로, 항목이 세로로 놓인 표
  cross(sheet, si) {
    const data = new Map(), items = new Map(), clean = v => String(v ?? '').replace(/\s/g, ''); let col = [], tot = null, d = '1', row = null, cw = false, total = null;
    for (const r of sheet.rows) {
      const c0 = r.findIndex(v => clean(v)), t = clean(r[c0]); if (c0 < 0) continue;
      const dm = t.match(/^(\w+)동$/); if (dm && r.length > 3) d = Excel.dong(dm[1]);
      if (/^(동호|동호수|호수|호실)$/.test(t)) { col = []; tot = null; const seen = new Set(); r.forEach((v, c) => { if (c <= c0) return; const x = clean(v), m = x.match(/^(\d{3,5})호?(\(.*\))?$/); if (m && !seen.has(m[1])) { seen.add(m[1]); const k = d + '-' + m[1]; if (!data.has(k)) data.set(k, { d, h: m[1], k, area: null, tv: null, disc: null, e: 0, heat: null, water: null }); col.push([c, data.get(k)]); } else if (/^(전체합계|총합계|합계)$/.test(x)) tot = c; }); if (col.length < 2 && tot === null) col = []; continue; }
      if (!col.length && tot === null) continue;
      const f = /^면적/.test(t) ? 'area' : /^전기사용량/.test(t) ? 'e' : /^(온수|급탕)사용량/.test(t) ? 'water' : /^난방사용량/.test(t) ? 'heat' : null;
      if (f) { col.forEach(([c, o]) => { const v = Excel.num(r[c]); if (v !== null) { o[f] = v; if (f === 'water') cw = true; } }); if (f === 'area' && tot !== null) total = Excel.num(r[tot]); continue; }
      if (/^(공급가액|부가세|비과세|면세|당월|할인|미납|납기|자동이체|입주일|성명|연체|.*사용량)/.test(t)) continue;
      const n = t.replace(/\((과|비).*$/, ''), g = items.get(n) || { n, sum: 0, tot: 0, v: [] }; col.forEach(([c, o]) => { const v = Excel.num(r[c]); if (v) { g.sum += v; g.v.push([o, v]); } }); if (tot !== null) g.tot += Excel.num(r[tot]) || 0; items.set(n, g);
    }
    if (data.size < 2 || !items.size) return null;
    // 금액이 면적을 따라가면 면적, 모두 같으면 세대로 나눈 항목입니다
    const list = [...items.values()].filter(g => g.sum || g.tot).map(g => { const u = new Map(); g.v.forEach(([o, v]) => u.set(o, (u.get(o) || 0) + v)); const x = [...u].filter(([o]) => o.area), won = x.map(y => y[1]).sort((a, b) => a - b), mid = won[won.length >> 1], ra = x.map(([o, v]) => v / o.area).sort((a, b) => a - b), mr = ra[ra.length >> 1], near = (a, m, e) => a.filter(v => Math.abs(v - m) <= m * e).length / (a.length || 1);
      const own = /^세대|TV|가수금|중간관리비|인터넷/.test(g.n) || x.length < data.size * .6; return { n: g.n, won: g.tot || g.sum, by: own ? 'own' : near(won, mid, .001) > .9 && near(ra, mr, .03) < .995 ? 'h' : 'a' }; });
    if (!cw) data.forEach(o => o.water = null); const hasE = [...data.values()].some(o => o.e > 0); if (!hasE) data.forEach(o => o.e = null);
    const sum = [...data.values()].reduce((a, o) => a + (o.area || 0), 0); return { si, from: 0, m: {}, mul: {}, data, items: list, area: total || sum, sum };
  },
  // 지출결의서: 계정과목, 적요, 금액 표와 한 건짜리 결의서
  pays(sheets) {
    const sq = v => String(v ?? '').replace(/\s/g, ''), cl = v => String(v ?? '').replace(/\s+/g, ' ').trim(), pad = v => String(v).padStart(2, '0'), docs = [];
    const day = v => { if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`; if (typeof v === 'number' && v > 36500 && v < 60000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return d.toISOString().slice(0, 10); } const m = cl(v).match(/(20\d\d)\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : ''; };
    const accs = a => { const t = sq(a).replace(/\(.*|외$/g, '').split('/')[0]; return ({ 건물보험료: '보험료', 일반사무용품비: '사무용품비', 관리용품소모품: '관리용품소모품비', 공기구: '공기구비', 공기구비품: '공기구비', 전기요금: '전기료', 수도요금: '수도료', 가스요금: '가스료' })[t] || t; };
    for (const s of sheets) {
      const R = s.rows.slice(0, 200); if (!R.slice(0, 8).some(r => r.some(v => /지출결의서/.test(sq(v))))) continue;
      const near = re => { for (const r of R.slice(0, 12)) { const c = r.findIndex(v => re.test(sq(v))); if (c >= 0) for (const v of r.slice(c + 1)) { const d = day(v); if (d) return d; } } return ''; };
      const date = near(/^지출일자/) || near(/^(작성일자|작성일|일자)/), out = [];
      const h = R.findIndex(r => r.some(v => sq(v) === '적요') && r.some(v => sq(v) === '금액'));
      if (h >= 0) {
        const at = re => R[h].findIndex(v => re.test(sq(v))), ct = at(/^적요$/), cm = at(/^금액$/), ca = at(/^(계정과목|항목)$/), co = at(/^(거래처명?|내용|업체명?)$/); let acc = '', t = '';
        for (const r of R.slice(h + 1)) {
          const row = r.map(sq); if (row.some(v => /^(합계|미지[급금]금?총계)$/.test(v))) break; if (row.some(v => /^소계$/.test(v)) || row.some(v => /미지급내역/.test(v))) { acc = t = ''; continue; }
          if (ca >= 0 && row[ca]) { acc = accs(r[ca]); t = ''; } if (row[ct]) t = cl(r[ct]); const amt = Excel.num(r[cm]); if (/^예금/.test(acc) || !(amt > 0) || !t) continue;
          const rest = r.slice(co < 0 ? cm + 1 : co + 1).map(cl).join(' '), to = co >= 0 && !/^\d+$/.test(row[co] || '') ? cl(r[co]) : '', dm = rest.match(/(\d{1,2})\s*\/\s*(\d{1,2})/), y = +(date || '').slice(0, 4), due = dm && y && +dm[1] <= 12 ? `${y + (+dm[1] < +date.slice(5, 7) - 6 ? 1 : 0)}-${pad(dm[1])}-${pad(Math.min(+dm[2], new Date(y, +dm[1], 0).getDate()))}` : '';
          out.push({ t: t.slice(0, 60), amt, acc: acc || '잡비', to: acc === '가수금' ? '' : to.slice(0, 30), due, how: /자동이체/.test(rest) ? '자동이체' : /고지서|지로|〃/.test(rest) ? '고지서 납부' : '계좌이체' });
        }
      } else {
        const val = re => { for (const r of R.slice(0, 16)) { const c = r.findIndex(v => re.test(sq(v))); if (c >= 0) { const v = r.slice(c + 1).find(v => sq(v) && sq(v) !== sq(r[c])); if (v != null) return v; } } return ''; };
        const amt = Excel.num(String(val(/지출금액/)).replace(/[^\d.-]/g, '')), t = cl(val(/^지출내역$/)) || cl(val(/지출내역:?$/)); if (amt > 0 && t) out.push({ t: t.slice(0, 60), amt, acc: accs(val(/^계정과목$/)) || '잡비', to: cl(val(/지급처/)).slice(0, 30), due: '', how: sq(val(/지급방법/)).match(/카드|현금/)?.[0] || '계좌이체', slip: 1 });
      }
      if (out.length) docs.push({ date, out });
    }
    docs.sort((a, b) => a.date.localeCompare(b.date)); const last = docs.filter(d => !d.out[0].slip).at(-1), all = new Map();
    docs.forEach(d => d.out.forEach(p => { const k = [p.t.replace(/\s/g, ''), p.amt, p.slip ? d.date : ''].join('|'), o = all.get(k), st = d === last ? 1 : 2; all.set(k, o ? { ...o, st, due: p.due || o.due } : { ...p, date: d.date, st }); }));
    return [...all.values()];
  },
  // 업체 주소록과 계약 현황
  vendors(sheets) {
    const out = new Map(), cl = v => String(v ?? '').replace(/\s+/g, ' ').trim(), sq = v => cl(v).replace(/\s/g, ''), pad = v => String(v).padStart(2, '0');
    const day = (t, end) => { const m = cl(t).match(/(20\d\d)\s*[.\-/년]\s*(\d{1,2})(?:\s*[.\-/월]\s*(\d{1,2}))?/); if (!m || +m[2] < 1 || +m[2] > 12) return ''; const last = new Date(+m[1], +m[2], 0).getDate(); return `${m[1]}-${pad(m[2])}-${pad(m[3] ? Math.min(+m[3], last) : end ? last : 1)}`; };
    for (const s of sheets) for (let r = 0; r < Math.min(s.rows.length, 20); r++) {
      const T = s.rows[r].map(sq), at = re => T.findIndex(t => t.length < 16 && re.test(t)), n = at(/^(업체명|업체|상호|상호명|회사명|거래처|거래처명)$/); if (n < 0) continue;
      const job = at(/공정|분야|업무|내용|품목|업종/), who = at(/담당자|성명/), won = at(/금액|계약금/), memo = at(/비고|메모/), term = at(/계약기간|기간/), sd = at(/시작일|계약일/), ed = at(/만료일|종료일/), fax = T.map((t, c) => /팩스|FAX/i.test(t) ? c : -1); let last = '';
      for (const x of s.rows.slice(r + 1)) {
        const job1 = job < 0 ? '' : cl(x[job]), tels = [...new Set(x.flatMap((v, c) => fax.includes(c) || c === n ? [] : cl(v).match(/(?<!\d)(?:01\d-?\d{3,4}-?\d{4}|0\d{1,3}-\d{3,4}-\d{4}|1\d{3}-\d{4})(?!\d)/g) || []))], tm = term < 0 ? [] : cl(x[term]).split(/~|∼|-(?=\s*20\d\d)/), start = day(sd >= 0 ? x[sd] : tm[0]), end = day(ed >= 0 ? x[ed] : tm[1], true);
        const nm = cl(x[n]); if (/^(합계|소계|업체명|상호)$/.test(sq(nm))) continue; if (!nm && !(end || (job1 && tels.length))) continue; const name = nm || last; if (!name || name.length > 40) continue; last = name;
        const w = who < 0 ? '' : cl(x[who]), b = { n: name, job: job1.slice(0, 60), who: /\d{4}/.test(w) ? '' : w.slice(0, 20), tel: tels.slice(0, 3).join(', '), start, end, won: won < 0 ? '' : typeof x[won] === 'number' ? x[won].toLocaleString() + '원' : cl(x[won]).slice(0, 30), memo: memo < 0 ? '' : cl(x[memo]).slice(0, 80) };
        const k = [b.n, b.job, b.start, b.start || b.end ? '' : b.who].join('|'), o = out.get(k); if (!o || (b.tel.length > o.tel.length)) out.set(k, b);
      }
      break;
    }
    return [...out.values()];
  },
  have(t, f) { let n = 0; t.data.forEach(o => { if (o[f] !== null && (f !== 'area' || o.area > 0) && (f !== 'disc' || o.disc)) n++; }); return n; },
  // 한전 고지 내역: 사용량과 금액 칸이 함께 있는 표
  bill(sheets) {
    let best = { n: 0 };
    for (const s of sheets) for (let r = 0; r < Math.min(s.rows.length, 250); r++) {
      const row = s.rows[r] || [], T = row.map(v => String(v ?? '').replace(/\s/g, '')), cu = T.findIndex(t => t.length < 14 && /^(당월)?사용량|kwh/i.test(t)), cw = T.findIndex(t => t.length < 14 && /^(한전)?(청구|고지|부과)?(금액|요금)/.test(t)); if (cu < 1 || cw < 1) continue;
      const g = { n: 0, sheet: s.name }, first = Math.min(cu, cw), seen = new Set();
      for (const x of s.rows.slice(r + 1, r + 45)) {
        const l = (x || []).slice(0, first).filter(v => typeof v === 'string').join('').replace(/\s/g, ''), won = Excel.num(x?.[cw]), kwh = Excel.num(x?.[cu]); if (!l || !won || seen.has(l)) continue; seen.add(l);
        if (/합계|총계|비교|종합계약/.test(l)) continue;
        if (/산업용/.test(l)) { if (!g.ind) { g.ind = won; g.n++; } } else if (/가로등/.test(l)) { if (!g.lamp) { g.lamp = won; g.n++; } }
        else if (/승강기|엘리베이터/.test(l)) { if (!g.elev) { g.elev = won; g.n++; } }
        else if (/SK|KT|LG|유플러스|브로드|통신|중계기/i.test(l) && !/전기차/.test(l)) { g.etc = (g.etc || 0) + won; g.n++; }
        else if (/주택용/.test(l) && !g.bill && kwh > 0) { g.bill = won; g.kwh = kwh; g.n += 2; }
      }
      if (g.bill && g.n > best.n) best = g;
    }
    return best.n ? best : null;
  },
  when(sheets) {
    let y, m;
    for (const s of sheets) for (const row of s.rows.slice(0, 30)) { const t = (row || []).slice(0, 12).filter(v => v != null).map(String).join(' '); let x = t.match(/(20\d\d)\s*[년.\-/]\s*(\d{1,2})\s*월/); if (x && +x[2] <= 12) return `${x[1]}-${x[2].padStart(2, '0')}`; if (!y && (x = t.match(/년도?\s+(20\d\d)\b/))) y = x[1]; if (y && !m && (x = t.match(/월분?\s+(\d{1,2})\b/)) && +x[1] >= 1 && +x[1] <= 12) m = x[1]; if (y && m) return `${y}-${m.padStart(2, '0')}`; }
    const f = sheets[0]?.file.match(/(20\d\d)[^\d]{0,3}(0[1-9]|1[0-2]|[1-9](?!\d))/); return f ? `${f[1]}-${f[2].padStart(2, '0')}` : null;
  },
  // 여러 표를 세대별로 합칩니다. fix를 주면 그 칸 배치를 우선합니다
  analyze(sheets, fix) {
    const pays = fix ? [] : Excel.pays(sheets); if (pays.length) return { units: [], main: null, from: {}, sheet: null, vendors: [], pays, bill: Excel.bill([]), month: null };
    let ts = sheets.flatMap((s, i) => Excel.tables(s, i)); const cr = sheets.map((s, i) => Excel.cross(s, i)).filter(Boolean); ts.push(...cr); if (!ts.length) ts = sheets.flatMap((s, i) => Excel.bare(s, i));
    const pickBy = f => ts.reduce((b, t) => Excel.have(t, f) > (b ? Excel.have(b, f) : 0) ? t : b, null);
    let main = pickBy('e') || pickBy('heat') || pickBy('area') || ts[0] || null;
    if (fix) { main = { ...fix, from: 0, mul: fix.mul || {} }; main.data = main.m.ho == null ? new Map() : Excel.read(sheets[main.si], main); }
    const units = new Map(), from = {}; if (main) main.data.forEach((o, k) => units.set(k, { ...o }));
    if (main) for (const f of ['e', 'heat', 'water', 'area', 'tv', 'disc']) {
      if (Excel.have(main, f)) { from[f] = main; continue; }
      const c = ts.filter(t => t !== main && (f === 'area' || !Excel.have(t, 'e') || !Excel.have(main, 'e') || [...t.data].filter(([k, o]) => units.get(k)?.e === o.e).length > t.data.size * .9)).map(t => [t, [...t.data.keys()].filter(k => units.has(k) && t.data.get(k)[f] !== null && (f !== 'area' || t.data.get(k).area > 0)).length]).sort((a, b) => b[1] - a[1])[0];
      if (c?.[1]) { from[f] = c[0]; units.forEach((o, k) => { const v = c[0].data.get(k)?.[f]; if (v != null) o[f] = v; }); }
    }
    return { units: [...units.values()], main, from, pays, sheet: cr[0] || null, vendors: units.size ? [] : Excel.vendors(sheets), bill: Excel.bill(sheets), month: Excel.when(sheets) };
  }
};
if (typeof module !== 'undefined') module.exports = Excel;
