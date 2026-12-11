import { createBoard } from '../../three-board.mjs';
import { drawVictory } from '../../board-effects.mjs';

const E = window.demoEngine;
const stage = document.querySelector('#stage');
let videoTime = 0;
const board = createBoard(stage, { isDarkTile: E.isDarkTile, pick() {}, level() {}, escape() {} }, { recording: true, clock: () => videoTime });
const source = stage.querySelector('canvas');
const strike = stage.querySelector('.strike-overlay');
const output = document.querySelector('#output'), ctx = output.getContext('2d');
const game = E.makeGame({ ...E.defaults, mode: 'local', builds: ['balanced', 'balanced'] });
const pieceAt = (x, y) => game.pieces.find(p => p.x === x && p.y === y && p.z === 0);
const knight = pieceAt(1, 6), carrier = pieceAt(4, 7), treasure = pieceAt(4, 0);
const blackBow = pieceAt(5, 0);
let preparedActions = 0;
let effect = null, selected = null, level = 0, victoryAt = null;
const snapshots = [];
function legalAction(p, kind, x, y, z) {
  const a = E.legal(game, p, false, game.turn).find(a => a.kind === kind && a.x === x && a.y === y && a.z === z);
  if (!a || game.winner !== null || (p.t !== 'treasure' && p.side !== game.turn)) {
    throw new Error('Illegal promo action ' + JSON.stringify({ actor: p.id, kind, x, y, z, turn: game.turn }));
  }
  return a;
}
// Play both armies into position. Each waypoint is one legal move from the previous cell.
function prepare(p, route) {
  for (const [x, y, z = 0] of route) {
    if (game.turn !== p.side) E.advance(game);
    E.apply(game, legalAction(p, 'move', x, y, z));
    preparedActions++;
  }
}
prepare(pieceAt(4, 2), [[4,3],[3,3]]);
prepare(pieceAt(1, 2), [[1,2,1],[2,2,1],[3,2,1],[4,2,1]]);
prepare(pieceAt(3, 0), [[3,1],[3,2]]);
prepare(pieceAt(2, 1), [[2,2],[2,3]]);
prepare(knight, [[1,5],[2,5],[3,5],[4,5],[4,4],[4,3]]);
prepare(pieceAt(3, 6), [[3,6,1],[3,5,1],[3,4,1]]);
prepare(pieceAt(5, 6), [[5,5],[5,4],[5,3],[5,2]]);
prepare(carrier, [[4,6],[4,5],[3,5],[2,5],[1,5],[1,4],[1,3],[1,2],[1,1],[2,1],[3,1]]);
if (game.turn === 0) E.advance(game);
E.advance(game);

function sync() {
  const choices = selected ? E.legal(game, selected, false, game.turn) : [];
  board.update(game, choices, selected?.id, level, effect);
}
function select(p) { selected = p; level = p.z; effect = null; sync(); }
function perform(p, kind, x, y, z) {
  const a = legalAction(p, kind, x, y, z);
  const actor = { ...p }, controller = game.turn;
  const victim = a.target ? { ...game.pieces.find(q => q.id === a.target) } : null;
  const escort = p.t === 'treasure' ? E.escorts(game, p, controller).find(q => q.id === carrier.id) : null;
  if (p.t === 'treasure' && !escort) throw new Error('Missing escort');
  const escortBefore = escort && { ...escort };
  const result = E.apply(game, a, escort?.id);
  const movers = kind === 'move' ? [{ before: actor, to: result.to, path: result.path }] : [];
  if (escortBefore) movers.push({ before: escortBefore, to: actor });
  effect = { action: { ...a, ...result.to }, controller, actor, victim, movers };
  selected = null; level = result.to.z; sync();
  snapshots.push({ time: videoTime, controller, actor: actor.id, from: [actor.x, actor.y, actor.z], kind, to: result.to, escort: escort?.id, winner: game.winner });
}
const events = [
  [0, () => select(knight)],
  [240, () => perform(knight, 'move', 4, 3, 1)],
  [1120, () => perform(knight, 'attack', 4, 2, 1)],
  [2390, () => { effect = null; sync(); }],
  [3550, () => select(carrier)],
  [3850, () => perform(carrier, 'move', 3, 0, 0)],
  [4950, () => perform(blackBow, 'attack', 3, 0, 0)],
  [6250, () => { E.advance(game); select(treasure); }],
  [6900, () => perform(treasure, 'move', 4, 1, 0)],
  [8050, () => perform(treasure, 'move', 4, 2, 0)],
  [9200, () => perform(treasure, 'move', 4, 3, 0)],
  [10000, () => {
    if (game.winner !== 0 || treasure.y !== 3) throw new Error('Treasure extraction did not win');
    effect = null; sync(); victoryAt = videoTime;
  }]
];
const shots = [
  // time, azimuth, elevation, distance, target X / height / Z in board space
  [0,      1.05, .89, 8.3,  0, 1.25, -1.12],
  [920,    1.02, .82, 8.0,  0, 1.60, -1.30],
  [2380,    .96, .81, 7.9,  0, 1.65, -1.45],
  [4750,   2.71, .87, 8.1, -.1, .75, -3.45],
  [6300,   2.71, .87, 8.1, -.1, .75, -3.45],
  [7050,   2.42, .92, 7.5, -.12, .70, -3.13],
  [9800,   1.77, .91, 7.6, 0, .76, -1.35],
  [12200,  1.73, .91, 7.7, 0, .80, -1.35]
];
function cameraAt(time) {
  const next = shots.findIndex(s => s[0] > time);
  if (next < 0) { board.camera(...shots.at(-1).slice(1)); return; }
  const a = shots[next - 1], b = shots[next];
  const u = (time - a[0]) / (b[0] - a[0]), t = u * u * (3 - 2 * u);
  board.camera(...a.slice(1).map((v, i) => v + t * (b[i + 1] - v)));
}
let eventIndex = 0;
window.drawPromo = time => {
  while (eventIndex < events.length && events[eventIndex][0] <= time) {
    const [at, run] = events[eventIndex++]; videoTime = at; run();
  }
  videoTime = time; cameraAt(time); board.frame(time);
  ctx.drawImage(source, 0, 0); ctx.drawImage(strike, 0, 0);
  if (victoryAt !== null) drawVictory(ctx, output.width, output.height, time - victoryAt);
  return output.toDataURL('image/png');
};
window.promoInfo = { preparedActions, size: [output.width, output.height], continuousPosition: true };
window.promoFinal = () => ({ winner: game.winner, treasure: { ...treasure }, victoryAt, snapshots });
await document.fonts.ready;
window.promoReady = true;
