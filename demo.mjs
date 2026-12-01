const cost = 10;
const state = { credits: 300, plays: 0, roundSpend: 0, guaranteeCost: 150, points: 0, awards: [] };
const draws = new Map();

export async function demoFetch(url, options) {
  if (url === '/api/player') return Response.json(state);

  const { requestId } = JSON.parse(options.body);
  if (draws.has(requestId)) return Response.json(draws.get(requestId));
  if (state.credits < cost) return Response.json({ error: '點數不足' }, { status: 409 });

  const guaranteed = state.roundSpend + cost >= state.guaranteeCost;
  const won = guaranteed || Math.random() < 0.3;
  const draw = {
    id: requestId,
    prize: won ? 'demo-capsule' : null,
    name: won ? '活動限定獎品' : '未中獎',
    image: '',
    config: JSON.stringify({ guaranteed })
  };
  state.credits -= cost;
  state.plays += 1;
  state.roundSpend = won ? 0 : state.roundSpend + cost;
  if (won) {
    state.awards.unshift({
      id: draw.id, prizeName: draw.name, prizeImage: draw.image, created: new Date().toISOString()
    });
  }
  const result = { draw, state: structuredClone(state) };
  draws.set(requestId, result);
  return Response.json(result);
}
