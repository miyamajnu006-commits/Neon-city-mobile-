// Optional Lightweight Node.js WebSocket Relay Server for LAN / Dedicated Multiplayer
// Run: node multiplayer-server.js (requires `ws` package: npm install ws)
const http = require('http');

let WebSocketServer;
try {
  ({ WebSocketServer } = require('ws'));
} catch (e) {
  console.error('Missing "ws" package. Install with: npm install ws');
  process.exit(1);
}

const PORT = process.env.PORT || 8090;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Neon Santos Multiplayer Relay OK\n');
});

const wss = new WebSocketServer({ server });
const clients = new Set();

wss.on('connection', (ws) => {
  clients.add(ws);
  ws.on('message', (data) => {
    const str = data.toString();
    for (const c of clients) {
      if (c !== ws && c.readyState === 1) c.send(str);
    }
  });
  ws.on('close', () => {
    clients.delete(ws);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Neon Santos WS Relay listening on ws://0.0.0.0:${PORT}`);
});
