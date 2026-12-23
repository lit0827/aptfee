// 업체와 계약: 연락처, 계약 만료일. 엑셀 업체 주소록을 올리면 한꺼번에 넣습니다
const Biz = X => {
  const { get, put, esc, won, num, toast } = X, $ = s => document.querySelector(s); let q = '', msg = '', edit = null;
  const list = () => get('biz').list || [], key = b => [b.n, b.job, b.start || '', b.start || b.end ? '' : b.who || ''].join('|');
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const left = b => { if (!b.end) return null; const [y, m, d] = b.end.split('-').map(Number), t = new Date(); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
  const tag = b => { const l = left(b); return l === null ? '' : `<span class="dd ${l < 0 ? 'late' : l <= 60 ? 'soon' : ''}">${l < 0 ? `${-l}일 전 끝남` : l === 0 ? '오늘 끝남' : `${l}일 남음`}</span>`; };
  const near = () => list().filter(b => { const l = left(b); return l !== null && l <= 60; }).sort((a, b) => left(a) - left(b));
  function add(rows) {
    const map = new Map(list().map(b => [key(b), b])); let n = 0; rows.forEach(b => { const k = key(b), o = map.get(k); if (!o) n++; map.set(k, { ...b, id: o?.id || k }); });
    put('biz', { list: [...map.values()] }); return n;
  }
  const F = [['n', '업체 이름'], ['job', '맡은 일'], ['who', '담당자'], ['tel', '전화번호'], ['start', '계약 시작', 'date'], ['end', '계약 끝', 'date'], ['won', '계약 금액'], ['memo', '메모']];
  const rows = () => { const L = list().filter(b => !q || [b.n, b.job, b.who].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a, b) => (left(a) ?? 1e9) - (left(b) ?? 1e9) || a.n.localeCompare(b.n, 'ko'));
    return L.map(b => `<div class="due"><h3>${esc(b.n)}</h3>${tag(b)}<div>${esc([b.job, b.who, b.won].filter(Boolean).join(' · '))}${b.end ? `<br>계약 ${esc(b.start || '?')} ~ ${esc(b.end)}` : ''}${b.memo ? `<br><span class="mut">${esc(b.memo)}</span>` : ''}</div><div class="row">${String(b.tel || '').split(/\s*,\s*/).filter(t => /^[\d-]{8,}$/.test(t)).map(t => `<a class="call" href="tel:${esc(t)}">${esc(t)}</a>`).join('')}<button data-bizedit="${esc(b.id)}">고치기</button><button data-bizdel="${esc(b.id)}">삭제</button></div></div>`).join('') || `<p>${q ? '찾는 업체가 없습니다.' : '아직 등록한 업체가 없습니다. 승강기, 전기안전관리, 소방, 저수조, 소독 업체부터 넣어 두세요.'}</p>`; };
  return {
    near, left, tag, add,
    view: () => { const e = list().find(b => b.id === edit) || {};
      return `<section class="band b"><div class="in"><a class="back" href="#work" style="color:inherit">사무 메뉴로</a><h1>업체와 계약</h1><p style="margin-top:10px">계약이 끝나기 60일 전부터 오늘 화면에 알려 줍니다. 비상 때는 전화번호를 누르면 바로 걸립니다.</p></div></section>
      <section class="band"><div class="in two"><div><h2>엑셀로 한꺼번에 넣기</h2><p>업체 주소록이나 계약 현황 엑셀을 고르면 업체, 전화번호, 계약 기간을 찾아 넣습니다.</p><label class="go up">업체 엑셀 고르기<input id="biz-file" type="file"></label><p role="status" style="margin-top:12px">${esc(msg)}</p>
      <details ${edit !== null ? 'open' : ''}><summary>${e.id ? '업체 고치기' : '하나씩 넣기'}</summary><div>${F.map(([k, l, t]) => `<label class="f">${l}<input id="bz-${k}" type="${t || 'text'}" ${k === 'tel' ? 'inputmode="tel"' : ''} value="${esc(e[k])}"></label>`).join('')}<div class="row"><button class="go" data-bizsave>저장</button>${e.id ? '<button data-bizedit="">그만두기</button>' : ''}</div></div></details></div>
      <div><h2 class="m2">등록한 업체 ${num(list().length)}곳</h2><label class="f">업체 찾기<input id="biz-q" type="search" placeholder="예: 승강기" value="${esc(q)}"></label><div id="biz-list">${rows()}</div></div></div></section>
      <section class="band p"><div class="in"><h2>계약이 끝나 갈 때</h2><ol><li>계약서에서 자동 연장 조항과 해지 통보 기한을 먼저 봅니다.</li><li>60일 전까지 연장할지, 다시 입찰할지 소장과 정합니다.</li><li>보험은 하루도 비지 않게 새 증권의 시작일을 확인합니다.</li><li>무상 유지관리 기간이 끝나는 설비는 유상 계약 견적을 미리 받습니다.</li></ol></div></section>`; },
    async file(f) {
      if (!f) return; msg = '파일을 읽고 있습니다...'; X.render(true);
      try { const lib = await Excel.load(), v = Excel.vendors(Excel.sheets(await f.arrayBuffer(), f.name, lib)); if (v.length) { const n = add(v); msg = `${v.length}건을 찾아 ${n}건을 새로 넣었습니다.${v.length > n ? ' 나머지는 내용을 새로 고쳤습니다.' : ''}`; } else msg = '업체 이름 칸을 찾지 못했습니다. 머리글에 업체명이 있는지 확인해 주세요.'; }
      catch { msg = '파일을 열지 못했습니다. 엑셀 파일(xlsx, xls)인지 확인해 주세요.'; }
      X.render(true);
    },
    click(b) {
      const d = b.dataset;
      if ('bizsave' in d) { const o = {}; F.forEach(([k]) => o[k] = $('#bz-' + k).value.trim()); if (!o.n) { toast('업체 이름을 적어 주세요'); return true; } if (o.start && o.end && o.end < o.start) { toast('계약 끝 날짜가 시작보다 빠릅니다'); return true; } const old = edit; o.id = old || key(o) + '|' + Date.now(); put('biz', { list: [...list().filter(x => x.id !== o.id), o] }); edit = null; X.render(true); toast('저장했습니다'); }
      else if ('bizedit' in d) { edit = d.bizedit || null; X.render(true); if (edit) $('#bz-n').scrollIntoView({ block: 'center' }); }
      else if ('bizdel' in d) { if (b.dataset.sure) { put('biz', { list: list().filter(x => x.id !== d.bizdel) }); X.render(true); toast('삭제했습니다'); } else { b.dataset.sure = 1; b.textContent = '한 번 더 누르면 삭제'; } }
      else return false; return true;
    },
    input(t) { if (t.id !== 'biz-q') return false; q = t.value; $('#biz-list').innerHTML = rows(); return true; }
  };
};
