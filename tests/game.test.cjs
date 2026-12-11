const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const html = readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const context = vm.createContext({ document: { querySelectorAll: () => [] }, localStorage: { getItem: () => null } });
vm.runInContext(script.slice(0, script.indexOf('// Orthographic projection.')) + '\nthis.engine = { makeGame, defaults, legal, apply, damage, readSaved, distance, neighbors, escorts, isDarkTile };', context);
const { makeGame, defaults, legal, apply, damage } = context.engine;

test('the reference board has opposite check patterns in the camps and three plain middle ranks', () => {
  const rows = Array.from({ length: 9 }, (_, y) =>
    Array.from({ length: 9 }, (_, x) => context.engine.isDarkTile(x, y) ? '#' : '.').join(''));
  assert.deepEqual(rows, [
    '#.#.#.#.#', '.#.#.#.#.', '#.#.#.#.#',
    '.........', '.........', '.........',
    '.#.#.#.#.', '#.#.#.#.#', '.#.#.#.#.'
  ]);
});

test('horizontal, vertical and floor differences each consume distance', () => {
  const { distance, neighbors } = context.engine;
  const p = { x: 4, y: 4, z: 0 };
  assert.equal(distance(p, { x: 7, y: 6, z: 3 }), 8);
  assert.equal(distance(p, { x: 5, y: 5, z: 0 }), 2);
  assert.equal(distance(p, { x: 4, y: 4, z: 1 }), 1);
  assert.equal(distance(p, { x: 5, y: 4, z: 1 }), 2);
  const points = [];
  neighbors(p, (x, y, z) => points.push({ x, y, z }));
  assert.equal(points.length, 5);
  assert.ok(points.every(q => distance(p, q) === 1));
});

test('diagonal movement and attacks require two steps on the same floor', () => {
  const g = makeGame({ ...defaults });
  const p = g.pieces.find(p => p.t === 'sword' && p.side === 0);
  const enemy = g.pieces.find(p => p.t === 'sword' && p.side === 1);
  Object.assign(p, { x: 4, y: 4, z: 0 });
  Object.assign(enemy, { x: 5, y: 5, z: 0 });
  g.pieces = [p, enemy];
  assert.ok(!legal(g, p).some(a => a.kind === 'attack'));
  assert.ok(!legal(g, p).some(a => a.kind === 'move' && a.x === 3 && a.y === 3));
  g.cfg = { ...g.cfg, builds: ['swift', 'balanced'] };
  assert.ok(legal(g, p).some(a => a.kind === 'move' && a.x === 3 && a.y === 3));
  p.t = 'lance';
  assert.ok(legal(g, p).some(a => a.kind === 'attack'));
});
test('speed one permits vertical ascent but not a diagonal ascent', () => {
  const g = makeGame({ ...defaults });
  const p = g.pieces.find(p => p.t === 'sword' && p.side === 0);
  const moves = legal(g, p).filter(a => a.kind === 'move');
  assert.ok(moves.some(a => a.x === p.x && a.y === p.y && a.z === 1));
  assert.ok(!moves.some(a => a.z === 1 && (a.x !== p.x || a.y !== p.y)));
});
test('bow range adds floor changes to horizontal range', () => {
  const g = makeGame({ ...defaults });
  const bow = g.pieces.find(p => p.t === 'bow' && p.side === 0);
  const enemy = g.pieces.find(p => p.t === 'sword' && p.side === 1);
  Object.assign(bow, { x: 4, y: 4, z: 0 });
  g.pieces = [bow, enemy];
  Object.assign(enemy, { x: 7, y: 4, z: 1 });
  assert.ok(!legal(g, bow).some(a => a.kind === 'attack'));
  Object.assign(enemy, { x: 6, y: 4, z: 1 });
  assert.ok(legal(g, bow).some(a => a.kind === 'attack'));
  Object.assign(enemy, { x: 4, y: 4, z: 3 });
  assert.ok(legal(g, bow).some(a => a.kind === 'attack'));
});

test('all difficulty levels have unique initial positions and two treasures', () => {
  for (let stones = 1; stones <= 5; stones++) {
    const g = makeGame({ ...defaults, stones });
    assert.equal(g.pieces.length, 20 + (stones - 1) * 2);
    assert.equal(new Set(g.pieces.map(p => `${p.x},${p.y},${p.z}`)).size, g.pieces.length);
    assert.equal(g.pieces.filter(p => p.t === 'treasure').length, 2);
    assert.equal(g.left, stones + 2);
  }
});
test('moving consumes actions and the last action changes turns', () => {
  const g = makeGame({ ...defaults });
  for (let i = 0; i < 3; i++) {
    const p = g.pieces.find(p => p.side === 0 && p.t === 'sword');
    const a = legal(g, p).find(a => a.kind === 'move');
    assert.ok(a);
    apply(g, a);
    assert.equal(p.x, a.x);
    assert.equal(p.z, a.z);
  }
  assert.equal(g.turn, 1);
  assert.equal(g.turnNo, 2);
  assert.equal(g.left, 3);
});
test('treasure cannot be destroyed by damage', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p => p.side === 1 && p.t === 'treasure');
  damage(g, treasure, 100);
  assert.ok(g.pieces.includes(treasure));
  assert.equal(treasure.hp, treasure.max);
  assert.equal(g.winner, null);
});

test('treasure is not a normal attack target for sword, lance or bow', () => {
  for (const type of ['sword', 'lance', 'bow']) {
    const g = makeGame({ ...defaults });
    const attacker = g.pieces.find(p => p.side === 0 && p.t === type);
    const treasure = g.pieces.find(p => p.side === 1 && p.t === 'treasure');
    Object.assign(attacker, { x: 4, y: 1, z: 0 });
    assert.ok(!legal(g, attacker).some(a => a.kind === 'attack' && a.target === treasure.id));
  }
});

test('a treasure moving over a trap is not destroyed and its escort still follows', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p => p.side === 0 && p.t === 'treasure');
  const move = legal(g, treasure).find(a => a.kind === 'move');
  const escort = context.engine.escorts(g, treasure)[0];
  const old = { x: treasure.x, y: treasure.y, z: treasure.z };
  g.traps = [{ x: move.x, y: move.y, z: move.z, side: 1 }];
  apply(g, move, escort.id);
  assert.ok(g.pieces.includes(treasure));
  assert.equal(treasure.hp, treasure.max);
  assert.equal(g.winner, null);
  assert.deepEqual({ x: escort.x, y: escort.y, z: escort.z }, old);
});

test('defeating the last non-treasure piece wins without capturing the treasure', () => {
  for (const side of [0, 1]) {
    const g = makeGame({ ...defaults });
    const last = g.pieces.find(p => p.side === side && p.t === 'sword');
    g.pieces = g.pieces.filter(p => p.side !== side || p.t === 'treasure' || p.id === last.id);
    damage(g, last, 5);
    assert.equal(g.winner, null);
    damage(g, last, 1);
    assert.equal(g.winner, 1 - side);
    assert.equal(g.pieces.filter(p => p.side === side).length, 1);
    assert.ok(g.pieces.some(p => p.side === side && p.t === 'treasure'));
  }
});

test('a trap eliminating the last escort ends the game with the right victory log', () => {
  const g = makeGame({ ...defaults });
  const last = g.pieces.find(p => p.side === 0 && p.t === 'sword');
  g.pieces = g.pieces.filter(p => p.side !== 0 || p.t === 'treasure' || p.id === last.id);
  last.hp = 2;
  const move = legal(g, last).find(a => a.kind === 'move');
  g.traps = [{ x: move.x, y: move.y, z: move.z, side: 1 }];
  apply(g, move);
  assert.equal(g.winner, 1);
  assert.equal(g.turnNo, 1);
  assert.match(g.events[0].message, /宝だけ/);
});

test('the game continues while another non-treasure piece survives', () => {
  const g = makeGame({ ...defaults });
  const p = g.pieces.find(p => p.side === 1 && p.t === 'sword');
  damage(g, p, 6);
  assert.equal(g.winner, null);
});

function trapCorridor(hp = 6) {
  const g = makeGame({ ...defaults, builds: ['swift', 'balanced'] });
  const p = g.pieces.find(p => p.side === 0 && p.t === 'sword');
  Object.assign(p, { x: 4, y: 4, z: 0, hp });
  const blocks = [[3,4,0],[4,3,0],[4,5,0],[4,4,1]].map(([x,y,z],i) => ({ id: 'block' + i, t: 'sword', side: 0, x,y,z,hp:6,max:6 }));
  g.pieces = [p, ...g.pieces.filter(q => q.t === 'treasure'), ...blocks];
  g.traps = [{ x: 5, y: 4, z: 0, side: 1 }];
  const move = legal(g, p).find(a => a.kind === 'move' && a.x === 6 && a.y === 4 && a.z === 0);
  assert.ok(move);
  return { g, p, move };
}

test('a speed-two move triggers a trap in the middle of its route', () => {
  const { g, p, move } = trapCorridor();
  apply(g, move);
  assert.equal(p.hp, 4);
  assert.equal(p.x, 6);
  assert.equal(g.traps.length, 0);
  assert.equal(g.left, 2);
  assert.match(g.events[0].message, /F5で.*罠/);
});

test('a fatal intermediate trap stops movement and leaves destination traps untouched', () => {
  const { g, p, move } = trapCorridor(2);
  g.traps.push({ x: 6, y: 4, z: 0, side: 1 });
  const result = apply(g, move);
  assert.equal(p.x, 5);
  assert.equal(p.hp, 0);
  assert.ok(!g.pieces.some(q => q.id === p.id));
  assert.equal(g.traps.length, 1);
  assert.equal(g.traps[0].x, 6);
  assert.equal(result.to.x, 5);
  assert.equal(g.last.to.x, 5);
  assert.equal(result.path.length, 1);
});

test('each enemy trap along the route triggers once', () => {
  const { g, p, move } = trapCorridor();
  g.traps.push({ x: 6, y: 4, z: 0, side: 1 });
  apply(g, move);
  assert.equal(p.hp, 2);
  assert.equal(g.traps.length, 0);
});

test('friendly traps along the route are left intact', () => {
  const { g, p, move } = trapCorridor();
  g.traps[0].side = 0;
  apply(g, move);
  assert.equal(p.hp, 6);
  assert.equal(g.traps.length, 1);
});

test('traps outside the chosen route do not trigger', () => {
  const { g, p, move } = trapCorridor();
  g.traps[0].z = 1;
  apply(g, move);
  assert.equal(p.hp, 6);
  assert.equal(g.traps.length, 1);
});

test('fatal intermediate trap on the last ordinary piece ends the game immediately', () => {
  const { g, p, move } = trapCorridor(2);
  for (const q of g.pieces) if (q.id.startsWith('block')) q.side = 1;
  g.left = 1;
  apply(g, move);
  assert.equal(g.winner, 1);
  assert.equal(g.turnNo, 1);
  assert.equal(g.last.to.x, 5);
  assert.match(g.events[0].message, /宝だけ/);
});

test('a move without stored route data still resolves intermediate traps', () => {
  const { g, p, move } = trapCorridor();
  const { path, ...destination } = move;
  apply(g, destination);
  assert.equal(p.hp, 4);
  assert.equal(g.traps.length, 0);
});
test('treasure moves stay in camp and require an escort', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p => p.side === 0 && p.t === 'treasure');
  assert.ok(legal(g, treasure).length > 0);
  assert.ok(legal(g, treasure).every(a => a.y >= 6));
  g.pieces = [treasure];
  assert.equal(legal(g, treasure).length, 0);
});

test('either side can move the opposing treasure out of camp with its own escort', () => {
  for (const side of [0, 1]) {
    const g = makeGame({ ...defaults }, side);
    const treasure = g.pieces.find(p => p.side !== side && p.t === 'treasure');
    const home = g.pieces.find(p => p.side === side && p.t === 'treasure');
    const escort = g.pieces.find(p => p.side === side && p.t === 'sword');
    const defender = g.pieces.find(p => p.side !== side && p.t === 'sword');
    const y = side === 0 ? 2 : 6, outside = side === 0 ? 3 : 5;
    Object.assign(treasure, { x:4,y,z:0 });
    Object.assign(escort, { x:3,y,z:0 });
    g.pieces = [treasure,home,escort,defender];
    const a = legal(g, treasure, false, side).find(a => a.kind === 'move' && a.x === 4 && a.y === outside && a.z === 0);
    assert.ok(a);
    apply(g,a,escort.id);
    assert.equal(g.winner,side);
    assert.equal(treasure.y,outside);
    assert.equal(escort.x,4);
    assert.equal(escort.y,y);
    assert.ok(g.pieces.includes(treasure));
    assert.match(g.events[0].message,/自陣外/);
  }
});

test('opposing treasure cannot be moved without an adjacent piece of the acting side', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p => p.side === 1 && p.t === 'treasure');
  assert.equal(legal(g,treasure,false,0).filter(a=>a.kind==='move').length,0);
});

test('moving an opposing treasure within its camp does not end the game', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p=>p.side===1 && p.t==='treasure');
  const escort = g.pieces.find(p=>p.side===0 && p.t==='sword');
  Object.assign(escort,{x:4,y:1,z:0});
  const a = legal(g,treasure,false,0).find(a=>a.kind==='move' && a.x===4 && a.y===0 && a.z===1);
  assert.ok(a);
  apply(g,a,escort.id);
  assert.equal(g.winner,null);
  assert.equal(g.left,2);
  assert.equal(escort.z,0);
  assert.equal(escort.y,0);
});

test('saved games remain readable after treasure rule changes', () => {
  const g = makeGame({ ...defaults });
  const prior = context.localStorage.getItem;
  context.localStorage.getItem = () => JSON.stringify(g);
  try {
    const saved = context.engine.readSaved();
    assert.ok(saved);
    assert.equal(saved.pieces.length,20);
    assert.equal(saved.winner,null);
  } finally { context.localStorage.getItem = prior; }
});

test('air destination wins over a ground piece overlapping it on screen', async () => {
  const { resolveBoardPick } = await import('../board-picking.mjs');
  const cell = { x: 4, y: 7, z: 1 };
  const target = resolveBoardPick({ cell, choices: [{ ...cell, kind: 'move' }], pieceHits: [{ x: 4, y: 8, z: 0 }], selected: 'white-sword', level: 1 });
  assert.deepEqual(target, cell);
});
test('an empty area inside an air destination is clickable without hitting its ring', async () => {
  const { resolveBoardPick } = await import('../board-picking.mjs');
  const cell = { x: 3, y: 6, z: 2 };
  assert.deepEqual(resolveBoardPick({ cell, choices: [{ ...cell, kind: 'move' }], pieceHits: [], selected: 'white-sword', level: 2 }), cell);
});
test('other floors do not intercept the selected destination floor', async () => {
  const { resolveBoardPick } = await import('../board-picking.mjs');
  const cell = { x: 3, y: 6, z: 1 };
  assert.deepEqual(resolveBoardPick({ cell, choices: [], pieceHits: [{ x: 4, y: 6, z: 0 }], selected: 'white-sword', level: 1 }), cell);
});
test('unselected airborne pieces can still be selected directly', async () => {
  const { resolveBoardPick } = await import('../board-picking.mjs');
  const p = { x: 4, y: 7, z: 2 };
  assert.equal(resolveBoardPick({ cell: { x: 4, y: 8, z: 0 }, choices: [], pieceHits: [p], selected: null, level: 0 }), p);
});
test('an expanded destination on another floor remains directly clickable', async () => {
  const { resolveBoardPick } = await import('../board-picking.mjs');
  const destination = { x: 4, y: 7, z: 1, kind: 'move' };
  assert.equal(resolveBoardPick({ cell: { x: 3, y: 5, z: 0 }, choices: [destination], actionHits: [destination], pieceHits: [{ x: 3, y: 5, z: 0 }], selected: 'white-sword', level: 0 }), destination);
});
