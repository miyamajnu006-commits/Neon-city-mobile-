// === MODULE 5: VEHICLES (CARS, SPORTS CARS, BIKES, HEADLIGHTS, PHYSICS) ===
(function (NEON) {
  'use strict';

  var CAR_PALETTE = [
    new BABYLON.Color3(0.84, 0.14, 0.14), // Crimson Red
    new BABYLON.Color3(0.14, 0.42, 0.88), // Racing Blue
    new BABYLON.Color3(0.95, 0.76, 0.10), // Taxi Gold
    new BABYLON.Color3(0.16, 0.68, 0.36), // Emerald Green
    new BABYLON.Color3(0.90, 0.91, 0.94), // Pearl White
    new BABYLON.Color3(0.15, 0.16, 0.20)  // Stealth Black
  ];

  NEON.vehicles = {
    list: [],
    traffic: [],
    palette: CAR_PALETTE,
    headlightSpot: null,
    headlightsUserOn: true,
    isNight: false,
    nitroPS: null,
    skyReflTex: null,
    wheelMat: null,
    rimMat: null,
    glassMat: null,
    headlightMat: null,
    taillightIdleMat: null,
    taillightBrakeMat: null,

    init: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;

      var skyt = (window.LPC_TEX || {})['sky'];
      if (skyt) {
        var rt = new BABYLON.Texture(skyt, scene);
        rt.coordinatesMode = BABYLON.Texture.SPHERICAL_MODE;
        this.skyReflTex = rt;
      }

      this.wheelMat = new BABYLON.PBRMaterial('vWheelMat', scene);
      this.wheelMat.albedoColor = new BABYLON.Color3(0.06, 0.06, 0.07);
      this.wheelMat.metallic = 0.15;
      this.wheelMat.roughness = 0.72;

      this.rimMat = new BABYLON.PBRMaterial('vRimMat', scene);
      this.rimMat.albedoColor = new BABYLON.Color3(0.75, 0.78, 0.82);
      this.rimMat.metallic = 0.92;
      this.rimMat.roughness = 0.18;

      this.glassMat = new BABYLON.PBRMaterial('vGlassMat', scene);
      this.glassMat.albedoColor = new BABYLON.Color3(0.05, 0.08, 0.12);
      this.glassMat.metallic = 0.94;
      this.glassMat.roughness = 0.06;

      this.headlightMat = new BABYLON.PBRMaterial('vHeadMat', scene);
      this.headlightMat.albedoColor = new BABYLON.Color3(1, 0.96, 0.82);
      this.headlightMat.emissiveColor = new BABYLON.Color3(0.85, 0.8, 0.65);

      this.taillightIdleMat = new BABYLON.PBRMaterial('vTailIdle', scene);
      this.taillightIdleMat.albedoColor = new BABYLON.Color3(0.6, 0.06, 0.06);
      this.taillightIdleMat.emissiveColor = new BABYLON.Color3(0.45, 0.04, 0.04);

      this.taillightBrakeMat = new BABYLON.PBRMaterial('vTailBrake', scene);
      this.taillightBrakeMat.albedoColor = new BABYLON.Color3(1, 0.1, 0.1);
      this.taillightBrakeMat.emissiveColor = new BABYLON.Color3(1, 0.16, 0.12);

      // Real-time player vehicle SpotLight headlight (toggled cleanly by graphics preset)
      var spot = new BABYLON.SpotLight(
        'carSpot',
        new BABYLON.Vector3(0, 1.0, 2.2),
        new BABYLON.Vector3(0, -0.18, 1),
        Math.PI / 2.6,
        12,
        scene
      );
      spot.diffuse = new BABYLON.Color3(1, 0.95, 0.84);
      spot.intensity = 0;
      spot.range = 42;
      this.headlightSpot = spot;

      // Spawn iconic parked rides near Franklin's House & across Neon Santos
      this.makeBike(19.5, 41, [0.35, 0.96, 0.45], 'Green Superbike');
      this.makeCar(23.2, 41, CAR_PALETTE[1], 'sports');
      this.makeBike(32, 12, [0.95, 0.2, 0.2], 'Crimson Bike');
      this.makeBike(-26, -12, [0.2, 0.85, 1.0], 'Neon Bike');
      this.makeCar(29, 6, CAR_PALETTE[0], 'sports');
      this.makeCar(29, 26, CAR_PALETTE[2], 'taxi');
      this.makeCar(-29, 10, CAR_PALETTE[3], 'suv');
      this.makeCar(6, 40, CAR_PALETTE[4], 'sedan');
      this.makeCar(-6, -30, CAR_PALETTE[5], 'sports');

      // Spawn AI Traffic Cars
      var HALF = NEON.world.HALF;
      var variants = ['sedan', 'sports', 'suv', 'taxi'];
      for (var ti = 0; ti < 12; ti++) {
        var line = -HALF + 58 * (1 + (ti % 5));
        var along = (ti % 2 === 0);
        var dir = (ti % 3 === 0) ? -1 : 1;
        var sx = along ? line : -HALF + 30 + ((ti * 47) % (HALF * 2 - 60));
        var sz = along ? -HALF + 30 + ((ti * 53) % (HALF * 2 - 60)) : line;
        var vObj = this.makeCar(sx, sz, CAR_PALETTE[ti % CAR_PALETTE.length], variants[ti % variants.length]);
        vObj.ai = {
          axis: along ? 'x' : 'z',
          dir: dir,
          line: line,
          speed: 9 + (ti % 5) * 1.4
        };
        vObj.yaw = along ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
        vObj.root.rotation.y = vObj.yaw;
        this.traffic.push(vObj);
      }
    },

    makeCar: function (x, z, color, variant) {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      variant = variant || 'sedan';

      var root = new BABYLON.TransformNode('car_' + this.list.length, scene);
      var chassis = new BABYLON.TransformNode('chassis', scene);
      chassis.parent = root;

      var bm = new BABYLON.PBRMaterial('cbm_' + this.list.length, scene);
      bm.albedoColor = (color || CAR_PALETTE[0]).clone();
      bm.metallic = 0.85;
      bm.roughness = 0.2;
      if (this.skyReflTex) {
        bm.reflectionTexture = this.skyReflTex;
        bm.reflectionColor = new BABYLON.Color3(0.92, 0.96, 1.0);
      }
      gfx.registerCarMat(bm, this.skyReflTex);

      var isSports = variant === 'sports';
      var isSUV = variant === 'suv';
      var isTaxi = variant === 'taxi';

      var bodyH = isSUV ? 0.72 : (isSports ? 0.54 : 0.62);
      var body = BABYLON.MeshBuilder.CreateBox('cb', { width: 2.02, height: bodyH, depth: 4.35 }, scene);
      body.parent = chassis;
      body.position.y = 0.42 + bodyH / 2;
      body.material = bm;
      gfx.shadowList.push(body);

      // Sculpted hood (angled slightly for sports)
      var hood = BABYLON.MeshBuilder.CreateBox('hd', { width: 1.9, height: 0.22, depth: 1.38 }, scene);
      hood.parent = chassis;
      hood.position.set(0, 0.42 + bodyH + 0.04, 1.36);
      if (isSports) hood.rotation.x = 0.09;
      hood.material = bm;

      // Trunk / rear deck
      var trunk = BABYLON.MeshBuilder.CreateBox('tk', { width: 1.9, height: 0.22, depth: 1.0 }, scene);
      trunk.parent = chassis;
      trunk.position.set(0, 0.42 + bodyH + 0.04, -1.58);
      trunk.material = bm;

      // Sports spoiler
      if (isSports) {
        var wing = BABYLON.MeshBuilder.CreateBox('wing', { width: 1.85, height: 0.08, depth: 0.34 }, scene);
        wing.parent = chassis;
        wing.position.set(0, 1.24, -2.02);
        wing.material = bm;
      }

      // Cabin & tinted windshield glass
      var cabH = isSUV ? 0.78 : (isSports ? 0.52 : 0.62);
      var cabD = isSUV ? 2.45 : 1.98;
      var cabin = BABYLON.MeshBuilder.CreateBox('cc', { width: 1.78, height: cabH, depth: cabD }, scene);
      cabin.parent = chassis;
      cabin.position.set(0, 0.42 + bodyH + cabH / 2 - 0.02, isSUV ? -0.25 : -0.18);
      cabin.material = this.glassMat;
      gfx.shadowList.push(cabin);

      // Roof cap matching paint
      var roofCap = BABYLON.MeshBuilder.CreateBox('rcap', { width: 1.68, height: 0.08, depth: cabD * 0.82 }, scene);
      roofCap.parent = chassis;
      roofCap.position.set(0, 0.42 + bodyH + cabH, isSUV ? -0.25 : -0.18);
      roofCap.material = bm;

      // Taxi roof sign
      if (isTaxi) {
        var tSign = BABYLON.MeshBuilder.CreateBox('tsign', { width: 0.7, height: 0.22, depth: 0.3 }, scene);
        tSign.parent = chassis;
        tSign.position.set(0, 0.42 + bodyH + cabH + 0.14, -0.1);
        tSign.material = this.headlightMat;
      }

      // Headlights & Taillights
      var lampFL = BABYLON.MeshBuilder.CreateBox('lfl', { width: 0.42, height: 0.16, depth: 0.1 }, scene);
      lampFL.parent = chassis;
      lampFL.position.set(-0.68, 0.74, 2.16);
      lampFL.material = this.headlightMat;

      var lampFR = lampFL.createInstance('lfr_' + this.list.length);
      lampFR.parent = chassis;
      lampFR.position.set(0.68, 0.74, 2.16);

      var lampB = BABYLON.MeshBuilder.CreateBox('lb', { width: 1.65, height: 0.16, depth: 0.1 }, scene);
      lampB.parent = chassis;
      lampB.position.set(0, 0.78, -2.18);
      lampB.material = this.taillightIdleMat;

      // 4 Spinning & Steering Wheels
      var wheels = [];
      var steerPivots = [];
      var wCoords = [[-1.02, 0.4, 1.38], [1.02, 0.4, 1.38], [-1.02, 0.4, -1.38], [1.02, 0.4, -1.38]];
      for (var i = 0; i < 4; i++) {
        var pivot = new BABYLON.TransformNode('wp_' + this.list.length + '_' + i, scene);
        pivot.parent = root;
        pivot.position.set(wCoords[i][0], wCoords[i][1], wCoords[i][2]);

        var wMesh = BABYLON.MeshBuilder.CreateCylinder('wh_' + this.list.length + '_' + i, {
          height: 0.3, diameter: isSUV ? 0.88 : 0.8, tessellation: 14
        }, scene);
        wMesh.parent = pivot;
        wMesh.rotation.z = Math.PI / 2;
        wMesh.material = this.wheelMat;

        var rim = BABYLON.MeshBuilder.CreateCylinder('rim_' + this.list.length + '_' + i, {
          height: 0.32, diameter: isSUV ? 0.5 : 0.46, tessellation: 10
        }, scene);
        rim.parent = wMesh;
        rim.material = this.rimMat;

        wheels.push(wMesh);
        if (i < 2) steerPivots.push(pivot);
      }

      root.position.set(x, 0, z);
      var obj = {
        root: root,
        chassis: chassis,
        bodyMat: bm,
        tailLight: lampB,
        wheels: wheels,
        steerPivots: steerPivots,
        speed: 0,
        vy: 0,
        yaw: 0,
        fuel: 100,
        hp: 100,
        bike: false,
        variant: variant,
        maxSpeed: isSports ? 42 : (isSUV ? 32 : 36),
        accel: isSports ? 32 : 26,
        colorArr: [bm.albedoColor.r, bm.albedoColor.g, bm.albedoColor.b]
      };
      this.list.push(obj);
      return obj;
    },

    makeBike: function (x, z, tint, label) {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var root = new BABYLON.TransformNode('bike_' + this.list.length, scene);
      var visual = new BABYLON.TransformNode('bikeVisual', scene);
      visual.parent = root;

      var bm = null;
      if (window.LPC_MODELS && window.LPC_MODELS.bike) {
        bm = NEON.world.buildModel(window.LPC_MODELS.bike, tint || [0.45, 0.96, 0.55]);
        bm.parent = visual;
        // Bike model has length along X (-1.04..1.05) and Y (-0.41..0.41), lift to sit on road & rotate along +Z
        bm.position.y = 0.42;
        bm.rotation.y = Math.PI / 2;
        if (bm.material) {
          bm.material.metallic = 0.65;
          bm.material.roughness = 0.28;
          if (this.skyReflTex) bm.material.reflectionTexture = this.skyReflTex;
          gfx.registerCarMat(bm.material, this.skyReflTex);
        }
        gfx.shadowList.push(bm);
      } else {
        var b = BABYLON.MeshBuilder.CreateBox('bb', { width: 0.6, height: 0.9, depth: 2.0 }, scene);
        b.parent = visual;
        b.position.y = 0.55;
        gfx.shadowList.push(b);
      }

      // Glowing headlight & taillight on bike
      var hl = BABYLON.MeshBuilder.CreateSphere('bhl', { diameter: 0.22, segments: 8 }, scene);
      hl.parent = visual;
      hl.position.set(0, 0.72, 0.92);
      hl.material = this.headlightMat;

      var tl = BABYLON.MeshBuilder.CreateBox('btl', { width: 0.24, height: 0.1, depth: 0.08 }, scene);
      tl.parent = visual;
      tl.position.set(0, 0.68, -0.95);
      tl.material = this.taillightIdleMat;

      root.position.set(x, 0, z);
      var obj = {
        root: root,
        chassis: visual,
        bodyMat: bm ? bm.material : null,
        tailLight: tl,
        wheels: [],
        steerPivots: [],
        speed: 0,
        vy: 0,
        yaw: 0,
        fuel: 100,
        hp: 100,
        bike: true,
        variant: 'bike',
        label: label || 'Superbike',
        maxSpeed: 48,
        accel: 38,
        colorArr: tint || [0.45, 0.96, 0.55]
      };
      this.list.push(obj);
      return obj;
    },

    applyTrafficDensity: function (level) {
      var maxT = level === 'low' ? 4 : (level === 'med' ? 8 : this.traffic.length);
      this.traffic.forEach(function (tc, i) {
        if (tc === NEON.state.inCar) {
          tc.root.setEnabled(true);
          return;
        }
        tc.aiEnabled = i < maxT;
        tc.root.setEnabled(tc.aiEnabled);
      });
    },

    setNightMode: function (night) {
      this.isNight = !!night;
      this.headlightMat.emissiveColor = night
        ? new BABYLON.Color3(1, 0.96, 0.78)
        : new BABYLON.Color3(0.45, 0.43, 0.35);
    },

    syncGraphics: function () {
      if (!this.headlightSpot) return;
      var allowSpot = NEON.settings.gfx === 'high' || NEON.settings.gfx === 'ultra';
      if (!allowSpot) this.headlightSpot.intensity = 0;
    },

    paintNearestOrActive: function (colorIdx) {
      if (NEON.state.money < 100) {
        NEON.ui.toast('Need Rs 100 for paint & repair!');
        return;
      }
      var target = NEON.state.inCar;
      if (!target) {
        var pp = NEON.player.root.position;
        var bd = 12;
        this.list.forEach(function (v) {
          var d = BABYLON.Vector3.Distance(pp, v.root.position);
          if (d < bd) { bd = d; target = v; }
        });
      }
      if (!target) { NEON.ui.toast('Bring a car or bike to Garage!'); return; }
      NEON.state.money -= 100;
      target.hp = 100;
      target.fuel = 100;
      var col = CAR_PALETTE[colorIdx % CAR_PALETTE.length];
      if (target.bodyMat) target.bodyMat.albedoColor = col.clone();
      target.colorArr = [col.r, col.g, col.b];
      NEON.audio.beep(720, 0.15, 'triangle', 0.06);
      NEON.ui.toast('Painted & Repaired! (-Rs 100)');
    },

    updateNitroVFX: function (on, car) {
      try {
        var scene = NEON.gfx.scene;
        if (on && car && NEON.settings.gfx !== 'low') {
          if (!this.nitroPS) {
            var ps = new BABYLON.ParticleSystem('nf', 240, scene);
            ps.particleTexture = new BABYLON.Texture(
              'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
              scene
            );
            ps.color1 = new BABYLON.Color4(0.2, 0.85, 1, 1);
            ps.color2 = new BABYLON.Color4(1, 0.65, 0.1, 1);
            ps.colorDead = new BABYLON.Color4(0.5, 0.1, 0, 0);
            ps.minSize = 0.25;
            ps.maxSize = 0.7;
            ps.minLifeTime = 0.12;
            ps.maxLifeTime = 0.28;
            ps.emitRate = 320;
            ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
            ps.gravity = new BABYLON.Vector3(0, 1.5, 0);
            ps.start();
            this.nitroPS = ps;
          }
          var back = new BABYLON.Vector3(-Math.sin(car.yaw) * 1.9, 0.48, -Math.cos(car.yaw) * 1.9);
          this.nitroPS.emitter = car.root.position.add(back);
        } else if (this.nitroPS) {
          this.nitroPS.stop();
          this.nitroPS.dispose();
          this.nitroPS = null;
        }
      } catch (e) { }
    },

    updateActive: function (dt, steerIn, throttleIn, nitroActive) {
      var c = NEON.state.inCar;
      if (!c) {
        if (this.headlightSpot) this.headlightSpot.intensity = 0;
        this.updateNitroVFX(false, null);
        return;
      }

      if (c.fuel === undefined) c.fuel = 100;
      c.fuel = Math.max(0, c.fuel - dt * (0.28 + Math.abs(c.speed) * 0.04));
      if (c.fuel <= 0) throttleIn = Math.min(throttleIn, 0);

      var boost = nitroActive ? 1.45 : 1.0;
      var maxSp = c.maxSpeed * boost;

      if (throttleIn > 0.05) {
        c.speed += c.accel * boost * throttleIn * dt;
      } else if (throttleIn < -0.05) {
        if (c.speed > 1.5) c.speed -= 42 * (-throttleIn) * dt; // Strong braking
        else c.speed += 20 * throttleIn * dt; // Reverse
      } else {
        c.speed *= (1 - Math.min(0.95, 1.35 * dt));
      }
      c.speed = Math.max(-14, Math.min(maxSp, c.speed));

      // Brake lights feedback
      if (c.tailLight) {
        c.tailLight.material = (throttleIn < -0.05) ? this.taillightBrakeMat : this.taillightIdleMat;
      }

      var speedFactor = Math.min(1, Math.abs(c.speed) / 8);
      var turnRate = c.bike ? 2.45 : 1.95;
      c.yaw += steerIn * turnRate * dt * speedFactor * (c.speed < -0.2 ? -1 : 1);

      c.root.position.x += Math.sin(c.yaw) * c.speed * dt;
      c.root.position.z += Math.cos(c.yaw) * c.speed * dt;

      // Clamp inside city boundaries
      var bound = NEON.world.HALF + 20;
      c.root.position.x = Math.max(-bound, Math.min(bound, c.root.position.x));
      c.root.position.z = Math.max(-bound, Math.min(bound, c.root.position.z));

      // Stunt ramp & vertical jump physics
      var prevY = c.root.position.y;
      var groundY = NEON.world.getRampHeightAt(c.root.position.x, c.root.position.z);
      if (c.root.position.y <= groundY + 0.08 && c.vy <= 0) {
        var slopeRise = groundY - prevY;
        c.root.position.y = groundY;
        // Launch upward if climbing fast
        if (slopeRise > 0.01 && Math.abs(c.speed) > 10) {
          c.vy = Math.max(c.vy, (slopeRise / Math.max(0.008, dt)) * 0.85);
        } else {
          c.vy = 0;
        }
      } else {
        c.vy -= 18.5 * dt;
        c.root.position.y += c.vy * dt;
        if (c.root.position.y <= groundY) {
          c.root.position.y = groundY;
          c.vy = 0;
        }
      }

      c.root.rotation.y = c.yaw;

      // Visual bike banking lean or car wheel spin & steer
      if (c.bike && c.chassis) {
        var targetLean = -steerIn * speedFactor * 0.36;
        c.chassis.rotation.z += (targetLean - c.chassis.rotation.z) * Math.min(1, 10 * dt);
        c.chassis.rotation.x = -Math.min(0.22, Math.max(-0.15, c.vy * 0.025));
      } else {
        c.wheels.forEach(function (w) { w.rotation.x += c.speed * dt * 2.5; });
        c.steerPivots.forEach(function (p) { p.rotation.y = steerIn * 0.42; });
        if (c.chassis) {
          var targetRoll = -steerIn * speedFactor * 0.07;
          c.chassis.rotation.z += (targetRoll - c.chassis.rotation.z) * Math.min(1, 8 * dt);
        }
      }

      // Building collisions (only trigger damage on hard high-speed impact!)
      var hitPad = c.bike ? 0.5 : 1.1;
      NEON.world.colliders.forEach(function (b) {
        var bw = b.w + hitPad, bd = b.d + hitPad;
        var dx = c.root.position.x - b.x, dz = c.root.position.z - b.z;
        if (Math.abs(dx) < bw && Math.abs(dz) < bd) {
          if (Math.abs(dx) / bw > Math.abs(dz) / bd) {
            c.root.position.x = b.x + (dx >= 0 ? 1 : -1) * bw;
          } else {
            c.root.position.z = b.z + (dz >= 0 ? 1 : -1) * bd;
          }
          if (Math.abs(c.speed) > 17) {
            c.hp = Math.max(0, (c.hp || 100) - 12);
            NEON.audio.beep(140, 0.14, 'sawtooth', 0.07);
            if (c.hp <= 0) {
              c.hp = 100;
              NEON.state.money = Math.max(0, NEON.state.money - 50);
              NEON.ui.toast('Car repaired (-Rs 50)');
            }
          }
          c.speed *= -0.28;
        }
      });

      // Keep player synced to vehicle (and visible seated with helmet on Bike!)
      NEON.player.syncInVehicle(c);

      // Headlights SpotLight on High/Ultra
      if (this.headlightSpot) {
        var allowSpot = (NEON.settings.gfx === 'high' || NEON.settings.gfx === 'ultra') && this.headlightsUserOn;
        if (allowSpot && (this.isNight || this.headlightsUserOn)) {
          this.headlightSpot.position.set(
            c.root.position.x + Math.sin(c.yaw) * 2.0,
            c.root.position.y + 1.05,
            c.root.position.z + Math.cos(c.yaw) * 2.0
          );
          this.headlightSpot.direction.set(Math.sin(c.yaw), -0.15, Math.cos(c.yaw));
          this.headlightSpot.intensity = this.isNight ? 4.2 : 1.4;
        } else {
          this.headlightSpot.intensity = 0;
        }
      }

      this.updateNitroVFX(nitroActive, c);
      NEON.audio.updateEngine(Math.abs(c.speed) > 0.8, Math.abs(c.speed), c.bike);
    },

    updateTraffic: function (dt) {
      var HALF = NEON.world.HALF;
      var active = NEON.state.inCar;
      for (var i = 0; i < this.traffic.length; i++) {
        var tc = this.traffic[i];
        if (!tc.aiEnabled || tc === active || !tc.ai) continue;
        if (tc.ai.axis === 'x') {
          tc.root.position.x += tc.ai.dir * tc.ai.speed * dt;
          tc.root.position.z += (tc.ai.line + tc.ai.dir * 3.5 - tc.root.position.z) * Math.min(1, 4 * dt);
          if (tc.root.position.x > HALF) tc.root.position.x = -HALF;
          if (tc.root.position.x < -HALF) tc.root.position.x = HALF;
        } else {
          tc.root.position.z += tc.ai.dir * tc.ai.speed * dt;
          tc.root.position.x += (tc.ai.line - tc.ai.dir * 3.5 - tc.root.position.x) * Math.min(1, 4 * dt);
          if (tc.root.position.z > HALF) tc.root.position.z = -HALF;
          if (tc.root.position.z < -HALF) tc.root.position.z = HALF;
        }
        tc.wheels.forEach(function (w) { w.rotation.x += tc.ai.speed * dt * 2.2; });
      }
    }
  };
})(window.NEON);
