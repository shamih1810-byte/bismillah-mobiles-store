import './build.mjs';
const {default:worker} = await import('./dist/server/index.js');
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const origin = 'http://localhost:4173';
const allowedHosts = new Set(['localhost:4173', '127.0.0.1:4173']);
const allowedOrigins = new Set(['http://localhost:4173', 'http://127.0.0.1:4173']);

function resolvePath(key) {
  if (key?.startsWith('media/')) return path.join('.local', key);
  if (key === 'storefront/catalog-v1.json' || key === 'catalog.json') return path.join('.local', 'catalog.json');
  if (key === 'customers.json') return path.join('.local', 'customers.json');
  return path.join('.local', key);
}

const bucket = {
  get(key) {
    const p = resolvePath(key);
    if (key?.startsWith('media/')) {
      return fs.existsSync(p) ? { body: fs.readFileSync(p) } : null;
    }
    if (!fs.existsSync(p)) return null;
    const data = fs.readFileSync(p, 'utf8');
    return {
      etag: createHash('sha256').update(data).digest('hex'),
      json: () => JSON.parse(data),
      text: () => data
    };
  },
  put(key, value, {onlyIf} = {}) {
    const p = resolvePath(key);
    if (key?.startsWith('media/')) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, value);
      return { body: value };
    }
    const prev = this.get(key);
    if (onlyIf?.etagDoesNotMatch && prev || onlyIf?.etagMatches && prev?.etag !== onlyIf.etagMatches) {
      return null;
    }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p + '.tmp', value);
    fs.renameSync(p + '.tmp', p);
    return this.get(key);
  }
};

const server = http.createServer(async (req, res) => {
  try {
    const reqHost = req.headers.host;
    const reqOrigin = req.headers.origin;
    if (reqHost && !allowedHosts.has(reqHost)) {
      res.writeHead(403).end('Forbidden host');
      return;
    }
    if (reqOrigin && !allowedOrigins.has(reqOrigin)) {
      res.writeHead(403).end('Forbidden origin');
      return;
    }

    const headers = new Headers();
    for (const [name, val] of Object.entries(req.headers)) {
      if (val !== undefined) {
        headers.set(name, Array.isArray(val) ? val.join(', ') : String(val));
      }
    }

    const parts = [];
    for await (const part of req) parts.push(part);
    const body = parts.length ? Buffer.concat(parts) : undefined;

    const requestUrl = new URL(req.url, origin);
    const request = new Request(requestUrl, {
      method: req.method,
      headers,
      body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body
    });

    const env = {
      BUCKET: bucket,
      SHOP_AUTH_JSON: process.env.SHOP_AUTH_JSON || (fs.existsSync('.local/auth.json') ? fs.readFileSync('.local/auth.json', 'utf8') : '')
    };

    const result = await worker.fetch(request, env);
    const resHeaders = Object.fromEntries(result.headers);
    res.writeHead(result.status, resHeaders);
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (err) {
    console.error('Server error:', err);
    res.writeHead(500).end('Local preview error');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('\n[Error] Port 4173 is already in use by another process.');
    console.error('If another terminal or background process is running, stop it first before starting.\n');
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});

server.listen(4173, '127.0.0.1', () => {
  console.log('Bismillah Mobiles: http://localhost:4173');
});
