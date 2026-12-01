// Tidefall Corsairs — page wiring: game loop, camera, overlays, attract mode.
(function () {
  'use strict';

  var Logic = window.TidefallLogic;
  var Render = window.TidefallRender;
  var Input = window.TidefallInput;
  var AudioSys = window.TidefallAudio;
  var Config = window.TidefallConfig;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = Config.VIEW_W, H = Config.VIEW_H;
  canvas.width = W;
  canvas.height = H;

  var world = Logic.createWorld(20261130);
  var camX = 0, camY = 0;
  var last = performance.now();
  var attract = { x: Config.WORLD_W / 2, y: Config.WORLD_H / 2, angle: 0, t: 0 };
  var eventCursor = 0;

  // --- overlays ---
  var overlays = {
    title: document.getElementById('overlay-title'),
    shop: document.getElementById('overlay-shop'),
    pause: document.getElementById('overlay-pause'),
    over: document.getElementById('overlay-over'),
  };
  var finalScoreEl = document.getElementById('final-score');
  var finalWaveEl = document.getElementById('final-wave');
  var shopCoinsEl = document.getElementById('shop-coins');
  var shopWaveEl = document.getElementById('shop-wave');

  function showOnly(name) {
    Object.keys(overlays).forEach(function (k) {
      overlays[k].classList.toggle('hidden', k !== name);
    });
    if (!name) Object.keys(overlays).forEach(function (k) { overlays[k].classList.add('hidden'); });
  }

  function refreshShop() {
    shopCoinsEl.textContent = world.player.coins;
    shopWaveEl.textContent = world.wave;
    ['sail', 'cannon', 'hull'].forEach(function (id) {
      var item = Logic.shopItem(world, id);
      var btn = document.getElementById('buy-' + id);
      var cost = btn.parentElement.querySelector('.cost');
      cost.textContent = item.maxed ? 'MAX' : item.cost + ' coins';
      btn.disabled = item.maxed || world.player.coins < item.cost;
    });
  }

  function startPlaying() {
    AudioSys.unlock();
    AudioSys.play('click');
    Logic.startGame(world);
    eventCursor = 0;
    showOnly(null);
    Input.reset();
  }

  function openShop() {
    showOnly('shop');
    refreshShop();
  }

  function closeShop() {
    AudioSys.play('click');
    Logic.nextWave(world);
    showOnly(null);
    Input.reset();
  }

  function gameOver() {
    finalScoreEl.textContent = world.score;
    finalWaveEl.textContent = world.wave;
    showOnly('over');
  }

  // Buttons.
  document.getElementById('btn-start').addEventListener('click', startPlaying);
  document.getElementById('btn-how').addEventListener('click', function () {
    document.getElementById('howto').classList.toggle('hidden');
  });
  document.getElementById('btn-continue').addEventListener('click', closeShop);
  document.getElementById('btn-again').addEventListener('click', startPlaying);
  document.getElementById('btn-title').addEventListener('click', function () {
    Logic.toTitle(world);
    showOnly('title');
  });
  document.getElementById('btn-resume').addEventListener('click', function () {
    world.state = 'playing';
    showOnly(null);
  });
  document.getElementById('btn-quit').addEventListener('click', function () {
    Logic.toTitle(world);
    showOnly('title');
  });
  ['sail', 'cannon', 'hull'].forEach(function (id) {
    document.getElementById('buy-' + id).addEventListener('click', function () {
      if (Logic.buyUpgrade(world, id)) {
        AudioSys.play('buy');
        refreshShop();
      }
    });
  });
  document.getElementById('btn-mute').addEventListener('click', function () {
    AudioSys.setMuted(!AudioSys.isMuted());
    this.textContent = AudioSys.isMuted() ? '🔇 Sound off' : '🔊 Sound on';
  });

  // Single-press keys.
  Input.attach(function (code) {
    if (code === 'KeyM') {
      AudioSys.setMuted(!AudioSys.isMuted());
      document.getElementById('btn-mute').textContent = AudioSys.isMuted() ? '🔇 Sound off' : '🔊 Sound on';
    } else if (code === 'KeyP') {
      if (world.state === 'playing') {
        world.state = 'paused';
        showOnly('pause');
      } else if (world.state === 'paused') {
        world.state = 'playing';
        showOnly(null);
      }
    } else if (code === 'KeyR') {
      if (world.state === 'playing' || world.state === 'gameover' || world.state === 'paused') startPlaying();
    }
  });
  Input.attachTouch(
    document.getElementById('stick'),
    document.getElementById('knob'),
    document.getElementById('fireBtn')
  );

  // --- event -> sound ---
  var soundFor = {
    cannon: 'cannon', hit: 'hit', hitEnemy: 'hitEnemy', coin: 'coin',
    kill: 'kill', sunk: 'sunk', treasure: 'treasure', lightning: 'lightning',
    buy: 'buy', waveclear: 'waveclear', gameover: 'gameover',
  };
  function drainEvents() {
    var evs = world.events;
    for (var i = eventCursor; i < evs.length; i++) {
      var s = soundFor[evs[i].kind];
      if (s) AudioSys.play(s);
      if (evs[i].kind === 'waveclear') openShop();
      if (evs[i].kind === 'gameover') gameOver();
    }
    eventCursor = evs.length;
    // Keep the event list short so floating texts fade: the logic caps
    // it at 40, but the renderer only shows ones with text.
    if (evs.length > 60) {
      world.events.splice(0, evs.length - 60);
      eventCursor = world.events.length;
    }
  }

  // --- attract mode: a ghost sloop cruises the title sea ---
  function stepAttract(dt) {
    attract.t += dt;
    attract.angle += Math.sin(attract.t * 0.5) * 0.25 * dt;
    attract.x += Math.cos(attract.angle) * 90 * dt;
    attract.y += Math.sin(attract.angle) * 90 * dt;
    if (attract.x < 200) attract.angle = 0;
    if (attract.x > Config.WORLD_W - 200) attract.angle = Math.PI;
    if (attract.y < 200) attract.angle = Math.PI / 2;
    if (attract.y > Config.WORLD_H - 200) attract.angle = -Math.PI / 2;
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    var time = now / 1000;

    if (world.state === 'title') {
      stepAttract(dt);
      // Drift the storms and particles behind the title for life.
      Logic.step(world, Input.state, 0);
      camX = attract.x - W / 2;
      camY = attract.y - H / 2;
    } else {
      Logic.step(world, Input.state, dt);
      drainEvents();
      var targetX = world.player.x - W / 2;
      var targetY = world.player.y - H / 2;
      camX += (targetX - camX) * Math.min(1, dt * 5);
      camY += (targetY - camY) * Math.min(1, dt * 5);
    }
    camX = Math.max(0, Math.min(Config.WORLD_W - W, camX));
    camY = Math.max(0, Math.min(Config.WORLD_H - H, camY));
    // Camera is wider than the world at this zoom? No: world is bigger.
    if (Config.WORLD_W < W) camX = (Config.WORLD_W - W) / 2;
    if (Config.WORLD_H < H) camY = (Config.WORLD_H - H) / 2;

    var shakeX = 0, shakeY = 0;
    if (world.shake > 0) {
      shakeX = (Math.random() - 0.5) * world.shake;
      shakeY = (Math.random() - 0.5) * world.shake;
    }

    ctx.clearRect(0, 0, W, H);
    Render.drawWorld(ctx, world, { camX: camX + shakeX, camY: camY + shakeY, w: W, h: H }, time);

    if (world.state === 'title') {
      // Ghost sloop sailing across the title sea.
      Render.drawShip(ctx, attract.x - camX, attract.y - camY, attract.angle, 22, {
        hull: '#3d7ab8', sail: '#fdf6e0', sailShade: '#ddd2ae', flag: '#f7c948', masts: 1,
        outline: 'rgba(255,255,255,0.9)', deck: 'rgba(255,255,255,0.30)',
      });
    } else {
      Render.drawHud(ctx, world, W);
    }

    requestAnimationFrame(frame);
  }

  // Debug handle for screenshots: ?debug=1 exposes the world so a
  // screenshot script can stage a scene (title, combat, treasure, storm).
  if (new URLSearchParams(location.search).get('debug') === '1') {
    window.__tidefall = { world: world, Logic: Logic, startPlaying: startPlaying };
  }

  // Title screen shows first.
  showOnly('title');
  requestAnimationFrame(frame);
})();
