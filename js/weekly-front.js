const weekNames = {
  '838023080':'투쿨포스쿨 프로타주 펜슬', '1217467118':'라카 데빌 멜팅 립',
  '1213614687':'밀크터치 듀이 핏 글로우 세럼 치크', '862805190':'밀크터치 젤리핏 틴티드 글로우 틴트',
  '1008957532':'투에이엔 듀얼 치크'
};
async function renderWeeklyFront() {
  const el=document.querySelector('#weekly-front');
  try {
    const response=await fetch('data/market/results.json');
    if (!response.ok) throw Error();
    const week=(await response.json()).live.at(-1);
    if (!week) {el.textContent='저장된 주간 선정이 없습니다.';return}
    const grouped=new Map();
    for(const key of ['최근 상위','전년 시즌','검색 급증']){
      for(const p of week.strategies[key]){
        if(!p.id) continue;
        if(!grouped.has(p.id)) grouped.set(p.id,{...p,evidence:[]});
        grouped.get(p.id).evidence.push(p);
      }
    }
    const picks=[...grouped.values()].sort((a,b)=>b.evidence.length-a.evidence.length);
    const queue=readStore('widen-market-prototype-v1',{});
    const entry=p=>queue[p.name] || Object.values(queue).find(x=>x.id===p.id);
    const label=p=>weekNames[p.id]||p.name;
    const steps=['견적·판매권 확인','업로드 승인됨','게시 확인 대기','게시 확인 완료'];
    const action=['공급가·일본 판매권·배송비를 확인하고 예상 이익을 계산하세요.','승인한 상품을 등록하고 내 판매 URL을 기록하세요.','게시 페이지를 열어 옵션·가격·사진을 대조하세요.','주문과 정산 내역을 대조하세요.'];
    const byStep=n=>picks.filter(p=>entry(p)?.step===n);
    const next=byStep(2)[0]||byStep(1)[0]||picks.find(p=>!entry(p)||entry(p).step===0)||picks[0];
    const stale=localDateISO()>week.nextEnd;
    const reportResponse=await fetch('data/market/week-signals.json').catch(()=>null);
    const report=reportResponse?.ok?(await reportResponse.json())[week.end]:null;
    const summary=report?'<section><h2>지난주 시장 신호</h2><p>'+esc(report.start)+' ~ '+esc(week.end)+' · 일본</p>'+report.signals.map(s=>'<p><a href="'+esc(safeUrl(s.url))+'">'+esc(s.label)+'</a> · '+esc(s.text)+'</p>').join('')+'<small>주중 관측 시점 기준 · 7일 전체 판매량과 전주 대비 검색 증가율 미확인</small></section>':'';
    el.innerHTML=summary+'<small>'+esc(week.nextStart)+' ~ '+esc(week.nextEnd)+' · 일본 Qoo10</small><h2>이번 주 업로드 계획</h2>'+
      '<p>검토 후보 '+picks.length+'종 → 지금 업로드 '+byStep(1).length+'종 → 게시 확인 대기 '+byStep(2).length+'종 → 게시 확인 완료 '+byStep(3).length+'종</p>'+
      (stale?'<p>최근 저장된 주간 계획입니다. 이번 주 선정 자료를 갱신하세요.</p>':'')+
      (next?'<div class="overview-focus"><strong>'+(stale?'이 계획의 다음 행동':'오늘 먼저 할 일')+'</strong><h2>'+esc(label(next))+'</h2><p>'+action[entry(next)?.step||0]+'</p><p>그다음 · '+['예상 주문 이익 5천 원과 이익률 20%를 모두 충족하면 업로드를 승인하세요.','공개 페이지에서 등록 내용을 확인하세요.','다음 점검 때 주문·조회 자료를 확인하세요.','실제 이익을 보고 가격과 재판매 여부를 결정하세요.'][entry(next)?.step||0]+'</p></div>':'')+
      '<div class="week-products">'+picks.map((p,i)=>'<article><img src="images/market/'+esc(p.id)+'.jpg" alt="'+esc(label(p))+'"><small>'+esc(p.category)+' · '+steps[entry(p)?.step||0]+'</small><h3>'+esc(label(p))+'</h3><p>'+p.evidence.map(v=>'<a href="'+esc(safeUrl(v.source))+'">'+esc(v.reason)+'</a>').join(' · ')+'</p><button data-week-pick="'+i+'">'+(entry(p)?'작업 기록 열기':'판매 준비 시작')+'</button></article>').join('')+'</div><p>최근 판매와 전년 시즌 근거가 겹치는 상품을 먼저, 나머지는 최근 부문 1위부터 표시합니다. 주간 판매 예측은 검증 대기입니다.</p>';
    el.onclick=e=>{
      const b=e.target.closest('[data-week-pick]');if(!b)return;
      const p=picks[Number(b.dataset.weekPick)],items=readStore('widen-market-prototype-v1',{});
      if(!Object.values(items).some(x=>x.id===p.id)) items[p.name]??={step:0,id:p.id};
      localStorage.setItem('widen-market-prototype-v1',JSON.stringify(items));location.href='market-board.html#queue';
    };
  }catch{el.textContent='이번 주 선정 자료를 불러오지 못했습니다.'}
}
