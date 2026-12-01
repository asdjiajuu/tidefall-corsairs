// Tidefall Corsairs — canvas renderer (browser only).
// Draws the sea, islands, rocks, storms, ships, pickups, particles and HUD.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TidefallRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function drawShip(ctx, x, y, angle, radius, opts) {
    // opts: {hull, sail, flag, masts, hp, maxHp, outline}
    // Top-down ship: a bright hull with a light deck, and one big sail
    // per mast drawn across the beam so the ship reads from any heading.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    var L = radius * 2.3; // hull length
    var W = radius * 1.25; // hull beam
    // Hull: pointed bow, rounded stern, with a light outline for contrast.
    ctx.beginPath();
    ctx.moveTo(L / 2, 0);
    ctx.quadraticCurveTo(L / 2, W / 2, 0, W / 2);
    ctx.quadraticCurveTo(-L / 2, W / 2, -L / 2, 0);
    ctx.quadraticCurveTo(-L / 2, -W / 2, 0, -W / 2);
    ctx.quadraticCurveTo(L / 2, -W / 2, L / 2, 0);
    ctx.closePath();
    ctx.fillStyle = opts.hull;
    ctx.fill();
    ctx.strokeStyle = opts.outline || 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Deck: a lighter inset plank.
    ctx.beginPath();
    ctx.moveTo(L * 0.38, 0);
    ctx.quadraticCurveTo(L * 0.38, W * 0.34, 0, W * 0.34);
    ctx.quadraticCurveTo(-L * 0.38, W * 0.34, -L * 0.38, 0);
    ctx.quadraticCurveTo(-L * 0.38, -W * 0.34, 0, -W * 0.34);
    ctx.quadraticCurveTo(L * 0.38, -W * 0.34, L * 0.38, 0);
    ctx.closePath();
    ctx.fillStyle = opts.deck || 'rgba(255,255,255,0.28)';
    ctx.fill();
    // Masts and sails: each mast carries one broad triangular sail
    // across the beam, shaded on one side so it has depth.
    var masts = opts.masts || 1;
    for (var m = 0; m < masts; m++) {
      var mx = m === 0 ? 0 : (m === 1 ? -L * 0.28 : L * 0.22);
      // Sail: apex high above the deck, base spanning the beam.
      ctx.beginPath();
      ctx.moveTo(mx, -radius * 1.55);
      ctx.lineTo(mx + radius * 1.05, radius * 0.15);
      ctx.lineTo(mx, radius * 0.25);
      ctx.closePath();
      ctx.fillStyle = opts.sail;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mx, -radius * 1.55);
      ctx.lineTo(mx - radius * 1.05, radius * 0.15);
      ctx.lineTo(mx, radius * 0.25);
      ctx.closePath();
      ctx.fillStyle = opts.sailShade || opts.sail;
      ctx.fill();
      ctx.stroke();
      // Mast.
      ctx.strokeStyle = '#4a3018';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx, radius * 0.2);
      ctx.lineTo(mx, -radius * 1.55);
      ctx.stroke();
    }
    // Flag on the main mast.
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.55);
    ctx.lineTo(radius * 0.66, -radius * 1.36);
    ctx.lineTo(0, -radius * 1.14);
    ctx.closePath();
    ctx.fillStyle = opts.flag;
    ctx.fill();
    ctx.restore();

    // HP bar above the ship.
    if (opts.hp !== undefined && opts.hp < opts.maxHp) {
      var bw = radius * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - bw / 2, y - radius - 16, bw, 6);
      ctx.fillStyle = opts.hp / opts.maxHp > 0.5 ? '#57d977' : '#ff5a4e';
      ctx.fillRect(x - bw / 2 + 1, y - radius - 15, (bw - 2) * (opts.hp / opts.maxHp), 4);
    }
  }

  function drawWorld(ctx, world, view, time) {
    var camX = view.camX, camY = view.camY;
    var W = view.w, H = view.h;

    // --- sea ---
    var sea = ctx.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#115a80');
    sea.addColorStop(1, '#0d4266');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);

    // Animated swell lines, world-anchored so they slide with the camera.
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    var spacing = 90;
    var x0 = -((camX % spacing) + spacing) % spacing;
    var y0 = -((camY % spacing) + spacing) % spacing;
    for (var gx = x0; gx < W + spacing; gx += spacing) {
      ctx.beginPath();
      for (var gy = y0; gy < H + spacing; gy += spacing) {
        var wx = gx + camX, wy = gy + camY;
        var s = Math.sin(wx * 0.02 + time * 1.4) * 6 + Math.cos(wy * 0.017 + time * 1.1) * 6;
        if (gy === y0) ctx.moveTo(gx + s, gy);
        else ctx.lineTo(gx + s, gy);
      }
      ctx.stroke();
    }

    // World border: darker deep water beyond the map.
    ctx.strokeStyle = 'rgba(255,210,120,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-camX, -camY, 2600, 1900);

    function sx(wx) { return wx - camX; }
    function sy(wy) { return wy - camY; }

    // --- islands ---
    for (var i = 0; i < world.islands.length; i++) {
      var isl = world.islands[i];
      var ix = sx(isl.x), iy = sy(isl.y);
      if (ix < -isl.r - 40 || ix > W + isl.r + 40 || iy < -isl.r - 40 || iy > H + isl.r + 40) continue;
      // Sand.
      ctx.beginPath();
      ctx.arc(ix, iy, isl.r, 0, Math.PI * 2);
      ctx.fillStyle = '#d9b77c';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix, iy, isl.r * 0.82, 0, Math.PI * 2);
      ctx.fillStyle = '#c9a86a';
      ctx.fill();
      // Palm cluster.
      ctx.beginPath();
      ctx.arc(ix - isl.r * 0.25, iy - isl.r * 0.2, isl.r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = '#4d8f4f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix + isl.r * 0.3, iy + isl.r * 0.25, isl.r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#5da35e';
      ctx.fill();
      // Buried treasure marker (X) while it is still there.
      if (isl.treasure) {
        ctx.strokeStyle = '#8a5a1e';
        ctx.lineWidth = 4;
        var tx = ix + isl.r * 0.45, ty = iy - isl.r * 0.45;
        ctx.beginPath();
        ctx.moveTo(tx - 9, ty - 9); ctx.lineTo(tx + 9, ty + 9);
        ctx.moveTo(tx + 9, ty - 9); ctx.lineTo(tx - 9, ty + 9);
        ctx.stroke();
      }
    }

    // --- rocks ---
    for (var r = 0; r < world.rocks.length; r++) {
      var rock = world.rocks[r];
      var rx = sx(rock.x), ry = sy(rock.y);
      if (rx < -rock.r - 20 || rx > W + rock.r + 20 || ry < -rock.r - 20 || ry > H + rock.r + 20) continue;
      ctx.beginPath();
      ctx.arc(rx, ry, rock.r, 0, Math.PI * 2);
      ctx.fillStyle = '#6d6f75';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx - rock.r * 0.25, ry - rock.r * 0.3, rock.r * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#87898f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, rock.r + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // --- storm cells ---
    for (var s = 0; s < world.storms.length; s++) {
      var st = world.storms[s];
      var stx = sx(st.x), sty = sy(st.y);
      var grad = ctx.createRadialGradient(stx, sty, st.r * 0.2, stx, sty, st.r);
      var alpha = st.warn > 0 ? 0.55 : 0.38;
      grad.addColorStop(0, 'rgba(30,32,48,' + alpha + ')');
      grad.addColorStop(1, 'rgba(30,32,48,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(stx, sty, st.r, 0, Math.PI * 2);
      ctx.fill();
      // Cloud puffs.
      ctx.fillStyle = 'rgba(40,42,60,0.8)';
      ctx.beginPath();
      ctx.arc(stx - st.r * 0.3, sty - st.r * 0.15, st.r * 0.32, 0, Math.PI * 2);
      ctx.arc(stx + st.r * 0.25, sty - st.r * 0.3, st.r * 0.28, 0, Math.PI * 2);
      ctx.arc(stx, sty + st.r * 0.2, st.r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Telegraph ring while a strike is charging.
      if (st.warn > 0) {
        ctx.strokeStyle = 'rgba(255,220,80,' + (0.5 + 0.5 * Math.sin(time * 14)) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(stx, sty, st.r * (1 - st.warn / 1.2 * 0.25), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // --- pickups ---
    for (var p = 0; p < world.pickups.length; p++) {
      var pk = world.pickups[p];
      var px = sx(pk.x), py = sy(pk.y) + Math.sin(pk.bob) * 3;
      if (px < -30 || px > W + 30 || py < -30 || py > H + 30) continue;
      if (pk.kind === 'coin') {
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#f7c948';
        ctx.fill();
        ctx.strokeStyle = '#a87c1f';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#a87c1f';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('¢', px, py + 0.5);
      } else {
        // Treasure chest.
        ctx.fillStyle = '#7a4a21';
        ctx.fillRect(px - 13, py - 9, 26, 18);
        ctx.fillStyle = '#f7c948';
        ctx.fillRect(px - 2.5, py - 9, 5, 18);
        ctx.strokeStyle = '#3d240e';
        ctx.lineWidth = 2;
        ctx.strokeRect(px - 13, py - 9, 26, 18);
      }
    }

    // --- cannonballs ---
    for (var b = 0; b < world.balls.length; b++) {
      var ball = world.balls[b];
      var bx = sx(ball.x), by = sy(ball.y);
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#1c1c22';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx - ball.vx * 0.012, by - ball.vy * 0.012, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
    }

    // --- enemies ---
    for (var e = 0; e < world.enemies.length; e++) {
      var en = world.enemies[e];
      var ex = sx(en.x), ey = sy(en.y);
      if (ex < -80 || ex > W + 80 || ey < -80 || ey > H + 80) continue;
      if (en.type === 'galleon') {
        drawShip(ctx, ex, ey, en.angle, en.radius, {
          hull: '#8a4632', sail: '#e8d9b0', sailShade: '#cbb98e',
          flag: '#c0392b', masts: 3, hp: en.hull, maxHp: en.maxHull,
          outline: 'rgba(20,8,4,0.9)', deck: 'rgba(255,255,255,0.20)',
        });
      } else {
        drawShip(ctx, ex, ey, en.angle, en.radius, {
          hull: '#a83c26', sail: '#f2e6c4', sailShade: '#d3bf96',
          flag: '#e74c3c', masts: 1, hp: en.hull, maxHp: en.maxHull,
          outline: 'rgba(20,8,4,0.9)', deck: 'rgba(255,255,255,0.20)',
        });
      }
    }

    // --- player ---
    var pl = world.player;
    if (world.state !== 'gameover') {
      var blink = pl.invuln > 0 && Math.floor(time * 12) % 2 === 0;
      if (!blink) {
        drawShip(ctx, sx(pl.x), sy(pl.y), pl.angle, 22, {
          hull: '#3d7ab8', sail: '#fdf6e0', sailShade: '#ddd2ae',
          flag: '#f7c948', masts: 1, hp: pl.hull, maxHp: pl.maxHull,
          outline: 'rgba(255,255,255,0.9)', deck: 'rgba(255,255,255,0.30)',
        });
        // Wake while thrusting.
        if (pl.thrusting) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(sx(pl.x - Math.cos(pl.angle) * 30), sy(pl.y - Math.sin(pl.angle) * 30), 7 + Math.sin(time * 9) * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // --- particles ---
    for (var pt = 0; pt < world.particles.length; pt++) {
      var part = world.particles[pt];
      var ptx = sx(part.x), pty = sy(part.y);
      var a = Math.max(0, part.life / part.maxLife);
      if (part.kind === 'splash') {
        ctx.fillStyle = 'rgba(200,230,255,' + a + ')';
        ctx.beginPath();
        ctx.arc(ptx, pty, 4 * a + 1, 0, Math.PI * 2);
        ctx.fill();
      } else if (part.kind === 'fire') {
        ctx.fillStyle = 'rgba(255,' + Math.floor(120 + 100 * a) + ',40,' + a + ')';
        ctx.beginPath();
        ctx.arc(ptx, pty, 5 * a + 1, 0, Math.PI * 2);
        ctx.fill();
      } else if (part.kind === 'coin') {
        ctx.fillStyle = 'rgba(247,201,72,' + a + ')';
        ctx.beginPath();
        ctx.arc(ptx, pty, 3.5 * a + 1, 0, Math.PI * 2);
        ctx.fill();
      } else if (part.kind === 'bolt') {
        ctx.strokeStyle = 'rgba(255,240,140,' + a + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ptx, pty - 26);
        ctx.lineTo(ptx + 6, pty - 8);
        ctx.lineTo(ptx - 4, pty + 6);
        ctx.lineTo(ptx + 3, pty + 22);
        ctx.stroke();
      }
    }

    // --- floating event text ---
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var ev = 0; ev < world.events.length; ev++) {
      var evt = world.events[ev];
      if (!evt.text) continue;
      var exx = sx(evt.x), eyy = sy(evt.y) - 34;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(evt.text, exx + 1, eyy + 1);
      ctx.fillStyle = '#ffe27a';
      ctx.fillText(evt.text, exx, eyy);
    }
  }

  function drawHud(ctx, world, W) {
    var pl = world.player;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Top bar.
    ctx.fillStyle = 'rgba(4,20,32,0.62)';
    ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('Score ' + world.score, 14, 29);
    ctx.fillStyle = '#f7c948';
    ctx.fillText('Coins ' + pl.coins, 170, 29);
    ctx.fillStyle = '#fff';
    ctx.fillText('Wave ' + world.wave, 300, 29);
    if (pl.combo > 1) {
      ctx.fillStyle = '#ff9f43';
      ctx.fillText('Combo x' + pl.combo, 400, 29);
    }
    // Hull bar.
    var bx = W - 250, by = 13, bw = 150, bh = 18;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = pl.hull / pl.maxHull > 0.5 ? '#57d977' : (pl.hull / pl.maxHull > 0.25 ? '#ff9f43' : '#ff5a4e');
    ctx.fillRect(bx, by, bw * (pl.hull / pl.maxHull), bh);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Hull ' + Math.max(0, Math.ceil(pl.hull)) + '/' + pl.maxHull, bx + 6, by + 14);
    // Lives as little ships.
    ctx.fillStyle = '#f7c948';
    ctx.font = 'bold 17px sans-serif';
    var lives = '';
    for (var i = 0; i < pl.lives; i++) lives += '♥ ';
    ctx.fillText(lives, W - 84, 29);
  }

  return { drawWorld: drawWorld, drawHud: drawHud, drawShip: drawShip };
});
