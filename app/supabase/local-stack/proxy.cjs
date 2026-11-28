// เกตเวย์แบบ Supabase: /auth/v1 → GoTrue · /rest/v1 → PostgREST · /realtime/v1 → Realtime
const http = require('http'), net = require('net');
const routes = [['/auth/v1', 9999], ['/rest/v1', 3000], ['/realtime/v1', 4000]];
const host = process.env.UP || '127.0.0.1';
const pick = url => { for (const [p, port] of routes) if (url.startsWith(p)) { const rest = url.slice(p.length) || '/'; const rt = p === '/realtime/v1'; return { port, path: rt ? '/socket' + rest : rest, rt }; } return null; };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const srv = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const r = pick(req.url); if (!r) { res.writeHead(404, cors); return res.end(); }
  const headers = { ...req.headers, host: r.rt ? 'realtime-dev.local' : `${host}:${r.port}` };
  const up = http.request({ host, port: r.port, path: r.path, method: req.method, headers }, u => { res.writeHead(u.statusCode, { ...u.headers, ...cors }); u.pipe(res); });
  up.on('error', e => { res.writeHead(502, cors); res.end(String(e)); });
  req.pipe(up);
});
srv.on('upgrade', (req, sock, head) => {
  const r = pick(req.url); if (!r) return sock.destroy();
  const up = net.connect(r.port, host, () => {
    const lines = [`${req.method} ${r.path} HTTP/1.1`, ...Object.entries({ ...req.headers, host: 'realtime-dev.local' }).map(([k, v]) => `${k}: ${v}`), '', ''];
    up.write(lines.join('\r\n')); if (head?.length) up.write(head); up.pipe(sock); sock.pipe(up);
  });
  up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy());
});
srv.listen(54321, () => console.log('gateway on :54321'));
