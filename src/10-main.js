// === MODULE 10: BOOT, SINGLE RENDER LOOP & CAMERA FOLLOW ===
(function (NEON) {
  'use strict';

  function boot() {
    NEON.gfx.init();
    NEON.world.init();
    NEON.vehicles.init();
    NEON.player.init();
    NEON.missions.init();
    NEON.ui.init();

    // Load saved progress if any
    NEON.loadGame();

    // Apply initial graphics & mobile control mode
    NEON.gfx.applyGraphics();
    NEON.ui.syncDriveModeUI();

    var gfx = NEON.gfx;
    var scene = gfx.scene;
    var engine = gfx.engine;
    var cam = gfx.cam;
    var menuAngle = 0;

    // Single unified per-frame loop (no triple updates!)
    scene.onBeforeRenderObservable.add(function () {
      if (NEON.state.paused) return;
      var dt = Math.min(0.05, engine.getDeltaTime() / 1000);

      // Menu Flyover Preview behind Main Menu
      if (!NEON.state.gameStarted) {
        menuAngle += dt * 0.16;
        cam.position.set(Math.sin(menuAngle) * 48, 22, Math.cos(menuAngle) * 48 - 10);
        cam.setTarget(new BABYLON.Vector3(0, 4, -10));
        NEON.world.updateDayNight(dt * 0.4);
        NEON.vehicles.updateTraffic(dt);
        NEON.mp.update(dt);
        return;
      }

      var ui = NEON.ui;
      var keys = ui.keys;
      var inCar = NEON.state.inCar;

      // Gather inputs cleanly (independent steering + throttle + stick + keyboard + gyro)
      var jx = ui.input.x;
      var jy = ui.input.y;

      var steer = 0;
      if (NEON.settings.steer === 'stick') steer = jx;
      else if (NEON.settings.steer === 'gyro' && ui.gyroActive) steer = ui.gyroSteer;
      if (ui.steerLeft) steer -= 1;
      if (ui.steerRight) steer += 1;
      if (keys['a'] || keys['arrowleft']) steer -= 1;
      if (keys['d'] || keys['arrowright']) steer += 1;
      steer = Math.max(-1, Math.min(1, steer));

      var throttle = 0;
      if (NEON.settings.steer === 'stick' && Math.abs(jy) > 0.05) throttle = jy;
      if (ui.gasHeld) throttle += 1;
      if (ui.brakeHeld) throttle -= 1;
      if (keys['w'] || keys['arrowup']) throttle += 1;
      if (keys['s'] || keys['arrowdown']) throttle -= 1;
      throttle = Math.max(-1, Math.min(1, throttle));

      var footX = jx, footY = jy;
      if (keys['a'] || keys['arrowleft']) footX -= 1;
      if (keys['d'] || keys['arrowright']) footX += 1;
      if (keys['w'] || keys['arrowup']) footY += 1;
      if (keys['s'] || keys['arrowdown']) footY -= 1;
      footX = Math.max(-1, Math.min(1, footX));
      footY = Math.max(-1, Math.min(1, footY));

      var sprintHeld = ui.sprintHeld || !!keys['shift'];

      if (inCar) {
        NEON.vehicles.updateActive(dt, steer, throttle, ui.nitroTimer > 0);
        if (NEON.settings.autocam === 'on' && !ui.dragging) {
          var diff = ((inCar.yaw - NEON.state.camYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          NEON.state.camYaw += diff * Math.min(1, 2.2 * dt);
        }
      } else {
        NEON.player.updateOnFoot(dt, footX, footY, sprintHeld);
      }

      NEON.vehicles.updateTraffic(dt);

      var pp = inCar ? inCar.root.position : NEON.player.root.position;
      NEON.world.updateDayNight(dt);
      NEON.world.update(dt, pp, inCar);
      NEON.missions.update(dt, pp);
      NEON.police.update(dt, pp);
      NEON.mp.update(dt);
      NEON.ui.updatePromptsAndHUD(dt);
      gfx.updateShadowFollow(pp);

      // Smooth GTA third-person chase camera
      var camDist = inCar ? (inCar.bike ? 8.5 : 11.5) : 6.4;
      var camHeightOff = inCar ? 1.4 : 1.5;
      var camYaw = NEON.state.camYaw;
      var camPitch = NEON.state.camPitch;
      var back = new BABYLON.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw)).scale(-camDist * Math.cos(camPitch));
      var want = pp.add(new BABYLON.Vector3(back.x, camDist * Math.sin(camPitch) + camHeightOff, back.z));
      cam.position = BABYLON.Vector3.Lerp(cam.position, want, Math.min(1, 9 * dt));
      cam.setTarget(pp.add(new BABYLON.Vector3(0, 1.35, 0)));
    });

    // Live FPS readout (both HUD + Settings panel!)
    var fpsEl = document.getElementById('fps');
    var specEl = document.getElementById('liveSpec');
    setInterval(function () {
      var fps = Math.round(engine.getFps());
      if (fpsEl) fpsEl.textContent = fps + ' fps';
      if (specEl) {
        var cw = engine.getRenderWidth();
        var ch = engine.getRenderHeight();
        specEl.textContent = (NEON.settings.gfx || 'high').toUpperCase() + ' · ' + cw + 'x' + ch + ' · ' + fps + ' FPS';
      }
    }, 500);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) engine.stopRenderLoop();
      else engine.runRenderLoop(function () { try { scene.render(); } catch (e) { } });
    });

    engine.runRenderLoop(function () { try { scene.render(); } catch (e) { } });
    window.addEventListener('resize', function () { engine.resize(); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.NEON);
