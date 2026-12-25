// === MODULE 7: MULTIPLAYER (PEERJS HOST-RELAY + BROADCASTCHANNEL + WEBSOCKET) ===
(function (NEON) {
  'use strict';

  var MY_ID = 'p_' + Math.random().toString(36).slice(2, 9);

  NEON.mp = {
    myId: MY_ID,
    mode: 'none', // none | host | client | local | ws
    roomCode: '',
    peer: null,
    hostConn: null,
    hostPeers: {}, // peerId -> { conn, id, name }
    bc: null,
    ws: null,
    remotes: {},   // playerId -> { id, name, root, humanMesh, carMesh, bikeMesh, tagMesh, targetPos, targetYaw, mode, animT, lastSeen }
    lastSend: 0,
    chatTimer: 0,

    _setStatus: function (msg) {
      var el = document.getElementById('p5status');
      if (el) el.textContent = msg;
    },

    _updateRosterUI: function () {
      var listEl = document.getElementById('mpPlayers');
      var badge = document.getElementById('mpCountBadge');
      var pill = document.getElementById('mpPill');
      var keys = Object.keys(this.remotes);
      var total = 1 + keys.length;
      if (badge) badge.textContent = this.mode === 'none' ? 'SOLO' : (total + ' ONLINE');
      if (pill) {
        if (this.mode === 'none') {
          pill.style.display = 'none';
        } else {
          pill.style.display = 'block';
          pill.textContent = (this.roomCode ? ('ROOM ' + this.roomCode + ' · ') : 'LOCAL · ') + total + 'P';
        }
      }
      if (listEl) {
        var names = ['<b>' + this._esc(NEON.settings.playerName || 'You') + '</b> (You)'];
        var self = this;
        keys.forEach(function (k) {
          var r = self.remotes[k];
          names.push(self._esc(r.name || 'Friend') + ' [' + (r.mode || 'foot').toUpperCase() + ']');
        });
        listEl.innerHTML = 'Room Players (' + total + '):<br>' + names.join(' &middot; ');
      }
    },

    _esc: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },

    _createNameTag: function (name, parent) {
      var scene = NEON.gfx.scene;
      var plane = BABYLON.MeshBuilder.CreatePlane('tag_' + name, { width: 2.6, height: 0.65 }, scene);
      plane.parent = parent;
      plane.position.y = 2.45;
      plane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
      plane.isPickable = false;

      var dt = new BABYLON.DynamicTexture('tagTex_' + Math.random(), { width: 256, height: 64 }, scene, false);
      dt.hasAlpha = true;
      var ctx = dt.getContext();
      ctx.clearRect(0, 0, 256, 64);
      ctx.fillStyle = 'rgba(8, 15, 28, 0.78)';
      ctx.fillRect(10, 10, 236, 44);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, 236, 44);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name.slice(0, 14), 128, 32);
      dt.update();

      var mat = new BABYLON.StandardMaterial('tagMat_' + Math.random(), scene);
      mat.diffuseTexture = dt;
      mat.emissiveTexture = dt;
      mat.opacityTexture = dt;
      mat.disableLighting = true;
      mat.backFaceCulling = false;
      plane.material = mat;
      return plane;
    },

    _ensureRemote: function (id, name, vehColor) {
      if (this.remotes[id]) {
        if (name && this.remotes[id].name !== name) {
          this.remotes[id].name = name;
          if (this.remotes[id].tagMesh) this.remotes[id].tagMesh.dispose();
          this.remotes[id].tagMesh = this._createNameTag(name, this.remotes[id].root);
        }
        return this.remotes[id];
      }

      var scene = NEON.gfx.scene;
      var root = new BABYLON.TransformNode('remote_' + id, scene);

      // 1. Human representation
      var humanNode = new BABYLON.TransformNode('rh_' + id, scene);
      humanNode.parent = root;
      if (window.LPC_MODELS && (window.LPC_MODELS.soldier || window.LPC_MODELS.frank || window.LPC_MODELS.human)) {
        var hm = NEON.world.buildModel(
          window.LPC_MODELS.soldier || window.LPC_MODELS.frank || window.LPC_MODELS.human,
          [0.35, 0.85, 1.0]
        );
        hm.parent = humanNode;
        hm.rotation.y = Math.PI;
      } else {
        var cap = BABYLON.MeshBuilder.CreateCapsule('rcap_' + id, { height: 1.75, radius: 0.35 }, scene);
        cap.parent = humanNode;
        cap.position.y = 0.88;
        var rm = new BABYLON.PBRMaterial('rm_' + id, scene);
        rm.albedoColor = new BABYLON.Color3(0.2, 0.8, 1.0);
        rm.emissiveColor = new BABYLON.Color3(0.05, 0.25, 0.4);
        cap.material = rm;
      }

      // 2. Car representation
      var carNode = new BABYLON.TransformNode('rcar_' + id, scene);
      carNode.parent = root;
      var cBody = BABYLON.MeshBuilder.CreateBox('rcb_' + id, { width: 2.0, height: 0.62, depth: 4.2 }, scene);
      cBody.parent = carNode;
      cBody.position.y = 0.72;
      var cMat = new BABYLON.PBRMaterial('rcmat_' + id, scene);
      var col = vehColor || [0.2, 0.7, 1.0];
      cMat.albedoColor = new BABYLON.Color3(col[0], col[1], col[2]);
      cMat.metallic = 0.8;
      cMat.roughness = 0.24;
      cBody.material = cMat;
      var cCab = BABYLON.MeshBuilder.CreateBox('rcc_' + id, { width: 1.76, height: 0.58, depth: 1.95 }, scene);
      cCab.parent = carNode;
      cCab.position.set(0, 1.28, -0.18);
      cCab.material = NEON.vehicles.glassMat;
      carNode.setEnabled(false);

      // 3. Bike representation
      var bikeNode = new BABYLON.TransformNode('rbike_' + id, scene);
      bikeNode.parent = root;
      if (window.LPC_MODELS && window.LPC_MODELS.bike) {
        var bm = NEON.world.buildModel(window.LPC_MODELS.bike, [0.35, 0.9, 1.0]);
        bm.parent = bikeNode;
        bm.position.y = 0.42;
        bm.rotation.y = Math.PI / 2;
      } else {
        var bb = BABYLON.MeshBuilder.CreateBox('rbb_' + id, { width: 0.55, height: 0.85, depth: 1.9 }, scene);
        bb.parent = bikeNode;
        bb.position.y = 0.52;
      }
      bikeNode.setEnabled(false);

      var tagMesh = this._createNameTag(name || 'Friend', root);

      var obj = {
        id: id,
        name: name || 'Friend',
        root: root,
        humanNode: humanNode,
        carNode: carNode,
        carMat: cMat,
        bikeNode: bikeNode,
        tagMesh: tagMesh,
        targetPos: new BABYLON.Vector3(12, 0, 44),
        targetYaw: 0,
        mode: 'foot',
        speed: 0,
        animT: 0,
        lastSeen: Date.now()
      };
      this.remotes[id] = obj;
      this._updateRosterUI();
      return obj;
    },

    _removeRemote: function (id) {
      var r = this.remotes[id];
      if (!r) return;
      try { r.root.dispose(); } catch (e) { }
      delete this.remotes[id];
      this._updateRosterUI();
    },

    _handlePacket: function (pkt, fromPeerConn) {
      if (!pkt || !pkt.id || pkt.id === MY_ID) return;

      // Host relays incoming packets to all other connected clients
      if (this.mode === 'host' && fromPeerConn) {
        var self = this;
        Object.keys(this.hostPeers).forEach(function (pid) {
          var p = self.hostPeers[pid];
          if (p && p.conn && p.conn !== fromPeerConn && p.conn.open) {
            try { p.conn.send(pkt); } catch (e) { }
          }
        });
      }

      if (pkt.t === 'state') {
        var r = this._ensureRemote(pkt.id, pkt.name, pkt.vc);
        r.targetPos.set(pkt.x || 0, pkt.y || 0, pkt.z || 0);
        r.targetYaw = pkt.r || 0;
        r.speed = pkt.sp || 0;
        r.lastSeen = Date.now();

        if (r.mode !== pkt.m) {
          r.mode = pkt.m || 'foot';
          r.humanNode.setEnabled(r.mode === 'foot' || r.mode === 'bike');
          r.carNode.setEnabled(r.mode === 'car');
          r.bikeNode.setEnabled(r.mode === 'bike');
          r.humanNode.position.y = r.mode === 'bike' ? 0.42 : 0;
          r.tagMesh.position.y = r.mode === 'car' ? 2.6 : 2.45;
        }
        if (pkt.vc && r.carMat) {
          r.carMat.albedoColor.set(pkt.vc[0], pkt.vc[1], pkt.vc[2]);
        }
      } else if (pkt.t === 'chat') {
        this._showChat(pkt.name || 'Friend', pkt.msg || '');
      } else if (pkt.t === 'horn') {
        NEON.audio.horn(!!pkt.bike);
      } else if (pkt.t === 'leave') {
        this._removeRemote(pkt.id);
      }
    },

    _showChat: function (name, msg) {
      var el = document.getElementById('mpChatToast');
      if (!el) return;
      el.textContent = name + ': ' + msg;
      el.style.opacity = '1';
      this.chatTimer = 4.0;
    },

    _disconnectAll: function () {
      try { if (this.hostConn) this.hostConn.close(); } catch (e) { }
      try {
        var self = this;
        Object.keys(this.hostPeers).forEach(function (k) {
          try { self.hostPeers[k].conn.close(); } catch (e) { }
        });
      } catch (e) { }
      this.hostPeers = {};
      this.hostConn = null;
      try { if (this.peer) this.peer.destroy(); } catch (e) { }
      this.peer = null;
      try { if (this.bc) this.bc.close(); } catch (e) { }
      this.bc = null;
      try { if (this.ws) this.ws.close(); } catch (e) { }
      this.ws = null;
      this.mode = 'none';
      this.roomCode = '';
      var self2 = this;
      Object.keys(this.remotes).forEach(function (id) { self2._removeRemote(id); });
      this._updateRosterUI();
    },

    hostRoom: function () {
      if (typeof Peer === 'undefined') {
        this._setStatus('PeerJS unavailable — try Local Tab or WS mode');
        return;
      }
      this._disconnectAll();
      var code = String(Math.floor(10000 + Math.random() * 90000));
      var codeEl = document.getElementById('p5code');
      if (codeEl) codeEl.value = code;
      this.mode = 'host';
      this.roomCode = code;
      this._setStatus('Creating room ' + code + '...');

      var self = this;
      var peer = new Peer('neonsantos_' + code, { debug: 0 });
      this.peer = peer;

      peer.on('open', function () {
        self._setStatus('HOST LIVE! Share code: ' + code);
        NEON.ui.toast('Room Code: ' + code);
        self._updateRosterUI();
      });

      peer.on('connection', function (conn) {
        self.hostPeers[conn.peer] = { conn: conn };
        conn.on('open', function () {
          self._setStatus('Friend joined room ' + code + '!');
          NEON.ui.toast('Friend joined room!');
        });
        conn.on('data', function (d) { self._handlePacket(d, conn); });
        conn.on('close', function () {
          delete self.hostPeers[conn.peer];
          self._updateRosterUI();
        });
      });

      peer.on('error', function (err) {
        self._setStatus('Error: ' + (err && err.type ? err.type : 'Network'));
      });
    },

    joinRoom: function (code) {
      code = (code || '').trim();
      if (code.length !== 5) {
        this._setStatus('Enter valid 5-digit room code');
        return;
      }
      if (typeof Peer === 'undefined') {
        this._setStatus('PeerJS unavailable');
        return;
      }
      this._disconnectAll();
      this.mode = 'client';
      this.roomCode = code;
      this._setStatus('Connecting to room ' + code + '...');

      var self = this;
      var peer = new Peer({ debug: 0 });
      this.peer = peer;

      peer.on('open', function () {
        var conn = peer.connect('neonsantos_' + code, { reliable: true });
        self.hostConn = conn;
        conn.on('open', function () {
          self._setStatus('CONNECTED to room ' + code + '!');
          NEON.ui.toast('Connected to room ' + code + '!');
          self._updateRosterUI();
        });
        conn.on('data', function (d) { self._handlePacket(d, null); });
        conn.on('close', function () {
          self._setStatus('Disconnected from host');
          self.mode = 'none';
          self._updateRosterUI();
        });
      });

      peer.on('error', function (err) {
        self._setStatus('Connection error: ' + (err && err.type ? err.type : 'Not found'));
      });
    },

    startLocalBroadcast: function () {
      if (typeof BroadcastChannel === 'undefined') {
        this._setStatus('BroadcastChannel not supported');
        return;
      }
      this._disconnectAll();
      this.mode = 'local';
      this.roomCode = 'LOCAL';
      var self = this;
      var bc = new BroadcastChannel('neon_santos_local_room');
      bc.onmessage = function (ev) { self._handlePacket(ev.data, null); };
      this.bc = bc;
      this._setStatus('LOCAL MULTI-TAB ACTIVE! Open another tab to play together.');
      NEON.ui.toast('Local Tab Multiplayer active!');
      this._updateRosterUI();
    },

    connectWS: function (url) {
      url = (url || '').trim();
      if (!url) { this._setStatus('Enter ws:// server URL'); return; }
      this._disconnectAll();
      this.mode = 'ws';
      this.roomCode = 'WS';
      var self = this;
      try {
        var ws = new WebSocket(url);
        this.ws = ws;
        ws.onopen = function () {
          self._setStatus('Connected to WebSocket Server!');
          NEON.ui.toast('Server connected!');
          self._updateRosterUI();
        };
        ws.onmessage = function (ev) {
          try { self._handlePacket(JSON.parse(ev.data), null); } catch (e) { }
        };
        ws.onclose = function () {
          self._setStatus('WebSocket disconnected');
          self.mode = 'none';
          self._updateRosterUI();
        };
        ws.onerror = function () {
          self._setStatus('WebSocket error — check server URL');
        };
      } catch (e) {
        this._setStatus('WS error: ' + e.message);
      }
    },

    _broadcastPacket: function (pkt) {
      if (this.mode === 'host') {
        var self = this;
        Object.keys(this.hostPeers).forEach(function (pid) {
          var p = self.hostPeers[pid];
          if (p && p.conn && p.conn.open) {
            try { p.conn.send(pkt); } catch (e) { }
          }
        });
      } else if (this.mode === 'client' && this.hostConn && this.hostConn.open) {
        try { this.hostConn.send(pkt); } catch (e) { }
      } else if (this.mode === 'local' && this.bc) {
        try { this.bc.postMessage(pkt); } catch (e) { }
      } else if (this.mode === 'ws' && this.ws && this.ws.readyState === 1) {
        try { this.ws.send(JSON.stringify(pkt)); } catch (e) { }
      }
    },

    sendChat: function (msg) {
      msg = (msg || '').trim();
      if (!msg) return;
      var name = NEON.settings.playerName || 'Player';
      this._showChat(name + ' (You)', msg);
      this._broadcastPacket({ t: 'chat', id: MY_ID, name: name, msg: msg });
    },

    sendHorn: function (isBike) {
      if (this.mode !== 'none') {
        this._broadcastPacket({ t: 'horn', id: MY_ID, bike: !!isBike });
      }
    },

    update: function (dt) {
      if (this.chatTimer > 0) {
        this.chatTimer -= dt;
        if (this.chatTimer <= 0) {
          var el = document.getElementById('mpChatToast');
          if (el) el.style.opacity = '0';
        }
      }

      var now = Date.now();
      // Send local state at ~15 Hz
      if (this.mode !== 'none' && now - this.lastSend > 66) {
        this.lastSend = now;
        var car = NEON.state.inCar;
        var pos = car ? car.root.position : NEON.player.root.position;
        var yaw = car ? car.yaw : NEON.state.playerYaw;
        var m = car ? (car.bike ? 'bike' : 'car') : 'foot';
        this._broadcastPacket({
          t: 'state',
          id: MY_ID,
          name: NEON.settings.playerName || 'Player',
          x: +pos.x.toFixed(2),
          y: +pos.y.toFixed(2),
          z: +pos.z.toFixed(2),
          r: +yaw.toFixed(3),
          sp: car ? +car.speed.toFixed(1) : 0,
          m: m,
          vc: car ? car.colorArr : null
        });
      }

      // Smoothly interpolate all remote players
      var self = this;
      Object.keys(this.remotes).forEach(function (id) {
        var r = self.remotes[id];
        if (now - r.lastSeen > 8000) {
          self._removeRemote(id);
          return;
        }
        r.root.position = BABYLON.Vector3.Lerp(r.root.position, r.targetPos, Math.min(1, 12 * dt));
        var diff = ((r.targetYaw - r.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        r.root.rotation.y += diff * Math.min(1, 12 * dt);

        if (r.mode === 'foot') {
          var distToTgt = BABYLON.Vector3.Distance(r.root.position, r.targetPos);
          if (distToTgt > 0.12) {
            r.animT += dt * 10;
            r.humanNode.position.y = Math.abs(Math.sin(r.animT)) * 0.08;
          } else {
            r.humanNode.position.y = 0;
          }
        }
      });
    }
  };
})(window.NEON);
