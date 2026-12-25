// === MODULE 4: OPEN WORLD CITY, ROADS, RAMPS, INTERIORS & NAV ===
(function (NEON) {
  'use strict';

  var CELL = 58, ROAD = 14, BLOCK = CELL - ROAD, GRID = 7, HALF = GRID * CELL / 2;

  NEON.world = {
    CELL: CELL,
    ROAD: ROAD,
    BLOCK: BLOCK,
    GRID: GRID,
    HALF: HALF,
    colliders: [],
    obstacles: [],
    doors: [],
    ramps: [],
    lamps: [],
    coins: [],
    medkits: [],
    barrels: [],
    npcs: [],
    trafficPool: [],
    POI: { pump: null, garage: null, stalls: [] },
    groundMat: null,
    dayLen: 300,
    dayT: 115,
    interior: null,
    interiorThemes: [
      { name: 'CASINO', wall: [0.35, 0.08, 0.12], accent: [1, 0.75, 0.2], y: -120 },
      { name: 'HOTEL', wall: [0.16, 0.26, 0.44], accent: [0.3, 0.8, 1], y: -150 },
      { name: 'RESTAURANT', wall: [0.42, 0.24, 0.12], accent: [1, 0.55, 0.2], y: -180 },
      { name: 'SAFEHOUSE', wall: [0.48, 0.44, 0.40], accent: [0.5, 0.85, 1], y: -210 }
    ],
    nav: { cell: 6, min: -230, max: 230, w: 0, blocked: null, ready: false },
    cannonWorld: null,
    oimoWorld: null,
    oimoBodies: [],

    buildModel: function (m, tint) {
      var scene = NEON.gfx.scene;
      var V = m.verts, N = V * 3;
      var b64 = function (s) {
        var bin = atob(s), o = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
        return o;
      };
      var pb = b64(m.p), nb = b64(m.n), cb = b64(m.c), ib = b64(m.i);
      var qp = new Int16Array(pb.buffer, 0, N);
      var qn = new Int8Array(nb.buffer, 0, N);
      var qc = new Uint8Array(cb.buffer, 0, N);
      var pos = new Float32Array(N), nor = new Float32Array(N);
      var sc = m.scale, of = m.offset, tc = tint || [1, 1, 1];
      for (var i = 0; i < N; i++) {
        var k = i % 3;
        pos[i] = qp[i] * sc[k] + of[k];
        nor[i] = qn[i] / 127;
      }
      var colors = new Float32Array(V * 4);
      for (var v = 0; v < V; v++) {
        colors[v * 4] = (qc[v * 3] / 255) * tc[0];
        colors[v * 4 + 1] = (qc[v * 3 + 1] / 255) * tc[1];
        colors[v * 4 + 2] = (qc[v * 3 + 2] / 255) * tc[2];
        colors[v * 4 + 3] = 1;
      }
      var idx = m.i32 ? new Uint32Array(ib.buffer, 0, ib.length >> 2) : new Uint16Array(ib.buffer, 0, ib.length >> 1);
      var vd = new BABYLON.VertexData();
      vd.positions = pos;
      vd.normals = nor;
      vd.colors = colors;
      vd.indices = idx;
      var mesh = new BABYLON.Mesh('model_' + (m.name || 'm'), scene);
      vd.applyToMesh(mesh);
      var mat = new BABYLON.PBRMaterial('mm_' + (m.name || 'm'), scene);
      mat.albedoColor = new BABYLON.Color3(1, 1, 1);
      mat.metallic = 0.08;
      mat.roughness = 0.65;
      mesh.material = mat;
      mesh.hasVertexAlpha = false;
      return mesh;
    },

    init: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var self = this;

      this.POI.pump = new BABYLON.Vector3(38, 0, 6);
      this.POI.garage = new BABYLON.Vector3(21, 0, 46);

      // 1. Ground & Asphalt (dense clean asphalt tiling)
      var ground = BABYLON.MeshBuilder.CreateGround('ground', { width: 500, height: 500 }, scene);
      var gm = new BABYLON.PBRMaterial('groundMat', scene);
      gm.albedoColor = new BABYLON.Color3(0.14, 0.15, 0.18);
      gm.metallic = 0.06;
      gm.roughness = 0.92;
      var asphalt = gfx.tex('asphalt', 72, 72);
      if (asphalt) gm.albedoTexture = asphalt;
      var gBump = gfx.tex('brickn', 64, 64);
      if (gBump) gm.bumpTexture = gBump;
      gfx.registerBumpMat(gm);
      ground.material = gm;
      ground.receiveShadows = true;
      ground.freezeWorldMatrix();
      gfx.receivers.push(ground);
      this.groundMat = gm;

      // 2. Road Markings (lane lines & crosswalks merged for 1-2 draw calls)
      this._buildRoadMarkings();

      // 3. City Blocks, Sidewalks, Parks & Optimized Shared-Material Buildings
      this._buildCityGrid();

      // 4. Stunt Ramps
      this._buildStuntRamps();

      // 5. Landmarks, Franklin House, Garage, Market, Fuel Station, Streetlamps
      this._buildFranklinHouse();
      this._buildLandmarks();
      this._buildMarketAndPump();
      this._buildLamps();
      this._buildDoors();
      this._buildPalms();
      this._spawnPickups();
      this._spawnNPCs();
      this._initCannonBarrels();
      this._initOimo();
      this._navBuild();
    },

    _buildRoadMarkings: function () {
      var scene = NEON.gfx.scene;
      var whiteMeshes = [];
      var yellowMeshes = [];
      var wm = new BABYLON.StandardMaterial('roadWhite', scene);
      wm.diffuseColor = new BABYLON.Color3(0.92, 0.94, 0.96);
      wm.emissiveColor = new BABYLON.Color3(0.2, 0.22, 0.25);
      wm.specularColor = new BABYLON.Color3(0, 0, 0);

      var ym = new BABYLON.StandardMaterial('roadYellow', scene);
      ym.diffuseColor = new BABYLON.Color3(0.96, 0.78, 0.16);
      ym.emissiveColor = new BABYLON.Color3(0.28, 0.2, 0.02);
      ym.specularColor = new BABYLON.Color3(0, 0, 0);

      // Roads sit at -HALF + i * CELL for i = 0..GRID
      for (var i = 1; i < GRID; i++) {
        var linePos = -HALF + i * CELL;
        for (var seg = -HALF + 12; seg < HALF - 12; seg += 14) {
          // Skip intersection centers
          var nearCross = Math.abs(((seg + HALF) % CELL)) < 8;
          if (nearCross) continue;
          var dashX = BABYLON.MeshBuilder.CreateBox('dx', { width: 5.5, height: 0.03, depth: 0.35 }, scene);
          dashX.position.set(seg, 0.02, linePos);
          yellowMeshes.push(dashX);

          var dashZ = BABYLON.MeshBuilder.CreateBox('dz', { width: 0.35, height: 0.03, depth: 5.5 }, scene);
          dashZ.position.set(linePos, 0.02, seg);
          yellowMeshes.push(dashZ);
        }
      }

      // Central boulevard zebra stripes near plaza
      for (var k = -2; k <= 2; k++) {
        var zb1 = BABYLON.MeshBuilder.CreateBox('zb1', { width: 0.7, height: 0.03, depth: 3.4 }, scene);
        zb1.position.set(k * 1.6, 0.025, 16);
        whiteMeshes.push(zb1);
        var zb2 = BABYLON.MeshBuilder.CreateBox('zb2', { width: 0.7, height: 0.03, depth: 3.4 }, scene);
        zb2.position.set(k * 1.6, 0.025, -16);
        whiteMeshes.push(zb2);
      }

      if (yellowMeshes.length) {
        var mYellow = BABYLON.Mesh.MergeMeshes(yellowMeshes, true, true, undefined, false, false);
        if (mYellow) { mYellow.material = ym; mYellow.freezeWorldMatrix(); mYellow.isPickable = false; }
      }
      if (whiteMeshes.length) {
        var mWhite = BABYLON.Mesh.MergeMeshes(whiteMeshes, true, true, undefined, false, false);
        if (mWhite) { mWhite.material = wm; mWhite.freezeWorldMatrix(); mWhite.isPickable = false; }
      }
    },

    _buildCityGrid: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var self = this;

      // Pooled materials (huge mobile draw-call savings!)
      var brickT = gfx.tex('brick', 2, 3);
      var brickR = gfx.tex('brickr', 2, 3);
      var brickN = gfx.tex('brickn', 2, 3);
      var bTints = [
        new BABYLON.Color3(0.86, 0.84, 0.78),
        new BABYLON.Color3(0.74, 0.78, 0.84),
        new BABYLON.Color3(0.88, 0.82, 0.74),
        new BABYLON.Color3(0.72, 0.76, 0.74),
        new BABYLON.Color3(0.82, 0.76, 0.68)
      ];
      var bMats = bTints.map(function (col, idx) {
        var m = new BABYLON.PBRMaterial('bm_' + idx, scene);
        m.albedoColor = col;
        m.metallic = 0.06;
        m.roughness = 0.76;
        if (brickT) m.albedoTexture = brickT;
        if (brickR) { m.metallicTexture = brickR; m.useRoughnessFromMetallicTextureGreen = true; }
        if (brickN) { m.bumpTexture = brickN; m.invertNormalMapY = true; }
        gfx.registerBumpMat(m);
        return m;
      });

      var facadeMats = ['facade1', 'facade2', 'facade3'].map(function (fk, idx) {
        var fm = new BABYLON.PBRMaterial('fac_' + idx, scene);
        var ft = gfx.tex(fk, 3, 4);
        if (ft) fm.albedoTexture = ft;
        var fn = gfx.tex('facade1_n', 3, 4);
        if (fn) { fm.bumpTexture = fn; fm.invertNormalMapY = true; }
        fm.albedoColor = new BABYLON.Color3(0.68, 0.74, 0.82);
        fm.metallic = 0.85;
        fm.roughness = 0.16;
        fm.environmentIntensity = 1.15;
        gfx.registerBumpMat(fm);
        return fm;
      });

      var bandMat = new BABYLON.PBRMaterial('bandMat', scene);
      bandMat.albedoColor = new BABYLON.Color3(0.12, 0.18, 0.26);
      bandMat.emissiveColor = new BABYLON.Color3(0.06, 0.16, 0.26);
      bandMat.metallic = 0.5;
      bandMat.roughness = 0.28;

      var walkMat = new BABYLON.PBRMaterial('walkMat', scene);
      walkMat.albedoColor = new BABYLON.Color3(0.76, 0.77, 0.79);
      walkMat.metallic = 0.02;
      walkMat.roughness = 0.88;
      var wt = gfx.tex('walk', 4, 4);
      if (wt) walkMat.albedoTexture = wt;

      var parkMat = new BABYLON.PBRMaterial('parkMat', scene);
      parkMat.albedoColor = new BABYLON.Color3(0.55, 0.74, 0.45);
      parkMat.metallic = 0;
      parkMat.roughness = 0.94;
      var gt = gfx.tex('grass2', 6, 6) || gfx.tex('grass', 8, 8);
      if (gt) parkMat.albedoTexture = gt;

      var trunkMat = new BABYLON.PBRMaterial('treeTrunk', scene);
      trunkMat.albedoColor = new BABYLON.Color3(0.36, 0.25, 0.16);
      trunkMat.roughness = 0.9;
      var leafMat = new BABYLON.PBRMaterial('treeLeaf', scene);
      leafMat.albedoColor = new BABYLON.Color3(0.22, 0.48, 0.2);
      leafMat.roughness = 0.85;

      // Deterministic pseudo-random so city layout is consistent across multiplayer peers!
      var seed = 1337;
      function rand() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }

      for (var bx = 0; bx < GRID; bx++) {
        for (var bz = 0; bz < GRID; bz++) {
          var cx = -HALF + bx * CELL + CELL / 2;
          var cz = -HALF + bz * CELL + CELL / 2;
          // Keep central district + Franklin's house zone open
          if (Math.sqrt(cx * cx + cz * cz) < 82) continue;

          var isPark = rand() < 0.16;
          var plate = BABYLON.MeshBuilder.CreateBox('pl', { width: BLOCK, height: 0.28, depth: BLOCK }, scene);
          plate.position.set(cx, 0.14, cz);
          plate.material = isPark ? parkMat : walkMat;
          plate.receiveShadows = true;
          plate.freezeWorldMatrix();
          gfx.receivers.push(plate);

          if (isPark) {
            for (var t2 = 0; t2 < 4; t2++) {
              var tx = cx + (rand() - 0.5) * 30;
              var tz = cz + (rand() - 0.5) * 30;
              var trunk = BABYLON.MeshBuilder.CreateCylinder('tr', { height: 3.2, diameter: 0.55, tessellation: 8 }, scene);
              trunk.position.set(tx, 1.6, tz);
              trunk.material = trunkMat;
              trunk.freezeWorldMatrix();
              gfx.shadowList.push(trunk);

              var leaf = BABYLON.MeshBuilder.CreateSphere('lf', { diameter: 4.4, segments: 6 }, scene);
              leaf.position.set(tx, 4.3, tz);
              leaf.material = leafMat;
              leaf.freezeWorldMatrix();
              gfx.shadowList.push(leaf);
            }
            continue;
          }

          var w = 26 + rand() * 8;
          var d = 26 + rand() * 8;
          var h = 20 + rand() * 44;
          var b = BABYLON.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene);
          b.position.set(cx, h / 2, cz);
          b.material = bMats[Math.floor(rand() * bMats.length)];
          b.receiveShadows = true;
          b.freezeWorldMatrix();
          gfx.receivers.push(b);
          gfx.shadowList.push(b);

          // Glass facade shell
          var win = BABYLON.MeshBuilder.CreateBox('win', { width: w * 1.015, height: h * 0.9, depth: d * 1.015 }, scene);
          win.position.set(cx, h * 0.52, cz);
          win.material = facadeMats[Math.floor(rand() * facadeMats.length)];
          win.freezeWorldMatrix();

          // Rooftop penthouse
          var roof = BABYLON.MeshBuilder.CreateBox('roof', { width: w * 0.42, height: 2.2 + rand() * 4, depth: d * 0.42 }, scene);
          roof.position.set(cx, h + 1.4, cz);
          roof.material = bMats[Math.floor(rand() * bMats.length)];
          roof.freezeWorldMatrix();
          gfx.shadowList.push(roof);

          // Accent floor bands (3-5 bands max for fast mobile perf)
          var bandStep = Math.max(8, Math.floor(h / 4));
          for (var yBand = 6; yBand < h - 3; yBand += bandStep) {
            var band = BABYLON.MeshBuilder.CreateBox('band', { width: w * 1.022, height: 0.75, depth: d * 1.022 }, scene);
            band.position.set(cx, yBand, cz);
            band.material = bandMat;
            band.freezeWorldMatrix();
          }

          self.colliders.push({ x: cx, z: cz, w: w / 2 + 0.65, d: d / 2 + 0.65 });
          self.obstacles.push({ x: cx, z: cz, hw: w / 2, hd: d / 2 });
        }
      }
    },

    _buildStuntRamps: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var rampMat = new BABYLON.PBRMaterial('rampMat', scene);
      rampMat.albedoColor = new BABYLON.Color3(0.24, 0.28, 0.34);
      rampMat.metallic = 0.3;
      rampMat.roughness = 0.55;

      var glowMat = new BABYLON.PBRMaterial('rampGlow', scene);
      glowMat.albedoColor = new BABYLON.Color3(0.98, 0.76, 0.14);
      glowMat.emissiveColor = new BABYLON.Color3(0.95, 0.55, 0.05);

      var specs = [
        { x: 0, z: -66, dirX: 0, dirZ: -1, yaw: Math.PI },
        { x: 28, z: -12, dirX: 0, dirZ: 1, yaw: 0 },
        { x: -58, z: 0, dirX: -1, dirZ: 0, yaw: -Math.PI / 2 },
        { x: 58, z: -28, dirX: 1, dirZ: 0, yaw: Math.PI / 2 }
      ];
      var len = 11, width = 5.4, height = 2.6;
      var slopeAng = Math.atan2(height, len);
      var slopeLen = Math.sqrt(len * len + height * height);

      var self = this;
      specs.forEach(function (sp, idx) {
        var root = new BABYLON.TransformNode('ramp_' + idx, scene);
        root.position.set(sp.x, 0, sp.z);
        root.rotation.y = sp.yaw;

        var deck = BABYLON.MeshBuilder.CreateBox('rdeck_' + idx, { width: width, height: 0.35, depth: slopeLen }, scene);
        deck.parent = root;
        deck.position.set(0, height * 0.45, 0);
        deck.rotation.x = -slopeAng;
        deck.material = rampMat;
        deck.receiveShadows = true;
        gfx.receivers.push(deck);
        gfx.shadowList.push(deck);

        var strip = BABYLON.MeshBuilder.CreateBox('rstrip_' + idx, { width: width * 0.88, height: 0.08, depth: 0.7 }, scene);
        strip.parent = root;
        strip.position.set(0, height * 0.94, len * 0.46);
        strip.material = glowMat;

        self.ramps.push({
          x: sp.x,
          z: sp.z,
          dirX: sp.dirX,
          dirZ: sp.dirZ,
          halfW: width / 2,
          halfL: len / 2,
          height: height
        });
      });
    },

    getRampHeightAt: function (x, z) {
      var h = 0;
      for (var i = 0; i < this.ramps.length; i++) {
        var r = this.ramps[i];
        var rx = x - r.x, rz = z - r.z;
        // Project onto ramp forward & lateral axes
        var along = rx * r.dirX + rz * r.dirZ;
        var side = Math.abs(rx * (-r.dirZ) + rz * r.dirX);
        if (side <= r.halfW && along >= -r.halfL && along <= r.halfL) {
          var t = (along + r.halfL) / (r.halfL * 2); // 0 at entry -> 1 at lip
          var rh = t * r.height;
          if (rh > h) h = rh;
        }
      }
      return h;
    },

    _buildFranklinHouse: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var hx = 12, hz = 55;
      var wallM = new BABYLON.PBRMaterial('hwm', scene);
      wallM.albedoColor = new BABYLON.Color3(0.88, 0.84, 0.76);
      wallM.roughness = 0.72;
      var roofM = new BABYLON.PBRMaterial('hrm', scene);
      roofM.albedoColor = new BABYLON.Color3(0.36, 0.16, 0.12);
      roofM.roughness = 0.6;
      var glassM = new BABYLON.PBRMaterial('hgm', scene);
      glassM.albedoColor = new BABYLON.Color3(0.15, 0.3, 0.45);
      glassM.emissiveColor = new BABYLON.Color3(0.35, 0.52, 0.68);
      glassM.metallic = 0.85;
      glassM.roughness = 0.1;

      var body = BABYLON.MeshBuilder.CreateBox('fhouse', { width: 14, height: 7, depth: 12 }, scene);
      body.position.set(hx, 3.5, hz);
      body.material = wallM;
      body.receiveShadows = true;
      body.freezeWorldMatrix();
      gfx.receivers.push(body);
      gfx.shadowList.push(body);
      this.colliders.push({ x: hx, z: hz, w: 7.4, d: 6.4 });

      var roof = BABYLON.MeshBuilder.CreateBox('fhroof', { width: 15, height: 0.8, depth: 13 }, scene);
      roof.position.set(hx, 7.4, hz);
      roof.material = roofM;
      roof.freezeWorldMatrix();
      gfx.shadowList.push(roof);

      [[-4.5, 4.2], [0, 4.2], [4.5, 4.2], [-4.5, 2.2], [4.5, 2.2]].forEach(function (w, i) {
        var win = BABYLON.MeshBuilder.CreateBox('fhwin' + i, { width: 2.2, height: 1.8, depth: 0.2 }, scene);
        win.position.set(hx + w[0], w[1], hz - 6.08);
        win.material = glassM;
        win.freezeWorldMatrix();
      });

      var door = BABYLON.MeshBuilder.CreateBox('fhdoor', { width: 2, height: 3.4, depth: 0.25 }, scene);
      door.position.set(hx, 1.7, hz - 6.1);
      var dm2 = new BABYLON.PBRMaterial('fhdm', scene);
      dm2.albedoColor = new BABYLON.Color3(0.26, 0.16, 0.1);
      door.material = dm2;

      var drive = BABYLON.MeshBuilder.CreateBox('fhdrive', { width: 12, height: 0.08, depth: 14 }, scene);
      drive.position.set(hx + 7, 0.04, hz - 11);
      var drm = new BABYLON.PBRMaterial('fhdrm', scene);
      drm.albedoColor = new BABYLON.Color3(0.26, 0.27, 0.30);
      drm.roughness = 0.82;
      drive.material = drm;
      drive.receiveShadows = true;
      gfx.receivers.push(drive);

      // Glowing garage marker ring
      var gr = BABYLON.MeshBuilder.CreateTorus('garageRing', { diameter: 4.5, thickness: 0.22, tessellation: 24 }, scene);
      gr.position.set(this.POI.garage.x, 0.12, this.POI.garage.z);
      var grm = new BABYLON.PBRMaterial('grm', scene);
      grm.albedoColor = new BABYLON.Color3(0.2, 0.78, 1);
      grm.emissiveColor = new BABYLON.Color3(0.15, 0.7, 1);
      gr.material = grm;
    },

    _buildLandmarks: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var base = BABYLON.MeshBuilder.CreateCylinder('fnt', { height: 0.8, diameter: 12, tessellation: 24 }, scene);
      base.position.set(0, 0.4, -30);
      var bm = new BABYLON.PBRMaterial('fntm', scene);
      bm.albedoColor = new BABYLON.Color3(0.74, 0.76, 0.8);
      bm.roughness = 0.45;
      base.material = bm;
      base.receiveShadows = true;
      gfx.receivers.push(base);

      var water = BABYLON.MeshBuilder.CreateCylinder('fntw', { height: 0.3, diameter: 10, tessellation: 24 }, scene);
      water.position.set(0, 0.9, -30);
      var wm4 = new BABYLON.PBRMaterial('fntwm', scene);
      wm4.albedoColor = new BABYLON.Color3(0.18, 0.55, 0.86);
      wm4.emissiveColor = new BABYLON.Color3(0.06, 0.24, 0.42);
      wm4.metallic = 0.5;
      wm4.roughness = 0.08;
      water.material = wm4;

      var pillar = BABYLON.MeshBuilder.CreateCylinder('fntp', { height: 4, diameter: 1.2, tessellation: 12 }, scene);
      pillar.position.set(0, 2.8, -30);
      pillar.material = bm;
      gfx.shadowList.push(pillar);

      var neonColors = [[1, 0.25, 0.45], [0.15, 0.85, 1], [1, 0.82, 0.15], [0.15, 1, 0.55]];
      for (var i = 0; i < 10; i++) {
        var nm = new BABYLON.PBRMaterial('neon_' + i, scene);
        var c = neonColors[i % neonColors.length];
        nm.albedoColor = new BABYLON.Color3(c[0], c[1], c[2]);
        nm.emissiveColor = new BABYLON.Color3(c[0] * 0.95, c[1] * 0.95, c[2] * 0.95);
        var sign = BABYLON.MeshBuilder.CreateBox('nsign_' + i, { width: 1.3, height: 4.2, depth: 0.45 }, scene);
        sign.position.set(i % 2 === 0 ? -34 : 34, 6 + (i % 3) * 3, -55 + i * 13);
        sign.material = nm;
        sign.freezeWorldMatrix();
      }
    },

    _buildMarketAndPump: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var self = this;

      var woodMat = new BABYLON.PBRMaterial('stallWood', scene);
      woodMat.albedoColor = new BABYLON.Color3(0.75, 0.6, 0.42);
      woodMat.roughness = 0.6;
      var wt = gfx.tex('walk', 2, 2);
      if (wt) woodMat.albedoTexture = wt;

      var whiteMat = new BABYLON.PBRMaterial('stallWhite', scene);
      whiteMat.albedoColor = new BABYLON.Color3(0.95, 0.95, 0.95);
      whiteMat.roughness = 0.6;

      var kinds = [
        ['FRUIT', new BABYLON.Color3(0.92, 0.62, 0.18), -6],
        ['MILK', new BABYLON.Color3(0.92, 0.96, 1.0), 1],
        ['BURGER', new BABYLON.Color3(0.82, 0.36, 0.14), 8],
        ['TACOS', new BABYLON.Color3(0.96, 0.48, 0.14), 15],
        ['JUICE', new BABYLON.Color3(0.2, 0.85, 0.55), 22]
      ];
      kinds.forEach(function (k) {
        var g = new BABYLON.TransformNode('stall_' + k[0], scene);
        var counter = BABYLON.MeshBuilder.CreateBox('sc', { width: 5, height: 1.1, depth: 2.4 }, scene);
        counter.parent = g;
        counter.position.y = 0.55;
        counter.material = woodMat;
        gfx.shadowList.push(counter);

        var am = new BABYLON.PBRMaterial('am_' + k[0], scene);
        am.albedoColor = k[1];
        am.roughness = 0.5;
        for (var st = 0; st < 6; st++) {
          var stripe = BABYLON.MeshBuilder.CreateBox('ss', { width: 0.88, height: 0.22, depth: 2.8 }, scene);
          stripe.parent = g;
          stripe.position.set(-2.25 + st * 0.9, 2.6, 0);
          stripe.material = (st % 2 === 0) ? am : whiteMat;
        }
        var board = BABYLON.MeshBuilder.CreateBox('sb', { width: 3.2, height: 0.65, depth: 0.12 }, scene);
        board.parent = g;
        board.position.set(0, 3.2, 0);
        var bm2 = new BABYLON.PBRMaterial('sbm_' + k[0], scene);
        bm2.albedoColor = new BABYLON.Color3(0.08, 0.1, 0.14);
        bm2.emissiveColor = k[1].scale(0.65);
        board.material = bm2;

        g.position.set(20.5, 0, k[2]);
        self.POI.stalls.push({ name: k[0], pos: new BABYLON.Vector3(20.5, 0, k[2]), price: 50 });
      });

      // Fuel station
      var pumpRoot = new BABYLON.TransformNode('pump', scene);
      var canopy = BABYLON.MeshBuilder.CreateBox('pc', { width: 14, height: 0.5, depth: 10 }, scene);
      canopy.parent = pumpRoot;
      canopy.position.y = 6.2;
      var pcm = new BABYLON.PBRMaterial('pcm', scene);
      pcm.albedoColor = new BABYLON.Color3(0.85, 0.16, 0.16);
      pcm.emissiveColor = new BABYLON.Color3(0.25, 0.03, 0.03);
      canopy.material = pcm;
      gfx.shadowList.push(canopy);

      var pm2 = new BABYLON.PBRMaterial('pm2', scene);
      pm2.albedoColor = new BABYLON.Color3(0.86, 0.88, 0.9);
      for (var i = -1; i <= 1; i += 2) {
        var pil = BABYLON.MeshBuilder.CreateBox('pil', { width: 0.5, height: 6, depth: 0.5 }, scene);
        pil.parent = pumpRoot;
        pil.position.set(i * 6, 3, 0);
        pil.material = pm2;
        var unit = BABYLON.MeshBuilder.CreateBox('un', { width: 1.1, height: 2.2, depth: 0.8 }, scene);
        unit.parent = pumpRoot;
        unit.position.set(i * 3, 1.4, 0);
        unit.material = pm2;
        gfx.shadowList.push(unit);
      }
      pumpRoot.position.copyFrom(this.POI.pump);
    },

    _buildLamps: function () {
      var scene = NEON.gfx.scene;
      var poleM = new BABYLON.PBRMaterial('lpm', scene);
      poleM.albedoColor = new BABYLON.Color3(0.22, 0.24, 0.28);
      poleM.metallic = 0.7;
      poleM.roughness = 0.4;
      for (var i = 0; i < 16; i++) {
        var g = new BABYLON.TransformNode('lamp_' + i, scene);
        var pole = BABYLON.MeshBuilder.CreateCylinder('lp_' + i, { height: 6, diameter: 0.25, tessellation: 8 }, scene);
        pole.parent = g;
        pole.position.y = 3;
        pole.material = poleM;
        var bulbM = new BABYLON.PBRMaterial('lbm_' + i, scene);
        bulbM.albedoColor = new BABYLON.Color3(1, 0.92, 0.7);
        bulbM.emissiveColor = new BABYLON.Color3(0, 0, 0);
        var bulb = BABYLON.MeshBuilder.CreateSphere('lb_' + i, { diameter: 0.7, segments: 6 }, scene);
        bulb.parent = g;
        bulb.position.y = 6.1;
        bulb.material = bulbM;
        var along = i % 2 === 0;
        var k = Math.floor(i / 2) - 4;
        g.position.set(along ? k * 34 : 26, 0, along ? 26 : k * 34);
        this.lamps.push(bulbM);
      }
    },

    _buildDoors: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var doorMat = new BABYLON.PBRMaterial('doorMat', scene);
      doorMat.albedoColor = new BABYLON.Color3(0.16, 0.42, 0.65);
      doorMat.emissiveColor = new BABYLON.Color3(0.08, 0.35, 0.72);
      var spots = [[29, 24], [-29, 18], [58, -12], [12, 48.7]];
      var self = this;
      spots.forEach(function (sp, i) {
        var frame = BABYLON.MeshBuilder.CreateBox('door_' + i, { width: 3, height: 3.4, depth: 0.4 }, scene);
        frame.position.set(sp[0], 1.7, sp[1]);
        frame.material = doorMat;
        gfx.shadowList.push(frame);
        self.doors.push({ pos: new BABYLON.Vector3(sp[0], 0, sp[1]), mesh: frame });
      });
    },

    buildInterior: function (idx) {
      var scene = NEON.gfx.scene;
      var th = this.interiorThemes[idx || 0];
      if (this.interior) { this.interior.dispose(); this.interior = null; }
      var root = new BABYLON.TransformNode('interior', scene);
      root.position.set(0, th.y, 0);

      var floor = BABYLON.MeshBuilder.CreateBox('if', { width: 16, height: 0.3, depth: 16 }, scene);
      floor.parent = root;
      var fm = new BABYLON.PBRMaterial('ifm', scene);
      fm.albedoColor = new BABYLON.Color3(0.32, 0.3, 0.28);
      fm.roughness = 0.7;
      floor.material = fm;

      var wallM = new BABYLON.PBRMaterial('iwm', scene);
      wallM.albedoColor = new BABYLON.Color3(th.wall[0], th.wall[1], th.wall[2]);
      wallM.roughness = 0.8;
      var accM = new BABYLON.PBRMaterial('iac', scene);
      accM.albedoColor = new BABYLON.Color3(th.accent[0], th.accent[1], th.accent[2]);
      accM.emissiveColor = new BABYLON.Color3(th.accent[0] * 0.65, th.accent[1] * 0.65, th.accent[2] * 0.65);

      [[0, 3, -8, 16, 6, 0.4], [0, 3, 8, 16, 6, 0.4], [-8, 3, 0, 0.4, 6, 16], [8, 3, 0, 0.4, 6, 16]].forEach(function (w) {
        var m = BABYLON.MeshBuilder.CreateBox('iw', { width: w[3], height: w[4], depth: w[5] }, scene);
        m.parent = root;
        m.position.set(w[0], w[1], w[2]);
        m.material = wallM;
      });
      var light = new BABYLON.PointLight('ilp', new BABYLON.Vector3(0, 5, 0), scene);
      light.parent = root;
      light.intensity = 1.4;
      light.diffuse = new BABYLON.Color3(1, 0.95, 0.85);

      for (var pi = 0; pi < 4; pi++) {
        var tbl = BABYLON.MeshBuilder.CreateBox('tbl', { width: 2.2, height: 0.9, depth: 2.2 }, scene);
        tbl.parent = root;
        tbl.position.set(-4 + (pi % 2) * 8, 0.55, -4 + Math.floor(pi / 2) * 6);
        tbl.material = accM;
      }
      var neon = BABYLON.MeshBuilder.CreateBox('inel', { width: 7, height: 1, depth: 0.2 }, scene);
      neon.parent = root;
      neon.position.set(0, 4.6, -7.6);
      neon.material = accM;

      var exitPad = BABYLON.MeshBuilder.CreateCylinder('iex', { height: 0.15, diameter: 3 }, scene);
      exitPad.parent = root;
      exitPad.position.set(0, 0.2, 6);
      var em = new BABYLON.PBRMaterial('iem', scene);
      em.emissiveColor = new BABYLON.Color3(0.2, 1, 0.5);
      em.albedoColor = new BABYLON.Color3(0.2, 1, 0.5);
      exitPad.material = em;
      this.interior = root;
    },

    _buildPalms: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var trunkMat = new BABYLON.PBRMaterial('ptm', scene);
      trunkMat.albedoColor = new BABYLON.Color3(0.45, 0.33, 0.22);
      trunkMat.roughness = 0.9;
      var leafMat = new BABYLON.PBRMaterial('plm', scene);
      leafMat.albedoColor = new BABYLON.Color3(0.18, 0.52, 0.22);
      leafMat.roughness = 0.8;

      var spots = [
        [-22, 42], [-22, 18], [-22, -8], [-22, -45], [22, -45], [46, 22], [-46, -24], [46, -48],
        [4, 24], [-4, -48], [32, 34], [-34, 34], [64, 24], [-64, 24], [64, -50], [-64, -50]
      ];
      spots.forEach(function (sp, idx) {
        var x = sp[0], z = sp[1];
        var trunk = BABYLON.MeshBuilder.CreateCylinder('pt_' + idx, { height: 8.6, diameterTop: 0.32, diameterBottom: 0.58, tessellation: 8 }, scene);
        trunk.position.set(x, 4.3, z);
        trunk.material = trunkMat;
        trunk.freezeWorldMatrix();
        gfx.shadowList.push(trunk);
        for (var f = 0; f < 5; f++) {
          var frond = BABYLON.MeshBuilder.CreateBox('pf_' + idx + '_' + f, { width: 4.0, height: 0.12, depth: 0.85 }, scene);
          frond.position.set(x, 8.6, z);
          frond.rotation.y = (f / 5) * Math.PI * 2;
          frond.rotation.z = 0.35;
          frond.material = leafMat;
          frond.freezeWorldMatrix();
          gfx.shadowList.push(frond);
        }
      });
    },

    _spawnPickups: function () {
      var scene = NEON.gfx.scene;
      var hm = new BABYLON.PBRMaterial('medMat', scene);
      hm.albedoColor = new BABYLON.Color3(0.18, 0.95, 0.45);
      hm.emissiveColor = new BABYLON.Color3(0.06, 0.5, 0.22);
      for (var i = 0; i < 8; i++) {
        var k = BABYLON.MeshBuilder.CreateBox('med_' + i, { width: 0.85, height: 0.85, depth: 0.85 }, scene);
        k.position.set(-65 + (i * 19) % 130, 0.75, -55 + (i * 29) % 110);
        k.material = hm;
        this.medkits.push({ mesh: k, alive: true, t: 0 });
      }

      var cm = new BABYLON.PBRMaterial('coinMat', scene);
      cm.albedoColor = new BABYLON.Color3(1, 0.85, 0.2);
      cm.emissiveColor = new BABYLON.Color3(0.55, 0.42, 0.04);
      cm.metallic = 0.9;
      cm.roughness = 0.2;
      for (var j = 0; j < 14; j++) {
        var c = BABYLON.MeshBuilder.CreateCylinder('coin_' + j, { height: 0.12, diameter: 0.75, tessellation: 12 }, scene);
        c.rotation.x = Math.PI / 2;
        c.position.set(-60 + (j * 23) % 120, 0.9, -60 + (j * 31) % 120);
        c.material = cm;
        this.coins.push({ mesh: c, alive: true, t: 0 });
      }
    },

    _spawnNPCs: function () {
      var gfx = NEON.gfx;
      var scene = gfx.scene;
      var skinM = new BABYLON.PBRMaterial('npcSkin', scene);
      skinM.albedoColor = new BABYLON.Color3(0.84, 0.68, 0.54);
      var shirtColors = [
        new BABYLON.Color3(0.22, 0.48, 0.78),
        new BABYLON.Color3(0.75, 0.32, 0.28),
        new BABYLON.Color3(0.25, 0.65, 0.42),
        new BABYLON.Color3(0.78, 0.65, 0.22)
      ];
      var shirtMats = shirtColors.map(function (c, i) {
        var m = new BABYLON.PBRMaterial('nsm_' + i, scene);
        m.albedoColor = c;
        m.roughness = 0.8;
        return m;
      });
      var lines = [
        'Bhai, market me fresh fruit aaya hai!',
        'Police ka chakkar lag raha hai, dhyan rakhna.',
        'Stunt ramps par bike try ki? Mast jump lagti hai!',
        'Casino me raat ko jackpot lagta hai.',
        'Nayi green superbike dekhi? Bahut tez bhagti hai!',
        'Garage me gaadi paint aur repair karwa sakte ho.'
      ];
      var hasModel = !!(window.LPC_MODELS && (window.LPC_MODELS.human || window.LPC_MODELS.char || window.LPC_MODELS.frank));
      var baseModelData = hasModel ? (window.LPC_MODELS.human || window.LPC_MODELS.char) : null;

      for (var i = 0; i < 12; i++) {
        var g = new BABYLON.TransformNode('npc_' + i, scene);
        if (baseModelData) {
          var m = this.buildModel(baseModelData, [0.55 + (i % 3) * 0.16, 0.52 + (i % 2) * 0.15, 0.5 + (i % 4) * 0.1]);
          m.parent = g;
          m.rotation.y = Math.PI;
          gfx.shadowList.push(m);
        } else {
          var body = BABYLON.MeshBuilder.CreateCapsule('nb_' + i, { height: 1.2, radius: 0.3 }, scene);
          body.parent = g;
          body.position.y = 0.75;
          body.material = shirtMats[i % shirtMats.length];
          gfx.shadowList.push(body);
        }
        g.position.set(-55 + (i * 19) % 110, 0, -55 + (i * 29) % 110);
        this.npcs.push({ node: g, line: lines[i % lines.length], walk: i * 0.7, knockedUntil: 0 });
      }
    },

    _initCannonBarrels: function () {
      try {
        if (!window.CANNON) return;
        var scene = NEON.gfx.scene;
        var world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
        var ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
        ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
        world.addBody(ground);
        var bm = new BABYLON.PBRMaterial('barrelMat', scene);
        bm.albedoColor = new BABYLON.Color3(0.88, 0.35, 0.1);
        bm.metallic = 0.35;
        bm.roughness = 0.55;
        for (var i = 0; i < 10; i++) {
          var r = 0.45, hgt = 1.1;
          var body = new CANNON.Body({
            mass: 8,
            shape: new CANNON.Cylinder(r, r, hgt, 10),
            position: new CANNON.Vec3(-45 + i * 9, 1.0, -25 + (i % 3) * 14)
          });
          world.addBody(body);
          var mesh = BABYLON.MeshBuilder.CreateCylinder('barrel_' + i, { height: hgt, diameter: r * 2, tessellation: 10 }, scene);
          mesh.material = bm;
          this.barrels.push({ body: body, mesh: mesh });
        }
        this.cannonWorld = world;
      } catch (e) { }
    },

    _initOimo: function () {
      try {
        if (!window.OIMO) return;
        var w = new OIMO.World({ timestep: 1 / 60, gravity: [0, -9.8, 0] });
        w.add({ type: 'box', size: [440, 1, 440], pos: [0, -0.5, 0], move: false });
        var self = this;
        this.npcs.forEach(function (n) {
          var b = w.add({ type: 'sphere', size: [0.5], pos: [n.node.position.x, 0.9, n.node.position.z], move: true });
          self.oimoBodies.push({ npc: n, body: b, knocked: false });
        });
        this.oimoWorld = w;
      } catch (e) { }
    },

    _navBuild: function () {
      var NAV = this.nav;
      NAV.w = Math.ceil((NAV.max - NAV.min) / NAV.cell);
      NAV.blocked = new Uint8Array(NAV.w * NAV.w);
      var self = this;
      this.obstacles.forEach(function (o) {
        var x0 = o.x - o.hw - 1.5, x1 = o.x + o.hw + 1.5;
        var z0 = o.z - o.hd - 1.5, z1 = o.z + o.hd + 1.5;
        for (var x = x0; x <= x1; x += NAV.cell) {
          for (var z = z0; z <= z1; z += NAV.cell) {
            var k = self.navIndex(x, z);
            if (k >= 0) NAV.blocked[k] = 1;
          }
        }
      });
      NAV.ready = true;
    },

    navIndex: function (x, z) {
      var NAV = this.nav;
      var i = Math.floor((x - NAV.min) / NAV.cell), j = Math.floor((z - NAV.min) / NAV.cell);
      if (i < 0 || j < 0 || i >= NAV.w || j >= NAV.w) return -1;
      return j * NAV.w + i;
    },

    navFree: function (x, z) {
      var k = this.navIndex(x, z);
      return k >= 0 && this.nav.blocked && this.nav.blocked[k] === 0;
    },

    findPath: function (from, to) {
      var NAV = this.nav;
      if (!NAV.ready) return null;
      var si = this.navIndex(from.x, from.z), gi = this.navIndex(to.x, to.z);
      if (si < 0 || gi < 0) return null;
      if (si === gi) return [to.clone()];
      var savedS = NAV.blocked[si], savedG = NAV.blocked[gi];
      NAV.blocked[si] = 0;
      NAV.blocked[gi] = 0;
      var open = [si], came = {}, g = {}, f = {}, closed = {}, guard = 0;
      g[si] = 0;
      f[si] = 0;
      while (open.length && guard++ < 4000) {
        var best = 0;
        for (var i = 1; i < open.length; i++) if ((f[open[i]] || 0) < (f[open[best]] || 0)) best = i;
        var cur = open.splice(best, 1)[0];
        if (cur === gi) {
          NAV.blocked[si] = savedS;
          NAV.blocked[gi] = savedG;
          var path = [], c = cur;
          while (c !== undefined && c !== si) {
            path.push(new BABYLON.Vector3(
              NAV.min + (c % NAV.w) * NAV.cell + NAV.cell / 2,
              0,
              NAV.min + Math.floor(c / NAV.w) * NAV.cell + NAV.cell / 2
            ));
            c = came[c];
          }
          path.reverse();
          path.push(to.clone());
          return path;
        }
        closed[cur] = 1;
        var cx = cur % NAV.w, cz = Math.floor(cur / NAV.w);
        var nb = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        for (var n = 0; n < nb.length; n++) {
          var nx = cx + nb[n][0], nz = cz + nb[n][1];
          if (nx < 0 || nz < 0 || nx >= NAV.w || nz >= NAV.w) continue;
          var ni = nz * NAV.w + nx;
          if (NAV.blocked[ni] || closed[ni]) continue;
          var cost = g[cur] + ((nb[n][0] && nb[n][1]) ? 1.41 : 1);
          if (g[ni] === undefined || cost < g[ni]) {
            g[ni] = cost;
            came[ni] = cur;
            var dx = nx - (gi % NAV.w), dz = nz - Math.floor(gi / NAV.w);
            f[ni] = cost + Math.sqrt(dx * dx + dz * dz);
            if (open.indexOf(ni) < 0) open.push(ni);
          }
        }
      }
      NAV.blocked[si] = savedS;
      NAV.blocked[gi] = savedG;
      return null;
    },

    applyCrowdDensity: function (level) {
      var maxNpc = level === 'low' ? 4 : (level === 'med' ? 8 : this.npcs.length);
      this.npcs.forEach(function (n, idx) {
        n.enabled = idx < maxNpc;
        n.node.setEnabled(n.enabled);
      });
      if (NEON.vehicles && NEON.vehicles.applyTrafficDensity) {
        NEON.vehicles.applyTrafficDensity(level);
      }
    },

    setTimeOfDay: function (mode) {
      if (mode === 'day') this.dayT = this.dayLen * 0.48;
      else if (mode === 'sunset') this.dayT = this.dayLen * 0.72;
      else if (mode === 'night') this.dayT = this.dayLen * 0.04;
      this.updateDayNight(0);
    },

    updateDayNight: function (dt) {
      var gfx = NEON.gfx;
      this.dayT = (this.dayT + dt) % this.dayLen;
      var phase = this.dayT / this.dayLen;
      var ang = phase * Math.PI * 2 - Math.PI / 2;
      var h = Math.sin(ang);
      gfx.sun.direction = new BABYLON.Vector3(Math.cos(ang) * 0.55, -Math.max(0.18, h), 0.35);

      var day = Math.max(0, h);
      var night = 1 - Math.min(1, day * 2.8);
      gfx.sun.intensity = 0.65 + day * 2.4;
      gfx.hemi.intensity = 0.48 + day * 0.48;

      // Golden sunset transition
      var dusk = Math.max(0, 1 - Math.abs(h) * 3.5);
      var skyDay = new BABYLON.Color3(0.55, 0.74, 0.94);
      var skyDusk = new BABYLON.Color3(0.85, 0.48, 0.28);
      var skyNight = new BABYLON.Color3(0.06, 0.09, 0.16);
      var col = BABYLON.Color3.Lerp(skyNight, skyDay, day);
      if (dusk > 0.05) col = BABYLON.Color3.Lerp(col, skyDusk, dusk * 0.45);
      gfx.scene.clearColor = new BABYLON.Color4(col.r, col.g, col.b, 1);
      gfx.scene.fogColor = col;

      this.lamps.forEach(function (m) {
        m.emissiveColor = new BABYLON.Color3(1 * night, 0.88 * night, 0.58 * night);
      });
      if (gfx.sunDisk) {
        var R = 620;
        gfx.sunDisk.position.set(Math.cos(ang) * R, Math.max(-120, Math.sin(ang) * R), 0.35 * R);
        gfx.sunDisk.setEnabled(day > 0.02);
      }
      if (NEON.vehicles && NEON.vehicles.setNightMode) {
        NEON.vehicles.setNightMode(night > 0.45);
      }
    },

    update: function (dt, playerPos, inCar) {
      var self = this;

      // Medkits & Coins
      this.medkits.forEach(function (mk) {
        if (!mk.alive) {
          mk.t -= dt;
          if (mk.t <= 0) { mk.alive = true; mk.mesh.setEnabled(true); }
          return;
        }
        mk.mesh.rotation.y += dt * 1.5;
        if (BABYLON.Vector3.Distance(playerPos, mk.mesh.position) < 2.2) {
          mk.alive = false;
          mk.t = 30;
          mk.mesh.setEnabled(false);
          NEON.state.hp = Math.min(100, NEON.state.hp + 30);
          NEON.audio.beep(880, 0.12, 'sine', 0.06);
          NEON.ui.toast('+30 Health');
        }
      });

      this.coins.forEach(function (co) {
        if (!co.alive) {
          co.t -= dt;
          if (co.t <= 0) { co.alive = true; co.mesh.setEnabled(true); }
          return;
        }
        co.mesh.rotation.y += dt * 3;
        if (BABYLON.Vector3.Distance(playerPos, co.mesh.position) < 2.2) {
          co.alive = false;
          co.t = 25;
          co.mesh.setEnabled(false);
          NEON.state.money += 50;
          NEON.audio.beep(1040, 0.1, 'triangle', 0.05);
          NEON.ui.toast('+Rs 50');
        }
      });

      // NPCs movement & wanted flee
      this.npcs.forEach(function (n, i) {
        if (!n.enabled) return;
        if (NEON.state.wanted > 0) {
          var away = n.node.position.subtract(playerPos);
          away.y = 0;
          if (away.length() < 18) {
            away.normalize();
            var fx = n.node.position.x + away.x * dt * 5.5;
            var fz = n.node.position.z + away.z * dt * 5.5;
            if (self.navFree(fx, fz)) {
              n.node.position.x = fx;
              n.node.position.z = fz;
              n.node.rotation.y = Math.atan2(away.x, away.z);
            }
            return;
          }
        }
        n.walk += dt * 0.55;
        var nx = n.node.position.x + Math.sin(n.walk + i) * dt * 1.5;
        var nz = n.node.position.z + Math.cos(n.walk * 0.8 + i) * dt * 1.5;
        if (self.navFree(nx, nz)) {
          n.node.position.x = nx;
          n.node.position.z = nz;
        } else {
          n.walk += 1.6;
        }
        n.node.rotation.y = n.walk;
      });

      // Cannon barrels
      if (this.cannonWorld) {
        this.barrels.forEach(function (it) {
          var bp = new BABYLON.Vector3(it.body.position.x, it.body.position.y, it.body.position.z);
          if (inCar && BABYLON.Vector3.Distance(playerPos, bp) < 3.2) {
            var f = new BABYLON.Vector3(bp.x - playerPos.x, 0, bp.z - playerPos.z);
            if (f.length() > 0.01) {
              f.normalize();
              it.body.applyImpulse(new CANNON.Vec3(f.x * 80, 55, f.z * 80), new CANNON.Vec3(0, 0, 0));
            }
          }
        });
        this.cannonWorld.step(1 / 60, dt, 2);
        this.barrels.forEach(function (it) {
          it.mesh.position.set(it.body.position.x, it.body.position.y, it.body.position.z);
          if (!it.mesh.rotationQuaternion) it.mesh.rotationQuaternion = new BABYLON.Quaternion();
          it.mesh.rotationQuaternion.set(it.body.quaternion.x, it.body.quaternion.y, it.body.quaternion.z, it.body.quaternion.w);
        });
      }

      // Oimo NPC knockback
      if (this.oimoWorld) {
        this.oimoBodies.forEach(function (o) {
          if (!o.npc.enabled) return;
          var bp = o.body.getPosition();
          var d = BABYLON.Vector3.Distance(playerPos, new BABYLON.Vector3(bp.x, bp.y, bp.z));
          if (inCar && d < 2.8 && Math.abs(inCar.speed) > 6 && !o.knocked) {
            o.knocked = true;
            var dir = new BABYLON.Vector3(bp.x - playerPos.x, 0, bp.z - playerPos.z);
            if (dir.length() < 0.01) dir = new BABYLON.Vector3(1, 0, 0);
            dir.normalize();
            o.body.setPosition({ x: bp.x, y: 1.2, z: bp.z });
            o.body.applyImpulse({ x: dir.x * 30, y: 24, z: dir.z * 30 }, { x: 0, y: 0, z: 0 });
            if (NEON.police && NEON.police.addWanted) NEON.police.addWanted(1);
            NEON.ui.toast('Watch out!');
            setTimeout(function () { o.knocked = false; }, 2500);
          }
          if (o.knocked) {
            o.npc.node.position.set(bp.x, Math.max(0, bp.y - 0.9), bp.z);
          } else {
            o.body.setPosition({ x: o.npc.node.position.x, y: 0.9, z: o.npc.node.position.z });
          }
        });
        this.oimoWorld.step();
      }
    }
  };
})(window.NEON);
