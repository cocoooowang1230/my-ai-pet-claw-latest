export function setupRewards({ $, tr, show, getState, setState, render, api, escape }) {
  let currency = 'Credits';
  const button = (id, parent) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.id = id;
    parent.append(el);
    return el;
  };
  const account = button('demoAccount', $('.utility'));
  const rewards = button('demoRewards', $('.hud'));
  const rp = button('rpCurrency', $('.hud'));
  const credits = button('creditsCurrency', $('.hud'));
  const accountDialog = () => {
    const signedIn = !!getState().user;
    show(tr('展示帳戶','Demo account','체험 계정'),
      '<p>'+ (signedIn ? 'Demo Player' : tr('使用內建測試帳戶體驗，無需輸入個人資料。','Try the built-in account without entering personal information.','개인 정보 입력 없이 체험 계정을 사용할 수 있습니다.'))+
      '</p><button id="accountAction">'+(signedIn?tr('登出','Sign out','로그아웃'):tr('登入展示帳戶','Sign in as demo player','체험 계정 로그인'))+'</button>');
    $('#accountAction').onclick=()=>action(async()=>{
      setState(await api('/api/demo/account',{action:signedIn?'logout':'login'}));
      if(signedIn) currency='Credits';
      render();
      $('#modal').close();
    });
  };
  account.onclick=accountDialog;
  rewards.onclick=()=>open('shop');
  rp.onclick=()=>{ if(!getState().user) return accountDialog(); currency='RP'; render(); };
  credits.onclick=()=>{ currency='Credits'; render(); };

  async function action(work) {
    const buttons = [...document.querySelectorAll('#modalContent button')];
    buttons.forEach(button=>button.disabled=true);
    try { await work(); }
    catch(error) { $('#modalContent').append(Object.assign(document.createElement('p'),{textContent:error.message})); }
    finally { buttons.forEach(button=>button.disabled=false); }
  }

  async function open(tab='warehouse') {
    if(!getState().user && tab!=='warehouse') return accountDialog();
    const data = await api('/api/demo/rewards');
    const state = getState();
    const sections = [
      ['shop',tr('商店','Shop','상점')], ['warehouse',tr('我的倉庫','Warehouse','보관함')],
      ['orders',tr('寄送紀錄','Shipping history','배송 내역')], ['exchange',tr('點數轉換','Exchange points','포인트 전환')]
    ];
    let body = '';
    if(tab==='shop') {
      body = data.shop.map((item,index)=>'<p><strong>'+escape(item.name)+'</strong> · '+tr('庫存','Stock','재고')+' '+item.stock+
        ' <button data-buy="'+index+'" data-pay="RP">'+data.prices.RP+' RP</button> <button data-buy="'+index+'" data-pay="Credits">'+data.prices.Credits+' Credits</button></p>').join('');
    }
    if(tab==='warehouse') {
      body = state.awards.map((item,index)=>'<p><button data-item="'+index+'">'+escape(item.prizeName)+'</button> '+
        (item.status?tr('已申請寄送','Shipping requested','배송 신청 완료'):'')+'</p>').join('')||'<p>'+tr('倉庫目前沒有獎品','Your warehouse is empty','보관함이 비어 있습니다')+'</p>';
      if(!state.user) body+='<button id="warehouseLogin">'+tr('登入以回收或寄送','Sign in to recycle or ship','회수 또는 배송하려면 로그인하세요')+'</button>';
    }
    if(tab==='orders') {
      body=data.orders.map(order=>'<p>'+escape(order.name)+' · '+escape(order.country||'')+' · '+escape(order.created.slice(0,10))+' · '+tr('示範寄送申請','Demo shipping request','체험 배송 신청')+'</p>').join('')||'<p>'+tr('目前沒有寄送紀錄','No shipping requests yet','배송 신청 내역이 없습니다')+'</p>';
    }
    if(tab==='exchange') {
      body='<p>SP → RP · 1:1</p><form id="demoExchange"><label>SP <input name="amount" type="number" min="1" max="'+state.points+'" required></label><button>'+tr('轉換','Exchange','전환')+'</button></form>';
    }
    show(sections.find(([id])=>id===tab)[1],'<div>'+sections.map(([id,label])=>'<button data-reward-tab="'+id+'" aria-pressed="'+(id===tab)+'">'+label+'</button>').join(' ')+
      '</div><p>RP '+state.rp+' · Credits '+state.credits+' · SP '+state.points+'</p>'+body);
    document.querySelectorAll('[data-reward-tab]').forEach(el=>el.onclick=()=>action(()=>open(el.dataset.rewardTab)));
    document.querySelectorAll('[data-buy]').forEach(el=>el.onclick=()=>action(()=>mutate(
      {action:'redeem',id:data.shop[el.dataset.buy].id,currency:el.dataset.pay},'warehouse')));
    document.querySelectorAll('[data-item]').forEach(el=>el.onclick=()=>openItem(state.awards[el.dataset.item],data.recycling));
    if($('#warehouseLogin')) $('#warehouseLogin').onclick=accountDialog;
    if($('#demoExchange')) $('#demoExchange').onsubmit=event=>{
      event.preventDefault();
      action(()=>mutate({action:'exchange',amount:new FormData(event.target).get('amount')},'exchange'));
    };
  }
  async function mutate(payload, tab) {
    setState(await api('/api/demo/rewards',payload));
    render();
    await open(tab);
  }
  function openItem(item, recycling) {
    const controls = !item.status && getState().user ?
      '<p>'+Object.entries(recycling).map(([unit,value])=>'<button data-recycle="'+unit+'">'+tr('回收','Recycle','회수')+' '+value+' '+unit+'</button>').join(' ')+'</p>'+
      '<button id="requestShipping">'+tr('申請示範寄送','Request demo shipping','체험 배송 신청')+'</button>' : '';
    show(item.prizeName,'<p>'+tr('倉庫獎品','Warehouse item','보관함 상품')+'</p>'+controls+
      ' <button id="returnWarehouse">'+tr('回到倉庫','Back to warehouse','보관함으로 돌아가기')+'</button>');
    $('#returnWarehouse').onclick=()=>action(()=>open());
    document.querySelectorAll('[data-recycle]').forEach(el=>el.onclick=()=>action(()=>mutate({action:'recycle',id:item.id,currency:el.dataset.recycle},'warehouse')));
    if($('#requestShipping')) $('#requestShipping').onclick=()=>shipping(item);
  }
  function shipping(item) {
    show(tr('示範寄送','Demo shipping','체험 배송'),
      '<p>'+tr('只填測試資料。系統只記錄申請狀態與目的地。','Enter sample details only. Only the request status and destination are kept.','테스트 정보만 입력하세요. 신청 상태와 배송지만 기록합니다.')+
      '</p><form id="shipForm" autocomplete="off"><label>'+tr('目的地','Destination','배송지')+
      '<select name="country"><option value="TW">'+tr('台灣','Taiwan','대만')+'</option><option value="KR">'+tr('韓國','South Korea','대한민국')+'</option></select></label><label>'+
      tr('收件人','Recipient','받는 사람')+'<input required></label><label>'+tr('電話','Phone','전화번호')+'<input type="tel" required></label><label>'+
      'Email<input type="email" required></label><label>'+tr('地址','Address','주소')+'<textarea required></textarea></label><button>'+
      tr('完成示範申請','Submit demo request','체험 신청 완료')+'</button></form>');
    $('#shipForm').onsubmit=event=>{
      event.preventDefault();
      const country=new FormData(event.target).get('country');
      action(()=>mutate({action:'ship',id:item.id,country},'orders'));
    };
  }
  return {
    open, accountDialog, shipping, get currency(){ return currency; },
    update(busy) {
      const state=getState();
      account.textContent=state.user?tr('帳戶','Account','계정'):tr('登入','Sign in','로그인');
      rewards.textContent=tr('獎勵','Rewards','보상');
      rp.textContent='RP '+(state.rp??0);
      credits.textContent='Credits '+state.credits;
      rp.setAttribute('aria-pressed',String(currency==='RP'));
      credits.setAttribute('aria-pressed',String(currency==='Credits'));
      for(const el of [account,rewards,rp,credits]) el.disabled=busy;
    }
  };
}
