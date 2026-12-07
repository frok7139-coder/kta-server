const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;
const MAX_ROOM = 40;
const MAX_MSG = 16 * 1024;
const MAX_RATE = 60;

const rooms = new Map();

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("KTA server OK. rooms=" + rooms.size + "\n");
});

const wss = new WebSocketServer({ server, maxPayload: MAX_MSG });

wss.on("connection", (ws, req) => {
  let room = "";
  try {
    room = new URL(req.url, "http://x").searchParams.get("room") || "";
  } catch (e) {}
  if (!/^[\w\-\/.]{1,64}$/.test(room)) return ws.close(1008, "bad room");

  let set = rooms.get(room);
  if (!set) rooms.set(room, (set = new Set()));
  if (set.size >= MAX_ROOM) return ws.close(1013, "room full");
  set.add(ws);

  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));

  let cnt = 0, t0 = Date.now();
  ws.on("message", (data, isBinary) => {
    const now = Date.now();
    if (now - t0 > 1000) { t0 = now; cnt = 0; }
    if (++cnt > MAX_RATE) return;
    const msg = isBinary ? data : data.toString();
    for (const c of set) {
      if (c !== ws && c.readyState === 1) c.send(msg);
    }
  });

  ws.on("close", () => {
    set.delete(ws);
    if (!set.size) rooms.delete(room);
  });
  ws.on("error", () => {});
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 25000);

server.listen(PORT, () => console.log("KTA server on :" + PORT));
