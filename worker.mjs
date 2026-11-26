const key = 'storefront/catalog-v1.json';
const customerKey = 'customers.json';
const categories = ['Smartphones', 'Audio', 'Wearables', 'Accessories'];
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g) || [], p => parseInt(p, 16));

function authConfig(env) {
  try {
    const c = JSON.parse(env.SHOP_AUTH_JSON || 'null');
    return c?.secret?.length >= 64 && c.accounts ? c : null;
  } catch {
    return null;
  }
}

async function getSecretKey(secretStr) {
  return crypto.subtle.importKey('raw', encoder.encode(secretStr), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function sessionKey(config) {
  return getSecretKey(config.secret);
}

// Default fallback secret for customer sessions if admin secret not loaded
const FALLBACK_SECRET = 'bismillah-mobiles-customer-auth-secret-key-32bytes-secure-hash-2026';

async function customerSigningKey(config) {
  const s = config?.secret || FALLBACK_SECRET;
  return getSecretKey(s);
}

async function signedIn(request, config) {
  if (!config) return false;
  const cookie = request.headers.get('Cookie') || '';
  const token = cookie.match(/(?:^|;\s*)shop_session=([a-f0-9]+)\.([a-f0-9]{64})(?:;|$)/);
  if (!token || token[1].length > 2048) return false;
  try {
    if (!await crypto.subtle.verify('HMAC', await sessionKey(config), unhex(token[2]), encoder.encode(token[1]))) return false;
    const [email, revision, expires] = JSON.parse(decoder.decode(unhex(token[1])));
    return expires > Date.now() && Object.hasOwn(config.accounts, email) && config.accounts[email].revision === revision;
  } catch {
    return false;
  }
}

async function getCustomerFromSession(request, config, bucket) {
  const cookie = request.headers.get('Cookie') || '';
  const token = cookie.match(/(?:^|;\s*)customer_session=([a-f0-9]+)\.([a-f0-9]{64})(?:;|$)/);
  if (!token || token[1].length > 4096) return null;
  try {
    const keyObj = await customerSigningKey(config);
    if (!await crypto.subtle.verify('HMAC', keyObj, unhex(token[2]), encoder.encode(token[1]))) return null;
    const [id, email, expires] = JSON.parse(decoder.decode(unhex(token[1])));
    if (expires <= Date.now()) return null;
    const customersData = await getCustomers(bucket);
    const customer = customersData.find(c => c.id === id && c.email.toLowerCase() === email.toLowerCase());
    if (!customer) return null;
    return { id: customer.id, name: customer.name, phone: customer.phone, email: customer.email };
  } catch {
    return null;
  }
}

async function makeCustomerSessionToken(customer, config) {
  const keyObj = await customerSigningKey(config);
  const payloadStr = JSON.stringify([customer.id, customer.email, Date.now() + 30 * 24 * 3600 * 1000]);
  const payloadHex = hex(encoder.encode(payloadStr));
  const sig = hex(await crypto.subtle.sign('HMAC', keyObj, encoder.encode(payloadHex)));
  return `${payloadHex}.${sig}`;
}

async function hashPassword(password, saltHex) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const check = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(saltHex), iterations: 100000, hash: 'SHA-256' },
    material,
    256
  );
  return hex(check);
}

async function getCustomers(bucket) {
  const obj = await bucket.get(customerKey);
  if (!obj) return [];
  try {
    const data = await obj.json();
    return Array.isArray(data) ? data : (data.customers || []);
  } catch {
    return [];
  }
}

async function saveCustomers(bucket, customers) {
  await bucket.put(customerKey, JSON.stringify({ customers }));
}

async function login(request, config, url) {
  if (request.method !== 'POST' || request.headers.get('Origin') !== url.origin) return json({ error: 'Request denied.' }, 403);
  if (!config) return json({ error: 'The shop owner must set up the admin account first.' }, 503);
  const fields = await request.formData();
  const email = String(fields.get('email') || '').trim().toLowerCase(), pw = String(fields.get('password') || '');
  if (pw.length > 256 || !Object.hasOwn(config.accounts, email)) return json({ error: 'Email or password is incorrect.' }, 401);
  const account = config.accounts[email];
  const derived = await hashPassword(pw, account.salt);
  if (derived !== account.hash) return json({ error: 'Email or password is incorrect.' }, 401);
  const payload = hex(encoder.encode(JSON.stringify([email, account.revision, Date.now() + 8 * 3600000])));
  const sig = hex(await crypto.subtle.sign('HMAC', await sessionKey(config), encoder.encode(payload)));
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/admin',
      'Cache-Control': 'no-store',
      'Set-Cookie': 'shop_session=' + payload + '.' + sig + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800' + (url.protocol === 'https:' ? '; Secure' : '')
    }
  });
}

const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const response = (body, type, status = 200, headers = {}) =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  });
const json = (value, status = 200, headers = {}) => response(JSON.stringify(value), 'application/json', status, headers);

async function read(bucket) {
  const object = await bucket.get(key);
  return object ? { catalog: await object.json(), version: object.etag } : { catalog: seed, version: 'initial' };
}

function valid(c) {
  const str = (v, max) => typeof v === 'string' && v.length <= max;
  if (!c || !Array.isArray(c.products) || !Array.isArray(c.slides) || !Array.isArray(c.featured) || c.products.length > 1000) return false;
  const ids = new Set();
  for (const p of c.products) {
    if (
      !p ||
      (p.stock !== undefined && !['in', 'out'].includes(p.stock)) ||
      !str(p.id, 80) ||
      !/^[-\w]+$/.test(p.id) ||
      ids.has(p.id) ||
      !str(p.name, 120) ||
      !p.name.trim() ||
      !categories.includes(p.category) ||
      !str(p.detail, 600) ||
      !str(p.tag, 60) ||
      !Number.isFinite(p.price) ||
      p.price < 0 ||
      p.price > 1e8 ||
      typeof p.sample !== 'boolean' ||
      !str(p.img, 2000) ||
      !(
        /^\/media\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|pdf)$/i.test(p.img) ||
        (p.img.startsWith('/assets/') && Object.hasOwn(files, p.img)) ||
        /^https:\/\/[^\s]+$/i.test(p.img)
      )
    )
      return false;
    ids.add(p.id);
  }
  return (
    c.slides.length <= 50 &&
    c.slides.every(s => s && ids.has(s.id) && str(s.title, 90) && s.title.trim()) &&
    c.featured.length === new Set(c.featured).size &&
    c.featured.every(id => ids.has(id))
  );
}

function page(template, c) {
  const safe = c.products.map(p => ({
    ...p,
    stock: p.stock || 'in',
    name: escape(p.name),
    detail: escape(p.detail),
    tag: escape(p.tag),
    img: escape(p.img)
  }));
  const data =
    '<script>const products=' +
    JSON.stringify(safe).replace(/</g, '\\u003c') +
    ';const featuredProducts=' +
    JSON.stringify(c.featured) +
    '.map(id=>products.find(p=>p.id===id)).filter(Boolean);</script>';
  const slides = c.slides.map((s, i) => {
    const p = c.products.find(p => p.id === s.id);
    if (!p) return '';
    return (
      '<article class="feature" ' +
      (i ? 'hidden' : '') +
      '><div class="feature-copy"><span class="offer-label">' +
      (p.sample ? 'Sample offer · ' : '') +
      escape(p.category) +
      (p.stock === 'out' ? ' · Out of stock' : '') +
      '</span><h2>' +
      escape(s.title) +
      '</h2><p>' +
      escape(p.name) +
      ' <strong>₹' +
      p.price.toLocaleString('en-IN') +
      '</strong></p><a class="button primary" href="/shop.html?q=' +
      encodeURIComponent(p.name) +
      '">View product</a></div><div class="feature-art"><img src="' +
      escape(p.img) +
      '" alt="' +
      escape(p.name) +
      '"></div></article>'
    );
  }).filter(Boolean);
  const dots = slides.map((_, i) => '<button class="slide-dot" aria-label="Show slide ' + (i + 1) + '" aria-pressed="' + (i === 0) + '"></button>').join('');
  let html = template
    .replace('<!--CATALOG-->', () => data)
    .replace(
      '<!--SLIDES-->',
      () =>
        slides.length
          ? '<section class="showcase" aria-label="Featured offers">' + slides.join('') + '<div class="slide-controls">' + dots + '</div></section>'
          : ''
    )
    .replace('<!--NOTE-->', '');
  if (!slides.length) html = html.replace('<script src="showcase.js"></script>', '');
  return html;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url),
      route = url.pathname;
    const config = authConfig(env);

    // 1. Admin login & session
    if (route === '/login') return login(request, config, url);
    if (route === '/logout' && request.method === 'POST' && request.headers.get('Origin') === url.origin) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: '/admin',
          'Set-Cookie': 'shop_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
        }
      });
    }

    // 2. Customer Auth endpoints
    if (route === '/api/customer/me') {
      const customer = await getCustomerFromSession(request, config, env.BUCKET);
      return json({ customer });
    }

    if (route === '/api/customer/signup' && request.method === 'POST') {
      if (request.headers.get('Origin') !== url.origin) return json({ error: 'Request denied.' }, 403);
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid data.' }, 400); }
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!name || name.length > 100) return json({ error: 'Please enter your full name (up to 100 characters).' }, 400);
      if (!phone || phone.replace(/\D/g, '').length < 10) return json({ error: 'Please enter a valid 10-digit phone number.' }, 400);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 150) return json({ error: 'Please enter a valid email address.' }, 400);
      if (password.length < 6 || password.length > 256) return json({ error: 'Password must be at least 6 characters.' }, 400);

      const customers = await getCustomers(env.BUCKET);
      if (customers.some(c => c.email.toLowerCase() === email)) {
        return json({ error: 'An account with this email already exists. Please log in instead.' }, 409);
      }
      if (config?.accounts && Object.hasOwn(config.accounts, email)) {
        return json({ error: 'An account with this email already exists. Please log in instead.' }, 409);
      }

      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      const hash = await hashPassword(password, salt);
      const newCustomer = {
        id: crypto.randomUUID(),
        name,
        phone,
        email,
        salt,
        hash,
        createdAt: new Date().toISOString()
      };

      customers.push(newCustomer);
      await saveCustomers(env.BUCKET, customers);

      const token = await makeCustomerSessionToken(newCustomer, config);
      const cookieHeader = `customer_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}${url.protocol === 'https:' ? '; Secure' : ''}`;

      return json(
        { customer: { id: newCustomer.id, name: newCustomer.name, phone: newCustomer.phone, email: newCustomer.email } },
        200,
        { 'Set-Cookie': cookieHeader }
      );
    }

    if ((route === '/api/customer/login' || route === '/api/auth/login') && request.method === 'POST') {
      if (request.headers.get('Origin') !== url.origin) return json({ error: 'Request denied.' }, 403);
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid data.' }, 400); }
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !password) return json({ error: 'Email and password are required.' }, 400);

      // Check if this account is configured as an admin in config.accounts (e.g. shamih1810@gmail.com)
      if (config?.accounts && Object.hasOwn(config.accounts, email)) {
        const account = config.accounts[email];
        const derived = await hashPassword(password, account.salt);
        if (derived !== account.hash) return json({ error: 'Incorrect email or password.' }, 401);

        const payload = hex(encoder.encode(JSON.stringify([email, account.revision, Date.now() + 8 * 3600000])));
        const sig = hex(await crypto.subtle.sign('HMAC', await sessionKey(config), encoder.encode(payload)));
        const cookieHeader = `shop_session=${payload}.${sig}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${url.protocol === 'https:' ? '; Secure' : ''}`;

        return json(
          { role: 'admin', redirect: '/admin' },
          200,
          { 'Set-Cookie': cookieHeader }
        );
      }

      // Check registered customer accounts
      const customers = await getCustomers(env.BUCKET);
      const customer = customers.find(c => c.email.toLowerCase() === email);
      if (!customer) return json({ error: 'Incorrect email or password.' }, 401);

      const hash = await hashPassword(password, customer.salt);
      if (hash !== customer.hash) return json({ error: 'Incorrect email or password.' }, 401);

      const token = await makeCustomerSessionToken(customer, config);
      const cookieHeader = `customer_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}${url.protocol === 'https:' ? '; Secure' : ''}`;

      return json(
        {
          role: 'customer',
          customer: { id: customer.id, name: customer.name, phone: customer.phone, email: customer.email }
        },
        200,
        { 'Set-Cookie': cookieHeader }
      );
    }

    if (route === '/api/customer/logout' && request.method === 'POST') {
      return json({ ok: true }, 200, {
        'Set-Cookie': 'customer_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
      });
    }

    // 3. Cart Price & Stock Verification
    if (route === '/api/cart/verify' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid request data.' }, 400); }
      const items = Array.isArray(body?.items) ? body.items : [];
      const { catalog } = await read(env.BUCKET);
      const changes = [];

      for (const item of items) {
        const prod = catalog.products.find(p => p.id === item.id);
        if (!prod) {
          changes.push({ id: item.id, name: item.name || 'Product', reason: 'removed' });
        } else if (prod.stock === 'out') {
          changes.push({ id: prod.id, name: prod.name, reason: 'out_of_stock', currentStock: 'out' });
        } else if (Number(prod.price) !== Number(item.price)) {
          changes.push({ id: prod.id, name: prod.name, reason: 'price_changed', oldPrice: item.price, newPrice: prod.price });
        }
      }

      return json({
        valid: changes.length === 0,
        changes,
        currentProducts: catalog.products
      });
    }

    // 4. Catalog version
    if (route === '/catalog-version') return json({ version: (await read(env.BUCKET)).version });

    // 5. Protected Admin Routes
    if (
      route === '/admin' ||
      route === '/admin.html' ||
      route === '/api/admin' ||
      route === '/api/admin/customers' ||
      route === '/api/product-image'
    ) {
      if (!config || !(await signedIn(request, config))) {
        if (route === '/admin' || route === '/admin.html') return response(files['/login.html'], 'text/html;charset=utf-8');
        return json({ error: 'Sign in with your shop admin account.' }, 401);
      }

      // Admin customers list (Requirement 7)
      if (route === '/api/admin/customers') {
        const customers = await getCustomers(env.BUCKET);
        const safeCustomers = customers.map(c => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          email: c.email,
          createdAt: c.createdAt
        }));
        return json({ customers: safeCustomers });
      }

      // Product image / PDF upload
      if (route === '/api/product-image') {
        if (request.method !== 'POST' || request.headers.get('Origin') !== url.origin) return json({ error: 'Request denied.' }, 403);
        const len = Number(request.headers.get('Content-Length'));
        if (len && len > 10485760) return json({ error: 'Preview exceeds 10 MB.' }, 413);
        const data = new Uint8Array(await request.arrayBuffer());
        if (data.length > 10485760) return json({ error: 'Preview exceeds 10 MB.' }, 413);

        const isJpg = data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
        const isPng = data.length >= 4 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47;
        const isWebp = data.length >= 12 && data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46;
        const isPdf = data.length >= 4 && data[0] === 0x25 && data[1] === 0x50 && data[2] === 0x44 && data[3] === 0x46;

        if (!isJpg && !isPng && !isWebp && !isPdf) return json({ error: 'Invalid file format. Upload JPG, PNG, WebP or PDF.' }, 400);

        const ext = isPdf ? '.pdf' : isPng ? '.png' : isWebp ? '.webp' : '.jpg';
        const path = '/media/' + crypto.randomUUID() + ext;
        await env.BUCKET.put(path.slice(1), data);
        return json({ path });
      }

      if (route !== '/api/admin') return response(files['/admin.html'], 'text/html;charset=utf-8');
      if (request.method === 'GET') return json(await read(env.BUCKET));
      if (request.method !== 'PUT' || request.headers.get('Origin') !== url.origin) return json({ error: 'Request denied.' }, 403);

      let input;
      try {
        input = await request.json();
      } catch {
        return json({ error: 'Invalid data.' }, 400);
      }
      if (!valid(input?.catalog) || typeof input.version !== 'string') return json({ error: 'Review the product fields and homepage selections.' }, 400);
      const onlyIf = input.version === 'initial' ? { etagDoesNotMatch: '*' } : { etagMatches: input.version };
      const saved = await env.BUCKET.put(key, JSON.stringify(input.catalog), { onlyIf });
      return saved ? json({ version: saved.etag }) : json({ error: 'Another edit was saved first. Reload to view the latest version.' }, 409);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') return response('Method not allowed', 'text/plain', 405);

    // 6. Serving media files
    if (/^\/media\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|pdf)$/i.test(route)) {
      const mediaFile = await env.BUCKET.get(route.slice(1));
      if (!mediaFile) return response('Missing file', 'text/plain', 404);
      const ext = route.split('.').pop().toLowerCase();
      const mime = ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      return response(mediaFile.body, mime);
    }

    // 7. Static and page serving
    const name = route === '/' ? '/index.html' : route;
    if (!Object.hasOwn(files, name)) return response('Not found', 'text/plain', 404);

    if (name.endsWith('.html')) {
      const state = await read(env.BUCKET);
      return response(
        page(files[name], state.catalog).replace('</body>', '<script src="/sync.js" data-version="' + escape(state.version) + '"></script></body>'),
        'text/html;charset=utf-8'
      );
    }

    if (name.endsWith('.png')) return response(Uint8Array.from(atob(files[name]), c => c.charCodeAt(0)), 'image/png');
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return response(Uint8Array.from(atob(files[name]), c => c.charCodeAt(0)), 'image/jpeg');
    if (name.endsWith('.webp')) return response(Uint8Array.from(atob(files[name]), c => c.charCodeAt(0)), 'image/webp');
    if (name.endsWith('.pdf')) return response(Uint8Array.from(atob(files[name]), c => c.charCodeAt(0)), 'application/pdf');

    const types = {
      mjs: 'text/javascript',
      webmanifest: 'application/manifest+json',
      js: 'text/javascript',
      css: 'text/css',
      svg: 'image/svg+xml'
    };
    return response(files[name], types[name.split('.').pop()] || 'text/plain');
  }
};
