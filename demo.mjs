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
      stats: { total: state.plays, spent: draws.length * cost, wins: state.awards.length }
    });
  }
  const body = JSON.parse(options?.body || '{}');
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
  if (state.credits < cost) return error('點數不足', 409);
  const pool = prizes.filter(prize => prize.enabled && prize.stock > 0 && prize.probability > 0);
  if (!pool.length) return error('獎池尚未開放或獎品已送完', 409);
  const guaranteed = state.guaranteeCost > 0 && state.roundSpend + cost >= state.guaranteeCost;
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
    cost,
    config: JSON.stringify({ guaranteed, missRate, guaranteeCost: state.guaranteeCost,
      prizes: pool.map(({ name, probability, stock }) => ({ name, probability, stock })) })
  };
  const updated = {
    ...state, credits: state.credits - cost, plays: state.plays + 1,
    roundSpend: winner ? 0 : state.roundSpend + cost,
    awards: winner ? [{ id: draw.id, prizeName: draw.name, prizeImage: draw.image, created: draw.created }, ...state.awards] : state.awards
  };
  const updatedPool = prizes.map(prize => prize === winner ? { ...prize, stock: prize.stock - 1 } : prize);
  return save({ state: updated, prizes: updatedPool, draws: [{ ...draw, image: '' }, ...draws] })
    ? Response.json({ draw, state: updated }) : storageError();
}
