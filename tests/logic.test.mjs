// Tidefall Corsairs — logic tests (Node 22, no dependencies).
// Run: node --test tests/logic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Logic from '../game/src/logic.js';

const C = Logic.config;
const NO_INPUT = { up: false, down: false, left: false, right: false, fire: false };
const UP = { ...NO_INPUT, up: true };

function playingWorld(seed) {
  const w = Logic.createWorld(seed || 7);
  Logic.startGame(w);
  return w;
}

function stepN(w, input, n, dt) {
  for (let i = 0; i < n; i++) Logic.step(w, input, dt || 1 / 60);
}

test('world spawns with 7 rocks, 3 islands, 2 storms, full-hull player', () => {
  const w = Logic.createWorld(7);
  assert.equal(w.rocks.length, 7);
  assert.equal(w.islands.length, 3);
  assert.equal(w.storms.length, 2);
  assert.equal(w.player.hull, C.PLAYER_MAX_HULL);
  assert.equal(w.player.lives, C.PLAYER_LIVES);
  assert.equal(w.player.x, C.WORLD_W / 2);
  assert.equal(w.player.y, C.WORLD_H / 2);
  assert.ok(w.islands.every((i) => i.treasure === true));
});

test('thrust moves the ship forward and drag slows it to a stop', () => {
  const w = playingWorld();
  const x0 = w.player.x, y0 = w.player.y;
  stepN(w, UP, 60);
  // Facing up (-PI/2): thrust moves it up (y decreases).
  assert.ok(w.player.y < y0 - 20, 'ship should have sailed up');
  assert.ok(Math.abs(w.player.x - x0) < 5, 'ship should not drift sideways');
  const speedAfterThrust = Math.hypot(w.player.vx, w.player.vy);
  assert.ok(speedAfterThrust > 50, 'ship should be moving');
  stepN(w, NO_INPUT, 240);
  const speedAfterDrift = Math.hypot(w.player.vx, w.player.vy);
  assert.ok(speedAfterDrift < 5, 'drag should stop the ship, got ' + speedAfterDrift);
});

test('turning changes the heading left and right', () => {
  const w = playingWorld();
  const a0 = w.player.angle;
  stepN(w, { ...NO_INPUT, left: true }, 30);
  assert.ok(w.player.angle < a0 - 0.5, 'left turn should decrease angle');
  stepN(w, { ...NO_INPUT, right: true }, 60);
  assert.ok(w.player.angle > a0 + 0.5, 'right turn should increase angle');
});

test('firing launches a 3-ball volley and enforces the cooldown', () => {
  const w = playingWorld();
  Logic.step(w, { ...NO_INPUT, fire: true }, 1 / 60);
  assert.equal(w.balls.length, 3, 'a volley is 3 balls');
  assert.equal(w.shotsFired, 1);
  assert.ok(w.player.fireCooldown > 0);
  Logic.step(w, { ...NO_INPUT, fire: true }, 1 / 60);
  assert.equal(w.balls.length, 3, 'cooldown blocks a second volley');
  stepN(w, NO_INPUT, 40);
  Logic.step(w, { ...NO_INPUT, fire: true }, 1 / 60);
  assert.equal(w.balls.length, 6, 'a volley fires again after the cooldown');
});

test('a cannonball sinks a sloop and pays score plus coin drops', () => {
  const w = playingWorld();
  const p = w.player;
  // Park an enemy right in front of the bow and shoot it point blank.
  // (No wave spawns: only this sloop should be in the world.)
  w.toSpawnSloops = 0;
  w.toSpawnGalleons = 0;
  w.enemies.push({
    type: 'sloop', x: p.x, y: p.y - 60, angle: 0, vx: 0, vy: 0,
    hull: 5, maxHull: C.SLOOP_HULL, fireCooldown: 99,
    radius: C.SLOOP_RADIUS, speed: 0, fireRange: 0, fireEvery: 99,
  });
  const score0 = w.score;
  Logic.step(w, { ...NO_INPUT, fire: true }, 1 / 60);
  stepN(w, NO_INPUT, 30);
  assert.equal(w.enemies.length, 0, 'the sloop should be sunk');
  assert.equal(w.kills, 1);
  assert.ok(w.score > score0, 'sinking pays score');
  assert.ok(w.pickups.length >= 2, 'a sunk ship drops coins');
});

test('enemies chase the player', () => {
  const w = playingWorld();
  const p = w.player;
  w.enemies.push({
    type: 'sloop', x: p.x + 500, y: p.y, angle: Math.PI, vx: 0, vy: 0,
    hull: C.SLOOP_HULL, maxHull: C.SLOOP_HULL, fireCooldown: 99,
    radius: C.SLOOP_RADIUS, speed: C.SLOOP_SPEED, fireRange: 0, fireEvery: 99,
  });
  const d0 = Math.hypot(w.enemies[0].x - p.x, w.enemies[0].y - p.y);
  stepN(w, NO_INPUT, 120);
  const d1 = Math.hypot(w.enemies[0].x - p.x, w.enemies[0].y - p.y);
  assert.ok(d1 < d0 - 50, 'enemy should close in, ' + d0 + ' -> ' + d1);
});

test('collecting a coin pays coins and score and raises the combo', () => {
  const w = playingWorld();
  const p = w.player;
  w.pickups.push({ kind: 'coin', x: p.x + 10, y: p.y, value: C.COIN_VALUE, vx: 0, vy: 0, bob: 0 });
  const coins0 = p.coins, score0 = w.score;
  Logic.step(w, NO_INPUT, 1 / 60);
  assert.equal(p.coins, coins0 + C.COIN_VALUE);
  assert.ok(w.score > score0);
  assert.equal(p.combo, 2, 'first pickup raises the combo to x2');
});

test('the combo resets when its window expires', () => {
  const w = playingWorld();
  const p = w.player;
  w.pickups = []; // no starter coins to re-trigger the combo
  p.combo = 4;
  p.comboTimer = 0.5;
  stepN(w, NO_INPUT, 40);
  assert.equal(p.combo, 1, 'combo should fall back to x1');
  assert.equal(p.comboTimer, 0);
});

test('a rock pushes the ship out and damages the hull once per cooldown', () => {
  const w = playingWorld();
  const p = w.player;
  const rock = w.rocks[0];
  p.x = rock.x + rock.r + 5;
  p.y = rock.y;
  p.vx = 0; p.vy = 0;
  const hull0 = p.hull;
  Logic.step(w, NO_INPUT, 1 / 60);
  assert.ok(p.hull < hull0, 'rock hit should damage the hull');
  const hullAfterFirst = p.hull;
  stepN(w, NO_INPUT, 30);
  assert.equal(p.hull, hullAfterFirst, 'rock cooldown should block repeat damage');
  const d = Math.hypot(p.x - rock.x, p.y - rock.y);
  assert.ok(d >= rock.r + C.PLAYER_RADIUS - 1, 'ship should be pushed out of the rock');
});

test('sailing to an island beach digs up buried treasure once', () => {
  const w = playingWorld();
  const p = w.player;
  const isl = w.islands[0];
  p.x = isl.x + isl.r + 20;
  p.y = isl.y;
  const score0 = w.score;
  Logic.step(w, NO_INPUT, 1 / 60);
  assert.equal(isl.treasure, false, 'treasure should be dug up');
  assert.ok(w.score >= score0 + C.TREASURE_VALUE, 'treasure pays at least its value');
  const scoreAfter = w.score;
  stepN(w, NO_INPUT, 30);
  assert.equal(w.score, scoreAfter, 'the same island pays only once');
});

test('the final kill crossing 400 score does not reinforce a cleared wave', () => {
  const w = playingWorld();
  // One enemy left; sinking it (plus its coin drops) pushes the score
  // over the 400 milestone — the wave must still clear, not reinforce.
  w.toSpawnSloops = 0;
  w.toSpawnGalleons = 0;
  w.score = 350;
  w.nextMilestone = 400;
  const p = w.player;
  w.enemies.push({
    type: 'sloop', x: p.x, y: p.y - 60, angle: 0, vx: 0, vy: 0,
    hull: 5, maxHull: C.SLOOP_HULL, fireCooldown: 99,
    radius: C.SLOOP_RADIUS, speed: 0, fireRange: 0, fireEvery: 99,
  });
  Logic.step(w, { ...NO_INPUT, fire: true }, 1 / 60);
  stepN(w, NO_INPUT, 120);
  assert.equal(w.enemies.length, 0, 'the last enemy should be sunk');
  assert.equal(w.state, 'shop', 'the wave should clear and open the shop');
  assert.equal(w.toSpawnSloops, 0, 'no reinforcements should be added');
});

test('clearing a wave opens the shop', () => {
  const w = playingWorld();
  // No enemies left to spawn and none alive: the wave is cleared.
  w.toSpawnSloops = 0;
  w.toSpawnGalleons = 0;
  w.enemies = [];
  Logic.step(w, NO_INPUT, 1 / 60);
  assert.equal(w.state, 'shop');
  assert.equal(w.shopOpen, true);
});

test('shop: sails cost coins and raise top speed; cannon adds a ball; hull repairs', () => {
  const w = playingWorld();
  const p = w.player;
  p.coins = 500;
  const speed0 = Logic.maxSpeed(w);
  assert.equal(Logic.buyUpgrade(w, 'sail'), true);
  assert.ok(Logic.maxSpeed(w) > speed0, 'sails should raise top speed');
  assert.equal(p.sailLevel, 1);
  const balls0 = p.balls;
  assert.equal(Logic.buyUpgrade(w, 'cannon'), true);
  assert.equal(p.balls, balls0 + 1);
  p.hull = 40;
  const max0 = p.maxHull;
  assert.equal(Logic.buyUpgrade(w, 'hull'), true);
  assert.equal(p.maxHull, max0 + C.SHOP_HULL_BONUS);
  assert.ok(p.hull > 40, 'hull upgrade should repair');
  p.coins = 0;
  assert.equal(Logic.buyUpgrade(w, 'sail'), false, 'broke captains cannot buy');
});

test('storm lightning strikes a ship caught inside the cell', () => {
  const w = playingWorld();
  const p = w.player;
  const st = w.storms[0];
  p.x = st.x; p.y = st.y;
  p.invuln = 0;
  st.warn = 0.01;
  st.strikeTimer = 0;
  const hull0 = p.hull;
  stepN(w, NO_INPUT, 10);
  assert.ok(p.hull < hull0, 'lightning should hurt a ship inside the storm');
});

test('losing the last hull with lives left respawns; with none left it is game over', () => {
  const w = playingWorld();
  const p = w.player;
  p.lives = 2;
  p.hull = 5;
  p.invuln = 0;
  w.enemies.push({
    type: 'sloop', x: p.x + 30, y: p.y, angle: Math.PI, vx: 0, vy: 0,
    hull: C.SLOOP_HULL, maxHull: C.SLOOP_HULL, fireCooldown: 0,
    radius: C.SLOOP_RADIUS, speed: 0, fireRange: 500, fireEvery: 0.01,
  });
  stepN(w, NO_INPUT, 120);
  assert.equal(w.state, 'playing', 'a life remains, so play continues');
  assert.equal(p.lives, 1);
  assert.equal(p.hull, p.maxHull, 'respawn restores the hull');
  // Now spend the last life.
  p.hull = 5;
  p.invuln = 0;
  p.x = w.enemies[0].x + 30;
  p.y = w.enemies[0].y;
  stepN(w, NO_INPUT, 180);
  assert.equal(w.state, 'gameover', 'no lives left ends the game');
  assert.equal(p.lives, 0);
});

test('same seed and same inputs give the same world (deterministic)', () => {
  function run(seed) {
    const w = Logic.createWorld(seed);
    Logic.startGame(w);
    const inputs = [UP, { ...NO_INPUT, right: true }, { ...NO_INPUT, fire: true }, NO_INPUT];
    for (let i = 0; i < 600; i++) Logic.step(w, inputs[i % inputs.length], 1 / 60);
    return JSON.stringify({
      score: w.score, wave: w.wave, kills: w.kills,
      px: Math.round(w.player.x * 1000), py: Math.round(w.player.y * 1000),
      hull: w.player.hull, enemies: w.enemies.length, coins: w.player.coins,
    });
  }
  assert.equal(run(42), run(42), 'identical runs must match');
  assert.notEqual(run(42), run(43), 'different seeds should diverge');
});
