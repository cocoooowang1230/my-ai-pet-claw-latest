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
  const hud = $('.hud');
  hud.classList.add('demo-hud');
  const wallet = document.createElement('div');
  wallet.className = 'wallet-controls';
  const walletLabel = document.createElement('span');
  walletLabel.className = 'wallet-label';
  wallet.append(walletLabel);
  const rp = button('rpCurrency', wallet);
  const credits = button('creditsCurrency', wallet);
  const points = $('#points').parentElement;
  const creditCounter = $('#balance').parentElement;
  points.classList.add('wallet-points');
  wallet.append(points);
  credits.append(...creditCounter.childNodes);
  creditCounter.remove();
  const shortcuts = document.createElement('div');
  shortcuts.className = 'reward-shortcuts';
  const rewards = button('demoRewards', shortcuts);
  shortcuts.append($('#collection'));
  hud.append(wallet, shortcuts);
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
    catch(error) {
      $('#modalContent .reward-error')?.remove();
      const notice=Object.assign(document.createElement('p'),{className:'reward-error',textContent:error.message});
      notice.setAttribute('role','alert');
      $('#modalContent').append(notice);
    }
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
      body = data.shop.map((item,index)=>'<article class="reward-card"><div class="reward-product"><span class="reward-product-icon" aria-hidden="true">🎁</span><div><strong>'+
        escape(item.name)+'</strong><small>'+tr('剩餘庫存','In stock','남은 재고')+' '+item.stock+'</small></div></div>'+
        '<div class="reward-buy"><button data-buy="'+index+'" data-pay="RP">'+tr('兌換','Redeem','교환')+' · '+data.prices.RP+' RP</button><button data-buy="'+index+
        '" data-pay="Credits">'+tr('兌換','Redeem','교환')+' · '+data.prices.Credits+' Credits</button></div></article>').join('')||
        '<p class="reward-empty">'+tr('目前沒有可兌換的商品','No items available to redeem','교환 가능한 상품이 없습니다')+'</p>';
    }
    if(tab==='warehouse') {
      body = state.awards.map((item,index)=>'<article class="reward-card reward-item"><div><strong>'+escape(item.prizeName)+'</strong><small>'+
        (item.status?tr('已申請寄送','Shipping requested','배송 신청 완료'):tr('已入庫','In warehouse','보관 중'))+
        '</small></div><button data-item="'+index+'">'+tr('查看獎品','View item','상품 보기')+'</button></article>').join('')||
        '<p class="reward-empty">'+tr('倉庫目前沒有獎品','Your warehouse is empty','보관함이 비어 있습니다')+'</p>';
      if(!state.user) body+='<button id="warehouseLogin">'+tr('登入以回收或寄送','Sign in to recycle or ship','회수 또는 배송하려면 로그인하세요')+'</button>';
    }
    if(tab==='orders') {
      body=data.orders.map(order=>'<article class="reward-card"><strong>'+escape(order.name)+'</strong><small>'+escape(order.country||'')+' · '+escape(order.created.slice(0,10))+'</small><p>'+tr('示範寄送申請','Demo shipping request','체험 배송 신청')+'</p></article>').join('')||'<p class="reward-empty">'+tr('目前沒有寄送紀錄','No shipping requests yet','배송 신청 내역이 없습니다')+'</p>';
    }
    if(tab==='exchange') {
      body='<p>SP → RP · 1:1</p><form id="demoExchange"><label>SP <input name="amount" type="number" min="1" max="'+state.points+'" required></label><button>'+tr('轉換','Exchange','전환')+'</button></form>';
    }
    const balances=[['RP',state.rp],['Credits',state.credits],['SP',state.points]];
    show(sections.find(([id])=>id===tab)[1],'<div class="reward-panel"><nav class="reward-nav" aria-label="'+tr('獎勵選單','Rewards navigation','보상 메뉴')+'">'+
      sections.map(([id,label])=>'<button data-reward-tab="'+id+'" aria-current="'+(id===tab?'page':'false')+'">'+label+'</button>').join('')+
      '</nav><dl class="reward-balances">'+balances.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+Number(value).toLocaleString()+'</dd></div>').join('')+
      '</dl><section class="reward-body">'+body+'</section></div>');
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
      '<div class="reward-buy">'+Object.entries(recycling).map(([unit,value])=>'<button data-recycle="'+unit+'">'+tr('回收','Recycle','회수')+' · '+value+' '+unit+'</button>').join('')+'</div>'+
      '<button id="requestShipping">'+tr('申請示範寄送','Request demo shipping','체험 배송 신청')+'</button>' : '';
    show(item.prizeName,'<div class="reward-panel"><p>'+tr('倉庫獎品','Warehouse item','보관함 상품')+'</p>'+controls+
      '<button id="returnWarehouse">'+tr('回到倉庫','Back to warehouse','보관함으로 돌아가기')+'</button></div>');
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
      walletLabel.textContent=tr('抓取幣別','Play with','플레이 통화');
      rp.textContent='RP '+(state.rp??0);
      rp.setAttribute('aria-pressed',String(currency==='RP'));
      credits.setAttribute('aria-pressed',String(currency==='Credits'));
      for(const el of [account,rewards,rp,credits]) el.disabled=busy;
    }
  };
}
