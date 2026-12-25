// === MODULE 1: CONFIG, STATE & STORAGE ===
window.NEON = window.NEON || {};

(function (NEON) {
  'use strict';

  var STORAGE_SET = 'neon_settings_v2';
  var STORAGE_SAVE = 'ic_save_v2';

  var isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  NEON.settings = {
    gfx: 'high',
    resScale: 100,
    shadows: 'high',   // off | low | high
    post: 'on',        // off | on
    refl: 'on',        // off | on
    dist: 'far',       // short | med | far
    crowd: 'high',     // low | med | high
    steer: 'buttons',  // buttons | stick | gyro
    sens: 10,          // 4..20 -> /10 multiplier
    autocam: 'on',     // off | on
    sfx: 'on',         // off | on
    char: 'soldier',   // soldier | frank | man
    charFlip: false,
    lang: 'en',        // en | hi
    playerName: 'Player_' + Math.floor(100 + Math.random() * 899)
  };

  // Load saved settings safely
  try {
    var raw = localStorage.getItem(STORAGE_SET);
    if (raw) {
      var parsed = JSON.parse(raw);
      Object.keys(parsed).forEach(function (k) {
        if (k in NEON.settings) NEON.settings[k] = parsed[k];
      });
    }
  } catch (e) { }

  NEON.saveSettings = function () {
    try { localStorage.setItem(STORAGE_SET, JSON.stringify(NEON.settings)); } catch (e) { }
  };

  NEON.state = {
    money: 500,
    hp: 100,
    hunger: 100,
    wanted: 0,
    gameStarted: false,
    paused: false,
    inside: false,
    interiorIndex: 0,
    returnPos: null,
    inCar: null,
    camYaw: Math.PI,
    camPitch: 0.24,
    playerYaw: Math.PI,
    isMobile: isMobileUA || ('ontouchstart' in window)
  };

  NEON.saveGame = function (silent) {
    try {
      var p = NEON.player && NEON.player.root ? NEON.player.root.position : { x: 12, z: 46 };
      localStorage.setItem(STORAGE_SAVE, JSON.stringify({
        money: NEON.state.money,
        hp: NEON.state.hp,
        hunger: NEON.state.hunger,
        pos: [p.x, p.z],
        bank: NEON.fc ? NEON.fc.bank : 0,
        license: NEON.fc ? NEON.fc.license : false
      }));
      if (!silent && NEON.ui && NEON.ui.toast) NEON.ui.toast('Game saved!');
    } catch (e) { }
  };

  NEON.loadGame = function () {
    try {
      var d = JSON.parse(localStorage.getItem(STORAGE_SAVE) || localStorage.getItem('ic_save') || 'null');
      if (!d) return false;
      if (typeof d.money === 'number') NEON.state.money = d.money;
      if (typeof d.hp === 'number') NEON.state.hp = d.hp;
      if (typeof d.hunger === 'number') NEON.state.hunger = d.hunger;
      if (d.pos && NEON.player && NEON.player.root) {
        NEON.player.root.position.set(d.pos[0], 0, d.pos[1]);
      }
      if (NEON.fc) {
        if (typeof d.bank === 'number') NEON.fc.bank = d.bank;
        if (typeof d.license === 'boolean') NEON.fc.license = d.license;
      }
      return true;
    } catch (e) { return false; }
  };

  NEON.STR = {
    en: { play: 'PLAY OPEN WORLD', friend: 'MULTIPLAYER ROOM', settings: 'SETTINGS', lang: 'LANG: EN' },
    hi: { play: 'KHELO (OPEN WORLD)', friend: 'DOSTON KE SAATH', settings: 'SETTINGS', lang: 'BHASHA: HINGLISH' }
  };
})(window.NEON);
