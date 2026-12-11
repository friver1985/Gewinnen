const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const html = readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const context = vm.createContext({ document: { querySelectorAll: () => [] }, localStorage: { getItem: () => null } });
vm.runInContext(script.slice(0, script.indexOf('// Orthographic projection.')) + '\nthis.engine = { makeGame, defaults, legal, apply, damage, readSaved };', context);
const { makeGame, defaults, legal, apply, damage } = context.engine;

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
test('treasure moves stay in camp and require an escort', () => {
  const g = makeGame({ ...defaults });
  const treasure = g.pieces.find(p => p.side === 0 && p.t === 'treasure');
  assert.ok(legal(g, treasure).length > 0);
  assert.ok(legal(g, treasure).every(a => a.y >= 6));
  g.pieces = [treasure];
  assert.equal(legal(g, treasure).length, 0);
});
