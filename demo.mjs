const key = 'petclaw-demo-v2';
const cost = 10;
const defaults = {
  state: { credits: 300, plays: 0, roundSpend: 0, guaranteeCost: 150, points: 0, awards: [] },
  missRate: 70,
  prizes: [{ id: 'demo-capsule', name: '活動限定獎品', image: '', probability: 100, stock: 30, enabled: true }],
  draws: [],
  audit: []
};
const demo = { ...defaults, ...JSON.parse(sessionStorage.getItem(key) || 'null') };
demo.state = { ...demo.state, rp: demo.state.rp ?? 3000, rpSpend: demo.state.rpSpend ?? 0,
  points: demo.state.rp === undefined ? Math.max(1000,demo.state.points) : demo.state.points };
const currencies = {
  RP: { balance: 'rp', spend: 'rpSpend', cost: 300 },
  Credits: { balance: 'credits', spend: 'roundSpend', cost: 10 }
};
const prices = { RP: 500, Credits: 30 };
const recycling = { RP: 100, Credits: 5, SP: 40 };
const success = data => Response.json(data);

function save(next) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ...demo, ...next }));
    Object.assign(demo, next);
    return true;
  } catch {
    return false;
  }
}

const error = (message, status = 400) => Response.json({ error: message }, { status });
const storageError = () => error('分頁儲存空間不足，請縮小獎品圖片');

export async function demoFetch(url, options) {
  const { state, prizes, draws, audit, missRate } = demo;
  if (url === '/api/player') return Response.json(state);
  if (url === '/api/admin/data') {
    return Response.json({
      prizes, draws, audit, missRate, guaranteeCost: state.guaranteeCost,
      stats: { total: state.plays, spent: draws.filter(draw => draw.currency !== 'RP').reduce((sum, draw) => sum + draw.cost, 0), wins: draws.filter(draw => draw.prize).length }
    });
  }
  const body = JSON.parse(options?.body || '{}');
  if (url === '/api/demo/account') {
    const user = body.action === 'login' ? { name: 'Demo Player' } : null;
    return save({ state: { ...state, user } }) ? success(demo.state) : storageError();
  }
  if (url === '/api/demo/rewards') {
    const shop = prizes.filter(prize => prize.enabled && prize.stock > 0);
    if (!options) return success({ shop, prices, recycling, orders: demo.orders ?? [] });
    if (!state.user) return error('請先登入展示帳戶', 401);
    const updated = structuredClone(state);
    let inventory = prizes;
    let orders = demo.orders ?? [];
    const currency = currencies[body.currency];
    if (body.action === 'exchange') {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > updated.points) return error('請輸入有效的 SP 點數');
      updated.points -= amount;
      updated.rp += amount;
    } else if (body.action === 'redeem') {
      const prize = shop.find(item => item.id === body.id);
      if (!prize || !currency || updated[currency.balance] < prices[body.currency]) return error('庫存或點數不足', 409);
      updated[currency.balance] -= prices[body.currency];
      updated.awards.unshift({ id: crypto.randomUUID(), prizeName: prize.name, prizeImage: prize.image, created: new Date().toISOString() });
      inventory = prizes.map(item => item === prize ? { ...item, stock: item.stock - 1 } : item);
    } else {
      const award = updated.awards.find(item => item.id === body.id && !item.status);
      if (!award) return error('獎品已處理或不存在', 409);
      if (body.action === 'recycle') {
        const balance = body.currency === 'SP' ? 'points' : currency?.balance;
        if (!balance) return error('請選擇回收幣別');
        updated[balance] += recycling[body.currency];
        updated.awards = updated.awards.filter(item => item.id !== award.id);
      } else if (body.action === 'ship') {
        if (!['TW','KR'].includes(body.country)) return error('請選擇支援的寄送目的地');
        award.status = 'shipping_requested';
        orders = [{ id: crypto.randomUUID(), name: award.prizeName, created: new Date().toISOString(), country: body.country }, ...orders];
      } else {
        return error('未知操作');
      }
    }
    return save({ state: updated, prizes: inventory, orders }) ? success(updated) : storageError();
  }
  if (url === '/api/admin/prizes') {
    const { guaranteeCost, missRate: rate, prizes: pool } = body;
    if (!Number.isInteger(guaranteeCost) || guaranteeCost < 0 || guaranteeCost > 100000 || guaranteeCost % 10) {
      return error('保夾門檻須為 10 的倍數，0 為停用');
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return error('MISS 率須為 0–100%');
    if (!Array.isArray(pool) || pool.length > 50 || pool.some(prize =>
      !prize.name.trim() || !Number.isFinite(prize.probability) || prize.probability < 0 ||
      prize.probability > 100 || !Number.isInteger(prize.stock) || prize.stock < 0)) {
      return error('請檢查獎品名稱、權重與庫存，獎品上限 50 筆');
    }
    const entry = { created: new Date().toISOString(), action: '更新獎池設定' };
    return save({ state: { ...state, guaranteeCost }, prizes: pool, missRate: rate, audit: [entry, ...audit].slice(0, 50) })
      ? Response.json({ ok: true }) : storageError();
  }
  if (url !== '/api/draw') return error('API 不存在', 404);

  const previous = draws.find(draw => draw.id === body.requestId);
  if (previous) return Response.json({ draw: previous, state });
  const currencyName = body.currency === 'RP' ? 'RP' : 'Credits';
  const currency = currencies[currencyName];
  if (currencyName === 'RP' && !state.user) return error('請先登入展示帳戶', 401);
  if (state[currency.balance] < currency.cost) return error('點數不足', 409);
  const pool = prizes.filter(prize => prize.enabled && prize.stock > 0 && prize.probability > 0);
  if (!pool.length) return error('獎池尚未開放或獎品已送完', 409);
  const threshold = currencyName === 'RP' ? 3000 : state.guaranteeCost;
  const guaranteed = threshold > 0 && state[currency.spend] + currency.cost >= threshold;
  let winner;
  if (guaranteed || Math.random() * 100 >= missRate) {
    let roll = Math.random() * pool.reduce((sum, prize) => sum + prize.probability, 0);
    winner = pool.find(prize => (roll -= prize.probability) < 0) ?? pool.at(-1);
  }
  const draw = {
    id: body.requestId,
    player: '展示玩家',
    prize: winner?.id ?? null,
    name: winner?.name ?? '未中獎',
    image: winner?.image ?? '',
    created: new Date().toISOString(),
    cost: currency.cost,
    currency: currencyName,
    config: JSON.stringify({ guaranteed, missRate, guaranteeCost: threshold,
      prizes: pool.map(({ name, probability, stock }) => ({ name, probability, stock })) })
  };
  const updated = {
    ...state, [currency.balance]: state[currency.balance] - currency.cost, plays: state.plays + 1,
    [currency.spend]: winner ? 0 : state[currency.spend] + currency.cost,
    awards: winner ? [{ id: draw.id, prizeName: draw.name, prizeImage: draw.image, created: draw.created }, ...state.awards] : state.awards
  };
  const updatedPool = prizes.map(prize => prize === winner ? { ...prize, stock: prize.stock - 1 } : prize);
  return save({ state: updated, prizes: updatedPool, draws: [{ ...draw, image: '' }, ...draws] })
    ? Response.json({ draw, state: updated }) : storageError();
}
