// Tidefall Corsairs — keyboard + touch input (browser only).
// Exposes a shared `state` object: {up, down, left, right, fire}.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TidefallInput = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var state = { up: false, down: false, left: false, right: false, fire: false };
  var keys = {};
  var onKey = null; // callback for single-press keys (P pause, M mute, R restart)
  var joy = { active: false, id: null, dx: 0, dy: 0 };

  function keyCodeToAction(code) {
    switch (code) {
      case 'KeyW': case 'ArrowUp': return 'up';
      case 'KeyS': case 'ArrowDown': return 'down';
      case 'KeyA': case 'ArrowLeft': return 'left';
      case 'KeyD': case 'ArrowRight': return 'right';
      case 'Space': return 'fire';
      default: return null;
    }
  }

  function attach(onSingleKey) {
    onKey = onSingleKey || null;
    window.addEventListener('keydown', function (ev) {
      if (ev.repeat) return;
      var action = keyCodeToAction(ev.code);
      if (action) {
        keys[action] = true;
        sync();
        if (ev.code === 'Space' || ev.code.indexOf('Arrow') === 0) ev.preventDefault();
      } else if (ev.code === 'KeyP' || ev.code === 'KeyM' || ev.code === 'KeyR') {
        if (onKey) onKey(ev.code);
      }
    });
    window.addEventListener('keyup', function (ev) {
      var action = keyCodeToAction(ev.code);
      if (action) {
        keys[action] = false;
        sync();
      }
    });
    window.addEventListener('blur', function () {
      keys = {};
      sync();
    });
  }

  function sync() {
    state.up = !!keys.up || (joy.active && joy.dy < -0.35);
    state.down = !!keys.down || (joy.active && joy.dy > 0.35);
    state.left = !!keys.left || (joy.active && joy.dx < -0.35);
    state.right = !!keys.right || (joy.active && joy.dx > 0.35);
    state.fire = !!keys.fire || joy.fire === true;
  }

  // Touch joystick: a virtual stick in #stick, fire button #fireBtn.
  function attachTouch(stickEl, knobEl, fireBtn) {
    if (!stickEl) return;
    var rect = null;
    function setKnob(dx, dy) {
      knobEl.style.transform = 'translate(' + dx * 34 + 'px,' + dy * 34 + 'px)';
    }
    stickEl.addEventListener('touchstart', function (ev) {
      ev.preventDefault();
      var t = ev.changedTouches[0];
      joy.active = true;
      joy.id = t.identifier;
      rect = stickEl.getBoundingClientRect();
      updateJoy(t);
    }, { passive: false });
    stickEl.addEventListener('touchmove', function (ev) {
      ev.preventDefault();
      for (var i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === joy.id) updateJoy(ev.changedTouches[i]);
      }
    }, { passive: false });
    function endTouch(ev) {
      for (var i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === joy.id) {
          joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
          setKnob(0, 0);
          sync();
        }
      }
    }
    stickEl.addEventListener('touchend', endTouch);
    stickEl.addEventListener('touchcancel', endTouch);
    function updateJoy(t) {
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height / 2;
      var dx = (t.clientX - cx) / (rect.width / 2);
      var dy = (t.clientY - cy) / (rect.height / 2);
      var len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      joy.dx = dx; joy.dy = dy;
      setKnob(dx, dy);
      sync();
    }
    if (fireBtn) {
      fireBtn.addEventListener('touchstart', function (ev) {
        ev.preventDefault();
        joy.fire = true;
        sync();
      }, { passive: false });
      fireBtn.addEventListener('touchend', function () {
        joy.fire = false;
        sync();
      });
    }
  }

  function reset() {
    keys = {};
    joy.active = false; joy.fire = false; joy.dx = 0; joy.dy = 0;
    sync();
  }

  return { state: state, attach: attach, attachTouch: attachTouch, reset: reset };
});
