const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Load the actual game engine and CPU, omitting only browser rendering and timers.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const core = source.slice(0, source.indexOf('// Orthographic projection.'));
const cpu = source.slice(source.indexOf('function aiChoice(g) {'), source.indexOf('function queueCpu() {'));
let randomState = 1;
const seededMath = Object.create(Math);
seededMath.random = () => {
  randomState = (randomState + 0x6D2B79F5) >>> 0;
  let t = randomState;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const engine = new Function('document', 'localStorage', 'Math', core + cpu + '\nreturn { makeGame, defaults, aiChoice, apply, advance, inCamp };')(
  { querySelectorAll: () => [] }, { getItem: () => null }, seededMath
);
const count = Number(process.argv[2] || 50);
const maxTurns = Number(process.argv[3] || 200);
const outPath = path.resolve(process.argv[4] || path.join(__dirname, '..', 'analysis', 'cpu-balance.json'));
if (!Number.isInteger(count) || count < 1 || !Number.isInteger(maxTurns) || maxTurns < 1) throw new Error('Positive integer trial count and turn limit required');

function fingerprint(g) {
  return JSON.stringify([g.turn, g.left, g.pieces.map(p => [p.id,p.x,p.y,p.z,p.hp]), g.traps.map(t => [t.side,t.x,t.y,t.z]).sort()]);
}
function play(builds, first, seed) {
  randomState = seed;
  const g = engine.makeGame({ ...engine.defaults, mode: 'local', builds: [...builds] }, first);
  const seen = new Map();
  let actions = 0, passes = 0, status = 'turn_limit';
  while (g.winner === null && g.turnNo <= maxTurns) {
    const key = fingerprint(g), times = (seen.get(key) || 0) + 1;
    seen.set(key, times);
    if (times >= 3) { status = 'repetition'; break; }
    const action = engine.aiChoice(g);
    if (action) { engine.apply(g, action); actions++; }
    else { engine.advance(g); passes++; }
    const positions = new Set(g.pieces.map(p => `${p.x},${p.y},${p.z}`));
    if (positions.size !== g.pieces.length) throw new Error('Overlapping pieces');
    if (g.pieces.some(p => p.hp <= 0 || p.x < 0 || p.x > 8 || p.y < 0 || p.y > 8 || p.z < 0 || p.z > 3)) throw new Error('Invalid board state');
  }
  let reason = status;
  if (g.winner !== null) {
    status = 'decided';
    const treasure = g.pieces.find(p => p.side !== g.winner && p.t === 'treasure');
    reason = treasure && !engine.inCamp(treasure.side, treasure.y) ? 'treasure_out_of_camp' : 'treasure_only';
  }
  return { builds, first, seed, status, winner: g.winner, reason, turns: g.turnNo, actions, passes, survivors: g.pieces.map(p => ({ side:p.side,type:p.t,hp:p.hp,x:p.x,y:p.y,z:p.z })) };
}
function wilson(wins, n) {
  if (!n) return null;
  const z = 1.96, p = wins / n, d = 1 + z*z/n;
  const middle = (p + z*z/(2*n))/d;
  const half = z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
  return [middle-half,middle+half];
}
function summarize(games) {
  const decided = games.filter(g => g.status === 'decided');
  const firstWins = decided.filter(g => g.winner === g.first).length;
  const mixed = decided.filter(g => g.builds[0] !== g.builds[1]);
  const swiftWins = mixed.filter(g => g.builds[g.winner] === 'swift').length;
  return {
    games:games.length, decided:decided.length,
    repetitions:games.filter(g=>g.status==='repetition').length,
    turnLimits:games.filter(g=>g.status==='turn_limit').length,
    whiteWins:decided.filter(g=>g.winner===0).length,
    firstWins, secondWins:decided.length-firstWins,
    firstWinRate:decided.length ? firstWins/decided.length : null,
    firstWinRate95CI:wilson(firstWins,decided.length),
    mixedDecided:mixed.length, swiftWins, balancedWins:mixed.length-swiftWins,
    swiftWinRate:mixed.length ? swiftWins/mixed.length : null,
    swiftWinRate95CI:wilson(swiftWins,mixed.length),
    meanTurns:games.reduce((s,g)=>s+Math.min(g.turns,maxTurns),0)/games.length,
    winReasons:{ treasure_out_of_camp:decided.filter(g=>g.reason==='treasure_out_of_camp').length, treasure_only:decided.filter(g=>g.reason==='treasure_only').length }
  };
}
const started = Date.now();
const games = [], groups = [];
for (const builds of [['balanced','balanced'],['swift','balanced'],['balanced','swift'],['swift','swift']]) {
  for (const first of [0,1]) {
    const batch = [];
    for (let i=0; i<count; i++) {
      const game = play(builds,first,20261211+i);
      games.push(game); batch.push(game);
      if ((i+1)%10===0) console.log(JSON.stringify({ progress:games.length,total:count*8,builds,first,elapsedSeconds:Math.round((Date.now()-started)/1000) }));
    }
    const group = { builds,first,...summarize(batch) };
    groups.push(group); console.log(JSON.stringify({ group }));
  }
}
const result = {
  metadata:{ sourceHash:crypto.createHash('sha256').update(source).digest('hex'), trialsPerCell:count,maxTurns,repetitionThreshold:3,seedBase:20261211,stones:1,initialPosition:'existing asymmetric white/black positions',elapsedSeconds:(Date.now()-started)/1000 },
  total:summarize(games),groups,
  buildMatchups:[['balanced','balanced'],['swift','balanced'],['balanced','swift'],['swift','swift']].map(builds=>({builds,...summarize(games.filter(g=>g.builds.join()===builds.join()))})),
  mixedByInitiative:[0,1].map(swiftFirst=>({swiftFirst:!!swiftFirst,...summarize(games.filter(g=>g.builds[0]!==g.builds[1] && Number(g.builds[g.first]==='swift')===swiftFirst))})),
  games
};
fs.mkdirSync(path.dirname(outPath),{recursive:true});
fs.writeFileSync(outPath,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({output:outPath,total:result.total,elapsedSeconds:result.metadata.elapsedSeconds}));
