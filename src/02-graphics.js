// === MODULE 2: REAL WORKING GRAPHICS ENGINE ===
(function (NEON) {
  'use strict';

  var PRESETS = {
    low: {
      resScale: 55,
      shadows: 'off',
      post: 'off',
      refl: 'off',
      dist: 'short',
      crowd: 'low',
      samples: 1,
      bloomWeight: 0,
      bloomKernel: 16,
      sharpen: false,
      vignette: false,
      anisotropy: 1,
      envIntensity: 0,
      fogDensity: 0.0115
    },
    med: {
      resScale: 85,
      shadows: 'low',
      post: 'on',
      refl: 'on',
      dist: 'med',
      crowd: 'med',
      samples: 1,
      bloomWeight: 0.22,
      bloomKernel: 28,
      sharpen: false,
      vignette: false,
      anisotropy: 2,
      envIntensity: 0.65,
      fogDensity: 0.0036
    },
    high: {
      resScale: 100,
      shadows: 'high',
      post: 'on',
      refl: 'on',
      dist: 'far',
      crowd: 'high',
      samples: 4,
      bloomWeight: 0.44,
      bloomKernel: 48,
      sharpen: false,
      vignette: true,
      anisotropy: 4,
      envIntensity: 1.15,
      fogDensity: 0.0017
    },
    ultra: {
      resScale: 115,
      shadows: 'high',
      post: 'on',
      refl: 'on',
      dist: 'far',
      crowd: 'high',
      samples: 4,
      bloomWeight: 0.62,
      bloomKernel: 72,
      sharpen: true,
      vignette: true,
      anisotropy: 8,
      envIntensity: 1.38,
      fogDensity: 0.0011
    }
  };

  NEON.gfx = {
    engine: null,
    scene: null,
    cam: null,
    hemi: null,
    sun: null,
    shadows: null,
    shadowList: [],
    pipe: null,
    pbrMaterials: [],
    carMaterials: [],
    bumpMaterials: [],
    textures: [],
    receivers: [],
    rainPS: null,
    rainWanted: false,

    init: function () {
      var canvas = document.getElementById('c');
      // adaptToDeviceRatio=true lets us control DPR cleanly via hardwareScalingLevel
      var engine = new BABYLON.Engine(canvas, true, {
        preserveDrawingBuffer: true,
        stencil: true,
        powerPreference: 'high-performance'
      }, true);
      var scene = new BABYLON.Scene(engine);
      scene.clearColor = new BABYLON.Color4(0.56, 0.74, 0.94, 1);
      scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
      scene.fogDensity = 0.0017;
      scene.fogColor = new BABYLON.Color3(0.75, 0.82, 0.9);

      var cam = new BABYLON.FreeCamera('cam', new BABYLON.Vector3(12, 6, 34), scene);
      cam.fov = 0.72;
      cam.minZ = 0.25;
      cam.maxZ = 750;
      cam.setTarget(new BABYLON.Vector3(12, 1.4, 46));

      var hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, 0), scene);
      hemi.intensity = 0.78;
      hemi.groundColor = new BABYLON.Color3(0.26, 0.3, 0.36);

      var sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.45, -1, -0.35), scene);
      sun.position = new BABYLON.Vector3(60, 90, 40);
      sun.intensity = 3.0;
      sun.diffuse = new BABYLON.Color3(1.0, 0.96, 0.88);
      sun.specular = new BABYLON.Color3(1.0, 0.98, 0.94);
      sun.shadowMinZ = 10;
      sun.shadowMaxZ = 220;
      sun.orthoLeft = -85;
      sun.orthoRight = 85;
      sun.orthoTop = 85;
      sun.orthoBottom = -85;

      var shadows = new BABYLON.ShadowGenerator(2048, sun);
      shadows.bias = 0.0008;
      shadows.normalBias = 0.025;
      shadows.usePercentageCloserFiltering = true;
      shadows.filteringQuality = BABYLON.ShadowGenerator.QUALITY_MEDIUM;

      this.engine = engine;
      this.scene = scene;
      this.cam = cam;
      this.hemi = hemi;
      this.sun = sun;
      this.shadows = shadows;

      this._setupEnvMap();
      this._buildSky();
      this._setupPipeline();
    },

    _setupEnvMap: function () {
      if (!window.LPC_ENV_B64) return;
      try {
        var bin = atob(window.LPC_ENV_B64);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([arr], { type: 'application/octet-stream' }));
        this.scene.environmentTexture = BABYLON.CubeTexture.CreateFromPrefilteredData(url, this.scene);
        this.scene.environmentIntensity = 1.1;
      } catch (e) { }
    },

    _buildSky: function () {
      var scene = this.scene;
      var tex2 = new BABYLON.DynamicTexture('skygrad', { width: 16, height: 256 }, scene, false);
      var ctx2 = tex2.getContext();
      var grd = ctx2.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0.0, '#14447c');
      grd.addColorStop(0.45, '#4b92d4');
      grd.addColorStop(0.78, '#9dc4e6');
      grd.addColorStop(1.0, '#e5edf4');
      ctx2.fillStyle = grd;
      ctx2.fillRect(0, 0, 16, 256);
      tex2.update();

      var dome = BABYLON.MeshBuilder.CreateSphere('skydome', {
        diameter: 1400, segments: 20, sideOrientation: BABYLON.Mesh.BACKSIDE
      }, scene);
      var sm = new BABYLON.StandardMaterial('skym', scene);
      sm.emissiveTexture = tex2;
      sm.disableLighting = true;
      sm.backFaceCulling = false;
      dome.material = sm;
      dome.infiniteDistance = true;
      dome.isPickable = false;

      var sunDisk = BABYLON.MeshBuilder.CreateSphere('sundisk', { diameter: 36, segments: 12 }, scene);
      var sdm = new BABYLON.StandardMaterial('sdm', scene);
      sdm.emissiveColor = new BABYLON.Color3(1, 0.95, 0.82);
      sdm.disableLighting = true;
      sunDisk.material = sdm;
      sunDisk.infiniteDistance = true;
      sunDisk.isPickable = false;
      this.sunDisk = sunDisk;
      this.skyMat = sm;
    },

    _setupPipeline: function () {
      var pipe = new BABYLON.DefaultRenderingPipeline('neonPipe', true, this.scene, [this.cam]);
      pipe.samples = 4;
      pipe.fxaaEnabled = true;
      pipe.bloomEnabled = true;
      pipe.bloomThreshold = 0.72;
      pipe.bloomWeight = 0.44;
      pipe.bloomKernel = 48;
      pipe.imageProcessingEnabled = true;
      pipe.imageProcessing.toneMappingEnabled = true;
      pipe.imageProcessing.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
      pipe.imageProcessing.exposure = 1.18;
      pipe.imageProcessing.contrast = 1.14;
      this.pipe = pipe;
    },

    tex: function (key, u, v) {
      var src = (window.LPC_TEX || {})[key];
      if (!src) return null;
      var t = new BABYLON.Texture(src, this.scene, true, false, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
      t.uScale = u || 1;
      t.vScale = v || 1;
      this.textures.push(t);
      return t;
    },

    registerBumpMat: function (mat) {
      if (mat.bumpTexture) mat._savedBump = mat.bumpTexture;
      if (mat.metallicTexture) mat._savedMetal = mat.metallicTexture;
      this.bumpMaterials.push(mat);
    },

    registerCarMat: function (mat, reflTex) {
      mat._savedRefl = reflTex || null;
      this.carMaterials.push(mat);
    },

    selectPreset: function (presetName) {
      var p = PRESETS[presetName] || PRESETS.high;
      var s = NEON.settings;
      s.gfx = presetName;
      s.resScale = p.resScale;
      s.shadows = p.shadows;
      s.post = p.post;
      s.refl = p.refl;
      s.dist = p.dist;
      s.crowd = p.crowd;
      NEON.saveSettings();
      this.applyGraphics();
    },

    applyGraphics: function () {
      var s = NEON.settings;
      var p = PRESETS[s.gfx] || PRESETS.high;
      var engine = this.engine;
      var scene = this.scene;
      var pipe = this.pipe;
      if (!engine || !scene) return;

      // 1. REAL RESOLUTION SCALING (relative to native DPR)
      var dpr = Math.min(window.devicePixelRatio || 1, 2.25);
      var scaleFactor = (s.resScale || p.resScale) / 100; // 0.50 .. 1.25
      // hardwareScalingLevel = 1 / (dpr * scaleFactor) when adaptToDeviceRatio=true?
      // Note: Babylon multiplies clientWidth * dpr / level when adaptToDeviceRatio=true? No:
      // Babylon's setHardwareScalingLevel(L) sets width = clientWidth / L when adaptToDeviceRatio=false,
      // and with adaptToDeviceRatio=true, Babylon initialized L = 1 / dpr.
      // So L = 1 / (dpr * scaleFactor) renders at true DPR * scaleFactor!
      // Clamp low-res so LOW (55%) renders noticeably coarse even on high-DPR phones:
      var targetLevel = (s.gfx === 'low' && s.resScale <= 60)
        ? 1.75
        : Math.max(0.45, Math.min(2.2, 1 / (Math.min(dpr, 2) * scaleFactor)));
      engine.setHardwareScalingLevel(targetLevel);

      // 2. REAL SHADOW QUALITY / COMPLETE OFF IN LOW
      var shMode = s.shadows || p.shadows;
      var sm = this.shadows.getShadowMap();
      if (shMode === 'off') {
        this.sun.shadowEnabled = false;
        if (sm) {
          sm.renderList = [];
          sm.refreshRate = BABYLON.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
        }
        this.receivers.forEach(function (m) { m.receiveShadows = false; });
      } else {
        this.sun.shadowEnabled = true;
        var mapRes = shMode === 'high' ? 2048 : 1024;
        if (sm && sm.getSize().width !== mapRes) {
          this.shadows.dispose();
          this.shadows = new BABYLON.ShadowGenerator(mapRes, this.sun);
          this.shadows.bias = 0.0008;
          this.shadows.normalBias = 0.025;
          sm = this.shadows.getShadowMap();
        }
        if (shMode === 'high') {
          this.shadows.usePercentageCloserFiltering = true;
          this.shadows.filteringQuality = s.gfx === 'ultra'
            ? BABYLON.ShadowGenerator.QUALITY_HIGH
            : BABYLON.ShadowGenerator.QUALITY_MEDIUM;
          this.shadows.usePoissonSampling = false;
        } else {
          this.shadows.usePercentageCloserFiltering = false;
          this.shadows.usePoissonSampling = true;
        }
        if (sm) {
          sm.renderList = this.shadowList.slice();
          sm.refreshRate = BABYLON.RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
        }
        this.receivers.forEach(function (m) { m.receiveShadows = true; });
      }

      // 3. REAL POST-PROCESSING (Bloom, MSAA, FXAA, ACES Tone Mapping, Sharpen, Vignette)
      var postOn = (s.post || p.post) === 'on';
      if (pipe) {
        pipe.fxaaEnabled = postOn;
        pipe.samples = postOn ? (s.gfx === 'med' ? 1 : p.samples) : 1;
        pipe.bloomEnabled = postOn && p.bloomWeight > 0;
        if (pipe.bloomEnabled) {
          pipe.bloomThreshold = s.gfx === 'ultra' ? 0.62 : 0.74;
          pipe.bloomWeight = p.bloomWeight || 0.35;
          pipe.bloomKernel = p.bloomKernel || 48;
        }
        pipe.imageProcessingEnabled = postOn;
        if (postOn) {
          pipe.imageProcessing.toneMappingEnabled = true;
          pipe.imageProcessing.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
          pipe.imageProcessing.contrast = s.gfx === 'ultra' ? 1.22 : (s.gfx === 'high' ? 1.15 : 1.06);
          pipe.imageProcessing.exposure = s.gfx === 'ultra' ? 1.16 : 1.18;
          pipe.imageProcessing.vignetteEnabled = !!p.vignette;
          if (p.vignette) {
            pipe.imageProcessing.vignetteWeight = s.gfx === 'ultra' ? 1.5 : 0.9;
            pipe.imageProcessing.vignetteColor = new BABYLON.Color4(0, 0, 0, 0.38);
          }
        }
        pipe.sharpenEnabled = postOn && !!p.sharpen;
        if (pipe.sharpenEnabled) {
          pipe.sharpen.edgeAmount = 0.24;
          pipe.sharpen.colorAmount = 0.92;
        }
      }

      // 4. REAL REFLECTIONS, CLEARCOAT & BUMP/NORMAL MAPS
      var reflOn = (s.refl || p.refl) === 'on';
      scene.environmentIntensity = reflOn ? (s.gfx === 'low' ? 0.5 : p.envIntensity || 1.0) : 0;

      this.bumpMaterials.forEach(function (mat) {
        if (reflOn) {
          if (mat._savedBump) mat.bumpTexture = mat._savedBump;
          if (mat._savedMetal) mat.metallicTexture = mat._savedMetal;
        } else {
          mat.bumpTexture = null;
          mat.metallicTexture = null;
        }
      });

      var useClearCoat = reflOn && (s.gfx === 'high' || s.gfx === 'ultra');
      this.carMaterials.forEach(function (mat) {
        if (reflOn) {
          mat.metallic = 0.85;
          mat.roughness = 0.2;
          if (mat._savedRefl) mat.reflectionTexture = mat._savedRefl;
          if (mat.clearCoat) {
            mat.clearCoat.isEnabled = useClearCoat;
            mat.clearCoat.intensity = useClearCoat ? 1.0 : 0;
            mat.clearCoat.roughness = 0.08;
          }
        } else {
          mat.metallic = 0.02;
          mat.roughness = 0.92;
          mat.reflectionTexture = null;
          if (mat.clearCoat) mat.clearCoat.isEnabled = false;
        }
      });

      // 5. DRAW DISTANCE, FOG & ANISOTROPY
      var distMode = s.dist || p.dist;
      if (distMode === 'short') {
        this.cam.maxZ = 155;
        scene.fogDensity = Math.max(p.fogDensity, 0.0095);
      } else if (distMode === 'med') {
        this.cam.maxZ = 360;
        scene.fogDensity = 0.0036;
      } else {
        this.cam.maxZ = s.gfx === 'ultra' ? 1100 : 750;
        scene.fogDensity = s.gfx === 'ultra' ? 0.0011 : 0.0017;
      }

      var aniso = reflOn ? (p.anisotropy || 4) : 1;
      this.textures.forEach(function (t) { t.anisotropicFilteringLevel = aniso; });

      // 6. CROWD & TRAFFIC DENSITY
      if (NEON.world && NEON.world.applyCrowdDensity) {
        NEON.world.applyCrowdDensity(s.crowd || p.crowd);
      }

      // 7. UPDATE HEADLIGHT BEAM & UI BADGE
      if (NEON.vehicles && NEON.vehicles.syncGraphics) {
        NEON.vehicles.syncGraphics(s.gfx, reflOn);
      }

      engine.resize();
      if (NEON.ui && NEON.ui.syncSettingsUI) NEON.ui.syncSettingsUI();
    },

    updateShadowFollow: function (targetPos) {
      if (!this.sun || !this.sun.shadowEnabled || !targetPos) return;
      // Keep shadow frustum centered near player so shadows stay crisp across entire city
      var dir = this.sun.direction;
      this.sun.position.set(
        targetPos.x - dir.x * 75,
        -dir.y * 75 + 20,
        targetPos.z - dir.z * 75
      );
    },

    setRain: function (on) {
      this.rainWanted = !!on;
      if (on && !this.rainPS) {
        if (NEON.settings.gfx === 'low') {
          // Minimal particles on Low
        }
        var count = NEON.settings.gfx === 'low' ? 350 : 1800;
        var ps = new BABYLON.ParticleSystem('rain', count, this.scene);
        ps.particleTexture = new BABYLON.Texture(
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          this.scene
        );
        ps.emitter = new BABYLON.Vector3(0, 26, 0);
        ps.minEmitBox = new BABYLON.Vector3(-48, 0, -48);
        ps.maxEmitBox = new BABYLON.Vector3(48, 0, 48);
        ps.color1 = new BABYLON.Color4(0.72, 0.85, 1, 0.55);
        ps.color2 = new BABYLON.Color4(0.58, 0.72, 0.98, 0.4);
        ps.minSize = 0.05;
        ps.maxSize = 0.13;
        ps.minLifeTime = 0.35;
        ps.maxLifeTime = 0.65;
        ps.emitRate = NEON.settings.gfx === 'low' ? 250 : 1200;
        ps.gravity = new BABYLON.Vector3(0, -62, 0);
        ps.direction1 = new BABYLON.Vector3(-1.2, -9, -1.2);
        ps.direction2 = new BABYLON.Vector3(1.2, -9, 1.2);
        ps.start();
        this.rainPS = ps;
      } else if (!on && this.rainPS) {
        this.rainPS.stop();
        this.rainPS.dispose();
        this.rainPS = null;
      }
      // Wet road reflections when raining on High/Ultra/Med
      if (NEON.world && NEON.world.groundMat) {
        var wet = !!on && NEON.settings.refl === 'on';
        NEON.world.groundMat.roughness = wet ? 0.18 : 0.92;
        NEON.world.groundMat.metallic = wet ? 0.35 : 0.06;
      }
    }
  };
})(window.NEON);
