// 사무: 지출, 민원·작업, 업무일지와 주간 보고
const ACC = [
  ['가수금', /착오|잘못 ?입금|이중|중복|환불|가수/], ['관리용역비', /용역비|위탁|인건비/], ['전기료', /전기(요금|료|세)/], ['수도료', /수도(요금|료)|물값/], ['가스료', /가스(요금|료)/], ['난방비', /난방|열요금/],
  ['통신비', /전화|인터넷|통신|팩스요금/], ['복리후생비', /식대|중식|생수|커피|간식|음료|회식/], ['교육훈련비', /교육|훈련/], ['우편료', /우편|등기|내용증명/], ['보험료', /보험/],
  ['사무용품비', /복합기|복사|토너|용지|문구|화일|파일|책꽂이|보드|펜|A4/i], ['도서인쇄비', /인쇄|고지서|도장|직인|명판|전산|프로그램/], ['청소용품비', /청소용품|세제|걸레|빗자루|갈대비|쓰레기봉투|락스/],
  ['소독비', /소독|방역/], ['승강기유지비', /승강기|엘리베이터/], ['지급수수료', /대행|수수료|검사비|수질검사|점검비/], ['수선유지비', /저수조|수리|보수|교체|공사|배관|누수|도색/], ['공기구비', /드릴|그라인더|공구|측정기|저항계|렌치|커터|사다리/],
  ['집기비품', /컴퓨터|모니터|책상|의자|티비|TV|비품|옷장|앵글|냉장고|에어컨/i], ['관리용품소모품비', /전구|램프|등기구|실리콘|소모품|건전지|테이프|감지기|스위치|장갑/], ['잡비', /./]
];
const guessAcc = t => (ACC.find(a => a[1].test(t)) || ACC.at(-1))[0];
// 지출 종류마다 붙여야 할 서류
const EVID = a => a === '가수금' ? ['환불요청서', '통장 사본', '입금 내역'] : a === '관리용역비' ? ['청구 공문', '세금계산서', '투입 인원 확인'] : /전기료|수도료|가스료|난방비|통신비/.test(a) ? ['고지서'] : /보험료|교육훈련비|우편료|지급수수료/.test(a) ? ['청구서나 고지서', '영수증'] : ['견적서', '입고·완료 확인', '세금계산서나 카드 전표'];
const hanWon = n => { n = Math.round(n); if (!n) return '영원'; const d = '영일이삼사오육칠팔구', u = ['', '십', '백', '천'], g = ['', '만', '억', '조']; let s = '';
  String(Math.abs(n)).padStart(16, '0').match(/.{4}/g).forEach((q, i) => { let p = ''; [...q].forEach((c, j) => { if (+c) p += d[+c] + u[3 - j]; }); if (p) s += p + g[3 - i]; }); return s + '원'; };

const Office = X => {
  const { S, get, put, drop, esc, won, num, toast, copy, iso, F } = X, $ = s => document.querySelector(s);
  const now = () => iso(new Date()), n0 = v => { const x = Number(String(v ?? '').replace(/[,\s원₩]/g, '')); return isFinite(x) ? x : 0; };
  const diff = d => { if (!d) return null; const p = s => { const [y, m, q] = s.split('-').map(Number); return Date.UTC(y, m - 1, q); }; return Math.round((p(d) - p(now())) / 864e5); };
  const md = d => d ? `${+d.slice(5, 7)}월 ${+d.slice(8)}일` : '', bld = () => get('settings').bld || {}, place = () => bld().name || '____';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const years = p => Object.keys(S.docs).filter(k => new RegExp(`^${p}-\\d{4}$`).test(k)), all = p => years(p).flatMap(k => S.docs[k].list || []);
  // 해마다 문서 하나에 모읍니다
  const store = (p, list) => { const by = {}; years(p).forEach(k => by[k] = []); list.forEach(x => (by[p + '-' + (x.date || now()).slice(0, 4)] ||= []).push(x)); for (const k in by) { const old = JSON.stringify(S.docs[k]?.list || []); if (JSON.stringify(by[k]) !== old) by[k].length ? put(k, { list: by[k] }) : drop(k); } };
  const upd = (p, id, o) => store(p, all(p).map(x => x.id === id ? { ...x, ...o } : x));
  const dd = (d, near = 7) => { const l = diff(d); return l === null ? '' : `<span class="dd ${l < 0 ? 'late' : l <= near ? 'soon' : ''}">${l < 0 ? -l + '일 지남' : l === 0 ? '오늘' : l + '일 남음'}</span>`; };
  const field = (id, l, v, a = '') => `<label class="f">${l}<input id="${id}" value="${esc(v)}" ${a}></label>`;
  const head = (t, d, c = 'b') => `<section class="band ${c}"><div class="in"><a class="back" href="#work" style="color:inherit">사무 메뉴로</a><h1>${t}</h1><p style="margin-top:10px">${d}</p></div></section>`;
  const sure = b => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = '한 번 더 누르면 삭제'; return false; };

  // ---------- 지출 ----------
  let pd = {}, doc = null, skip = {}, pf = 'open', mon = null, msg = '';
  const ST = ['기안', '결재 끝, 지급 전', '지급함'], pays = () => all('pay'), open = () => pays().filter(p => p.st < 2).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.date.localeCompare(b.date)), sum = l => l.reduce((a, p) => a + p.amt, 0);
  const big = p => p.amt > 5e6 && !/관리용역비|전기료|수도료|가스료|난방비|보험료|가수금/.test(p.acc);
  function addPays(rows) {
    const L = pays(), k = p => [p.t.replace(/\s/g, ''), p.amt, p.slip ? p.date : ''].join('|'), has = new Map(L.map(p => [k(p), p])); let n = 0;
    rows.forEach(r => { const o = has.get(k(r)); if (!o) { const x = { id: uid(), ev: {}, ...r }; has.set(k(r), x); L.push(x); n++; } else if (r.st > o.st) o.st = r.st; }); store('pay', L); return n;
  }
  const memoText = p => { const E = EVID(p.acc), util = /전기료|수도료|가스료|난방비/.test(p.acc);
    return `기 안 지\n\n현장명: ${place()}\n문서번호: ____-____호\n기안일: ${p.date}\n기안자: ${bld().me || '____'}\n결재: 담당 / 과장 / 소장\n\n제목: ${p.t}의 건\n\n우리 관리사무소의 ${p.t} 금액을 아래와 같이 ${p.acc === '가수금' ? '돌려드리고자' : p.st === 0 && /견적/.test(E[0]) ? '집행하고자' : '지급하고자'} 하오니 검토 후 재가하여 주시기 바랍니다.\n\n- 아 래 -\n\n1. 내용: ${p.t}\n2. 거래처: ${p.to || '____'}\n3. 금액: ${won(p.amt)} (일금 ${hanWon(p.amt)}, 부가세 포함)\n4. 계정과목: ${p.acc}\n5. 지급 기한: ${p.due || '____'}\n6. 지급 방법: ${p.how || '계좌이체'}${util ? '\n7. 사용량: 이번 달 ____ / 지난달 ____\n8. 늘거나 준 이유: ____' : /견적/.test(E[0]) ? '\n7. 필요한 이유: ____\n8. 견적 비교: A사 ____원 / B사 ____원' : p.acc === '관리용역비' ? '\n7. 투입 인원: 계약 __명 / 실제 __명' : ''}\n\n붙임: ${E.map(e => e + ' 1부').join(', ')}.  끝.`; };
  const pick = () => open().filter(p => !skip[p.id]);
  const docText = () => { const L = pick(), s = sum(L), bal = n0(get('settings').bal); return `지 출 결 의 서\n\n현장명: ${place()}\n문서번호: ____-____호\n작성일: ${now()}\n작성자: ${bld().me || '____'}\n결재: 담당 / 과장 / 소장 / 회장\n\n제목: ${+now().slice(5, 7)}월 지출의 건\n\n아래와 같이 지급하고자 하오니 검토 후 승인하여 주시기 바랍니다.\n\n${L.map((p, i) => `${i + 1}. [${p.acc}] ${p.t} ${won(p.amt)}${p.to ? ' / ' + p.to : ''}${p.due ? ' / 기한 ' + p.due : ''}${p.how ? ' / ' + p.how : ''}`).join('\n')}\n\n합계: ${won(s)} (일금 ${hanWon(s)})${bal ? `\n통장 잔액: ${won(bal)}\n지급 뒤 잔액: ${won(bal - s)}` : ''}\n\n붙임: 기안지와 증빙 서류 각 1부.  끝.`; };
  async function docFile() {
    try { const lib = await Excel.load(), L = pick(), bal = n0(get('settings').bal), rows = [['지 출 결 의 서'], [], ['현장명', place(), '', '', '작성자', bld().me || ''], ['문서번호', '', '', '', '작성일', now()], ['결재', '담당', '과장', '소장', '회장'], ['', '', '', '', ''], [], ['순번', '계정과목', '적요', '금액', '거래처명', '지급 기한', '지급 방법', '붙임'], ...L.map((p, i) => [i + 1, p.acc, p.t, p.amt, p.to || '', p.due || '', p.how || '', EVID(p.acc).join(', ')]), ['', '합계', '', sum(L)], ...(bal ? [['', '통장 잔액', '', bal], ['', '지급 뒤 잔액', '', bal - sum(L)]] : [])];
      const w = lib.utils.book_new(), s = lib.utils.aoa_to_sheet(rows); s['!cols'] = [6, 16, 34, 14, 20, 12, 14, 34].map(wch => ({ wch })); s['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }]; s['!rows'] = []; s['!rows'][5] = { hpt: 44 };
      for (const k in s) if (s[k].t === 'n' && k[0] === 'D') s[k].z = '#,##0'; lib.utils.book_append_sheet(w, s, '지출결의서');
      await X.file(`지출결의서_${now()}.xlsx`, new Blob([lib.write(w, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    } catch { toast('엑셀을 만들지 못했습니다. 복사를 쓰세요'); }
  }
  const payCard = p => { const E = EVID(p.acc), miss = E.filter((_, i) => !p.ev?.[i]).length;
    return `<div class="due"><h3>${esc(p.t)}</h3>${p.st < 2 ? dd(p.due) : ''}<div><b>${won(p.amt)}</b> <span class="mut">${esc([p.acc, p.to, p.how].filter(Boolean).join(' · '))}</span><br>${ST[p.st]}${p.due ? `, 기한 ${esc(p.due)}` : ''}${p.st === 2 && p.paid ? ` (${esc(p.paid)})` : ''}</div>
      ${big(p) && p.st < 2 ? '<div class="fix">500만원이 넘습니다. 공사와 용역은 경쟁입찰이 원칙이니 소장과 업체 선정 방법부터 정하세요.</div>' : ''}
      <details><summary>서류 ${miss ? `${miss}개 남음` : '모두 갖춤'}</summary><div>${E.map((e, i) => `<label class="task opt"><input type="checkbox" id="ev-${p.id}-${i}" data-ev="${p.id}:${i}" ${p.ev?.[i] ? 'checked' : ''}><span><b style="font-weight:600">${e}</b></span></label>`).join('')}<pre>${esc(memoText(p))}</pre><div class="row"><button data-memo="${p.id}">기안지 복사</button><button data-pdel="${p.id}">삭제</button></div></div></details>
      <div class="row">${p.st === 0 ? `<button data-pst="${p.id}:1">결재 받음</button>` : ''}${p.st < 2 ? `<button data-pst="${p.id}:2">지급함</button>` : `<button data-pst="${p.id}:1">지급 취소</button>`}</div></div>`; };
  function payV() {
    const O = open(), P = pays(), M = [...new Set(P.map(p => p.date.slice(0, 7)))].sort().reverse(), m = M.includes(mon) ? mon : M[0], by = {}; P.filter(p => p.date.startsWith(m || 'x')).forEach(p => by[p.acc] = (by[p.acc] || 0) + p.amt); const L = Object.entries(by).sort((a, b) => b[1] - a[1]), D = pf === 'open' ? O : P.filter(p => p.st === 2).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
    return head('지출 관리', '적요와 금액만 적으면 계정과목과 붙일 서류를 알려 주고 기안지와 지출결의서를 만듭니다.') + `<section class="band"><div class="in two"><div>
      <div class="out"><span>아직 지급하지 않은 돈</span><span class="big">${won(sum(O))}</span><span>${O.length}건${O.some(p => diff(p.due) < 0) ? `, 기한이 지난 것 ${O.filter(p => diff(p.due) < 0).length}건` : ''}</span></div>${msg ? `<p role="status">${esc(msg)}</p>` : ''}
      <h2>지출 넣기</h2>${field('py-t', '무엇에 쓰는 돈인가요?', pd.t, 'placeholder="예: 11월분 전기요금"')}<div class="g2">${field('py-amt', '금액(원)', pd.amt, 'inputmode="numeric"')}${field('py-due', '지급 기한', pd.due, 'type="date"')}</div>
      <label class="f">계정과목<select id="py-acc">${ACC.map(a => `<option ${(pd.acc || guessAcc(pd.t || '-')) === a[0] ? 'selected' : ''}>${a[0]}</option>`).join('')}</select></label>
      ${field('py-to', '거래처', pd.to, 'list="py-l"')}<datalist id="py-l">${[...new Set(X.vendors())].map(v => `<option value="${esc(v)}">`).join('')}</datalist>
      <label class="f">지급 방법<select id="py-how">${['계좌이체', '고지서 납부', '자동이체', '카드', '현금'].map(h => `<option ${pd.how === h ? 'selected' : ''}>${h}</option>`).join('')}</select></label><button class="go" data-padd style="width:100%">지출 저장</button>
      <h2 style="margin-top:32px">엑셀로 한꺼번에 넣기</h2><p>지출결의서 엑셀을 고르면 적요, 금액, 기한을 읽습니다. 계좌번호는 저장하지 않습니다.</p><label class="go up">지출결의서 엑셀 고르기<input id="pay-file" type="file" multiple></label></div>
      <div><div class="seg m2" role="group" aria-label="지출 목록"><button data-pf="open" aria-pressed="${pf === 'open'}">지급할 것 ${O.length}</button><button data-pf="done" aria-pressed="${pf === 'done'}">지급한 것</button></div>
      ${pf === 'open' && O.length ? `<button class="go" data-pdoc style="width:100%;margin-top:14px">${doc ? '지출결의서 닫기' : '지출결의서 만들기'}</button>` : ''}
      ${doc && pf === 'open' && O.length ? `<div style="margin:16px 0"><p>이번에 결재 올릴 것만 남기세요.</p>${O.map(p => `<label class="task opt"><input type="checkbox" id="pk-${p.id}" data-pk="${p.id}" ${skip[p.id] ? '' : 'checked'}><span><b style="font-weight:600">${esc(p.t)}</b><span>${won(p.amt)}</span></span></label>`).join('')}${field('py-bal', '지금 통장 잔액(원)', get('settings').bal, 'inputmode="numeric"')}<div id="py-doc">${docH()}</div><div class="row"><button data-pcopy>글로 복사</button><button data-pxl>엑셀로 받기</button><button data-pall>모두 지급함으로</button></div></div>` : ''}
      ${D.map(payCard).join('') || `<p style="margin-top:14px">${pf === 'open' ? '지급할 돈이 없습니다.' : '지급한 기록이 없습니다.'}</p>`}
      ${m ? `<h2 style="margin-top:32px">달마다 쓴 돈</h2><label class="f">달 고르기<select id="py-mon">${M.map(x => `<option ${x === m ? 'selected' : ''}>${x}</option>`).join('')}</select></label><table>${L.map(([a, v]) => `<tr><td>${esc(a)}</td><td>${won(v)}</td></tr>`).join('')}<tr><td><b>합계</b></td><td><b>${won(L.reduce((a, x) => a + x[1], 0))}</b></td></tr></table>` : ''}</div></div></section>
      <section class="band p"><div class="in"><h2>돈을 쓸 때 꼭 지킬 것</h2><ol><li>먼저 결재를 받고 산 다음, 물건과 거래명세서를 맞춰 봅니다.</li><li>기안지, 청구서, 결의서의 금액과 날짜, 문서번호가 서로 같은지 봅니다.</li><li>기한은 고지서에 찍힌 날짜를 그대로 옮깁니다.</li><li>장부와 증빙은 회계연도가 끝난 날부터 5년 보관합니다. 업체를 고른 서류는 계약한 날부터 5년입니다.</li></ol><p style="margin-top:10px">계정과목 이름은 단지 회계 프로그램에 있는 이름을 따릅니다.</p></div></section>`;
  }
  const docH = () => { const s = sum(pick()), bal = n0(get('settings').bal); return `${bal && bal < s ? `<p class="fix">잔액이 ${won(s - bal)} 모자랍니다. 급한 것부터 남기고 나머지는 빼세요.</p>` : ''}<pre>${esc(docText())}</pre>`; };
  async function payFile(files) {
    if (!files.length) return; msg = '파일을 읽고 있습니다...'; X.render(true);
    try { const lib = await Excel.load(), sh = []; for (const f of files) sh.push(...Excel.sheets(await f.arrayBuffer(), f.name, lib)); const r = Excel.pays(sh); if (r.length) took(r); else msg = '지출결의서를 찾지 못했습니다. 계정과목, 적요, 금액 칸이 있는 엑셀인지 확인해 주세요.'; } catch { msg = '파일을 열지 못했습니다. 엑셀 파일(xlsx, xls)인지 확인해 주세요.'; }
    X.render(true);
  }
  const took = r => { const n = addPays(r), o = r.filter(p => p.st < 2).length; msg = `${r.length}건을 찾아 ${n}건을 새로 넣었습니다. ${o ? `가장 나중 결의서에 있는 ${o}건은 지급 전으로, 나머지는 지급한 것으로 넣었습니다. 나누어 낸 돈은 겹쳐 들어올 수 있으니 확인해 주세요.` : '모두 지급한 것으로 넣었습니다.'}`; return n; };

  // ---------- 민원과 작업 ----------
  let jd = { lv: 3 }, jf = 'open'; const LV = { 1: '위험', 2: '생활이 멈춤', 3: '불편' }, JS = ['접수', '처리 중', '끝남'], jobs = () => all('job'), jopen = () => jobs().filter(j => j.st < 2).sort((a, b) => a.lv - b.lv || (a.due || '9').localeCompare(b.due || '9') || a.date.localeCompare(b.date));
  const reply = j => `안녕하세요. ${place()} 관리사무소입니다.\n${md(j.date)}에 접수하신 "${j.t}" 건을 알려 드립니다.\n${j.st === 2 ? `${md(j.done)}에 처리를 마쳤습니다.${j.note ? ' 조치 내용: ' + j.note : ''}\n같은 일이 다시 생기면 바로 연락 주십시오.` : `${j.st === 1 ? '지금 처리하고 있으며' : '접수하여 확인하고 있으며'} ${j.due ? md(j.due) + '까지 마칠 예정입니다.' : '일정이 정해지는 대로 다시 알려 드리겠습니다.'}`}\n감사합니다.`;
  const jobCard = j => `<div class="due"><h3>${esc(j.t)}</h3>${j.st < 2 ? dd(j.due, 2) || `<span class="dd ${j.lv === 1 ? 'late' : ''}">${LV[j.lv]}</span>` : '<span class="dd">끝남</span>'}<div>${esc([j.place, LV[j.lv], j.who && '담당 ' + j.who].filter(Boolean).join(' · '))}<br><span class="mut">${esc(j.date)} 접수${j.st ? ', ' + JS[j.st] : ''}${j.done ? ' ' + esc(j.done) : ''}${j.note ? '. ' + esc(j.note) : ''}</span></div>
    ${j.st < 2 ? `<label class="f">조치한 내용<input id="jn-${j.id}" data-jn="${j.id}" value="${esc(j.note)}" placeholder="예: 부속 교체, 다시 확인함"></label>` : ''}<div class="row">${j.st === 0 ? `<button data-jst="${j.id}:1">처리 시작</button>` : ''}${j.st < 2 ? `<button data-jst="${j.id}:2">끝냄</button>` : `<button data-jst="${j.id}:1">다시 열기</button>`}<button data-jcopy="${j.id}">회신 문구 복사</button><button data-jdel="${j.id}">삭제</button></div></div>`;
  function jobV() {
    const O = jopen(), D = jobs().filter(j => j.st === 2).sort((a, b) => (b.done || '').localeCompare(a.done || '')).slice(0, 60), cnt = {}; jobs().forEach(j => { if (j.place) { const k = j.place.trim(); cnt[k] = (cnt[k] || 0) + 1; } }); const rep = Object.entries(cnt).filter(c => c[1] > 2).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return head('민원과 작업', '전화를 받으면 바로 적으세요. 위험한 일부터 순서대로 보여 주고 회신 문구도 만듭니다.', 'y') + `<section class="band"><div class="in two"><div><h2>새로 적기</h2>${field('jb-t', '무슨 일인가요?', jd.t, 'placeholder="예: 지하 2층 천장에서 물이 샘"')}${field('jb-place', '어디인가요?', jd.place, 'placeholder="예: 103동 지하 2층"')}
      <div class="seg" role="group" aria-label="급한 정도">${[1, 2, 3].map(l => `<button data-jlv="${l}" aria-pressed="${jd.lv === l}">${LV[l]}</button>`).join('')}</div><div class="g2" style="margin-top:14px">${field('jb-who', '담당', jd.who)}${field('jb-due', '끝낼 날', jd.due, 'type="date"')}</div><button class="go" data-jadd style="width:100%">저장</button><p class="mut sm" style="margin-top:10px">주민 이름과 전화번호는 적지 마세요. 위치만으로 충분합니다.</p></div>
      <div><div class="seg m2" role="group" aria-label="작업 목록"><button data-jf="open" aria-pressed="${jf === 'open'}">남은 일 ${O.length}</button><button data-jf="done" aria-pressed="${jf === 'done'}">끝난 일</button></div>${(jf === 'open' ? O : D).map(jobCard).join('') || `<p style="margin-top:14px">${jf === 'open' ? '남은 일이 없습니다.' : '끝난 일이 없습니다.'}</p>`}${rep.length ? `<h2 style="margin-top:28px">자주 생기는 곳</h2><p>같은 곳에서 되풀이되면 한 번에 고치는 보수안을 준비하세요.</p><table>${rep.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}번</td></tr>`).join('')}</table>` : ''}</div></div></section>`;
  }

  // ---------- 업무일지와 주간 보고 ----------
  let jr = { mode: 'd', date: null };
  const span = () => { const d = jr.date || now(); if (jr.mode === 'd') return [d, d]; const [y, m, q] = d.split('-').map(Number), a = new Date(y, m - 1, q); a.setDate(a.getDate() - (a.getDay() + 6) % 7); const b = new Date(a); b.setDate(b.getDate() + 6); return [iso(a), iso(b)]; };
  function journal() {
    const [a, b] = span(), inn = d => d && d >= a && d <= b, wk = jr.mode === 'w', all0 = Object.fromEntries([...Object.values(DAILY).flat(), ...Object.values(WEEKLY).flatMap(Object.values), ...Object.values(MONTHLY).flat()].map(t => [t[0], t[1]]));
    const ticks = Object.entries(S.docs).filter(([k]) => k.startsWith('tick-d-') && inn(k.slice(7))).flatMap(([, v]) => Object.keys(v).filter(i => v[i] && all0[i]).map(i => all0[i])), weekly = Object.entries(S.docs).filter(([k]) => k.startsWith('tick-w-') && inn(k.slice(7))).flatMap(([, v]) => Object.keys(v).filter(i => v[i] && all0[i]).map(i => all0[i]));
    const done = wk ? [...new Set([...ticks, ...weekly])].map(t => { const c = ticks.filter(x => x === t).length; return c > 1 ? `${t} (${c}일)` : t; }) : ticks;
    const logs = Object.entries(S.docs).filter(([k, l]) => k.startsWith('log-') && inn(l.when?.slice(0, 10))).map(([, l]) => `${l.name} 점검: ${l.bad?.length ? '이상 ' + l.bad.map(x => x.n).join(', ') : '이상 없음'}${l.memo ? ' (' + l.memo + ')' : ''}`);
    const jd1 = jobs().filter(j => inn(j.done)).map(j => `${j.t}${j.place ? ' (' + j.place + ')' : ''}${j.note ? ': ' + j.note : ''}`), jn = jobs().filter(j => inn(j.date) && !inn(j.done)).map(j => `${j.t}${j.place ? ' (' + j.place + ')' : ''}`), pd1 = pays().filter(p => p.st === 2 && inn(p.paid || p.date)).map(p => `${p.t} ${won(p.amt)}`);
    const plan = [...jopen().map(j => `${j.t}${j.due ? ' (' + md(j.due) + '까지)' : ''}`), ...open().filter(p => diff(p.due) !== null && diff(p.due) <= (wk ? 14 : 3) && diff(p.due) >= -60).map(p => `${p.t} 지급 (${md(p.due)}까지)`), ...X.dues().filter(x => !x.r.off && x.left !== null && x.left <= (wk ? 30 : 7)).map(x => `${x.n} ${x.left < 0 ? '기한 지남' : x.left + '일 남음'}`), ...X.near().filter(v => X.left(v) >= -30 && X.left(v) <= (wk ? 60 : 14)).map(v => `${v.n} 계약 만료 ${v.end}`)];
    const sec = (t, l) => `\n${t}\n${l.length ? l.map((x, i) => `  ${i + 1}. ${x}`).join('\n') : '  없음'}`, d = new Date(...a.split('-').map((v, i) => v - (i === 1))), memo = get('memo-' + a.slice(0, 7))[(wk ? 'w' : 'd') + a] || '';
    return `${wk ? '주간 업무 보고' : '업 무 일 지'}\n${place()} / 작성자 ${bld().me || '____'}\n${wk ? `${a} ~ ${b}` : d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}\n${sec('■ 한 일', done)}${sec('■ 설비 점검', logs)}${sec('■ 처리한 민원과 작업', jd1)}${sec('■ 새로 접수한 일', jn)}${sec('■ 지출', pd1)}${sec(wk ? '■ 다음 주 할 일' : '■ 이어서 할 일', plan)}\n\n■ 특이사항\n  ${memo || '없음'}\n`;
  }
  const memoKey = () => { const a = span()[0]; return ['memo-' + a.slice(0, 7), (jr.mode === 'w' ? 'w' : 'd') + a]; };
  const journalV = () => { const [k, f] = memoKey(); return head('업무일지와 주간 보고', '오늘 체크한 일, 점검 기록, 민원, 지출을 모아 저절로 써 줍니다. 특이사항만 보태세요.', 'p') + `<section class="band"><div class="in two"><div><div class="seg" role="group" aria-label="보고 종류"><button data-jm="d" aria-pressed="${jr.mode === 'd'}">하루 일지</button><button data-jm="w" aria-pressed="${jr.mode === 'w'}">주간 보고</button></div>${field('jr-date', '날짜', jr.date || now(), 'type="date" style="margin-top:4px"')}<label class="f">특이사항<textarea id="jr-memo" rows="4" placeholder="예: 14시 소장 지시로 3호기 정지, 업체 도착 15시">${esc(get(k)[f])}</textarea></label><button class="go" data-jrcopy style="width:100%">보고서 복사</button><p class="mut sm" style="margin-top:10px">복사해서 문자나 카카오톡, 한글 파일에 붙여 넣으면 됩니다.</p></div><div><pre id="jr-out">${esc(journal())}</pre></div></div></section>`; };

  // ---------- 사무 첫 화면 ----------
  function work() {
    const O = open(), J = jopen(), due = X.dues().filter(x => !x.r.off && x.left !== null && x.left <= 45).length, near = X.near().filter(v => X.left(v) >= -30).length, B = bld();
    const C = [['#bill', '관리비 부과', '검침 엑셀을 올려 세대별 금액 만들기'], ['#pay', '지출 관리', O.length ? `지급할 것 ${O.length}건, ${won(sum(O))}` : '기안지와 지출결의서 만들기'], ['#jobs', '민원과 작업', J.length ? `남은 일 ${J.length}건` : '접수, 처리, 회신'], ['#journal', '업무일지', '하루 일지와 주간 보고 자동 작성'], ['#plan', '법정 점검 일정', due ? `45일 안에 ${due}건` : '점검과 신고 기한'], ['#biz', '업체와 계약', near ? `끝나 가는 계약 ${near}건` : '전화번호와 계약 만료'], ['#forms', '문서 양식', `${FORMS.length}가지`], ['#flow', '업무 순서', '처음 하는 일도 순서대로'], ['#rule', '관리규약 읽기', '먼저 찾아볼 조항'], ['#save', '백업', X.save().say()]];
    return `<section class="band b"><div class="in"><h1>사무</h1><p style="margin:10px 0 0">엑셀 파일은 종류를 몰라도 됩니다. 올리면 검침, 조정명세서, 지출결의서, 업체 목록을 알아서 구분합니다.</p><a class="go up" href="#bill" data-toxl style="background:var(--yel);color:#14181f;text-decoration:none">엑셀 파일 올리기</a></div></section>
    <section class="band"><div class="in"><div class="hub">${C.map(c => `<a href="${c[0]}"><b>${c[1]}</b><span>${esc(c[2])}</span></a>`).join('')}</div></div></section>
    <section class="band p"><div class="in"><h2>우리 단지 정보</h2><p>한 번 적어 두면 기안지와 보고서에 저절로 들어갑니다. 나만 볼 수 있습니다.</p><div class="g2">${field('bd-name', '단지 이름', B.name, 'data-bd="name"')}${field('bd-me', '내 이름', B.me, 'data-bd="me"')}</div></div></section>`;
  }
  const todayH = () => { const J = jopen(), O = open().filter(p => diff(p.due) !== null && diff(p.due) <= 7 && diff(p.due) >= -60);
    return `<section class="band"><div class="in"><h2>${J.length || O.length ? '먼저 볼 일' : '바로 기록하기'}</h2>${J.slice(0, 3).map(j => `<div class="due"><h3>${esc(j.t)}</h3>${dd(j.due, 2) || `<span class="dd ${j.lv === 1 ? 'late' : ''}">${LV[j.lv]}</span>`}<div class="mut">${esc(j.place)}</div></div>`).join('')}${O.slice(0, 3).map(p => `<div class="due"><h3>${esc(p.t)} 지급</h3>${dd(p.due)}<div class="mut">${won(p.amt)}</div></div>`).join('')}<div class="row"><a class="call" href="#jobs">민원 적기${J.length > 3 ? ` (남은 일 ${J.length})` : ''}</a><a class="call" href="#pay">지출 적기</a><a class="call" href="#journal">업무일지</a></div>${X.save().due() ? '<p style="margin-top:14px">백업을 받은 지 오래됐습니다. <a href="#save">백업 파일 받기</a></p>' : ''}</div></section>`; };
  const startH = () => { const s = get('settings'), D = get('due'), L = [...(X.local ? [['전에 쓰던 APTP 백업 파일 가져오기', '#save', X.save().has()]] : []), ['우리 단지 정보 적기', '#work', !!s.bld?.name], ['비상연락망 채우기', '#sos', Object.values(s.tel || {}).filter(Boolean).length > 2], ['법정 점검 최근 날짜 넣기', '#plan', Object.values(D).filter(x => x.last || x.off).length > 4], ['검침이나 업체 엑셀 올리기', '#bill', !!get('biz').list?.length || !!get('fee-config').units?.length]], n = L.filter(x => x[2]).length;
    return n === L.length || s.skipStart ? '' : `<section class="band y"><div class="in"><h2>처음이면 이것부터 (${n}/${L.length})</h2><ol class="steps start">${L.map(x => `<li><a href="${x[1]}" ${x[2] ? 'class="ok"' : ''}>${x[0]}${x[2] ? ' (마침)' : ''}</a></li>`).join('')}</ol><button data-skipstart style="margin-top:14px">그만 보기</button></div></section>`; };

  return {
    V: { work, pay: payV, jobs: jobV, journal: journalV }, todayH, startH, payFile, took, pays, jobs,
    click(b) {
      const d = b.dataset, r = () => X.render(true);
      if ('padd' in d) { ['t', 'amt', 'due', 'to', 'how'].forEach(k => pd[k] = $('#py-' + k).value.trim()); const amt = n0(pd.amt), acc = $('#py-acc').value; if (!pd.t) toast('무엇에 쓰는 돈인지 적어 주세요'); else if (!(amt > 0)) toast('금액을 숫자로 적어 주세요'); else { store('pay', [...pays(), { id: uid(), date: now(), t: pd.t, amt, due: pd.due, acc, to: pd.to, how: pd.how, st: 0, ev: {} }]); pd = {}; pf = 'open'; msg = ''; r(); toast('저장했습니다'); } }
      else if (d.pst) { const [id, s] = d.pst.split(':'); upd('pay', id, { st: +s, paid: +s === 2 ? now() : '' }); r(); toast(+s === 2 ? '지급한 것으로 옮겼습니다' : '바꿨습니다'); }
      else if (d.memo) copy(memoText(pays().find(p => p.id === d.memo)));
      else if (d.pdel) { if (sure(b)) { store('pay', pays().filter(p => p.id !== d.pdel)); r(); toast('삭제했습니다'); } }
      else if (d.pf) { pf = d.pf; r(); } else if ('pdoc' in d) { doc = !doc; skip = {}; r(); } else if ('pcopy' in d) copy(docText()); else if ('pxl' in d) docFile();
      else if ('pall' in d) { const s = new Set(pick().map(p => p.id)); store('pay', pays().map(p => s.has(p.id) ? { ...p, st: 2, paid: now() } : p)); doc = null; r(); toast(`${s.size}건을 지급한 것으로 옮겼습니다`); }
      else if (d.jlv) { jd.lv = +d.jlv; r(); }
      else if ('jadd' in d) { ['t', 'place', 'who', 'due'].forEach(k => jd[k] = $('#jb-' + k).value.trim()); if (!jd.t) toast('무슨 일인지 적어 주세요'); else { store('job', [...jobs(), { id: uid(), date: now(), st: 0, note: '', ...jd }]); jd = { lv: 3 }; jf = 'open'; r(); toast('저장했습니다'); } }
      else if (d.jst) { const [id, s] = d.jst.split(':'), n = $('#jn-' + id); upd('job', id, { st: +s, done: +s === 2 ? now() : '', ...(n ? { note: n.value.trim() } : {}) }); r(); toast(+s === 2 ? '끝난 일로 옮겼습니다' : '바꿨습니다'); }
      else if (d.jcopy) copy(reply(jobs().find(j => j.id === d.jcopy)));
      else if (d.jdel) { if (sure(b)) { store('job', jobs().filter(j => j.id !== d.jdel)); r(); toast('삭제했습니다'); } }
      else if (d.jf) { jf = d.jf; r(); } else if (d.jm) { jr.mode = d.jm; r(); } else if ('jrcopy' in d) copy(journal());
      else if ('skipstart' in d) { put('settings', { ...get('settings'), skipStart: true }); r(); }
      else return false; return true;
    },
    input(t) {
      if (t.id === 'py-t') { pd.t = t.value; if (!pd.acc) $('#py-acc').value = guessAcc(t.value || '-'); }
      else if (/^py-(amt|due|to)$/.test(t.id)) pd[t.id.slice(3)] = t.value;
      else if (t.id === 'py-bal') { X.soon('settings', { ...get('settings'), bal: t.value.trim() }); $('#py-doc').innerHTML = docH(); }
      else if (/^jb-(t|place|who|due)$/.test(t.id)) jd[t.id.slice(3)] = t.value;
      else if (t.id === 'jr-memo') { const [k, f] = memoKey(); X.soon(k, { ...get(k), [f]: t.value }); $('#jr-out').textContent = journal(); }
      else return false; return true;
    },
    change(t) {
      const d = t.dataset;
      if (t.id === 'pay-file') payFile([...t.files]); else if (t.id === 'py-acc') pd.acc = t.value; else if (t.id === 'py-how') pd.how = t.value; else if (t.id === 'py-mon') { mon = t.value; X.render(true); }
      else if (d.ev) { const [id, i] = d.ev.split(':'), p = pays().find(x => x.id === id); upd('pay', id, { ev: { ...p.ev, [i]: t.checked } }); const c = t.closest('details').querySelector('summary'), m = EVID(p.acc).filter((_, j) => !pays().find(x => x.id === id).ev[j]).length; c.textContent = m ? `서류 ${m}개 남음` : '서류 모두 갖춤'; }
      else if (d.pk) { skip[d.pk] = !t.checked; $('#py-doc').innerHTML = docH(); }
      else if (t.id === 'jr-date') { jr.date = t.value || null; X.render(true); }
      else if (d.jn) { upd('job', d.jn, { note: t.value.trim() }); }
      else if (d.bd) { put('settings', { ...get('settings'), bld: { ...bld(), [d.bd]: t.value.trim() } }); toast('저장했습니다'); }
      else return false; return true;
    }
  };
};
if (typeof module !== 'undefined') module.exports = { guessAcc, EVID, hanWon };
