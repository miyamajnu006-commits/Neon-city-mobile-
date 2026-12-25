// === MODULE 3: AUDIO & SFX ===
(function (NEON) {
  'use strict';

  NEON.audio = {
    ctx: null,
    engineOsc: null,
    engineGain: null,

    _ensureCtx: function () {
      if (NEON.settings.sfx !== 'on') return null;
      try {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      } catch (e) { return null; }
    },

    beep: function (freq, dur, type, vol) {
      var ctx = this._ensureCtx();
      if (!ctx) return;
      try {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.value = freq || 660;
        g.gain.value = vol || 0.05;
        o.connect(g);
        g.connect(ctx.destination);
        o.start();
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (dur || 0.12));
        o.stop(ctx.currentTime + (dur || 0.12));
      } catch (e) { }
    },

    horn: function (isBike) {
      var ctx = this._ensureCtx();
      if (!ctx) return;
      try {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = isBike ? 'triangle' : 'sawtooth';
        o.frequency.value = isBike ? 520 : 340;
        g.gain.value = 0.07;
        o.connect(g);
        g.connect(ctx.destination);
        o.start();
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
        o.stop(ctx.currentTime + 0.24);
      } catch (e) { }
    },

    siren: function () {
      var ctx = this._ensureCtx();
      if (!ctx) return;
      try {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.value = 680;
        g.gain.value = 0.035;
        o.connect(g);
        g.connect(ctx.destination);
        o.start();
        o.frequency.linearRampToValueAtTime(1040, ctx.currentTime + 0.25);
        o.stop(ctx.currentTime + 0.28);
      } catch (e) { }
    },

    updateEngine: function (active, speedAbs, isBike) {
      if (NEON.settings.sfx !== 'on') active = false;
      try {
        if (active) {
          var ctx = this._ensureCtx();
          if (!ctx) return;
          if (!this.engineOsc) {
            this.engineOsc = ctx.createOscillator();
            this.engineGain = ctx.createGain();
            this.engineOsc.type = isBike ? 'triangle' : 'sawtooth';
            this.engineOsc.frequency.value = 55;
            this.engineGain.gain.value = 0.018;
            this.engineOsc.connect(this.engineGain);
            this.engineGain.connect(ctx.destination);
            this.engineOsc.start();
          }
          var base = isBike ? 75 : 52;
          this.engineOsc.frequency.value = base + speedAbs * (isBike ? 4.2 : 2.8);
        } else if (this.engineOsc) {
          this.engineOsc.stop();
          this.engineOsc = null;
          this.engineGain = null;
        }
      } catch (e) { }
    }
  };
})(window.NEON);
