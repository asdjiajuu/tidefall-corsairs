// Tidefall Corsairs — WebAudio synth SFX (browser only).
// Every sound is synthesized; there are no audio files.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TidefallAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    if (ctx.state === 'suspended') ctx.resume();
    var t0 = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    if (!ensure() || muted) return;
    if (ctx.state === 'suspended') ctx.resume();
    var t0 = ctx.currentTime;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass || 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  var sounds = {
    cannon: function () { noise(0.28, 0.5, 900); tone(120, 0.22, 'triangle', 0.3, 55); },
    hit: function () { noise(0.12, 0.3, 700); tone(180, 0.1, 'square', 0.12, 90); },
    hitEnemy: function () { tone(320, 0.08, 'square', 0.1, 200); },
    coin: function () { tone(880, 0.09, 'sine', 0.18); tone(1320, 0.12, 'sine', 0.14); },
    kill: function () { noise(0.4, 0.4, 600); tone(90, 0.35, 'sawtooth', 0.2, 40); },
    sunk: function () { noise(0.6, 0.5, 400); tone(70, 0.5, 'sawtooth', 0.22, 30); },
    treasure: function () { tone(523, 0.12, 'sine', 0.2); tone(659, 0.12, 'sine', 0.2); tone(784, 0.2, 'sine', 0.2); },
    lightning: function () { noise(0.35, 0.45, 2400); tone(60, 0.3, 'sawtooth', 0.2, 35); },
    buy: function () { tone(660, 0.1, 'sine', 0.18); tone(990, 0.16, 'sine', 0.18); },
    waveclear: function () { tone(392, 0.14, 'sine', 0.2); tone(523, 0.14, 'sine', 0.2); tone(659, 0.22, 'sine', 0.2); },
    gameover: function () { tone(330, 0.3, 'sawtooth', 0.18, 220); tone(220, 0.5, 'sawtooth', 0.18, 110); },
    click: function () { tone(600, 0.06, 'sine', 0.12); },
  };

  function play(kind) {
    if (muted) return;
    var fn = sounds[kind];
    if (fn) fn();
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.5;
  }

  function isMuted() { return muted; }
  function unlock() { ensure(); }

  return { play: play, setMuted: setMuted, isMuted: isMuted, unlock: unlock };
});
