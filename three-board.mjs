import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { resolveBoardPick } from './board-picking.mjs?v=2';
import { drawStrike } from './board-effects.mjs';

const names = { treasure: '宝', sword: '剣', lance: '槍', bow: '弓', clerk: '文官', supply: '補給' };
const height = 1.85;
const position = p => new THREE.Vector3(p.x - 4, p.z * height, p.y - 4);

export function createBoard(host, callbacks, { recording = false, clock = () => performance.now() } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: recording });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x182938, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const container = document.createElement('div');
  container.className = 'webgl-board';
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'ゲヴィンネン立体盤。右ドラッグで回転、ホイールでズーム。矢印キーでマスを選びEnterで決定、PageUp・PageDownで段を変更。');
  container.append(canvas);
  const overlay = document.createElement('canvas');
  overlay.className = 'strike-overlay'; overlay.setAttribute('aria-hidden', 'true');
  container.append(overlay);
  const ink = overlay.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  host.prepend(container);
  const hint = document.createElement('div');
  hint.className = 'camera-hint';
  hint.textContent = '右ドラッグで回転 · ホイールでズーム\nタッチ：1本指で回転・2本指でズーム';
  hint.style.whiteSpace = 'pre-line';
  container.append(hint);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(43, 1, .1, 120);
  camera.position.set(12, 12, 15);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = recording ? 3 : 10;
  controls.maxDistance = 33;
  controls.minPolarAngle = .15;
  controls.maxPolarAngle = Math.PI * .49;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  scene.add(new THREE.HemisphereLight(0xe1f5ff, 0x344358, 2.4));
  const light = new THREE.DirectionalLight(0xffe4b4, 3.2);
  light.position.set(4, 15, 8);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  scene.add(light);
  const fill = new THREE.DirectionalLight(0x87c9ff, 1.6);
  fill.position.set(-8, 6, -6);
  scene.add(fill);

  function material(color, metalness = .25) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness: .35 });
  }
  const gold = material(0xb99a60, .75);
  const white = material(0xf2e5c6, .35);
  const black = material(0x34485f, .45);
  const steel = material(0xd5e5eb, .8);
  function mesh(geometry, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  mesh(new THREE.BoxGeometry(9.65, .4, 9.65), black, scene, 0, -.28);
  mesh(new THREE.BoxGeometry(9.8, .07, 9.8), gold, scene, 0, -.09);
  const tiles = new THREE.Group();
  const pieces = new THREE.Group();
  const markers = new THREE.Group();
  const effects = new THREE.Group();
  scene.add(tiles, pieces, markers, effects);
  const tileGeo = new THREE.BoxGeometry(.985, .065, .985);
  const lightTile = material(0xe7d9b8), darkTile = material(0x52677f);
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const tile = mesh(tileGeo, callbacks.isDarkTile(x, y) ? darkTile : lightTile, tiles, x - 4, 0, y - 4);
    tile.userData.cell = { x, y, z: 0 };
  }
  const groundGrid = new THREE.GridHelper(9, 9, 0x786f60, 0x786f60);
  groundGrid.position.y = .034;
  scene.add(groundGrid);
  const grids = [];
  for (let z = 1; z < 4; z++) {
    const grid = new THREE.GridHelper(9, 9, 0xe2bf7a, 0x7babb8);
    grid.position.y = z * height;
    grid.material.transparent = true;
    grid.material.opacity = .24;
    grid.material.depthWrite = false;
    scene.add(grid);
    grids.push(grid);
  }
  const pickPlane = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  pickPlane.rotation.x = -Math.PI / 2;
  scene.add(pickPlane);
  const activeDeck = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ color: 0x7dbfc9, transparent: true, opacity: .08, side: THREE.DoubleSide, depthWrite: false }));
  activeDeck.rotation.x = -Math.PI / 2; scene.add(activeDeck);
  const levelHint = document.createElement('div');
  levelHint.className = 'level-hint';
  container.append(levelHint);

  const textures = new Map();
  function label(text, color = '#fff1cc') {
    const key = text + color;
    if (!textures.has(key)) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 96;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#152535e6'; ctx.beginPath(); ctx.roundRect(2, 2, 252, 92, 18); ctx.fill();
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 46px sans-serif'; ctx.fillText(text, 128, 49);
      const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
      textures.set(key, texture);
    }
    // Labels remain visible through other pieces and grids, including airborne pieces.
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.get(key), depthTest: false, depthWrite: false }));
    sprite.visible = !recording;
    sprite.scale.set(.76, .285, 1); sprite.renderOrder = 20;
    return sprite;
  }
  for (let z = 0; z < 4; z++) {
    const tag = label(z ? `空中${z}` : '地上');
    tag.position.set(-5.15, z * height + .15, 0); tag.scale.multiplyScalar(1.5); scene.add(tag);
  }
  const cylinder = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, 24);
  const models = new Map();
  function figure(p) {
    const group = new THREE.Group();
    const body = p.side ? black : white;
    mesh(cylinder(.33, .39, .13), gold, group, 0, .12);
    mesh(cylinder(.27, .32, .13), body, group, 0, .23);
    if (p.t === 'treasure') {
      mesh(cylinder(.24, .15, .13), gold, group, 0, .36);
      const jewel = mesh(new THREE.OctahedronGeometry(.32), new THREE.MeshStandardMaterial({
        color: p.side ? 0x149cde : 0xf19a26, emissive: p.side ? 0x034366 : 0x694317,
        emissiveIntensity: .7, metalness: .20, roughness: .21, flatShading: true
      }), group, 0, .74);
      jewel.scale.y = 1.43; jewel.rotation.y = Math.PI / 8;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        mesh(new THREE.ConeGeometry(.054, .32, 4), gold, group, Math.cos(a) * .22, .49, Math.sin(a) * .22);
      }
    } else {
      mesh(new THREE.ConeGeometry(.25, .48, 12), body, group, 0, .48);
      mesh(new THREE.SphereGeometry(.125, 16, 12), steel, group, 0, .80);
      if (['sword', 'lance', 'bow'].includes(p.t)) {
        // Winged mount and rider silhouette, with a distinct weapon per role.
        for (const side of [-1, 1]) {
          const wing = mesh(new THREE.ConeGeometry(.16, .52, 3), body, group, side * .24, .58, .06);
          wing.rotation.z = side * -.65;
        }
        if (p.t === 'bow') {
          const bow = mesh(new THREE.TorusGeometry(.22, .025, 8, 24, Math.PI), gold, group, .26, .76);
          bow.rotation.z = -Math.PI / 2;
        } else {
          const shaft = mesh(cylinder(.025, .025, p.t === 'lance' ? .88 : .5), steel, group, .27, .80);
          shaft.rotation.z = -.3;
          mesh(new THREE.ConeGeometry(.07, .19, 4), steel, group, .39, p.t === 'lance' ? 1.27 : 1.08);
        }
      } else if (p.t === 'supply') {
        mesh(new THREE.BoxGeometry(.18, .25, .16), gold, group, .24, .57);
      } else {
        mesh(new THREE.BoxGeometry(.33, .05, .25), gold, group, 0, .62, .20);
      }
    }
    const text = label((p.side ? '黒 ' : '白 ') + names[p.t], p.side ? '#bce5ff' : '#ffe4a6');
    text.position.set(0, 1.35, 0); group.add(text);
    const ring = mesh(new THREE.TorusGeometry(.39, .025, 8, 40), new THREE.MeshBasicMaterial({ color: p.side ? 0x7dd3ff : 0xffd584, depthTest: false }), group, 0, .06);
    ring.rotation.x = Math.PI / 2; ring.renderOrder = 10;
    group.userData.selectionRing = ring;
    group.traverse(o => { o.userData.piece = p; });
    return group;
  }
  function clear(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse(o => { o.geometry?.dispose(); if (o.material && ![gold, white, black, steel].includes(o.material)) o.material.dispose(); });
    }
  }
  let state, activeLevel = 0, picked = null, activeChoices = [], animation = null, animationStart = 0;
  let strikeVisible = false;
  function update(game, choices, selected, level, effect) {
    state = game; activeLevel = level; picked = selected;
    activeChoices = choices;
    pickPlane.position.y = level * height;
    activeDeck.position.y = level * height + .035; activeDeck.visible = level > 0;
    levelHint.textContent = '操作する段：' + (level ? '空中' + level + '段' : '地上') + (selected ? ' · 緑のマスをクリックして移動' : ' · 駒を選択してください');
    grids.forEach((grid, i) => { grid.material.opacity = i + 1 === level ? .65 : .20; });
    clear(pieces); clear(markers); clear(effects); models.clear();
    for (const p of game.pieces) {
      const group = figure(p); group.position.copy(position(p)); pieces.add(group); models.set(p.id, group);
      if (p.hp < p.max) {
        const health = label(`${p.hp}/${p.max}`, '#ffb6a3'); health.position.set(0, 1.65, 0); group.add(health);
      }
      if (p.z) {
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p.x - 4, .04, p.y - 4), position(p)]);
        const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: p.side ? 0x83cfff : 0xffd78b, dashSize: .12, gapSize: .12, transparent: true, opacity: .6 }));
        line.computeLineDistances(); markers.add(line);
      }
    }
    for (const mover of effect?.movers || []) {
      if (models.has(mover.before.id)) continue;
      const fallen = figure(mover.before);
      fallen.userData.fallen = true;
      fallen.position.copy(position(mover.before));
      effects.add(fallen); models.set(mover.before.id, fallen);
    }
    for (const a of choices) {
      const color = a.kind === 'attack' ? 0xff826c : a.kind === 'heal' ? 0x8ef2b8 : 0x63e5c2;
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(.90, .90), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
      tile.rotation.x = -Math.PI / 2; tile.position.copy(position(a)); tile.position.y += .075; tile.userData.cell = a; markers.add(tile);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.30, .045, 8, 32), new THREE.MeshBasicMaterial({ color, depthTest: false }));
      ring.rotation.x = Math.PI / 2; ring.position.copy(position(a)); ring.position.y += .10;
      ring.renderOrder = 12; ring.userData.cell = a; markers.add(ring);
    }
    const p = game.pieces.find(p => p.id === selected);
    const treasure = effect?.actor?.t === 'treasure' ? effect.actor : p?.t === 'treasure' ? p : null;
    if (treasure && treasure.side !== (effect?.controller ?? game.turn)) {
      const boundary = mesh(new THREE.PlaneGeometry(9, .055), new THREE.MeshBasicMaterial({ color: 0xffcb70, side: THREE.DoubleSide }), markers, 0, .055, treasure.side ? -1.5 : 1.5);
      boundary.rotation.x = -Math.PI / 2;
      const glow = mesh(new THREE.TorusGeometry(.45, .032, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffde85 }), models.get(treasure.id), 0, .16);
      glow.rotation.x = Math.PI / 2;
    }
    if (p) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.44, .05, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffeea0, depthTest: false }));
      ring.rotation.x = Math.PI / 2; ring.position.copy(position(p)); ring.position.y += .10; ring.renderOrder = 13; markers.add(ring);
    }
    if (effect !== animation) { animation = effect; animationStart = clock(); }
    if (effect?.action.kind === 'attack' && effect.victim && !models.has(effect.victim.id)) {
      const victim = figure(effect.victim);
      victim.userData.fallen = true;
      victim.position.copy(position(effect.victim));
      effects.add(victim); models.set(effect.victim.id, victim);
    }
    if (effect && ['heal', 'trap'].includes(effect.action.kind)) {
      const color = 0x86ffbe;
      const bolt = mesh(new THREE.SphereGeometry(.12, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false }), effects);
      bolt.name = 'bolt'; bolt.renderOrder = 25;
      const flash = mesh(new THREE.TorusGeometry(.4, .06, 8, 32), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false }), effects);
      flash.name = 'flash'; flash.rotation.x = Math.PI / 2; flash.position.copy(position(effect.action)); flash.position.y += .4; flash.renderOrder = 25;
    }
    resize();
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (overlay.width !== canvas.width || overlay.height !== canvas.height) {
      overlay.width = canvas.width; overlay.height = canvas.height;
    }
  }
  new ResizeObserver(resize).observe(container);
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let down;
  const pointers = new Set();
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { pointers.add(e.pointerId); down = pointers.size === 1 ? { x: e.clientX, y: e.clientY, button: e.button } : null; });
  canvas.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); down = null; });
  canvas.addEventListener('pointerup', e => {
    pointers.delete(e.pointerId);
    if (!down || down.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || !state) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    scene.updateMatrixWorld(true);
    const hit = raycaster.intersectObject(pickPlane)[0];
    let cell = null;
    if (hit) {
      const x = Math.floor(hit.point.x + 4.5), y = Math.floor(hit.point.z + 4.5);
      if (x >= 0 && x < 9 && y >= 0 && y < 9) cell = { x, y, z: activeLevel };
    }
    const pieceHits = raycaster.intersectObjects(pieces.children, true).map(h => h.object.userData.piece).filter(Boolean);
    const actionHits = raycaster.intersectObjects(markers.children.filter(o => o.userData.cell), false).map(h => h.object.userData.cell);
    const target = resolveBoardPick({ cell, choices: activeChoices, actionHits, pieceHits, selected: picked, level: activeLevel });
    if (target) callbacks.pick(target.x, target.y, target.z);
  });
  let cursorX = 4, cursorY = 8;
  const cursor = new THREE.Mesh(new THREE.TorusGeometry(.46, .022, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
  cursor.rotation.x = Math.PI / 2; cursor.visible = false; cursor.renderOrder = 30; scene.add(cursor);
  canvas.addEventListener('blur', () => { cursor.visible = false; });
  canvas.addEventListener('keydown', e => {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (directions[e.key]) {
      e.preventDefault(); const [x, y] = directions[e.key]; cursorX = THREE.MathUtils.clamp(cursorX + x, 0, 8); cursorY = THREE.MathUtils.clamp(cursorY + y, 0, 8);
      cursor.visible = true;
      canvas.setAttribute('aria-label', `ゲヴィンネン立体盤。選択マス ${'ABCDEFGHI'[cursorX]}${cursorY + 1}・${activeLevel ? '空中' + activeLevel : '地上'}`);
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); callbacks.pick(cursorX, cursorY, activeLevel); }
    else if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); callbacks.level(THREE.MathUtils.clamp(activeLevel + (e.key === 'PageUp' ? 1 : -1), 0, 3)); }
    else if (e.key === 'Escape') callbacks.escape();
  });
  function screenPoint(world) {
    const ndc = world.clone().project(camera);
    return { x: (1 + ndc.x) * overlay.width / 2, y: (1 - ndc.y) * overlay.height / 2 };
  }
  function paintStrike(now) {
    const reduced = reducedMotion.matches;
    const t = reduced ? .63 : THREE.MathUtils.clamp((now - animationStart) / 1250, 0, 1);
    const start = position(animation.actor), end = position(animation.action);
    const direction = end.clone().sub(start).normalize();
    const swing = THREE.MathUtils.clamp((t - .14) / .29, 0, 1);
    const recovery = THREE.MathUtils.clamp((t - .43) / .34, 0, 1);
    const hit = THREE.MathUtils.clamp((t - .43) / .57, 0, 1);
    const attacker = models.get(animation.actor.id), victim = models.get(animation.victim?.id);
    if (attacker && !reduced) {
      const windup = Math.sin(Math.PI * Math.min(1, t / .23)) * -.18;
      attacker.position.copy(start).addScaledVector(direction, windup + (animation.actor.t === 'bow' ? .08 : .50) * swing * (1 - recovery));
    }
    if (victim) {
      if (!reduced) victim.position.copy(end).addScaledVector(direction, Math.sin(hit * Math.PI * 2) * (1 - hit) * .38);
      if (victim.userData.fallen) victim.scale.setScalar(Math.max(.001, 1 - Math.max(0, hit - .13) * 1.9));
    }
    start.y += .73; end.y += .65;
    const depth = -end.clone().applyMatrix4(camera.matrixWorldInverse).z;
    if (depth <= camera.near) return;
    const unit = overlay.height * camera.projectionMatrix.elements[5] / (2 * depth);
    drawStrike(ink, screenPoint(start), screenPoint(end), unit, animation.actor.t, t, reduced);
    strikeVisible = true;
  }
  function drawFrame(now) {
    if (!container.getClientRects().length) return;
    controls.update();
    camera.updateMatrixWorld();
    if (strikeVisible) { ink.clearRect(0, 0, overlay.width, overlay.height); strikeVisible = false; }
    cursor.position.copy(position({ x: cursorX, y: cursorY, z: activeLevel })); cursor.position.y += .15;
    if (animation) {
      const t = THREE.MathUtils.clamp((now - animationStart) / 600, 0, 1), eased = t * t * (3 - 2 * t);
      for (const mover of animation.movers) {
        const group = models.get(mover.before.id);
        if (group) {
          const route = [mover.before, ...(mover.path || [mover.to])];
          const progress = eased * (route.length - 1);
          const step = Math.min(route.length - 2, Math.floor(progress));
          group.position.lerpVectors(position(route[step]), position(route[step + 1]), progress - step);
          group.position.y += Math.sin(t * Math.PI) * .35;
          if (group.userData.fallen) group.scale.setScalar(Math.max(.001, 1 - Math.max(0, t - .7) / .3));
        }
      }
      if (animation.action.kind === 'attack') paintStrike(now);
      const bolt = effects.getObjectByName('bolt'), flash = effects.getObjectByName('flash');
      if (bolt) {
        bolt.position.lerpVectors(position(animation.actor), position(animation.action), eased); bolt.position.y += .55 + Math.sin(t * Math.PI) * .6; bolt.visible = t < 1;
        flash.scale.setScalar(.5 + t * 1.5); flash.material.opacity = t > .5 ? 1 - (t - .5) * 2 : 0;
      }
    }
    const model = models.get(picked);
    if (model) model.userData.selectionRing.scale.setScalar(1 + Math.sin(now * .005) * .08);
    renderer.render(scene, camera);
  }
  if (!recording) renderer.setAnimationLoop(drawFrame);
  resize();
  return {
    update,
    ...(recording && {
      frame: drawFrame,
      camera(angle, elevation, radius, x, y, z) {
        controls.enableDamping = false;
        controls.target.set(x, y, z);
        camera.position.set(x + Math.sin(angle) * radius * Math.cos(elevation), y + radius * Math.sin(elevation), z + Math.cos(angle) * radius * Math.cos(elevation));
        controls.update();
      }
    }),
    focus() { canvas.focus(); },
    rotate() { const offset = camera.position.clone().sub(controls.target); offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); camera.position.copy(controls.target).add(offset); controls.update(); }
  };
}
