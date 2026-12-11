const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const html = readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const context = vm.createContext({ document: { querySelectorAll: () => [] }, localStorage: { getItem: () => null } });
vm.runInContext(script.slice(0, script.indexOf('// Orthographic projection.')) + '\nthis.engine = { makeGame, defaults, legal, apply, damage, readSaved, distance, neighbors, escorts };', context);
const { makeGame, defaults, legal, apply, damage } = context.engine;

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
test('capturing a treasure ends the game', () => {
  const g = makeGame({ ...defaults });
  damage(g, g.pieces.find(p => p.side === 1 && p.t === 'treasure'), 1);
  assert.equal(g.winner, 0);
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
test('treasure moves stay in camp and require an escort', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p => p.side === 0 && p.t === 'treasure');
  assert.ok(legal(g, treasure).length > 0);
  assert.ok(legal(g, treasure).every(a => a.y >= 6));
  g.pieces = [treasure];
  assert.equal(legal(g, treasure).length, 0);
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
