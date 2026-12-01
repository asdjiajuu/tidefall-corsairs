// Tidefall Corsairs — pure game logic (no DOM, no canvas, no audio).
// Runs in the browser as a classic script and in Node for the tests.
// Everything here is deterministic given the same seed and inputs.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TidefallLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var C = (typeof require !== 'undefined')
    ? require('./config.js')
    : (typeof self !== 'undefined' ? self.TidefallConfig : this.TidefallConfig);

  // --- seeded RNG (mulberry32) -------------------------------------------
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }
  function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
  function angleDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // --- world creation -------------------------------------------------------
  function createWorld(seed) {
    var rng = makeRng(seed || 1);
    var world = {
      seed: seed || 1,
      rng: rng,
      time: 0,
      state: 'title', // title | playing | shop | paused | gameover
      score: 0,
      wave: 1,
      toSpawnSloops: 0,
      toSpawnGalleons: 0,
      nextMilestone: C.WAVE_SCORE_STEP,
      spawnTimer: 0,
      shopOpen: false,
      shake: 0,
      player: {
        x: C.WORLD_W / 2, y: C.WORLD_H / 2,
        angle: -Math.PI / 2, vx: 0, vy: 0,
        hull: C.PLAYER_MAX_HULL, maxHull: C.PLAYER_MAX_HULL,
        lives: C.PLAYER_LIVES, coins: 0,
        combo: 1, comboTimer: 0,
        balls: 3, sailLevel: 0, cannonLevel: 0, hullLevel: 0,
        fireCooldown: 0, invuln: 0, rockCooldown: 0,
        thrusting: false,
      },
      enemies: [],
      balls: [],
      pickups: [],
      rocks: [],
      islands: [],
      storms: [],
      particles: [],
      events: [], // {kind, x, y, text} — consumed by audio/render
      kills: 0,
      shotsFired: 0,
    };

    // Rocks: 7, spread out, away from the centre spawn.
    var tries = 0;
    while (world.rocks.length < C.ROCK_COUNT && tries < 500) {
      tries++;
      var rx = 120 + rng() * (C.WORLD_W - 240);
      var ry = 120 + rng() * (C.WORLD_H - 240);
      if (dist2(rx, ry, world.player.x, world.player.y) < 360 * 360) continue;
      var ok = true;
      for (var i = 0; i < world.rocks.length; i++) {
        if (dist2(rx, ry, world.rocks[i].x, world.rocks[i].y) < 260 * 260) { ok = false; break; }
      }
      if (!ok) continue;
      world.rocks.push({ x: rx, y: ry, r: C.ROCK_RADIUS_MIN + rng() * (C.ROCK_RADIUS_MAX - C.ROCK_RADIUS_MIN) });
    }

    // Islands: 3, far apart, each hiding buried treasure.
    tries = 0;
    while (world.islands.length < C.ISLAND_COUNT && tries < 500) {
      tries++;
      var ix = 260 + rng() * (C.WORLD_W - 520);
      var iy = 260 + rng() * (C.WORLD_H - 520);
      if (dist2(ix, iy, world.player.x, world.player.y) < 480 * 480) continue;
      var okI = true;
      for (var j = 0; j < world.islands.length; j++) {
        if (dist2(ix, iy, world.islands[j].x, world.islands[j].y) < 620 * 620) { okI = false; break; }
      }
      if (!okI) continue;
      var clearOfRocks = true;
      for (var k = 0; k < world.rocks.length; k++) {
        if (dist2(ix, iy, world.rocks[k].x, world.rocks[k].y) < 300 * 300) { clearOfRocks = false; break; }
      }
      if (!clearOfRocks) continue;
      world.islands.push({ x: ix, y: iy, r: C.ISLAND_RADIUS_MIN + rng() * (C.ISLAND_RADIUS_MAX - C.ISLAND_RADIUS_MIN), treasure: true });
    }

    // Storm cells: 2, drifting.
    for (var s = 0; s < C.STORM_COUNT; s++) {
      world.storms.push({
        x: 300 + rng() * (C.WORLD_W - 600),
        y: 300 + rng() * (C.WORLD_H - 600),
        r: C.STORM_RADIUS,
        vx: (rng() - 0.5) * 2 * C.STORM_SPEED,
        vy: (rng() - 0.5) * 2 * C.STORM_SPEED,
        warn: 0, strikeTimer: 0,
      });
    }

    // A few starter coins scattered near the player.
    for (var c = 0; c < 5; c++) {
      world.pickups.push({
        kind: 'coin',
        x: world.player.x + (rng() - 0.5) * 500,
        y: world.player.y + (rng() - 0.5) * 500,
        value: C.COIN_VALUE, vx: 0, vy: 0, bob: rng() * Math.PI * 2,
      });
    }
    return world;
  }

  function waveSize(wave) {
    var sloops = C.WAVE_BASE_SLOOPS + (wave - 1) * C.WAVE_SLOOPS_PER_WAVE;
    var galleons = wave >= C.WAVE_GALLEONS_FROM
      ? (wave - C.WAVE_GALLEONS_FROM + 1) * C.WAVE_GALLEONS_PER_WAVE
      : 0;
    return { sloops: sloops, galleons: galleons };
  }

  function startWave(world) {
    var size = waveSize(world.wave);
    world.toSpawnSloops = size.sloops;
    world.toSpawnGalleons = size.galleons;
    world.spawnTimer = 0.5;
    world.nextMilestone = world.score + C.WAVE_SCORE_STEP;
    world.shopOpen = false;
  }

  function spawnEnemy(world, kind) {
    var rng = world.rng;
    // Spawn off-screen relative to the player, inside the world.
    var a = rng() * Math.PI * 2;
    var d = 620 + rng() * 260;
    var x = clamp(world.player.x + Math.cos(a) * d, 80, C.WORLD_W - 80);
    var y = clamp(world.player.y + Math.sin(a) * d, 80, C.WORLD_H - 80);
    if (kind === 'galleon') {
      world.enemies.push({
        type: 'galleon', x: x, y: y, angle: angleTo(x, y, world.player.x, world.player.y),
        vx: 0, vy: 0, hull: C.GALLEON_HULL, maxHull: C.GALLEON_HULL,
        fireCooldown: 1 + rng() * 1.5, radius: C.GALLEON_RADIUS, speed: C.GALLEON_SPEED,
        fireRange: C.GALLEON_FIRE_RANGE, fireEvery: C.GALLEON_FIRE_COOLDOWN,
      });
    } else {
      world.enemies.push({
        type: 'sloop', x: x, y: y, angle: angleTo(x, y, world.player.x, world.player.y),
        vx: 0, vy: 0, hull: C.SLOOP_HULL, maxHull: C.SLOOP_HULL,
        fireCooldown: 1 + rng() * 1.5, radius: C.SLOOP_RADIUS, speed: C.SLOOP_SPEED,
        fireRange: C.SLOOP_FIRE_RANGE, fireEvery: C.SLOOP_FIRE_COOLDOWN,
      });
    }
  }

  function addScore(world, base) {
    var gained = base * world.player.combo;
    world.score += gained;
    world.player.comboTimer = C.COMBO_WINDOW;
    if (world.player.combo < C.COMBO_MAX) world.player.combo++;
    return gained;
  }

  function burst(world, x, y, kind, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = world.rng() * Math.PI * 2;
      var sp = (0.4 + world.rng() * 0.6) * speed;
      world.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.5 + world.rng() * 0.5, maxLife: 1, kind: kind,
      });
    }
  }

  function damagePlayer(world, dmg, x, y) {
    var p = world.player;
    if (p.invuln > 0 || world.state !== 'playing') return false;
    p.hull -= dmg;
    p.invuln = C.INVULN_AFTER_HIT;
    world.shake = Math.max(world.shake, C.SHAKE_ON_HIT);
    burst(world, x, y, 'splash', C.SPLASH_PARTICLES, 160);
    world.events.push({ kind: 'hit', x: x, y: y });
    if (p.hull <= 0) {
      p.lives--;
      world.events.push({ kind: 'sunk', x: p.x, y: p.y });
      burst(world, p.x, p.y, 'fire', 26, 220);
      world.shake = Math.max(world.shake, C.SHAKE_ON_SINK);
      if (p.lives <= 0) {
        world.state = 'gameover';
        world.events.push({ kind: 'gameover', x: p.x, y: p.y });
      } else {
        p.hull = p.maxHull;
        p.x = C.WORLD_W / 2; p.y = C.WORLD_H / 2;
        p.vx = 0; p.vy = 0; p.angle = -Math.PI / 2;
        p.invuln = C.RESPAWN_INVULN;
        p.combo = 1; p.comboTimer = 0;
      }
    }
    return true;
  }

  function sinkEnemy(world, idx) {
    var e = world.enemies[idx];
    world.kills++;
    var gained = addScore(world, e.type === 'galleon' ? C.GALLEON_SCORE : C.SLOOP_SCORE);
    world.events.push({ kind: 'kill', x: e.x, y: e.y, text: '+' + gained });
    burst(world, e.x, e.y, 'fire', 22, 200);
    burst(world, e.x, e.y, 'splash', 12, 140);
    world.shake = Math.max(world.shake, C.SHAKE_ON_SINK);
    // Drops: coins always, chest sometimes.
    var nCoins = e.type === 'galleon' ? 4 : 2;
    for (var i = 0; i < nCoins; i++) {
      world.pickups.push({
        kind: 'coin', x: e.x + (world.rng() - 0.5) * 70, y: e.y + (world.rng() - 0.5) * 70,
        value: C.COIN_VALUE, vx: (world.rng() - 0.5) * 60, vy: (world.rng() - 0.5) * 60,
        bob: world.rng() * Math.PI * 2,
      });
    }
    if (world.rng() < C.CHEST_DROP_CHANCE) {
      world.pickups.push({
        kind: 'chest', x: e.x, y: e.y, value: C.CHEST_VALUE,
        vx: 0, vy: 0, bob: 0,
      });
    }
    world.enemies.splice(idx, 1);
  }

  function fireVolley(world, ship, fromPlayer) {
    var n;
    if (fromPlayer) n = world.player.balls;
    else n = ship.type === 'galleon' ? 3 : 1;
    var spread = C.CANNON_SPREAD;
    for (var i = 0; i < n; i++) {
      var off = (i - (n - 1) / 2) * spread;
      var a = ship.angle + off;
      // Balls leave from alternating sides of the bow for a broadside feel.
      var side = (i % 2 === 0) ? 1 : -1;
      var bx = ship.x + Math.cos(ship.angle + side * Math.PI / 2) * 14;
      var by = ship.y + Math.sin(ship.angle + side * Math.PI / 2) * 14;
      world.balls.push({
        x: bx, y: by,
        vx: Math.cos(a) * C.CANNONBALL_SPEED + (ship.vx || 0) * 0.4,
        vy: Math.sin(a) * C.CANNONBALL_SPEED + (ship.vy || 0) * 0.4,
        life: C.CANNONBALL_LIFE,
        from: fromPlayer ? 'player' : 'enemy',
        damage: fromPlayer ? C.CANNONBALL_DAMAGE : C.ENEMY_CANNON_DAMAGE,
      });
    }
    if (fromPlayer) world.shotsFired++;
    world.events.push({ kind: 'cannon', x: ship.x, y: ship.y });
  }

  // --- shop -----------------------------------------------------------------
  function shopItem(world, id) {
    var p = world.player;
    if (id === 'sail') {
      return { id: 'sail', cost: C.SHOP_SAIL_COST * (p.sailLevel + 1), maxed: p.sailLevel >= C.SHOP_SAIL_MAX };
    }
    if (id === 'cannon') {
      return { id: 'cannon', cost: C.SHOP_CANNON_COST * (p.cannonLevel + 1), maxed: p.balls >= C.SHOP_CANNON_MAX_BALLS };
    }
    return { id: 'hull', cost: C.SHOP_HULL_COST * (p.hullLevel + 1), maxed: false };
  }

  function buyUpgrade(world, id) {
    var p = world.player;
    var item = shopItem(world, id);
    if (item.maxed || p.coins < item.cost) return false;
    p.coins -= item.cost;
    if (id === 'sail') p.sailLevel++;
    else if (id === 'cannon') { p.cannonLevel++; p.balls = Math.min(C.SHOP_CANNON_MAX_BALLS, 3 + p.cannonLevel); }
    else { p.hullLevel++; p.maxHull += C.SHOP_HULL_BONUS; p.hull = Math.min(p.maxHull, p.hull + C.SHOP_HULL_REPAIR); }
    world.events.push({ kind: 'buy', x: p.x, y: p.y, text: id });
    return true;
  }

  function maxSpeed(world) {
    return C.PLAYER_MAX_SPEED * (1 + world.player.sailLevel * C.SHOP_SAIL_BONUS);
  }

  // --- main step -------------------------------------------------------------
  // input: {up, down, left, right, fire} — all booleans.
  function step(world, input, dt) {
    if (world.state === 'paused' || world.state === 'gameover' || world.state === 'title') return;
    if (world.state === 'shop') {
      // The sea keeps breathing in the shop: storms drift, particles fade.
      updateStorms(world, dt);
      updateParticles(world, dt);
      world.time += dt;
      return;
    }
    dt = Math.min(dt, 0.05);
    world.time += dt;
    var p = world.player;
    var rng = world.rng;

    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.rockCooldown > 0) p.rockCooldown -= dt;
    if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) { p.comboTimer = 0; p.combo = 1; }
    }
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 22);

    // --- player sailing: inertia + drag ---
    if (input.left) p.angle -= C.PLAYER_TURN * dt;
    if (input.right) p.angle += C.PLAYER_TURN * dt;
    p.thrusting = !!input.up;
    if (input.up) {
      p.vx += Math.cos(p.angle) * C.PLAYER_THRUST * dt;
      p.vy += Math.sin(p.angle) * C.PLAYER_THRUST * dt;
    }
    if (input.down) {
      p.vx -= Math.cos(p.angle) * C.PLAYER_REVERSE * dt;
      p.vy -= Math.sin(p.angle) * C.PLAYER_REVERSE * dt;
    }
    var damp = Math.max(0, 1 - C.PLAYER_DRAG * dt);
    p.vx *= damp; p.vy *= damp;
    var sp = Math.hypot(p.vx, p.vy);
    var ms = maxSpeed(world);
    if (sp > ms) { p.vx *= ms / sp; p.vy *= ms / sp; }
    p.x = clamp(p.x + p.vx * dt, C.PLAYER_RADIUS, C.WORLD_W - C.PLAYER_RADIUS);
    p.y = clamp(p.y + p.vy * dt, C.PLAYER_RADIUS, C.WORLD_H - C.PLAYER_RADIUS);
    if (p.x <= C.PLAYER_RADIUS || p.x >= C.WORLD_W - C.PLAYER_RADIUS) p.vx = 0;
    if (p.y <= C.PLAYER_RADIUS || p.y >= C.WORLD_H - C.PLAYER_RADIUS) p.vy = 0;

    // --- firing ---
    if (input.fire && p.fireCooldown <= 0) {
      fireVolley(world, p, true);
      p.fireCooldown = C.FIRE_COOLDOWN;
    }

    // --- rocks: bump and damage ---
    for (var r = 0; r < world.rocks.length; r++) {
      var rock = world.rocks[r];
      var rr = rock.r + C.PLAYER_RADIUS;
      if (dist2(p.x, p.y, rock.x, rock.y) < rr * rr) {
        // Push the ship out along the normal.
        var nx = p.x - rock.x, ny = p.y - rock.y;
        var nl = Math.hypot(nx, ny) || 1;
        p.x = rock.x + (nx / nl) * rr;
        p.y = rock.y + (ny / nl) * rr;
        p.vx *= 0.4; p.vy *= 0.4;
        if (p.rockCooldown <= 0) {
          p.rockCooldown = C.ROCK_HIT_COOLDOWN;
          damagePlayer(world, C.ROCK_DAMAGE, p.x, p.y);
        }
      }
    }

    // --- islands: solid, and their beaches hide treasure ---
    for (var is = 0; is < world.islands.length; is++) {
      var isl = world.islands[is];
      var ir = isl.r + C.PLAYER_RADIUS - 6;
      if (dist2(p.x, p.y, isl.x, isl.y) < ir * ir) {
        var ix = p.x - isl.x, iy = p.y - isl.y;
        var il = Math.hypot(ix, iy) || 1;
        p.x = isl.x + (ix / il) * ir;
        p.y = isl.y + (iy / il) * ir;
        p.vx *= 0.5; p.vy *= 0.5;
      }
      if (isl.treasure && dist2(p.x, p.y, isl.x, isl.y) < (isl.r + C.TREASURE_RADIUS) * (isl.r + C.TREASURE_RADIUS)) {
        isl.treasure = false;
        var gained = addScore(world, C.TREASURE_VALUE);
        world.events.push({ kind: 'treasure', x: p.x, y: p.y, text: '+' + gained + ' buried treasure!' });
        burst(world, p.x, p.y, 'coin', 18, 180);
      }
    }

    // --- wave spawning: sloops first, then galleons ---
    if (world.toSpawnSloops > 0 || world.toSpawnGalleons > 0) {
      world.spawnTimer -= dt;
      var alive = world.enemies.length;
      if (world.spawnTimer <= 0 && alive < C.WAVE_MAX_ALIVE) {
        var kind = 'sloop';
        if (world.toSpawnSloops <= 0 && world.toSpawnGalleons > 0) kind = 'galleon';
        spawnEnemy(world, kind);
        if (kind === 'galleon') world.toSpawnGalleons--;
        else world.toSpawnSloops--;
        world.spawnTimer = C.SPAWN_INTERVAL;
      }
    } else if (world.enemies.length === 0 && !world.shopOpen && world.state === 'playing') {
      // Wave cleared: open the shop, then the next wave.
      world.shopOpen = true;
      world.state = 'shop';
      world.events.push({ kind: 'waveclear', x: p.x, y: p.y, text: 'Wave ' + world.wave + ' cleared!' });
    }

    // --- enemies: chase, keep a firing distance, shoot ---
    for (var ei = world.enemies.length - 1; ei >= 0; ei--) {
      var en = world.enemies[ei];
      var dToP = Math.hypot(p.x - en.x, p.y - en.y);
      var want = angleTo(en.x, en.y, p.x, p.y);
      var turn = clamp(angleDiff(en.angle, want), -C.ENEMY_TURN * dt, C.ENEMY_TURN * dt);
      en.angle += turn;
      // Close in until in range, then hold and circle.
      var throttle = dToP > en.fireRange * 0.8 ? 1 : 0.35;
      en.vx += Math.cos(en.angle) * en.speed * throttle * dt * 2;
      en.vy += Math.sin(en.angle) * en.speed * throttle * dt * 2;
      var edamp = Math.max(0, 1 - 0.9 * dt);
      en.vx *= edamp; en.vy *= edamp;
      var esp = Math.hypot(en.vx, en.vy);
      if (esp > en.speed) { en.vx *= en.speed / esp; en.vy *= en.speed / esp; }
      en.x = clamp(en.x + en.vx * dt, en.radius, C.WORLD_W - en.radius);
      en.y = clamp(en.y + en.vy * dt, en.radius, C.WORLD_H - en.radius);

      // Enemy rocks / islands: slide along, no damage to enemies.
      for (var er = 0; er < world.rocks.length; er++) {
        var erk = world.rocks[er];
        var err = erk.r + en.radius;
        if (dist2(en.x, en.y, erk.x, erk.y) < err * err) {
          var ex = en.x - erk.x, ey = en.y - erk.y;
          var el = Math.hypot(ex, ey) || 1;
          en.x = erk.x + (ex / el) * err;
          en.y = erk.y + (ey / el) * err;
        }
      }

      en.fireCooldown -= dt;
      if (en.fireCooldown <= 0 && dToP < en.fireRange) {
        fireVolley(world, en, false);
        en.fireCooldown = en.fireEvery * (0.85 + rng() * 0.3);
      }
    }

    // --- cannonballs ---
    for (var bi = world.balls.length - 1; bi >= 0; bi--) {
      var b = world.balls[bi];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      var dead = b.life <= 0 || b.x < 0 || b.x > C.WORLD_W || b.y < 0 || b.y > C.WORLD_H;
      if (!dead) {
        if (b.from === 'player') {
          for (var ej = world.enemies.length - 1; ej >= 0; ej--) {
            var en2 = world.enemies[ej];
            var erad = en2.radius + 6;
            if (dist2(b.x, b.y, en2.x, en2.y) < erad * erad) {
              en2.hull -= b.damage;
              burst(world, b.x, b.y, 'splash', 5, 120);
              world.events.push({ kind: 'hitEnemy', x: b.x, y: b.y });
              if (en2.hull <= 0) sinkEnemy(world, ej);
              dead = true;
              break;
            }
          }
        } else {
          var prad = C.PLAYER_RADIUS + 5;
          if (dist2(b.x, b.y, p.x, p.y) < prad * prad) {
            damagePlayer(world, b.damage, b.x, b.y);
            dead = true;
          }
        }
        if (!dead) {
          for (var rk = 0; rk < world.rocks.length && !dead; rk++) {
            if (dist2(b.x, b.y, world.rocks[rk].x, world.rocks[rk].y) < world.rocks[rk].r * world.rocks[rk].r) {
              burst(world, b.x, b.y, 'splash', 4, 100);
              dead = true;
            }
          }
        }
      }
      if (dead) world.balls.splice(bi, 1);
    }

    // --- pickups: drift, magnet, collect ---
    for (var pi = world.pickups.length - 1; pi >= 0; pi--) {
      var pk = world.pickups[pi];
      pk.bob += dt * 3;
      var pd = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (pd < C.COIN_MAGNET && pd > 1) {
        var pull = (1 - pd / C.COIN_MAGNET) * 320 * dt;
        pk.x += ((p.x - pk.x) / pd) * pull;
        pk.y += ((p.y - pk.y) / pd) * pull;
      } else if (pk.vx || pk.vy) {
        pk.x += pk.vx * dt; pk.y += pk.vy * dt;
        pk.vx *= (1 - 2 * dt); pk.vy *= (1 - 2 * dt);
      }
      if (pd < C.COIN_COLLECT) {
        p.coins += pk.value;
        var cg = addScore(world, pk.value);
        world.events.push({ kind: 'coin', x: pk.x, y: pk.y, text: '+' + cg });
        burst(world, pk.x, pk.y, 'coin', 6, 110);
        world.pickups.splice(pi, 1);
      }
    }

    updateStorms(world, dt);
    updateParticles(world, dt);

    // --- escalation: every 400 score, reinforcements sail in ---
    // Never reinforce a wave that is already cleared (all enemies sunk,
    // none left to spawn): the final kill's score must not re-open it.
    var waveActive = world.enemies.length > 0 || world.toSpawnSloops > 0 || world.toSpawnGalleons > 0;
    if (world.score >= world.nextMilestone && world.state === 'playing' && !world.shopOpen && waveActive) {
      world.nextMilestone += C.WAVE_SCORE_STEP;
      world.toSpawnSloops += 2;
      if (world.wave >= C.WAVE_GALLEONS_FROM) world.toSpawnGalleons += 1;
      world.events.push({ kind: 'reinforce', x: p.x, y: p.y, text: 'Reinforcements!' });
    }

    world.events.length = Math.min(world.events.length, 40);
  }

  function updateStorms(world, dt) {
    for (var i = 0; i < world.storms.length; i++) {
      var st = world.storms[i];
      st.x += st.vx * dt; st.y += st.vy * dt;
      if (st.x < st.r || st.x > C.WORLD_W - st.r) st.vx *= -1;
      if (st.y < st.r || st.y > C.WORLD_H - st.r) st.vy *= -1;
      st.x = clamp(st.x, st.r, C.WORLD_W - st.r);
      st.y = clamp(st.y, st.r, C.WORLD_H - st.r);
      // Telegraph then strike anything inside.
      st.strikeTimer -= dt;
      var inStorm = [];
      var p = world.player;
      if (dist2(p.x, p.y, st.x, st.y) < st.r * st.r) inStorm.push({ ship: p, player: true });
      for (var e = 0; e < world.enemies.length; e++) {
        if (dist2(world.enemies[e].x, world.enemies[e].y, st.x, st.y) < st.r * st.r) {
          inStorm.push({ ship: world.enemies[e], player: false, index: e });
        }
      }
      if (inStorm.length > 0) {
        if (st.warn <= 0) st.warn = C.STORM_WARN;
        st.warn -= dt;
        if (st.warn <= 0 && st.strikeTimer <= 0) {
          st.strikeTimer = C.STORM_STRIKE_EVERY;
          st.warn = C.STORM_WARN;
          var victim = inStorm[Math.floor(world.rng() * inStorm.length)];
          burst(world, victim.ship.x, victim.ship.y, 'bolt', 16, 260);
          world.events.push({ kind: 'lightning', x: victim.ship.x, y: victim.ship.y });
          if (victim.player) {
            damagePlayer(world, C.STORM_DAMAGE, victim.ship.x, victim.ship.y);
          } else {
            victim.ship.hull -= C.STORM_DAMAGE;
            if (victim.ship.hull <= 0) sinkEnemy(world, victim.index);
          }
        }
      } else {
        st.warn = 0;
      }
    }
  }

  function updateParticles(world, dt) {
    for (var i = world.particles.length - 1; i >= 0; i--) {
      var pt = world.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= (1 - 1.5 * dt); pt.vy *= (1 - 1.5 * dt);
      pt.life -= dt;
      if (pt.life <= 0) world.particles.splice(i, 1);
    }
    if (world.particles.length > 400) world.particles.splice(0, world.particles.length - 400);
  }

  // --- flow helpers used by the page -----------------------------------------
  function startGame(world) {
    world.state = 'playing';
    world.score = 0; world.wave = 1; world.kills = 0; world.shotsFired = 0;
    world.enemies = []; world.balls = []; world.particles = []; world.events = [];
    var p = world.player;
    p.x = C.WORLD_W / 2; p.y = C.WORLD_H / 2; p.angle = -Math.PI / 2;
    p.vx = 0; p.vy = 0; p.hull = p.maxHull; p.lives = C.PLAYER_LIVES;
    p.coins = 0; p.combo = 1; p.comboTimer = 0;
    p.balls = 3; p.sailLevel = 0; p.cannonLevel = 0; p.hullLevel = 0;
    p.maxHull = C.PLAYER_MAX_HULL; p.hull = C.PLAYER_MAX_HULL;
    p.fireCooldown = 0; p.invuln = 0;
    for (var i = 0; i < world.islands.length; i++) world.islands[i].treasure = true;
    world.time = 0;
    startWave(world);
  }

  function nextWave(world) {
    world.wave++;
    world.state = 'playing';
    world.shopOpen = false;
    startWave(world);
  }

  function toTitle(world) {
    world.state = 'title';
    world.enemies = []; world.balls = [];
  }

  return {
    makeRng: makeRng,
    createWorld: createWorld,
    startGame: startGame,
    startWave: startWave,
    nextWave: nextWave,
    toTitle: toTitle,
    step: step,
    buyUpgrade: buyUpgrade,
    shopItem: shopItem,
    waveSize: waveSize,
    maxSpeed: maxSpeed,
    config: C,
  };
});
