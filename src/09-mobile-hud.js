// === MODULE 9: MOBILE-FIRST HUD, MULTI-TOUCH CONTROLS, GYRO & MODALS ===
(function (NEON) {
  'use strict';

  NEON.ui = {
    input: { x: 0, y: 0 },
    steerLeft: false,
    steerRight: false,
    gasHeld: false,
    brakeHeld: false,
    sprintHeld: false,
    nitroTimer: 0,
    gyroSteer: 0,
    gyroActive: false,
    keys: {},
    dragging: false,
    dragId: null,
    lastX: 0,
    lastY: 0,
    toastT: 0,
    activePromptAct: null,
    nearestVeh: null,
    _lastModeDrive: null,

    init: function () {
      this._bindStick();
      this._bindLookZone();
      this._bindPedalsAndActions();
      this._bindMenusAndSettings();
      this._bindMultiplayerUI();
      this._bindPhoneAndJobs();
      this._bindKeyboard();
      this._initGyro();
      this.applyLang();
      this.syncSettingsUI();
    },

    toast: function (msg) {
      var el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.style.opacity = '1';
      this.toastT = 2.4;
    },

    _bindStick: function () {
      var stick = document.getElementById('stick');
      var knob = document.getElementById('knob');
      var sid = null;
      var base = { x: 0, y: 0 };
      var self = this;

      function setStick(dx, dy) {
        var R = (stick.clientWidth || 120) * 0.42;
        var L = Math.sqrt(dx * dx + dy * dy);
        if (L > R) { dx = dx / L * R; dy = dy / L * R; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        self.input.x = dx / R;
        self.input.y = -dy / R;
        stick.classList.toggle('sprint', L > R * 0.84);
      }

      stick.addEventListener('pointerdown', function (e) {
        sid = e.pointerId;
        var r = stick.getBoundingClientRect();
        base.x = r.left + r.width / 2;
        base.y = r.top + r.height / 2;
        setStick(e.clientX - base.x, e.clientY - base.y);
        e.preventDefault();
      });
      window.addEventListener('pointermove', function (e) {
        if (sid === e.pointerId) {
          setStick(e.clientX - base.x, e.clientY - base.y);
        }
      });
      function endStick(e) {
        if (sid !== null && e.pointerId === sid) {
          sid = null;
          knob.style.transform = 'translate(0,0)';
          self.input.x = 0;
          self.input.y = 0;
          stick.classList.remove('sprint');
        }
      }
      window.addEventListener('pointerup', endStick);
      window.addEventListener('pointercancel', endStick);
    },

    _bindLookZone: function () {
      var lz = document.getElementById('lookZone');
      var self = this;
      lz.addEventListener('pointerdown', function (e) {
        if (e.target !== lz) return;
        self.dragId = e.pointerId;
        self.dragging = true;
        self.lastX = e.clientX;
        self.lastY = e.clientY;
      });
      window.addEventListener('pointermove', function (e) {
        if (!self.dragging || self.dragId !== e.pointerId) return;
        var dx = e.clientX - self.lastX;
        var dy = e.clientY - self.lastY;
        self.lastX = e.clientX;
        self.lastY = e.clientY;
        var sens = (NEON.settings.sens || 10) / 10;
        NEON.state.camYaw -= dx * 0.0055 * sens;
        NEON.state.camPitch = Math.max(0.04, Math.min(0.88, NEON.state.camPitch + dy * 0.0038 * sens));
      });
      function endDrag(e) {
        if (self.dragId === e.pointerId) {
          self.dragging = false;
          self.dragId = null;
        }
      }
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    },

    _bindHoldBtn: function (id, onChange) {
      var el = document.getElementById(id);
      if (!el) return;
      var activePtr = null;
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        activePtr = e.pointerId;
        el.classList.add('on');
        onChange(true);
      });
      function release(e) {
        if (activePtr !== null && e.pointerId === activePtr) {
          activePtr = null;
          el.classList.remove('on');
          onChange(false);
        }
      }
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    },

    _bindPedalsAndActions: function () {
      var self = this;
      // Independent multi-touch steering + gas + brake!
      this._bindHoldBtn('pl', function (v) { self.steerLeft = v; });
      this._bindHoldBtn('pr', function (v) { self.steerRight = v; });
      this._bindHoldBtn('pu', function (v) { self.gasHeld = v; });
      this._bindHoldBtn('pd', function (v) { self.brakeHeld = v; });
      this._bindHoldBtn('sprintBtn', function (v) { self.sprintHeld = v; });

      document.getElementById('jumpBtn').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        NEON.player.jump();
      });
      document.getElementById('shootBtn').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        NEON.player.attack();
      });
      document.getElementById('carBtnFoot').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        self.toggleVehicle();
      });
      document.getElementById('carBtnDrive').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        self.toggleVehicle();
      });
      document.getElementById('nitroBtn').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (!NEON.state.inCar) return;
        if (self.nitroTimer <= 0) {
          self.nitroTimer = 2.4;
          NEON.audio.beep(640, 0.14, 'sawtooth', 0.06);
          self.toast('NITRO BOOST!');
        }
      });
      document.getElementById('hornBtn').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        var isBike = !!(NEON.state.inCar && NEON.state.inCar.bike);
        NEON.audio.horn(isBike);
        NEON.mp.sendHorn(isBike);
      });
      document.getElementById('lightsBtn').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        NEON.vehicles.headlightsUserOn = !NEON.vehicles.headlightsUserOn;
        self.toast('Headlights: ' + (NEON.vehicles.headlightsUserOn ? 'ON' : 'OFF'));
      });
      document.getElementById('photoBtn').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        self.takeSnapshot();
      });
      document.getElementById('prompt').addEventListener('pointerdown', function (e) {
        e.preventDefault();
        self._triggerPrompt();
      });
    },

    _initGyro: function () {
      var self = this;
      window.addEventListener('deviceorientation', function (e) {
        if (NEON.settings.steer !== 'gyro' || !NEON.state.inCar) return;
        // Landscape orientation uses beta; portrait uses gamma
        var landscape = window.innerWidth > window.innerHeight;
        var tilt = landscape ? (e.beta || 0) : (e.gamma || 0);
        // Normalize +-30 degrees to -1..1 with tiny deadzone
        var v = Math.abs(tilt) < 3 ? 0 : Math.max(-1, Math.min(1, tilt / 28));
        self.gyroSteer = v;
        self.gyroActive = true;
      });
    },

    _bindKeyboard: function () {
      var self = this;
      window.addEventListener('keydown', function (e) {
        var k = e.key.toLowerCase();
        self.keys[k] = true;
        if (k === 'e' && document.activeElement.tagName !== 'INPUT') self.toggleVehicle();
        if (k === ' ' && !NEON.state.inCar && document.activeElement.tagName !== 'INPUT') NEON.player.jump();
        if (k === 'n' && NEON.state.inCar && self.nitroTimer <= 0) self.nitroTimer = 2.4;
      });
      window.addEventListener('keyup', function (e) {
        self.keys[e.key.toLowerCase()] = false;
      });
    },

    toggleVehicle: function () {
      if (NEON.state.inCar) {
        var oldCar = NEON.state.inCar;
        NEON.state.inCar = null;
        NEON.player.onExitVehicle(oldCar);
        this.nitroTimer = 0;
        NEON.audio.updateEngine(false, 0, false);
        this.toast('Exited vehicle');
        this.syncDriveModeUI();
        return;
      }

      var pp = NEON.player.root.position;
      var best = null, bd = 10;
      NEON.vehicles.list.forEach(function (v) {
        if (!v.root.isEnabled()) return;
        var d = BABYLON.Vector3.Distance(pp, v.root.position);
        if (d < bd) { bd = d; best = v; }
      });

      if (!best) {
        var col = NEON.vehicles.palette[Math.floor(Math.random() * NEON.vehicles.palette.length)];
        best = NEON.vehicles.makeCar(pp.x, pp.z + 3.5, col, 'sports');
        this.toast('Sports Car delivered!');
      } else {
        this.toast(best.bike ? ('Riding ' + (best.label || 'Superbike')) : 'Driving Car');
      }

      NEON.state.inCar = best;
      best.ai = null; // Take over AI car if stolen!
      NEON.player.syncInVehicle(best);
      this.syncDriveModeUI();
    },

    syncDriveModeUI: function () {
      var inDrive = !!NEON.state.inCar;
      var steerMode = NEON.settings.steer || 'buttons';
      document.getElementById('footControls').style.display = inDrive ? 'none' : 'block';
      document.getElementById('driveControls').style.display = inDrive ? 'block' : 'none';
      document.getElementById('fuel').style.display = inDrive ? 'block' : 'none';

      if (inDrive) {
        var usePad = steerMode === 'buttons';
        document.getElementById('padLR').style.display = usePad ? 'flex' : 'none';
        document.getElementById('stick').style.display = steerMode === 'stick' ? 'block' : 'none';
      } else {
        document.getElementById('padLR').style.display = 'none';
        document.getElementById('stick').style.display = 'block';
      }
    },

    _bindMenusAndSettings: function () {
      var self = this;

      // Player Name sync
      var mmName = document.getElementById('mmPlayerName');
      var mpName = document.getElementById('mpNameIn');
      mmName.value = NEON.settings.playerName || '';
      mpName.value = NEON.settings.playerName || '';
      function syncName(val) {
        NEON.settings.playerName = (val || '').trim() || 'Player';
        mmName.value = NEON.settings.playerName;
        mpName.value = NEON.settings.playerName;
        NEON.saveSettings();
      }
      mmName.addEventListener('change', function () { syncName(mmName.value); });
      mpName.addEventListener('change', function () { syncName(mpName.value); });

      document.getElementById('mmPlay').addEventListener('click', function () {
        syncName(mmName.value);
        NEON.state.gameStarted = true;
        NEON.state.paused = false;
        NEON.police.setWanted(0);
        document.getElementById('mainMenu').style.display = 'none';
        NEON.audio.beep(880, 0.08, 'triangle', 0.04);
        if (!NEON.missions.delivery.active) setTimeout(function () { NEON.missions.startDelivery(); }, 1000);
        if (!NEON.missions.taxi.active) setTimeout(function () { NEON.missions.startTaxi(); }, 2500);
      });

      document.getElementById('mmFriend').addEventListener('click', function () {
        syncName(mmName.value);
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('p5').style.display = 'flex';
      });

      document.getElementById('mmSettings').addEventListener('click', function () {
        document.getElementById('gfxPanel').style.display = 'flex';
      });

      document.getElementById('mmLang').addEventListener('click', function () {
        NEON.settings.lang = NEON.settings.lang === 'en' ? 'hi' : 'en';
        NEON.saveSettings();
        self.applyLang();
      });

      document.getElementById('mmAdReward').addEventListener('click', function () {
        if (window.AndroidAds && AndroidAds.showRewarded) {
          try { AndroidAds.showRewarded(); } catch (e) { }
        }
        self.toast('Ad reward processing (5s)...');
        setTimeout(function () { NEON.state.money += 100; self.toast('+Rs 100 Ad Reward!'); }, 5000);
      });
      window.onAdReward = function () { NEON.state.money += 100; self.toast('+Rs 100 Ad Reward!'); };

      // Pause & HUD top buttons
      document.getElementById('pauseBtn').addEventListener('click', function () {
        NEON.state.paused = true;
        document.getElementById('pauseMenu').style.display = 'flex';
      });
      document.getElementById('pmResume').addEventListener('click', function () {
        NEON.state.paused = false;
        document.getElementById('pauseMenu').style.display = 'none';
      });
      document.getElementById('pmSettings').addEventListener('click', function () {
        document.getElementById('pauseMenu').style.display = 'none';
        document.getElementById('gfxPanel').style.display = 'flex';
      });
      document.getElementById('pmSave').addEventListener('click', function () {
        NEON.saveGame(false);
      });
      document.getElementById('pmMenu').addEventListener('click', function () {
        NEON.state.paused = false;
        document.getElementById('pauseMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
      });

      document.getElementById('gear').addEventListener('click', function () {
        document.getElementById('gfxPanel').style.display = 'flex';
      });
      document.getElementById('gfxClose').addEventListener('click', function () {
        document.getElementById('gfxPanel').style.display = 'none';
        NEON.gfx.engine.resize();
      });

      // Settings Tabs
      document.querySelectorAll('#gfxPanel .tab-btn').forEach(function (tb) {
        tb.addEventListener('click', function () {
          document.querySelectorAll('#gfxPanel .tab-btn').forEach(function (x) { x.classList.remove('active'); });
          document.querySelectorAll('#gfxPanel .tab-pane').forEach(function (x) { x.classList.remove('active'); });
          tb.classList.add('active');
          document.getElementById('tab-' + tb.getAttribute('data-tab')).classList.add('active');
        });
      });

      // Quality Presets
      document.querySelectorAll('#gfxPanel .preset-btn').forEach(function (pb) {
        pb.addEventListener('click', function () {
          var preset = pb.getAttribute('data-preset');
          NEON.gfx.selectPreset(preset);
          self.toast('Graphics: ' + preset.toUpperCase());
        });
      });

      // Resolution Scale Slider
      var resSlider = document.getElementById('optResScale');
      resSlider.addEventListener('input', function () {
        NEON.settings.resScale = parseInt(resSlider.value, 10);
        document.getElementById('optResVal').textContent = NEON.settings.resScale + '%';
        NEON.saveSettings();
        NEON.gfx.applyGraphics();
      });

      // Sensitivity Slider
      var sensSlider = document.getElementById('optSens');
      sensSlider.addEventListener('input', function () {
        NEON.settings.sens = parseInt(sensSlider.value, 10);
        document.getElementById('optSensVal').textContent = (NEON.settings.sens / 10).toFixed(1) + 'x';
        NEON.saveSettings();
      });

      // Segmented Options
      document.querySelectorAll('#gfxPanel .seg-group').forEach(function (grp) {
        var opt = grp.getAttribute('data-opt');
        grp.querySelectorAll('.seg-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var val = btn.getAttribute('data-val');
            if (opt === 'tod') {
              NEON.world.setTimeOfDay(val);
              grp.querySelectorAll('.seg-btn').forEach(function (x) { x.classList.toggle('on', x === btn); });
              self.toast('Time: ' + val.toUpperCase());
              return;
            }
            if (opt === 'rain') {
              NEON.gfx.setRain(val === 'on');
              grp.querySelectorAll('.seg-btn').forEach(function (x) { x.classList.toggle('on', x === btn); });
              self.toast('Rain: ' + val.toUpperCase());
              return;
            }
            if (opt === 'char') {
              NEON.player.setCharacter(val);
              self.syncSettingsUI();
              self.toast('Character: ' + val.toUpperCase());
              return;
            }
            NEON.settings[opt] = val;
            NEON.saveSettings();
            if (opt === 'steer') {
              self.syncDriveModeUI();
              self.toast('Steering: ' + val.toUpperCase());
            } else if (opt === 'shadows' || opt === 'post' || opt === 'refl' || opt === 'dist' || opt === 'crowd') {
              NEON.gfx.applyGraphics();
            }
            self.syncSettingsUI();
          });
        });
      });

      document.getElementById('btnCharFlip').addEventListener('click', function () {
        NEON.settings.charFlip = !NEON.settings.charFlip;
        NEON.saveSettings();
        NEON.player.applyFlip();
        self.toast('Character facing flipped');
      });
      document.getElementById('btnBribe').addEventListener('click', function () { NEON.police.bribe(); });
      document.getElementById('btnSpawnCar').addEventListener('click', function () {
        var pp = NEON.player.root.position;
        var col = NEON.vehicles.palette[Math.floor(Math.random() * NEON.vehicles.palette.length)];
        NEON.vehicles.makeCar(pp.x + 3.5, pp.z + 3.5, col, 'sports');
        self.toast('Sports Car spawned nearby!');
      });
      document.getElementById('btnSpawnBike').addEventListener('click', function () {
        var pp = NEON.player.root.position;
        NEON.vehicles.makeBike(pp.x - 3.5, pp.z + 3.5, [0.35, 0.96, 0.45], 'Superbike');
        self.toast('Superbike spawned nearby!');
      });
    },

    syncSettingsUI: function () {
      var s = NEON.settings;
      document.querySelectorAll('#gfxPanel .preset-btn').forEach(function (pb) {
        pb.classList.toggle('on', pb.getAttribute('data-preset') === s.gfx);
      });
      document.querySelectorAll('#gfxPanel .seg-group').forEach(function (grp) {
        var opt = grp.getAttribute('data-opt');
        if (opt === 'tod' || opt === 'rain') return;
        grp.querySelectorAll('.seg-btn').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-val') === String(s[opt]));
        });
      });
      var resSlider = document.getElementById('optResScale');
      if (resSlider) {
        resSlider.value = s.resScale;
        document.getElementById('optResVal').textContent = s.resScale + '%';
      }
      var sensSlider = document.getElementById('optSens');
      if (sensSlider) {
        sensSlider.value = s.sens;
        document.getElementById('optSensVal').textContent = (s.sens / 10).toFixed(1) + 'x';
      }
      var badge = document.getElementById('gfxBadge');
      if (badge) badge.textContent = (s.gfx || 'high').toUpperCase();
    },

    applyLang: function () {
      var t = NEON.STR[NEON.settings.lang || 'en'] || NEON.STR.en;
      document.getElementById('mmPlay').textContent = t.play;
      document.getElementById('mmFriend').textContent = t.friend;
      document.getElementById('mmSettings').textContent = t.settings;
      document.getElementById('mmLang').textContent = t.lang;
    },

    _bindMultiplayerUI: function () {
      document.getElementById('mpBtn').addEventListener('click', function () {
        document.getElementById('p5').style.display = 'flex';
      });
      document.getElementById('p5close').addEventListener('click', function () {
        document.getElementById('p5').style.display = 'none';
      });
      document.getElementById('p5host').addEventListener('click', function () {
        NEON.mp.hostRoom();
      });
      document.getElementById('p5join').addEventListener('click', function () {
        NEON.mp.joinRoom(document.getElementById('p5code').value);
      });
      document.getElementById('mpLocalBtn').addEventListener('click', function () {
        NEON.mp.startLocalBroadcast();
      });
      document.getElementById('mpWsToggle').addEventListener('click', function () {
        var wrap = document.getElementById('mpWsWrap');
        if (wrap.style.display === 'none') {
          wrap.style.display = 'block';
        } else {
          NEON.mp.connectWS(document.getElementById('mpWsUrl').value);
        }
      });
      document.getElementById('mpChatSend').addEventListener('click', function () {
        var inp = document.getElementById('mpChatInput');
        NEON.mp.sendChat(inp.value);
        inp.value = '';
      });
    },

    _bindPhoneAndJobs: function () {
      var self = this;
      function pShow(html) { document.getElementById('pScreen').innerHTML = html; }
      function getGal() { try { return JSON.parse(localStorage.getItem('lpc_gallery') || '[]'); } catch (e) { return []; } }
      function setGal(a) { try { localStorage.setItem('lpc_gallery', JSON.stringify(a.slice(-12))); } catch (e) { } }

      document.getElementById('phoneBtn').addEventListener('click', function () {
        document.getElementById('phoneUI').style.display = 'flex';
        pShow('Select an app');
      });
      document.getElementById('pClose').addEventListener('click', function () {
        document.getElementById('phoneUI').style.display = 'none';
      });
      document.getElementById('appCam').addEventListener('click', function () {
        pShow('<button id="snapGame" class="mm-btn primary" style="margin-top:0">TAKE GAME PHOTO</button>');
        document.getElementById('snapGame').onclick = function () {
          try {
            NEON.gfx.scene.render();
            var url = NEON.gfx.engine.getRenderingCanvas().toDataURL('image/jpeg', 0.65);
            var g = getGal();
            g.push(url);
            setGal(g);
            pShow('Saved to Gallery!<br><img src="' + url + '" style="width:100%;border-radius:8px;margin-top:6px">');
          } catch (e) { pShow('Snapshot error'); }
        };
      });
      document.getElementById('appGal').addEventListener('click', function () {
        var g = getGal();
        if (!g.length) { pShow('Gallery is empty.<br>Take a photo with Camera app.'); return; }
        var html = '<b>GALLERY (' + g.length + ')</b><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:6px">';
        g.slice().reverse().forEach(function (u) { html += '<img src="' + u + '" style="width:100%;border-radius:6px">'; });
        pShow(html + '</div>');
      });
      document.getElementById('appFeed').addEventListener('click', function () {
        var g = getGal();
        if (!g.length) { pShow('No posts yet. Snap a photo first!'); return; }
        pShow('<b>NEON FEED</b><img src="' + g[g.length - 1] + '" style="width:100%;border-radius:8px;margin-top:6px">');
      });
      document.getElementById('appChat').addEventListener('click', function () {
        pShow('<div style="text-align:left"><b>Room Quick Chat</b></div><div class="mp-chat-row"><input id="phChatIn" class="mm-input" placeholder="Message..."><button id="phChatSend" class="seg-btn on">SEND</button></div>');
        document.getElementById('phChatSend').onclick = function () {
          var v = document.getElementById('phChatIn').value;
          NEON.mp.sendChat(v);
          document.getElementById('phChatIn').value = '';
        };
      });

      // Jobs / FiveCity Panel
      document.getElementById('fcBtn').addEventListener('click', function () {
        document.getElementById('fcPanel').style.display = 'flex';
        self._renderFC();
      });
      document.getElementById('fcClose').addEventListener('click', function () {
        document.getElementById('fcPanel').style.display = 'none';
      });

      // NPC Talk
      document.getElementById('npcClose').addEventListener('click', function () {
        document.getElementById('npcPanel').style.display = 'none';
      });
      document.getElementById('npcSend').addEventListener('click', function () {
        var inp = document.getElementById('npcInput');
        var v = (inp.value || '').trim();
        if (!v) return;
        inp.value = '';
        var log = document.getElementById('npcLog');
        log.innerHTML += '<div style="margin-top:4px;color:#34d399">You: ' + NEON.mp._esc(v) + '</div>';
        var replies = [
          'Haan bhai, city kaafi mast lag rahi hai!',
          'High graphics me gaadiyan mast chamakti hain.',
          'Stunt ramp par bike try karo!',
          'Police se bachke chalna bhai.'
        ];
        setTimeout(function () {
          var r = replies[Math.floor(Math.random() * replies.length)];
          log.innerHTML += '<div style="margin-top:4px;color:#38bdf8">Citizen: ' + r + '</div>';
          document.getElementById('npcLine').textContent = r;
        }, 450);
      });
    },

    _renderFC: function () {
      var fc = NEON.fc;
      var el = document.getElementById('fcScreen');
      var j = fc.job ? fc.jobs[fc.job].name : 'NONE';
      el.innerHTML =
        '<div style="font-size:11px;color:#cbd5e1;line-height:1.6;text-align:left;margin-bottom:8px">' +
        '<b>JOB:</b> ' + j + ' &nbsp; <b>BANK:</b> Rs ' + fc.bank + '<br>' +
        '<b>LICENSE:</b> ' + (fc.license ? 'YES' : 'NO') + ' &nbsp; <b>DAILY:</b> ' +
        (fc.daily.rides + fc.daily.deliveries + fc.daily.jumps) + '/3</div>' +
        '<button class="fbtn" id="fcStartRace">START STREET RACE (+Rs 600)</button>' +
        '<button class="fbtn" id="fcTakeTaxi">TAXI JOB (+Rs 220/ride)</button>' +
        '<button class="fbtn" id="fcBuyLic">BUY LICENSE (Rs 300)</button>' +
        '<button class="fbtn" id="fcDep">DEPOSIT Rs 100 TO BANK</button>' +
        '<button class="fbtn" id="fcWd">WITHDRAW Rs 100</button>' +
        '<button class="fbtn" id="fcClaim">CLAIM DAILY (+Rs 500)</button>';

      var self = this;
      document.getElementById('fcStartRace').onclick = function () {
        document.getElementById('fcPanel').style.display = 'none';
        NEON.missions.startRace();
      };
      document.getElementById('fcTakeTaxi').onclick = function () {
        if (!fc.license) { self.toast('Buy Driving License first!'); return; }
        fc.job = 'taxi';
        self.toast('Active Job: TAXI DRIVER');
        self._renderFC();
      };
      document.getElementById('fcBuyLic').onclick = function () {
        if (fc.license) { self.toast('Already licensed'); return; }
        if (NEON.state.money < 300) { self.toast('Need Rs 300'); return; }
        NEON.state.money -= 300;
        fc.license = true;
        self.toast('Driving License acquired!');
        self._renderFC();
      };
      document.getElementById('fcDep').onclick = function () {
        if (NEON.state.money < 100) { self.toast('Low cash'); return; }
        NEON.state.money -= 100;
        fc.bank += 100;
        self._renderFC();
      };
      document.getElementById('fcWd').onclick = function () {
        if (fc.bank < 100) { self.toast('Bank empty'); return; }
        fc.bank -= 100;
        NEON.state.money += 100;
        self._renderFC();
      };
      document.getElementById('fcClaim').onclick = function () {
        if (fc.daily.claimed) { self.toast('Daily reward already claimed'); return; }
        if (fc.daily.rides + fc.daily.deliveries + fc.daily.jumps < 3) { self.toast('Complete 3 rides/deliveries/jumps first'); return; }
        fc.daily.claimed = true;
        NEON.state.money += 500;
        self.toast('Daily Reward: +Rs 500!');
        self._renderFC();
      };
    },

    takeSnapshot: function () {
      try {
        var hud = document.getElementById('hud');
        hud.style.display = 'none';
        NEON.gfx.scene.render();
        var url = NEON.gfx.engine.getRenderingCanvas().toDataURL('image/jpeg', 0.85);
        hud.style.display = 'block';
        var a = document.createElement('a');
        a.href = url;
        a.download = 'neon-santos-' + Date.now() + '.jpg';
        a.click();
        this.toast('Snapshot saved!');
      } catch (e) { }
    },

    _triggerPrompt: function () {
      var act = this.activePromptAct;
      if (!act) return;
      if (act === 'garage') { NEON.vehicles.paintNearestOrActive(Math.floor(Math.random() * 6)); return; }
      if (act === 'save') { NEON.saveGame(false); return; }
      if (act === 'talk') {
        var pp = NEON.state.inCar ? NEON.state.inCar.root.position : NEON.player.root.position;
        var nearest = null, bd = 6;
        NEON.world.npcs.forEach(function (n) {
          if (!n.enabled) return;
          var d = BABYLON.Vector3.Distance(pp, n.node.position);
          if (d < bd) { bd = d; nearest = n; }
        });
        if (nearest) {
          document.getElementById('npcPanel').style.display = 'flex';
          document.getElementById('npcLine').textContent = nearest.line;
        }
        return;
      }
      if (act === 'exit') {
        NEON.state.inside = false;
        NEON.player.root.position.copyFrom(NEON.state.returnPos || new BABYLON.Vector3(29, 0, 24));
        this.toast('Exited building');
        return;
      }
      if (act.indexOf('enter') === 0) {
        var idx = parseInt(act.slice(5), 10) % 4;
        NEON.state.interiorIndex = idx;
        NEON.world.buildInterior(idx);
        NEON.state.returnPos = NEON.player.root.position.clone();
        NEON.state.inside = true;
        NEON.player.root.position.set(0, NEON.world.interiorThemes[idx].y + 0.2, -5.5);
        this.toast('Entered ' + NEON.world.interiorThemes[idx].name);
        return;
      }
      if (act === 'fuel') {
        if (NEON.state.money < 100) { this.toast('Need Rs 100'); return; }
        NEON.state.money -= 100;
        if (NEON.state.inCar) NEON.state.inCar.fuel = 100;
        this.toast('Tank refueled! (-Rs 100)');
        return;
      }
      if (act.indexOf('buy') === 0) {
        var st = NEON.world.POI.stalls[parseInt(act.slice(3), 10)];
        if (!st) return;
        if (NEON.state.money < st.price) { this.toast('Need Rs ' + st.price); return; }
        NEON.state.money -= st.price;
        NEON.state.hunger = Math.min(100, NEON.state.hunger + 35);
        NEON.state.hp = Math.min(100, NEON.state.hp + 15);
        this.toast('Ate ' + st.name + '!');
      }
    },

    updatePromptsAndHUD: function (dt) {
      if (this.toastT > 0) {
        this.toastT -= dt;
        if (this.toastT <= 0) document.getElementById('toast').style.opacity = '0';
      }
      if (this.nitroTimer > 0) this.nitroTimer = Math.max(0, this.nitroTimer - dt);

      var inCar = NEON.state.inCar;
      var pp = inCar ? inCar.root.position : NEON.player.root.position;

      // Nearby vehicle highlight on RIDE button
      if (!inCar) {
        var nearV = null, bd = 9;
        NEON.vehicles.list.forEach(function (v) {
          if (!v.root.isEnabled()) return;
          var d = BABYLON.Vector3.Distance(pp, v.root.position);
          if (d < bd) { bd = d; nearV = v; }
        });
        var btn = document.getElementById('carBtnFoot');
        btn.classList.toggle('near', !!nearV);
        btn.textContent = nearV ? (nearV.bike ? 'BIKE' : 'ENTER') : 'RIDE';
      }

      // Contextual prompt
      var promptEl = document.getElementById('prompt');
      this.activePromptAct = null;
      promptEl.style.display = 'none';

      if (NEON.state.inside) {
        var iy = NEON.world.interiorThemes[NEON.state.interiorIndex].y;
        if (BABYLON.Vector3.Distance(pp, new BABYLON.Vector3(0, iy, 6)) < 4.5) {
          this.activePromptAct = 'exit';
          promptEl.textContent = 'EXIT BUILDING';
          promptEl.style.display = 'block';
        }
      } else {
        if (inCar && BABYLON.Vector3.Distance(pp, NEON.world.POI.garage) < 10) {
          this.activePromptAct = 'garage';
          promptEl.textContent = 'PAINT & REPAIR (Rs 100)';
          promptEl.style.display = 'block';
        } else if (inCar && BABYLON.Vector3.Distance(pp, NEON.world.POI.pump) < 11) {
          this.activePromptAct = 'fuel';
          promptEl.textContent = 'REFUEL (Rs 100)';
          promptEl.style.display = 'block';
        } else {
          for (var di = 0; di < NEON.world.doors.length; di++) {
            if (BABYLON.Vector3.Distance(pp, NEON.world.doors[di].pos) < 3.6) {
              if (di === 3) {
                this.activePromptAct = 'save';
                promptEl.textContent = 'SAVE AT SAFEHOUSE';
              } else {
                this.activePromptAct = 'enter' + di;
                promptEl.textContent = 'ENTER ' + NEON.world.interiorThemes[di].name;
              }
              promptEl.style.display = 'block';
              break;
            }
          }
          if (!this.activePromptAct) {
            for (var si = 0; si < NEON.world.POI.stalls.length; si++) {
              if (BABYLON.Vector3.Distance(pp, NEON.world.POI.stalls[si].pos) < 5.5) {
                this.activePromptAct = 'buy' + si;
                promptEl.textContent = 'BUY ' + NEON.world.POI.stalls[si].name + ' (Rs 50)';
                promptEl.style.display = 'block';
                break;
              }
            }
          }
          if (!this.activePromptAct && !inCar) {
            for (var ni = 0; ni < NEON.world.npcs.length; ni++) {
              var np = NEON.world.npcs[ni];
              if (np.enabled && BABYLON.Vector3.Distance(pp, np.node.position) < 4.2) {
                this.activePromptAct = 'talk';
                promptEl.textContent = 'TALK TO CITIZEN';
                promptEl.style.display = 'block';
                break;
              }
            }
          }
        }
      }

      // HUD Bars & Labels
      document.getElementById('money').textContent = 'Rs ' + NEON.state.money;
      document.querySelector('#hp>i').style.width = Math.max(0, NEON.state.hp) + '%';
      document.querySelector('#hung>i').style.width = Math.max(0, NEON.state.hunger) + '%';
      if (inCar) {
        document.querySelector('#fuel>i').style.width = Math.max(0, inCar.fuel) + '%';
        document.getElementById('speedo').textContent = Math.round(Math.abs(inCar.speed) * 3.6) + ' km/h';
      }

      var hh = Math.floor((NEON.world.dayT / NEON.world.dayLen) * 24);
      var mm = Math.floor((((NEON.world.dayT / NEON.world.dayLen) * 24) % 1) * 60);
      document.getElementById('clock').textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
      document.getElementById('stats').textContent =
        (NEON.missions.extras.dist / 1000).toFixed(2) + ' km · Jumps ' + NEON.missions.extras.jumps;

      var mTip = document.getElementById('missionTip');
      if (NEON.missions.race.active) {
        mTip.style.display = 'block';
        mTip.textContent = 'RACE: CP ' + (NEON.missions.race.idx + 1) + '/3 · ' + Math.ceil(NEON.missions.race.time) + 's';
      } else if (NEON.missions.taxi.active) {
        mTip.style.display = 'block';
        mTip.textContent = NEON.missions.taxi.stage === 0 ? 'TAXI: Pick up passenger' : 'TAXI: Drop off passenger';
      } else if (NEON.missions.delivery.active) {
        mTip.style.display = 'block';
        mTip.textContent = NEON.missions.delivery.stage === 0 ? 'JOB: Collect package' : 'JOB: Deliver package';
      } else {
        mTip.style.display = 'none';
      }

      this._drawMinimap(pp);
    },

    _drawMinimap: function (pp) {
      var mini = document.getElementById('mini');
      if (!mini) return;
      var ctx = mini.getContext('2d');
      var MS = 150, C = MS / 2;
      var S = MS / (NEON.world.GRID * NEON.world.CELL + 40);
      function px(w) { return C + w * S; }

      ctx.clearRect(0, 0, MS, MS);
      ctx.fillStyle = '#0c1320';
      ctx.fillRect(0, 0, MS, MS);

      // Draw city road grid lines on radar!
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 3;
      for (var i = 0; i <= NEON.world.GRID; i++) {
        var rPos = px(-NEON.world.HALF + i * NEON.world.CELL);
        ctx.beginPath(); ctx.moveTo(rPos, 6); ctx.lineTo(rPos, MS - 6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(6, rPos); ctx.lineTo(MS - 6, rPos); ctx.stroke();
      }

      // Landmarks
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(px(NEON.world.POI.pump.x) - 3, px(NEON.world.POI.pump.z) - 3, 6, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px(NEON.world.POI.garage.x) - 3, px(NEON.world.POI.garage.z) - 3, 6, 6);

      // Vehicles
      NEON.vehicles.list.forEach(function (v) {
        if (!v.root.isEnabled()) return;
        ctx.fillStyle = v.bike ? '#4ade80' : '#93c5fd';
        ctx.beginPath();
        ctx.arc(px(v.root.position.x), px(v.root.position.z), v.bike ? 2.5 : 2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Remote Multiplayer Friends
      Object.keys(NEON.mp.remotes).forEach(function (id) {
        var r = NEON.mp.remotes[id];
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(px(r.root.position.x), px(r.root.position.z), 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Active Mission / Taxi / Race beacons
      if (NEON.missions.delivery.active) {
        var dp = NEON.missions.delivery.stage === 0 ? NEON.missions.delivery.from : NEON.missions.delivery.to;
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(px(dp.x), px(dp.z), 4.5, 0, Math.PI * 2); ctx.fill();
      }
      if (NEON.missions.taxi.active) {
        var tp = NEON.missions.taxi.stage === 0 ? NEON.missions.taxi.from : NEON.missions.taxi.to;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(px(tp.x), px(tp.z), 4.5, 0, Math.PI * 2); ctx.fill();
      }
      if (NEON.missions.race.active) {
        var rp = NEON.missions.race.cp[NEON.missions.race.idx];
        if (rp) {
          ctx.fillStyle = '#fb7185';
          ctx.beginPath(); ctx.arc(px(rp.x), px(rp.z), 5, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Player Arrow
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(px(pp.x), px(pp.z), 4.5, 0, Math.PI * 2);
      ctx.fill();

      var yawP = NEON.state.inCar ? NEON.state.inCar.yaw : NEON.state.playerYaw;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px(pp.x), px(pp.z));
      ctx.lineTo(px(pp.x) + Math.sin(yawP) * 11, px(pp.z) + Math.cos(yawP) * 11);
      ctx.stroke();
    }
  };
})(window.NEON);
