// Local harness (not deployed: only api/ becomes functions).
//   node dev.mjs            -> http://localhost:3939/api/sky?theme=night&at=2026-12-20T14:00:00Z
//   node dev.mjs --snap DIR -> writes sky SVGs for a day of fake times into DIR (offline: mock=1)
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import handler from './api/sky.js';

function call(path) {
  return new Promise(resolve => {
    const headers = {};
    const res = {
      statusCode: 0,
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
      end: body => resolve({ status: res.statusCode, headers, body }),
    };
    handler({ url: path, method: 'GET', headers: {} }, res);
  });
}

const i = process.argv.indexOf('--snap');
if (i > 0) {
  const dir = process.argv[i + 1] ?? 'snaps';
  mkdirSync(dir, { recursive: true });
  const times = { dawn: '2026-12-20T02:35:00Z', sunrise: '2026-12-20T03:15:00Z', noon: '2026-12-20T08:20:00Z', golden: '2026-12-20T13:05:00Z', dusk: '2026-12-20T13:50:00Z', night: '2026-12-20T17:47:00Z', summer: '2026-06-21T08:20:00Z' };
  for (const [name, at] of Object.entries(times)) for (const theme of ['day', 'night']) {
    const r = await call(`/api/sky?theme=${theme}&at=${at}&mock=1`);
    writeFileSync(`${dir}/${name}-${theme}.svg`, r.body);
    console.log(name, theme, r.status, r.headers['content-type'], `${(r.body.length / 1024).toFixed(1)}KB`);
  }
  const bad = await call('/api/sky?theme=<script>&at=nonsense&mock=1');
  console.log('bad params', bad.status, bad.body.includes('<script>') ? 'REFLECTED!' : 'not reflected');
} else {
  createServer((req, res) => (req.url.startsWith('/api/sky') ? handler(req, res) : (res.statusCode = 404, res.end())))
    .listen(3939, () => console.log('http://localhost:3939/api/sky?theme=night'));
}
