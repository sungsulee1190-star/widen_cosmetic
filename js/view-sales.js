const salePrefix = 'widen-sale:';
const stages = ['후보', '판매 준비', '판매 중', '보류'];
const won = amount => Number(amount).toLocaleString('ko-KR') + '원';

function renderSalesBoard() {
  const board = document.getElementById('sales-board');
  const tracked = Object.entries(readStore('widen-market-prototype-v1', {}));
  const added = tracked.map(([name, x]) => ({name, id:'market-' + (x.id || name), stage:x.step === 3 ? '판매 중' : '판매 준비'}));
  const skus = [...DataStore.skus, ...added.filter(s => !DataStore.skus.some(old => old.name === s.name))];
  const records = Object.keys(localStorage).filter(k => k.startsWith(salePrefix))
    .map(k => readStore(k, null)).filter(Boolean).sort((a,b) => b.date.localeCompare(a.date));
  const stageOf = id => localStorage.getItem('widen-stage:' + id) || skus.find(s => s.id === id)?.stage || stages[0];
  const tasks = [];
  const stageRows = skus.map(s => {
    const stage = stageOf(s.id);
    const research = DataStore.actions.find(a => a.targetSku === s.name && !['완료','보류'].includes(DataStore.getActionState(a.id)));
    const orders = records.filter(r => r.sku === s.id);
    if (stage === '판매 준비') tasks.push([s.name, '공급가·판매권과 등록 자료 확인', '판매 준비로 선택한 상품']);
    if (stage === '판매 중' && !orders.length) tasks.push([s.name, '마켓 주문 내역 대조', '이 상황판에 기록된 주문 0건']);
    if (stage === '후보' && research) tasks.push([s.name, research.task, DataStore.meta.week + ' 조사 · ' + research.purpose]);
    return '<tr><th scope="row">' + esc(s.name) + '</th><td><select aria-label="' + esc(s.name) + ' 관리 상태" data-stage="' + esc(s.id) + '">' +
      stages.map(v => '<option' + (v === stage ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></td><td>' + orders.length + '</td></tr>';
  });
  const pending = records.filter(r => r.cost === null);
  const settled = records.filter(r => r.cost !== null);
  const profit = r => r.revenue - r.cost;
  const orderTasks = [];
  for (const r of records) {
    const reason = r.date + ' · ' + r.order;
    if (r.cost === null) orderTasks.push([r.name, '주문 총변동비 입력', reason + ' · 손익 미확정']);
  }
  const orders = new Map();
  for (const r of records) {
    if (!orders.has(r.order)) orders.set(r.order, []);
    orders.get(r.order).push(r);
  }
  for (const [order, items] of orders) {
    if (items.some(r => r.cost === null)) continue;
    const margin = items.reduce((n,r) => n + profit(r), 0);
    const revenue = items.reduce((n,r) => n + r.revenue, 0);
    if (margin < 5000 || margin < revenue * .2)
      orderTasks.push([items.map(r => r.name).join(', '), '판매가와 배송·매입비 검토', order + ' · 주문 공헌이익 ' + won(margin) + ' / 목표 5천 원·20%']);
  }
  const allTasks = orderTasks.concat(tasks);
  const taskItem = ([name, action, reason]) => '<li><strong>' + esc(action) + '</strong> · ' + esc(name) + '<p>' + esc(reason) + '</p></li>';
  board.innerHTML = `
    <section class="overview-focus"><h2>지금 할 일</h2>
      <ul>${allTasks.slice(0,3).map(taskItem).join('') || '<li>현재 기록에서 도출된 할 일이 없습니다.</li>'}</ul>
      ${allTasks.length > 3 ? '<details><summary>나머지 ' + (allTasks.length-3) + '건 보기</summary><ul>' + allTasks.slice(3).map(taskItem).join('') + '</ul></details>' : ''}
    </section>
    <section class="card sales-section"><h2>판매할 상품</h2>
      <p>${stages.map(v => v + ' ' + skus.filter(s => stageOf(s.id) === v).length + '종').join(' · ')}</p>
      <table><thead><tr><th>상품</th><th>관리 상태</th><th>기록 주문</th></tr></thead><tbody>${stageRows.join('')}</tbody></table></section>
    <section class="card sales-section"><h2>판매한 상품</h2>
      <p>주문 ${orders.size}건 · 순매출 ${won(records.reduce((n,r) => n+r.revenue,0))} · 비용 입력분 공헌이익 ${won(settled.reduce((n,r) => n+profit(r),0))} · 비용 대기 ${pending.length}건</p>
      <form id="sale-form"><label>상품<select name="sku" required>${skus.map(s => '<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('')}</select></label>
      <label>주문일<input name="date" type="date" value="${localDateISO()}" required></label>
      <label>주문번호<input name="order" required></label><label>수량<input name="qty" type="number" min="1" step="1" value="1" required></label>
      <label>상품별 주문 순매출(원)<input name="revenue" type="number" min="0" required></label>
      <label>상품별 총변동비(원)<input name="cost" type="number" min="0" placeholder="미확정 시 공란"></label>
      <button>주문 저장</button></form><p>같은 주문번호와 상품으로 저장하면 기존 기록을 갱신합니다. 금액은 수량 전체의 원화 합계입니다.</p>
      ${records.length ? '<table><thead><tr><th>주문 / 상품</th><th>수량</th><th>순매출 / 공헌이익</th><th></th></tr></thead><tbody>' + records.map((r,i) => '<tr><th>'+esc(r.date)+' · '+esc(r.order)+'<br>'+esc(r.name)+'</th><td>'+r.qty+'</td><td>'+won(r.revenue)+' / '+(r.cost===null?'비용 대기':won(profit(r)))+'</td><td><button data-edit="'+i+'">수정</button></td></tr>').join('')+'</tbody></table>' : '<p>입력된 주문이 없습니다.</p>'}
      <small>상품 상태와 주문은 현재 브라우저에 저장됩니다.</small></section>`;
  const form = board.querySelector('form');
  board.onchange = e => {
    if (!e.target.matches('[data-stage]')) return;
    localStorage.setItem('widen-stage:' + e.target.dataset.stage,e.target.value);
    renderSalesBoard();
  };
  board.onclick = e => {
    if (!e.target.matches('[data-edit]')) return;
    const r = records[Number(e.target.dataset.edit)];
    for (const field of ['sku','date','order','qty','revenue','cost']) form.elements[field].value = r[field] ?? '';
    form.elements.cost.focus();
  };
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const sku = skus.find(s => s.id === f.sku);
    const order = f.order.trim();
    if (!order || !sku) return;
    const r = {sku:sku.id,name:sku.name,order,date:f.date,qty:Number(f.qty),revenue:Number(f.revenue),cost:f.cost === '' ? null : Number(f.cost)};
    localStorage.setItem(salePrefix + JSON.stringify([order,sku.id]),JSON.stringify(r));
    renderSalesBoard();
  };
}
