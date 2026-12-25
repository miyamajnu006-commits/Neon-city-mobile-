// === MODULE 6: ANIMATED HUMAN CHARACTERS (SOLDIER, FRANKLIN, CITIZEN + HELMET) ===
(function (NEON) {
  'use strict';

  NEON.player = {
    root: null,
    models: {}, // charKey -> { node, anims: { idle, walk, run }, type }
    activeKey: null,
    helmetNode: null,
    fallbackMesh: null,
    vy: 0,
    onGround: true,
    shootCD: 0,
    currentAnimState: 'idle',

    init: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;

      this.root = new BABYLON.TransformNode('playerRoot', scene);
      this.root.position.set(16, 0, 39);
      this.root.rotation.y = NEON.state.playerYaw;

      // Static fallback until GLB finishes decoding
      if (window.LPC_MODELS && (window.LPC_MODELS.soldier || window.LPC_MODELS.frank || window.LPC_MODELS.human)) {
        var fm = NEON.world.buildModel(window.LPC_MODELS.soldier || window.LPC_MODELS.frank || window.LPC_MODELS.human, [0.95, 0.92, 0.9]);
        fm.parent = this.root;
        fm.rotation.y = Math.PI;
        gfx.shadowList.push(fm);
        this.fallbackMesh = fm;
      } else {
        var cap = BABYLON.MeshBuilder.CreateCapsule('playerCap', { height: 1.8, radius: 0.35 }, scene);
        cap.parent = this.root;
        cap.position.y = 0.9;
        gfx.shadowList.push(cap);
        this.fallbackMesh = cap;
      }

      // Motorcycle Helmet (shown automatically when riding a bike!)
      if (window.LPC_MODELS && window.LPC_MODELS.helmet) {
        var hm = NEON.world.buildModel(window.LPC_MODELS.helmet, [0.2, 0.8, 1.0]);
        hm.parent = this.root;
        hm.position.set(0, 1.62, 0.04);
        hm.rotation.y = Math.PI;
        hm.setEnabled(false);
        this.helmetNode = hm;
      }

      // Load chosen GLB character immediately
      this.setCharacter(NEON.settings.char || 'soldier');
    },

    setCharacter: function (key) {
      NEON.settings.char = key;
      NEON.saveSettings();
      var self = this;

      // Hide all currently loaded GLB character roots
      Object.keys(this.models).forEach(function (k) {
        if (self.models[k] && self.models[k].node) {
          self.models[k].node.setEnabled(false);
        }
      });

      if (this.models[key]) {
        this.activeKey = key;
        this.models[key].node.setEnabled(true);
        if (this.fallbackMesh) this.fallbackMesh.setEnabled(false);
        this.applyFlip();
        return;
      }

      var srcMap = {
        soldier: window.LPC_SOLDIER_GLB,
        frank: window.LPC_FRANK_GLB,
        man: window.LPC_MAN_GLB
      };
      var src = srcMap[key] || window.LPC_SOLDIER_GLB || window.LPC_FRANK_GLB || window.LPC_MAN_GLB;
      if (!src || typeof BABYLON.SceneLoader === 'undefined') return;

      try {
        var bin = atob(src);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([arr], { type: 'model/gltf-binary' }));

        var existingAGCount = NEON.gfx.scene.animationGroups.length;
        BABYLON.SceneLoader.ImportMeshAsync(null, '', url, NEON.gfx.scene, null, '.glb').then(function (res) {
          var root = res.meshes[0];
          var bb = root.getHierarchyBoundingVectors(true);
          var h = (bb.max.y - bb.min.y) || 1.8;
          var sc = 1.82 / h;
          root.scaling.setAll(sc);
          root.parent = self.root;
          root.position.y = -bb.min.y * sc;
          res.meshes.forEach(function (m) {
            if (m.getTotalVertices && m.getTotalVertices() > 0) {
              NEON.gfx.shadowList.push(m);
            }
          });

          // Collect only the AnimationGroups added by THIS GLB import
          var newAGs = res.animationGroups && res.animationGroups.length
            ? res.animationGroups
            : NEON.gfx.scene.animationGroups.slice(existingAGCount);

          var anims = { idle: null, walk: null, run: null, single: null };
          newAGs.forEach(function (ag) {
            // Strip Hips translation root motion so character moves smoothly with player.root
            ag.targetedAnimations.forEach(function (ta) {
              try {
                if (ta.target && ta.target.name && ta.target.name.indexOf('Hips') >= 0 && ta.animation.targetProperty === 'position') {
                  var keys = ta.animation.getKeys();
                  if (keys && keys.length) {
                    var v0 = keys[0].value;
                    ta.animation.setKeys([{ frame: 0, value: v0 }, { frame: keys[keys.length - 1].frame, value: v0 }]);
                  }
                }
              } catch (e) { }
            });
            ag.stop();
            var nm = (ag.name || '').toLowerCase();
            if (nm === 'idle') anims.idle = ag;
            else if (nm === 'walk') anims.walk = ag;
            else if (nm === 'run') anims.run = ag;
            else if (!anims.single && nm !== 'tpose') anims.single = ag;
          });

          if (anims.idle) anims.idle.start(true, 1.0);
          else if (anims.single) { anims.single.start(true, 0); anims.single.pause(); }

          self.models[key] = { node: root, anims: anims };
          // Only display if user still wants this character
          var isSelected = (NEON.settings.char === key);
          root.setEnabled(isSelected);
          if (isSelected) {
            self.activeKey = key;
            if (self.fallbackMesh) self.fallbackMesh.setEnabled(false);
            self.applyFlip();
          }
          URL.revokeObjectURL(url);
        }).catch(function (err) {
          console.warn('GLB load fail:', err);
          URL.revokeObjectURL(url);
        });
      } catch (e) { }
    },

    applyFlip: function () {
      var m = this.models[this.activeKey];
      if (!m || !m.node) return;
      // Default facing for Mixamo/glTF character models in Babylon: Math.PI if flipped
      var baseRot = (this.activeKey === 'frank' || this.activeKey === 'soldier') ? Math.PI : 0;
      m.node.rotation.y = NEON.settings.charFlip ? (baseRot + Math.PI) : baseRot;
    },

    _playAnim: function (state, speedRatio) {
      var m = this.models[this.activeKey];
      if (!m) return;
      var a = m.anims;
      if (a.idle && a.walk && a.run) {
        if (this.currentAnimState !== state) {
          a.idle.stop();
          a.walk.stop();
          a.run.stop();
          var target = state === 'run' ? a.run : (state === 'walk' ? a.walk : a.idle);
          target.start(true, speedRatio || 1.0);
          this.currentAnimState = state;
        }
      } else if (a.single) {
        if (state === 'idle') {
          a.single.speedRatio = 0;
        } else {
          if (!a.single.isPlaying) a.single.start(true, speedRatio || 1.1);
          a.single.speedRatio = state === 'run' ? 1.6 : 1.15;
        }
        this.currentAnimState = state;
      }
    },

    jump: function () {
      if (NEON.state.inCar || !this.onGround) return;
      this.vy = 8.4;
      this.onGround = false;
      NEON.audio.beep(360, 0.08, 'sine', 0.04);
    },

    attack: function () {
      if (this.shootCD > 0) return;
      this.shootCD = 0.32;
      var scene = NEON.gfx.scene;
      var pp = NEON.state.inCar ? NEON.state.inCar.root.position : this.root.position;
      var yaw = NEON.state.inCar ? NEON.state.inCar.yaw : NEON.state.playerYaw;
      var fwd = new BABYLON.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      var hitPoint = pp.add(fwd.scale(2.4));

      var fx = BABYLON.MeshBuilder.CreateSphere('hitfx', { diameter: 0.38, segments: 6 }, scene);
      fx.position.copyFrom(hitPoint);
      fx.position.y = 1.2;
      var fm = new BABYLON.PBRMaterial('hfm', scene);
      fm.emissiveColor = new BABYLON.Color3(1, 0.8, 0.25);
      fx.material = fm;
      setTimeout(function () { fx.dispose(); }, 110);
      NEON.audio.beep(220, 0.07, 'square', 0.05);

      var hit = false;
      NEON.world.npcs.forEach(function (n) {
        if (!n.enabled) return;
        if (BABYLON.Vector3.Distance(n.node.position, hitPoint) < 2.5) {
          var away = n.node.position.subtract(pp);
          away.y = 0;
          if (away.length() < 0.1) away = fwd.clone();
          away.normalize();
          n.node.position.addInPlace(away.scale(2.6));
          hit = true;
        }
      });
      if (hit && NEON.police) {
        NEON.police.addWanted(1);
        NEON.ui.toast('Police alerted!');
      }
    },

    syncInVehicle: function (car) {
      if (!this.root) return;
      if (car.bike) {
        this.root.setEnabled(true);
        // Rider seated naturally on motorcycle saddle & leaning with bike
        this.root.position.set(car.root.position.x, car.root.position.y + 0.14, car.root.position.z);
        this.root.rotation.y = car.yaw;
        this.root.rotation.z = car.chassis ? car.chassis.rotation.z * 0.75 : 0;
        this._playAnim('idle');
        if (this.helmetNode) this.helmetNode.setEnabled(true);
      } else {
        // Hidden cleanly inside car cabin
        this.root.setEnabled(false);
        this.root.position.copyFrom(car.root.position);
        this.root.rotation.z = 0;
        if (this.helmetNode) this.helmetNode.setEnabled(false);
      }
    },

    onExitVehicle: function (car) {
      this.root.setEnabled(true);
      this.root.rotation.z = 0;
      if (this.helmetNode) this.helmetNode.setEnabled(false);
      // Place beside driver door safely away from buildings
      var sideX = Math.cos(car.yaw) * 2.4;
      var sideZ = -Math.sin(car.yaw) * 2.4;
      var tx = car.root.position.x + sideX;
      var tz = car.root.position.z + sideZ;
      this.root.position.set(tx, NEON.world.getRampHeightAt(tx, tz), tz);
      NEON.state.playerYaw = car.yaw;
      this.root.rotation.y = car.yaw;
    },

    updateOnFoot: function (dt, jx, jy, sprintHeld) {
      if (this.shootCD > 0) this.shootCD -= dt;
      this.root.setEnabled(true);
      this.root.rotation.z = 0;
      if (this.helmetNode) this.helmetNode.setEnabled(false);

      var camYaw = NEON.state.camYaw;
      var mv = new BABYLON.Vector3(
        Math.sin(camYaw) * jy + Math.cos(camYaw) * jx,
        0,
        Math.cos(camYaw) * jy - Math.sin(camYaw) * jx
      );
      var mag = mv.length();
      var sprinting = sprintHeld || mag > 0.85;
      var moveSpeed = sprinting ? 8.8 : 5.0;

      if (mag > 0.04) {
        if (mag > 1) mv.normalize();
        else mv.normalize().scaleInPlace(Math.min(1, mag));
        this.root.position.addInPlace(mv.scale(moveSpeed * dt));
        NEON.state.playerYaw = Math.atan2(mv.x, mv.z);
        this._playAnim(sprinting ? 'run' : 'walk', sprinting ? 1.25 : 1.05);
      } else {
        this._playAnim('idle', 1.0);
      }

      this.root.rotation.y = NEON.state.playerYaw;

      // Ground / Ramp / Jump gravity
      var floorY = NEON.state.inside
        ? NEON.world.interiorThemes[NEON.state.interiorIndex].y + 0.2
        : NEON.world.getRampHeightAt(this.root.position.x, this.root.position.z);

      if (this.onGround) {
        this.root.position.y = floorY;
      } else {
        this.vy -= 22 * dt;
        this.root.position.y += this.vy * dt;
        if (this.root.position.y <= floorY) {
          this.root.position.y = floorY;
          this.vy = 0;
          this.onGround = true;
        }
      }

      // Building collisions (when outdoors)
      if (!NEON.state.inside) {
        var bound = NEON.world.HALF + 20;
        this.root.position.x = Math.max(-bound, Math.min(bound, this.root.position.x));
        this.root.position.z = Math.max(-bound, Math.min(bound, this.root.position.z));
        var p = this.root.position;
        NEON.world.colliders.forEach(function (b) {
          var dx = p.x - b.x, dz = p.z - b.z;
          if (Math.abs(dx) < b.w && Math.abs(dz) < b.d) {
            if (Math.abs(dx) / b.w > Math.abs(dz) / b.d) p.x = b.x + (dx >= 0 ? 1 : -1) * b.w;
            else p.z = b.z + (dz >= 0 ? 1 : -1) * b.d;
          }
        });
      }
    }
  };
})(window.NEON);
