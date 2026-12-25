// === MODULE 8: GAMEPLAY (MISSIONS, TAXI, RACE, POLICE, JOBS, PHONE, NPC DIALOG) ===
(function (NEON) {
  'use strict';

  NEON.fc = {
    job: null,
    license: false,
    bank: 0,
    faction: null,
    inv: { food: 2, water: 3, medkit: 1 },
    daily: { rides: 0, deliveries: 0, jumps: 0, claimed: false },
    jobs: {
      taxi: { name: 'TAXI DRIVER', pay: 220, need: 'license' },
      bus: { name: 'BUS DRIVER', pay: 180, need: 'license' },
      truck: { name: 'TRUCK DRIVER', pay: 300, need: 'license' },
      miner: { name: 'MINER', pay: 160, need: null },
      farmer: { name: 'FARMER', pay: 140, need: null }
    }
  };

  NEON.police = {
    cars: [],
    heli: null,
    sirenT: 0,

    addWanted: function (delta) {
      this.setWanted(NEON.state.wanted + delta);
    },

    setWanted: function (n) {
      NEON.state.wanted = Math.max(0, Math.min(5, n));
      var starsEl = document.getElementById('stars');
      if (starsEl) {
        starsEl.textContent = '★★★★★'.slice(0, NEON.state.wanted) + '☆☆☆☆☆'.slice(0, 5 - NEON.state.wanted);
      }
      if (NEON.state.wanted === 0) {
        this.cars.forEach(function (c) { c.root.setEnabled(false); });
        if (this.heli) { this.heli.root.dispose(); this.heli = null; }
      }
    },

    bribe: function () {
      if (NEON.state.wanted === 0) { NEON.ui.toast('No active wanted level'); return; }
      if (NEON.state.money < 200) { NEON.ui.toast('Need Rs 200 to bribe police'); return; }
      NEON.state.money -= 200;
      this.setWanted(0);
      NEON.ui.toast('Police bribed! (-Rs 200)');
    },

    _spawnPoliceCar: function () {
      var scene = NEON.gfx.scene;
      var root = new BABYLON.TransformNode('police_' + this.cars.length, scene);
      var body = BABYLON.MeshBuilder.CreateBox('pb', { width: 2.0, height: 0.75, depth: 4.2 }, scene);
      body.parent = root;
      body.position.y = 0.75;
      var bm = new BABYLON.PBRMaterial('pbm', scene);
      bm.albedoColor = new BABYLON.Color3(0.08, 0.1, 0.18);
      bm.metallic = 0.75;
      bm.roughness = 0.25;
      body.material = bm;

      var bar = BABYLON.MeshBuilder.CreateBox('pbar', { width: 1.5, height: 0.22, depth: 0.45 }, scene);
      bar.parent = root;
      bar.position.y = 1.45;
      var red = new BABYLON.PBRMaterial('pr', scene);
      red.emissiveColor = new BABYLON.Color3(1, 0.12, 0.15);
      red.albedoColor = new BABYLON.Color3(1, 0.12, 0.15);
      bar.material = red;

      root.position.set(-80 + Math.random() * 160, 0, -80 + Math.random() * 160);
      NEON.gfx.shadowList.push(body);
      var p = { root: root, barMat: red, repath: 0, path: null, pi: 0 };
      this.cars.push(p);
      return p;
    },

    _spawnHeli: function () {
      if (this.heli) return;
      var scene = NEON.gfx.scene;
      var root = new BABYLON.TransformNode('heli', scene);
      var body = BABYLON.MeshBuilder.CreateBox('hb', { width: 2.2, height: 1.4, depth: 4.6 }, scene);
      body.parent = root;
      var bm = new BABYLON.PBRMaterial('hbm', scene);
      bm.albedoColor = new BABYLON.Color3(0.08, 0.1, 0.16);
      bm.metallic = 0.6;
      bm.roughness = 0.35;
      body.material = bm;
      var rotor = BABYLON.MeshBuilder.CreateBox('hr', { width: 7.2, height: 0.1, depth: 0.5 }, scene);
      rotor.parent = root;
      rotor.position.y = 1.1;
      rotor.material = bm;
      root.position.set(0, 26, 0);
      this.heli = { root: root, rotor: rotor };
    },

    update: function (dt, pp) {
      if (NEON.state.wanted <= 0) return;

      this.sirenT -= dt;
      if (this.sirenT <= 0) {
        this.sirenT = 1.1;
        NEON.audio.siren();
      }

      while (this.cars.length < NEON.state.wanted) this._spawnPoliceCar();

      this.cars.forEach(function (pc, idx) {
        if (idx >= NEON.state.wanted) { pc.root.setEnabled(false); return; }
        pc.root.setEnabled(true);
        // Flash red/blue lightbar
        if (pc.barMat) {
          var flash = (Math.floor(Date.now() / 180) + idx) % 2 === 0;
          pc.barMat.emissiveColor = flash ? new BABYLON.Color3(1, 0.1, 0.1) : new BABYLON.Color3(0.15, 0.5, 1);
        }
        pc.repath -= dt;
        if (pc.repath <= 0) {
          pc.repath = 2.2;
          pc.path = NEON.world.findPath(pc.root.position, pp);
          pc.pi = 0;
        }
        var tgt = pp;
        if (pc.path && pc.path.length) {
          while (pc.pi < pc.path.length && BABYLON.Vector3.Distance(pc.root.position, pc.path[pc.pi]) < 3) pc.pi++;
          if (pc.pi < pc.path.length) tgt = pc.path[pc.pi];
        }
        var dir = tgt.subtract(pc.root.position);
        dir.y = 0;
        var d = dir.length();
        if (d > 4.0) {
          dir.normalize();
          pc.root.position.addInPlace(dir.scale(15.5 * dt));
          pc.root.rotation.y = Math.atan2(dir.x, dir.z);
        } else {
          NEON.state.hp = Math.max(0, NEON.state.hp - 10 * dt);
          if (NEON.state.inCar && NEON.state.inCar.root) {
            NEON.state.inCar.speed *= 0.65;
          }
        }
      });

      if (NEON.state.wanted >= 5) {
        this._spawnHeli();
        if (this.heli) {
          this.heli.root.position.x += (pp.x - this.heli.root.position.x) * Math.min(1, dt * 0.8);
          this.heli.root.position.z += (pp.z - this.heli.root.position.z) * Math.min(1, dt * 0.8);
          this.heli.rotor.rotation.y += dt * 30;
          if (Math.random() < dt * 0.5) {
            NEON.state.hp = Math.max(0, NEON.state.hp - 6);
            NEON.ui.toast('Police Helicopter firing!');
          }
        }
      }
      if (Math.random() < dt * 0.03) this.setWanted(NEON.state.wanted - 1);
    }
  };

  NEON.missions = {
    taxi: { active: false, stage: 0, from: null, to: null, reward: 0, marker: null },
    delivery: { active: false, stage: 0, from: null, to: null, reward: 0, marker: null },
    race: { active: false, cp: [], idx: 0, time: 0, reward: 600, marker: null },
    extras: { dist: 0, missions: 0, races: 0, jumps: 0, airborne: false, lastP: null, payT: 60, autoSave: 0 },

    init: function () {
      var scene = NEON.gfx.scene;
      this.taxi.marker = this._makeRing('tmk', new BABYLON.Color3(0.15, 0.85, 1), scene);
      this.delivery.marker = this._makeRing('mmk', new BABYLON.Color3(1, 0.82, 0.15), scene);
      this.race.marker = this._makeRing('rmk', new BABYLON.Color3(1, 0.28, 0.45), scene);
    },

    _makeRing: function (name, col, scene) {
      var node = new BABYLON.TransformNode(name, scene);
      var pad = BABYLON.MeshBuilder.CreateCylinder(name + '_p', { height: 0.25, diameter: 5.2, tessellation: 24 }, scene);
      pad.parent = node;
      var beam = BABYLON.MeshBuilder.CreateCylinder(name + '_b', { height: 18, diameter: 1.1, tessellation: 12 }, scene);
      beam.parent = node;
      beam.position.y = 9;
      var mat = new BABYLON.PBRMaterial(name + '_m', scene);
      mat.albedoColor = col;
      mat.emissiveColor = col.scale(0.85);
      mat.alpha = 0.72;
      pad.material = mat;
      beam.material = mat;
      node.setEnabled(false);
      return node;
    },

    startDelivery: function () {
      var a = new BABYLON.Vector3(-60 + Math.random() * 120, 0, -60 + Math.random() * 120);
      var b = new BABYLON.Vector3(-60 + Math.random() * 120, 0, -60 + Math.random() * 120);
      this.delivery.active = true;
      this.delivery.stage = 0;
      this.delivery.from = a;
      this.delivery.to = b;
      this.delivery.reward = 150 + Math.floor(Math.random() * 4) * 50;
      this.delivery.marker.position.copyFrom(a);
      this.delivery.marker.setEnabled(true);
      NEON.ui.toast('Delivery: Go to Gold marker (Rs ' + this.delivery.reward + ')');
    },

    startTaxi: function () {
      this.taxi.active = true;
      this.taxi.stage = 0;
      this.taxi.from = new BABYLON.Vector3(-68 + Math.random() * 136, 0, -68 + Math.random() * 136);
      this.taxi.to = new BABYLON.Vector3(-68 + Math.random() * 136, 0, -68 + Math.random() * 136);
      this.taxi.reward = 200 + Math.floor(Math.random() * 4) * 50;
      this.taxi.marker.position.copyFrom(this.taxi.from);
      this.taxi.marker.setEnabled(true);
      NEON.ui.toast('Taxi: Pick up passenger at Cyan marker');
    },

    startRace: function () {
      var r = this.race;
      r.active = true;
      r.idx = 0;
      r.time = 75;
      r.cp = [];
      for (var i = 0; i < 3; i++) {
        r.cp.push(new BABYLON.Vector3(-75 + Math.random() * 150, 0, -75 + Math.random() * 150));
      }
      r.marker.position.copyFrom(r.cp[0]);
      r.marker.setEnabled(true);
      NEON.ui.toast('RACE START! 3 checkpoints in 75s (+Rs 600)');
    },

    update: function (dt, pp) {
      var self = this;

      // Delivery update
      if (this.delivery.active) {
        var tgt = this.delivery.stage === 0 ? this.delivery.from : this.delivery.to;
        if (BABYLON.Vector3.Distance(pp, tgt) < 6) {
          if (this.delivery.stage === 0) {
            this.delivery.stage = 1;
            this.delivery.marker.position.copyFrom(this.delivery.to);
            NEON.ui.toast('Package picked up! Deliver to Gold beacon');
          } else {
            this.delivery.active = false;
            this.delivery.marker.setEnabled(false);
            var bonus = NEON.fc.job ? 50 : 0;
            NEON.state.money += this.delivery.reward + bonus;
            this.extras.missions++;
            NEON.fc.daily.deliveries++;
            NEON.audio.beep(980, 0.16, 'triangle', 0.06);
            NEON.ui.toast('Delivery Complete! +Rs ' + (this.delivery.reward + bonus));
            setTimeout(function () { self.startDelivery(); }, 5000);
          }
        }
      }

      // Taxi update
      if (this.taxi.active) {
        var tt = this.taxi.stage === 0 ? this.taxi.from : this.taxi.to;
        if (BABYLON.Vector3.Distance(pp, tt) < 6) {
          if (this.taxi.stage === 0) {
            this.taxi.stage = 1;
            this.taxi.marker.position.copyFrom(this.taxi.to);
            NEON.ui.toast('Passenger aboard! Drive to drop point');
          } else {
            this.taxi.active = false;
            this.taxi.marker.setEnabled(false);
            var tb = NEON.fc.job === 'taxi' ? 100 : 0;
            NEON.state.money += this.taxi.reward + tb;
            NEON.fc.daily.rides++;
            NEON.audio.beep(920, 0.16, 'triangle', 0.06);
            NEON.ui.toast('Taxi Drop Complete! +Rs ' + (this.taxi.reward + tb));
            setTimeout(function () { self.startTaxi(); }, 7000);
          }
        }
      }

      // Race update
      var rc = this.race;
      if (rc.active) {
        rc.time -= dt;
        if (rc.time <= 0) {
          rc.active = false;
          rc.marker.setEnabled(false);
          NEON.ui.toast('Race Time Up!');
        } else if (BABYLON.Vector3.Distance(pp, rc.cp[rc.idx]) < 7.5) {
          rc.idx++;
          NEON.audio.beep(1080, 0.12, 'sine', 0.06);
          if (rc.idx >= rc.cp.length) {
            rc.active = false;
            rc.marker.setEnabled(false);
            NEON.state.money += rc.reward;
            this.extras.races++;
            NEON.ui.toast('RACE WON! +Rs ' + rc.reward);
          } else {
            rc.marker.position.copyFrom(rc.cp[rc.idx]);
            NEON.ui.toast('Checkpoint ' + rc.idx + '/3 (' + Math.ceil(rc.time) + 's left)');
          }
        }
      }

      // Stunt Jump detection (works on Ramps!)
      var ex = this.extras;
      var inCar = NEON.state.inCar;
      if (inCar) {
        var cy = inCar.root.position.y;
        var groundY = NEON.world.getRampHeightAt(inCar.root.position.x, inCar.root.position.z);
        if (cy - groundY > 1.05 && !ex.airborne) {
          ex.airborne = true;
        } else if (cy - groundY <= 0.15 && ex.airborne) {
          ex.airborne = false;
          ex.jumps++;
          NEON.fc.daily.jumps++;
          NEON.state.money += 75;
          NEON.audio.beep(1160, 0.18, 'triangle', 0.07);
          NEON.ui.toast('STUNT JUMP! +Rs 75');
        }
      } else {
        ex.airborne = false;
      }

      // Distance, Payday, AutoSave, Hunger & Regen
      if (ex.lastP) ex.dist += BABYLON.Vector3.Distance(ex.lastP, pp);
      ex.lastP = pp.clone();
      NEON.state.hunger = Math.max(0, NEON.state.hunger - dt * 0.28);
      if (NEON.state.hunger <= 0) NEON.state.hp = Math.max(0, NEON.state.hp - dt * 1.5);
      else if (NEON.state.hp < 100) NEON.state.hp = Math.min(100, NEON.state.hp + dt * 0.7);

      ex.payT -= dt;
      if (ex.payT <= 0) {
        ex.payT = 60;
        NEON.state.money += 250;
        NEON.fc.bank += 50;
        NEON.ui.toast('PAYDAY! +Rs 250 (+50 Bank)');
      }
      ex.autoSave += dt;
      if (ex.autoSave > 60) {
        ex.autoSave = 0;
        NEON.saveGame(true);
      }
    }
  };
})(window.NEON);
