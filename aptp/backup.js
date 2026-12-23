// 백업: 모든 기록을 파일 하나로 받고, 그 파일로 되살립니다
const Save = X => {
  const { S, get, put, drop, esc, num, toast, iso } = X, KEY = /^(settings|due|learn|biz|fee-config|fee-\d{4}-\d\d|tick-[dw]-\d{4}-\d\d-\d\d|tick-m-\d{4}-\d\d|log-\d{10,16}|memo-\d{4}-\d\d|(pay|job)-\d{4})$/;
  let pend = null, before = null, msg = '';
  const obj = v => v && typeof v === 'object' && !Array.isArray(v), clone = v => JSON.parse(JSON.stringify(v)), mine = () => Object.fromEntries(Object.entries(S.docs).filter(([k, v]) => KEY.test(k) && obj(v)));
  const len = v => Array.isArray(v) ? v.length : 0;
  const count = D => { const e = Object.entries(D), of = re => e.filter(([k]) => re.test(k)), list = p => of(new RegExp(`^${p}-`)).reduce((a, [, v]) => a + len(v.list), 0);
    return [['부과한 달', of(/^fee-\d/).length, '개월'], ['등록한 세대', len(D['fee-config']?.units), '세대'], ['지출', list('pay'), '건'], ['민원과 작업', list('job'), '건'], ['업체와 계약', len(D.biz?.list), '곳'], ['설비 점검 기록', of(/^log-/).length, '건'], ['법정 점검 날짜', Object.values(D.due || {}).filter(x => x?.last).length, '개'], ['할 일을 체크한 날', of(/^tick-d-/).length, '일']]; };
  const table = D => `<table>${count(D).map(([n, c, u]) => `<tr><td>${n}</td><td>${num(c)}${u}</td></tr>`).join('')}</table>`;
  const pack = () => JSON.stringify({ app: 'aptp', v: 1, at: new Date().toISOString(), docs: mine() });
  // 파일이 손상됐거나 손댄 흔적이 있으면 받지 않습니다
  function read(text) {
    let o; try { o = JSON.parse(text); } catch { throw new Error('백업 파일이 아니거나 파일이 손상됐습니다.'); }
    if (o?.app === 'aptfee') throw new Error('부과 자료만 담긴 백업입니다. 관리비 부과의 세대 등록에서 가져오세요.');
    if (o?.app !== 'aptp' || !obj(o.docs)) throw new Error('APTP에서 받은 백업 파일이 아닙니다.');
    const safe = v => /^[^<>"'&]*$/.test(v), day = v => /^\d{4}-\d\d-\d\d$/.test(v || '') ? v : '', D = {};
    for (const [k, v0] of Object.entries(o.docs)) {
      if (!KEY.test(k) || !obj(v0)) continue; const v = clone(v0), p = k.slice(0, 3);
      if (p === 'pay' || p === 'job') { v.list = (Array.isArray(v.list) ? v.list : []).filter(x => obj(x) && /^[a-z0-9]{4,40}$/.test(x.id) && day(x.date)).map(x => ({ ...x, st: [0, 1, 2].includes(x.st) ? x.st : 0, due: day(x.due), ...(p === 'pay' ? { amt: +x.amt || 0, t: String(x.t ?? ''), acc: String(x.acc ?? '잡비'), paid: day(x.paid), ev: obj(x.ev) ? x.ev : {} } : { lv: [1, 2, 3].includes(x.lv) ? x.lv : 3, t: String(x.t ?? ''), place: String(x.place ?? ''), done: day(x.done) }) })); }
      if (k === 'biz') v.list = (Array.isArray(v.list) ? v.list : []).filter(x => obj(x) && x.n).map(x => ({ ...x, n: String(x.n), id: String(x.id), start: day(x.start), end: day(x.end) }));
      if (k === 'due') for (const i in v) { if (!safe(i) || !obj(v[i])) delete v[i]; else { v[i].last = day(v[i].last); if (v[i].m !== undefined) v[i].m = +v[i].m || undefined; } }
      if (p === 'log') v.bad = Array.isArray(v.bad) ? v.bad.filter(obj) : [];
      if (k === 'fee-config' && v.units !== undefined && !(Array.isArray(v.units) && v.units.every(u => obj(u) && safe(String(u.id)) && safe(String(u.dong)) && safe(String(u.ho))))) continue;
      D[k] = clone(v);
    }
    if (!Object.keys(D).length) throw new Error('파일 안에 되살릴 기록이 없습니다.');
    return { at: /^\d{4}-\d\d-\d\dT/.test(o.at) ? o.at : '', docs: D };
  }
  // 지금 기록은 그대로 두고 없는 것만 채웁니다
  const fill = (a, b) => { const o = { ...a }; for (const k in b) o[k] = o[k] === undefined || o[k] === '' ? b[k] : obj(o[k]) && obj(b[k]) ? fill(o[k], b[k]) : k === 'list' && Array.isArray(o[k]) && Array.isArray(b[k]) ? [...o[k], ...b[k].filter(x => !o[k].some(y => y.id === x.id))] : k === 'units' && !len(o[k]) ? b[k] : o[k]; return o; };
  function apply(D, all) {
    before = clone(mine()); const ids = new Set(Object.keys(before).filter(k => /^(pay|job)-/.test(k)).flatMap(k => before[k].list.map(x => x.id)));
    if (all) { for (const k in before) if (!D[k]) drop(k); for (const k in D) put(k, D[k]); }
    else for (const k in D) { const v = /^(pay|job)-/.test(k) ? { list: D[k].list.filter(x => !ids.has(x.id)) } : D[k], n = fill(get(k), v); if (JSON.stringify(n) !== JSON.stringify(get(k)) && !(v.list && !v.list.length && !S.docs[k])) put(k, n); }
  }
  async function toExcel() {
    try {
      const lib = await Excel.load(), D = mine(), w = lib.utils.book_new(), all = p => Object.keys(D).filter(k => k.startsWith(p + '-')).sort().flatMap(k => D[k].list || []), add = (n, head, rows, cols) => { const s = lib.utils.aoa_to_sheet([head, ...rows]); s['!cols'] = cols.map(wch => ({ wch })); lib.utils.book_append_sheet(w, s, n); };
      add('지출', ['날짜', '적요', '계정과목', '금액', '거래처', '지급 기한', '지급 방법', '상태', '지급일'], all('pay').map(p => [p.date, p.t, p.acc, p.amt, p.to || '', p.due || '', p.how || '', ['기안', '결재 끝', '지급함'][p.st], p.paid || '']), [12, 34, 16, 14, 20, 12, 12, 10, 12]);
      add('민원과 작업', ['접수일', '내용', '위치', '급한 정도', '담당', '끝낼 날', '상태', '끝낸 날', '조치'], all('job').map(j => [j.date, j.t, j.place || '', ['', '위험', '생활이 멈춤', '불편'][j.lv], j.who || '', j.due || '', ['접수', '처리 중', '끝남'][j.st], j.done || '', j.note || '']), [12, 34, 20, 12, 12, 12, 10, 12, 34]);
      add('업체와 계약', ['업체', '맡은 일', '담당자', '전화', '시작', '끝', '금액', '메모'], (D.biz?.list || []).map(b => [b.n, b.job || '', b.who || '', b.tel || '', b.start || '', b.end || '', b.won || '', b.memo || '']), [24, 24, 12, 28, 12, 12, 18, 30]);
      add('설비 점검', ['일시', '설비', '계기', '이상', '메모'], Object.keys(D).filter(k => k.startsWith('log-')).sort().map(k => [D[k].when, D[k].name, Object.entries(D[k].nums || {}).map(x => x.join(' ')).join(', '), (D[k].bad || []).map(b => b.n).join(', '), D[k].memo || '']), [18, 18, 40, 30, 40]);
      add('법정 점검', ['항목', '최근 실시일', '다음 기한', '상태'], X.dues().map(x => [x.n, x.r.last || '', x.next && !x.r.off ? iso(x.next) : '', x.r.off ? '해당 없음' : x.left === null ? '날짜 없음' : x.left < 0 ? '기한 지남' : x.left + '일 남음']), [28, 14, 14, 14]);
      add('특이사항', ['구분', '날짜', '내용'], Object.keys(D).filter(k => k.startsWith('memo-')).sort().flatMap(k => Object.entries(D[k]).map(([a, t]) => [a[0] === 'w' ? '주간' : '하루', a.slice(1), String(t)])), [8, 12, 70]);
      await X.file(`APTP_기록_${iso(new Date())}.xlsx`, new Blob([lib.write(w, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    } catch { toast('엑셀을 만들지 못했습니다'); }
  }
  const age = () => { const t = get('settings').bak; return t ? Math.floor((Date.now() - Date.parse(t)) / 864e5) : null; };
  const say = () => { const a = age(); return a === null ? '아직 받지 않음' : a < 1 ? '오늘 받음' : `${a}일 전에 받음`; };
  const has = () => Object.keys(mine()).filter(k => !/^(settings|tick-)/.test(k)).length > 0;
  return {
    say, has, due: () => has() && (age() ?? 99) >= (X.local ? 14 : 30),
    view() {
      const D = mine();
      return `<section class="band b"><div class="in"><a class="back" href="#work" style="color:inherit">사무 메뉴로</a><h1>백업</h1><p style="margin-top:10px">${X.local ? '기록은 이 휴대폰의 브라우저 안에만 있습니다. 2주에 한 번은 백업 파일을 받아 두세요.' : '모든 기록을 파일 하나로 받아 둡니다. 한 달에 한 번, 그리고 큰 수정을 하기 전에 받으세요.'}</p></div></section>
      <section class="band"><div class="in two"><div><h2>백업 파일 받기</h2><p>마지막 백업: ${say()}</p><button class="go" data-bkget style="width:100%;margin:14px 0">백업 파일 받기</button>${table(D)}${X.local ? '<p style="margin-top:14px">저장할 곳을 묻는 화면이 나오면 폴더나 SD카드를 고르세요. 묻지 않으면 다운로드 폴더에 들어갑니다. SD카드에는 휴대폰의 내 파일 앱에서 옮길 수 있습니다.</p>' : ''}<p style="margin-top:14px">받은 파일에는 전화번호와 세대 자료가 들어 있습니다. 내 폰이나 USB처럼 나만 보는 곳에 두세요.</p>
      <h2 style="margin-top:32px">엑셀로 보기</h2><p>지출, 민원, 업체, 점검 기록을 표로 받습니다. 이 엑셀로는 되살릴 수 없으니 백업 파일도 함께 받으세요.</p><button data-bkxl style="margin-top:10px">엑셀로 받기</button></div>
      <div><h2 class="m2">백업 파일로 되살리기</h2><p>받아 둔 백업 파일을 고르면 내용을 먼저 보여 줍니다. 고르기만 해서는 아무것도 바뀌지 않습니다.</p><label class="go up">백업 파일 고르기<input id="bk-file" type="file"></label><p role="status" style="margin-top:12px">${esc(msg)}</p>
      ${pend ? `<h3>${pend.at ? new Date(pend.at).toLocaleString('ko-KR', { dateStyle: 'long', timeStyle: 'short' }) + ' 백업' : '백업 내용'}</h3>${table(pend.docs)}<button class="go" data-bkfill style="width:100%;margin-top:14px">없는 기록만 채우기</button><p style="margin:8px 0 14px">지금 기록은 그대로 두고, 지워졌거나 없는 것만 넣습니다.</p><button data-bkall style="width:100%">백업한 때로 모두 되돌리기</button><p style="margin-top:8px">백업한 뒤에 적은 기록은 사라집니다.</p>` : ''}
      ${before ? '<button data-bkundo style="width:100%;margin-top:14px">방금 되살린 것 취소</button>' : ''}
      ${X.local ? `<h2 style="margin-top:32px">폰을 바꿀 때</h2><ol><li>쓰던 폰에서 백업 파일을 받습니다.</li><li>파일을 새 폰으로 옮깁니다.</li><li>새 폰에서 APTP를 열고 위에서 그 파일을 고릅니다.</li></ol><p style="margin-top:10px"><b>크롬에서 인터넷 사용 기록을 지울 때 "쿠키 및 사이트 데이터"는 고르지 마세요.</b> 고르면 기록이 모두 사라집니다. 시크릿 창에서 적은 기록도 창을 닫으면 사라집니다.</p><p style="margin-top:10px">Claude 안의 APTP에서 받은 백업 파일도 여기서 되살릴 수 있습니다.</p><h2 style="margin-top:32px">홈 화면에 추가</h2><p>크롬 오른쪽 위 점 세 개를 누르고 "홈 화면에 추가"를 고르세요. 그다음부터는 앱처럼 열리고 인터넷이 없는 곳에서도 쓸 수 있습니다.</p>${window.APTP_INSTALL ? '<button data-install style="margin-top:10px">홈 화면에 추가</button>' : ''}` : '<h2 style="margin-top:32px">폰을 바꿔도 되나요?</h2><p>기록은 내 Claude 계정에 저절로 저장됩니다. 새 폰에서 같은 계정으로 APTP를 열면 그대로 나옵니다. 백업 파일은 실수로 지웠을 때를 위한 것입니다.</p>'}<p class="mut sm" id="sync">${S.state}</p></div></div></section>`;
    },
    async click(b) {
      const d = b.dataset, r = () => X.render(true);
      if ('bkget' in d) { if (await X.file(`APTP_백업_${iso(new Date())}.json`, pack())) { put('settings', { ...get('settings'), bak: new Date().toISOString() }); r(); } }
      else if ('bkxl' in d) toExcel();
      else if ('bkfill' in d && pend) { apply(pend.docs, false); pend = null; msg = '없던 기록을 채웠습니다.'; r(); }
      else if ('bkall' in d && pend) { if (!d.sure) { d.sure = 1; b.textContent = '한 번 더 누르면 되돌립니다'; return; } apply(pend.docs, true); pend = null; msg = '백업한 때로 되돌렸습니다.'; r(); }
      else if ('bkundo' in d && before) { const k = before; apply(k, true); before = null; msg = '되살리기 전으로 돌려놓았습니다.'; r(); }
    },
    async file(f) { if (!f) return; pend = null; try { if (f.size > 5e7) throw new Error('파일이 너무 큽니다.'); pend = read(await f.text()); msg = '파일을 읽었습니다. 어떻게 되살릴지 고르세요.'; } catch (e) { msg = e.message; } X.render(true); }
  };
};
