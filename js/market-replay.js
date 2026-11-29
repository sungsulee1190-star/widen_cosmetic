const marketApp = document.getElementById('app');
const queueKey = 'widen-market-prototype-v1';
let reports, results;
let weekIndex = 0;
const categories = ['립','아이','치크'];
const metricNames = {sales:'판매 증가', rank:'순위 상승·상위 유지', search:'검색 지속', views:'조회 증가'};
const brand = name => name.match(/^\[([^\]]+)\]/)?.[1] || name;
const source = url => '<a href="'+esc(safeUrl(url))+'">원문 ↗</a>';
function compare(year, current) {
  return categories.map(cat => {
    const rows = year.rows.filter(r => r.category === cat);
    const now = current.rows.filter(r => r.category === cat);
    const hits = rows.filter(r => now.some(n => n.id === r.id));
    return '<tr><th>'+cat+'</th><td>'+hits.length+' / '+rows.length+'</td><td>'+hits.map(r=>esc(r.name)).join(' · ')+'</td></tr>';
  }).join('');
}
function productCard(p, observed, live) {
  const pic = reports.some(r => r.rows.some(x => x.id===p.id && x.rank<=3));
  const metrics = Object.entries(metricNames).map(([k,label])=>{
    const v=observed[k];
    return v ? label+' '+v.before+' → '+v.after+' '+source(v.source) : '';
  }).filter(Boolean);
  return '<article>'+(pic?'<img src="images/market/'+esc(p.id)+'.jpg" alt="'+esc(p.name)+'">':'')+
    '<small>'+esc(p.category)+' · '+esc(p.published)+'</small><h3>'+esc(p.name)+'</h3><p>'+esc(p.reason)+' '+source(p.source)+'</p>'+
    (metrics.length?'<p>'+metrics.join(' · ')+'</p>':'')+
    (live && /^\d+$/.test(p.id)?'<button data-pick="'+esc(p.name)+'" data-id="'+esc(p.id)+'">검토 목록에 담기</button>':'')+'</article>';
}
function render() {
  const live=location.hash!=='#oct';
  const weeks=live?results.live:results.replay;
  const selected=weeks[live?weeks.length-1:weekIndex];
  document.querySelector('#title').textContent=live?'12월 상품 선정과 업로드':'10월 상품 선정 재현';
  document.querySelectorAll('nav a').forEach(a=>{if(a.hash===(live?'#dec':'#oct'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const oct=reports.find(r=>r.month==='2026-10');
  const prior=reports.find(r=>r.month==='2025-10');
  const sep=reports.find(r=>r.month==='2026-09');
  const queue=Object.values(readStore(queueKey,{}));
  const stageCount=n=>queue.filter(x=>x.step===n).length;
  let html=live?'<div class="band"><b>오늘 업로드 '+stageCount(1)+'건 · 게시 확인 대기 '+stageCount(2)+'건</b><p>자료 확인 중 '+stageCount(0)+'건 · 게시 확인 완료 '+stageCount(3)+'건</p><a href="market-board.html#queue">승인·게시 URL 확인 →</a>　<a href="index.html">주문·공헌이익 확인 →</a></div>':
    '<h2>작년 같은 달의 인기 상품을 골랐다면</h2><p>공식샵 판매수량 TOP 5 재진입 · 같은 상품번호 기준</p><div class="scroll"><table><tr><th>부문</th><th>재진입</th><th>유지한 상품</th></tr>'+compare(prior,oct)+'</table></div><p>2025년 10월 '+source(prior.source)+' · 2026년 10월 '+source(oct.source)+'</p>';
  if(!live){
    const adjacent=reports.filter(r=>['2025-09','2025-11'].includes(r.month));
    html+='<details><summary>시즌 후보와 스테디 후보를 가르는 인접 월 비교</summary>';
    for(const cat of categories){
      const winners=prior.rows.filter(r=>r.category===cat);
      const stable=winners.filter(p=>adjacent.every(r=>r.rows.some(x=>x.category===cat&&x.id===p.id)));
      html+='<p>'+cat+' · 2025년 9~11월 연속 TOP 5 '+stable.length+'/5 · '+stable.map(x=>esc(x.name)).join(' · ')+'</p>';
    }
    html+=adjacent.map(r=>r.month+' '+source(r.source)).join(' · ')+'</details>';
  }
  if(live && results.latestCapture){
    const cap=results.latestCapture;
    html+='<p>공개 랭킹 확인 '+esc(cap.observedAt)+' · '+(cap.status==='missing'?'수집 자료 없음':esc(cap.products.length)+'개 상품 링크 · '+esc(cap.keywords.join(', ')))+' '+source(cap.source)+'</p>';
  }
  if(!selected){marketApp.innerHTML=html+'<p>확정한 주간 선정 기록이 없습니다.</p>';return}
  html+='<h2>주간 선정 기록</h2><div class="controls">'+(live?'선정 마감 '+selected.end:'<label>선정 마감 <select id="week">'+weeks.map((w,i)=>'<option value="'+i+'" '+(i===weekIndex?'selected':'')+'>'+w.end+'</option>').join('')+'</select></label>')+
    ' · 결과 기간 '+selected.nextStart+' ~ '+selected.nextEnd+' · 기준 '+esc(selected.version)+'</div>';
  for(const [label,picks] of Object.entries(selected.strategies)){
    const scores=selected.scores[label];
    html+='<h3>'+esc(label)+' · '+picks.length+'개</h3>';
    if(!picks.length){html+='<p>조건을 충족한 관측 없음 · 일본 주간 검색지수와 직전 4주 자료가 필요합니다.</p>';continue}
    html+='<p>'+Object.entries(metricNames).map(([k,name])=>{const known=scores.filter(s=>s[k]);return name+' '+(known.length?known.filter(s=>s[k].hit).length+'/'+known.length:'판정 대기')}).join(' · ')+'</p><div class="cards">'+picks.map((p,i)=>productCard(p,scores[i],live)).join('')+'</div>';
  }
  html+='<details><summary>신규 검색어 · 한국 선행 신호 · 카테고리 검색 관심</summary>';
  const signals=[...selected.emerging.map(v=>v.name+' · '+v.reason),...selected.leading.map(v=>v.name+' · 한국 상승 '+v.gain+'점 / 다음 주 일본 '+(v.japan.join(', ')||'미관측')),...selected.interest.map(v=>v.market+' '+v.name+' · 기준 대비 '+v.gain+'점')];
  html+='<p>'+ (signals.map(esc).join('<br>')||'해당 주간 검색 자료 미확보')+'</p></details>';
  html+='<details><summary>브랜드와 카테고리 흐름 · 9월 → 10월</summary><p>부문별 TOP 5 상품 수 변화입니다. 부문 전체 판매량과 주간 실적은 자료 대기입니다.</p>';
  for(const c of categories){
    const count=r=>r.rows.filter(x=>x.category===c).reduce((a,x)=>{const b=brand(x.name);a[b]=(a[b]||0)+1;return a},{});
    const a=count(sep),b=count(oct);
    html+='<p><b>'+c+'</b>　'+Object.keys(b).filter(k=>b[k]>(a[k]||0)).map(k=>esc(k)+' '+(a[k]||0)+' → '+b[k]).join(' · ')+'</p>';
  }
  html+='9월 '+source(sep.source)+' · 10월 '+source(oct.source)+'</details><details><summary>선정 기준과 자료 범위</summary><p>시즌과 최근 상위는 공통 3개 부문별 1위 한 종씩입니다. 일본 검색 급증은 직전 4주 중앙값 대비 50% 이상, 10점 이상 오른 검색어 중 상승폭 상위 3개입니다. 발표일 이후에만 후보 선정에 사용합니다.</p><p>판매·순위·검색·조회 결과는 관측한 주만 분모에 넣습니다. QSM은 내 매장, Google Trends는 일본 상대 검색 관심, 네이버는 한국 선행 신호입니다. Amazon JP는 보고서 접근 권한이 있을 때 보조 자료로 사용합니다.</p></details>';
  marketApp.innerHTML=html;
  const selector=document.querySelector('#week');if(selector)selector.onchange=()=>{weekIndex=Number(selector.value);render()};
  for(const button of marketApp.querySelectorAll('[data-pick]')){
    const items=readStore(queueKey,{});
    if(items[button.dataset.pick]){button.disabled=true;button.textContent='검토 목록에 담김'}
    button.onclick=()=>{const latest=readStore(queueKey,{});latest[button.dataset.pick]??={step:0,id:button.dataset.id};localStorage.setItem(queueKey,JSON.stringify(latest));render()};
  }
}
async function loadMarket(){
  try{
    [reports,results]=await Promise.all(['rankings','results'].map(async name=>{
      const res=await fetch('data/market/'+name+'.json');if(!res.ok)throw Error(name);return res.json()
    }));render();
  }catch{marketApp.textContent='자료를 불러오지 못했습니다. 로컬 서버에서 다시 열어 주세요.'}
}
window.addEventListener('hashchange',()=>results&&render());
window.addEventListener('pageshow',()=>results&&render());
loadMarket();
