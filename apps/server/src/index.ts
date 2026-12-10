import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT ?? 1234);
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

// HTTP: Express
const app = express();
app.use(express.json());
app.use('/samples', express.static(path.join(publicDir, 'samples')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// TODO(Day 4): GET /api/stats
// TODO(Day 3): POST /api/generate

// WebSocket: Yjs protocol (handled directly, not by Express)
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const match = url.pathname.match(/^\/ws\/([^/]+)$/);
  if (!match) {
    socket.destroy();
    return;
  }
  const docName = decodeURIComponent(match[1]!);

  wss.handleUpgrade(req, socket, head, (ws) => {
    // TODO(Day 1): attach this connection to the Yjs room for `docName`
    console.log(`[ws] connected: ${docName}`);
    ws.on('close', () => console.log(`[ws] closed: ${docName}`));
  });
});

server.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
});
