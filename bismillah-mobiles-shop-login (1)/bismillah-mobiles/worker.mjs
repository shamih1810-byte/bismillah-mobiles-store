const key = 'storefront/catalog-v1.json';
const categories = ['Smartphones','Audio','Wearables','Accessories'];
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],p=>parseInt(p,16));
function authConfig(env){try{const c=JSON.parse(env.SHOP_AUTH_JSON||'null');return c?.secret?.length>=64&&c.accounts?c:null;}catch{return null;}}
async function sessionKey(config){return crypto.subtle.importKey('raw',encoder.encode(config.secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function signedIn(request,config){
  const cookie=request.headers.get('Cookie')||'';
  const token=cookie.match(/(?:^|;\s*)shop_session=([a-f0-9]+)\.([a-f0-9]{64})(?:;|$)/);
  if(!token||token[1].length>2048)return false;
  if(!await crypto.subtle.verify('HMAC',await sessionKey(config),unhex(token[2]),encoder.encode(token[1])))return false;
  try{const [email,revision,expires]=JSON.parse(new TextDecoder().decode(unhex(token[1])));return expires>Date.now()&&Object.hasOwn(config.accounts,email)&&config.accounts[email].revision===revision;}catch{return false;}
}
async function login(request,config,url){
  if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return json({error:'Request denied.'},403);
  if(!config)return json({error:'The shop owner must set up the admin account first.'},503);
  const fields=await request.formData();
  const email=String(fields.get('email')||'').trim().toLowerCase(),pw=String(fields.get('password')||'');
  if(pw.length>256||!Object.hasOwn(config.accounts,email))return json({error:'Email or password is incorrect.'},401);
  const account=config.accounts[email];
  const material=await crypto.subtle.importKey('raw',encoder.encode(pw),'PBKDF2',false,['deriveBits']);
  const check=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(account.salt),iterations:100000,hash:'SHA-256'},material,256);
  if(hex(check)!==account.hash)return json({error:'Email or password is incorrect.'},401);
  const payload=hex(encoder.encode(JSON.stringify([email,account.revision,Date.now()+8*3600000])));
  const sig=hex(await crypto.subtle.sign('HMAC',await sessionKey(config),encoder.encode(payload)));
  return new Response(null,{status:303,headers:{Location:'/admin','Cache-Control':'no-store','Set-Cookie':'shop_session='+payload+'.'+sig+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+(url.protocol==='https:'?'; Secure':'')}});
}

const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const response = (body,type,status=200) => new Response(body,{status,headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const json = (value,status) => response(JSON.stringify(value),'application/json',status);
async function read(bucket) {
  const object = await bucket.get(key);
  return object ? {catalog:await object.json(),version:object.etag} : {catalog:seed,version:'initial'};
}
function valid(c) {
  const str=(v,max)=>typeof v==='string' && v.length<=max;
  if (!c || !Array.isArray(c.products)||!Array.isArray(c.slides)||!Array.isArray(c.featured)||c.products.length>1000) return false;
  const ids=new Set();
  for(const p of c.products) {
    if(!p || (p.stock!==undefined && !['in','out'].includes(p.stock)) || !str(p.id,80)||!/^[-\w]+$/.test(p.id)||ids.has(p.id)||!str(p.name,120)||!p.name.trim()||!categories.includes(p.category)||!str(p.detail,600)||!str(p.tag,60)||!Number.isFinite(p.price)||p.price<0||p.price>1e8||typeof p.sample!=='boolean'||!str(p.img,2000)||!(/^\/media\/[a-f0-9-]{36}\.jpg$/.test(p.img)||p.img.startsWith('/assets/')&&Object.hasOwn(files,p.img)||/^https:\/\/[^\s]+$/i.test(p.img))) return false;
    ids.add(p.id);
  }
  return c.slides.length<=50 && c.slides.every(s=>s && ids.has(s.id)&&str(s.title,90)&&s.title.trim()) && c.featured.length===new Set(c.featured).size && c.featured.every(id=>ids.has(id));
}
function page(template,c) {
  const safe=c.products.map(p=>({...p,name:escape(p.name),detail:escape(p.detail),tag:escape(p.tag),img:escape(p.img)}));
  const data='<script>const products='+JSON.stringify(safe).replace(/</g,'\\u003c')+';const featuredProducts='+JSON.stringify(c.featured)+'.map(id=>products.find(p=>p.id===id));</script>';
  const slides=c.slides.map((s,i)=>{
    const p=c.products.find(p=>p.id===s.id);
    return '<article class="feature" '+(i?'hidden':'')+'><div class="feature-copy"><span class="offer-label">'+(p.sample?'Sample offer · ':'')+escape(p.category)+(p.stock==='out'?' · Out of stock':'')+'</span><h2>'+escape(s.title)+'</h2><p>'+escape(p.name)+' <strong>₹'+p.price.toLocaleString('en-IN')+'</strong></p><a class="button primary" href="/shop.html?q='+encodeURIComponent(p.name)+'">View product</a></div><div class="feature-art"><img src="'+escape(p.img)+'" alt="'+escape(p.name)+'"></div></article>';
  });
  const dots=c.slides.map((_,i)=>'<button class="slide-dot" aria-label="Show slide '+(i+1)+'" aria-pressed="'+(i===0)+'"></button>').join('');
  let html=template.replace('<!--CATALOG-->',()=>data).replace('<!--SLIDES-->',()=>slides.length?'<section class="showcase" aria-label="Featured offers">'+slides.join('')+'<div class="slide-controls">'+dots+'</div></section>':'').replace('<!--NOTE-->','');
  if(!slides.length) html=html.replace('<script src="showcase.js"></script>','');
  return html;
}
export default {async fetch(request,env) {
  const url=new URL(request.url), route=url.pathname;
  if(route==='/login')return login(request,authConfig(env),url);
  if(route==='/logout'&&request.method==='POST'&&request.headers.get('Origin')===url.origin)return new Response(null,{status:303,headers:{Location:'/admin','Set-Cookie':'shop_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'}});
  if(route==='/catalog-version')return json({version:(await read(env.BUCKET)).version});
  if(route==='/admin'||route==='/admin.html'||route==='/api/admin'||route==='/api/product-image') {
    const config=authConfig(env);
    if(!config||!await signedIn(request,config)){
      if(route==='/admin'||route==='/admin.html')return response(files['/login.html'],'text/html;charset=utf-8');
      return json({error:'Sign in with your shop admin account.'},401);
    }
    if(route==='/api/product-image') {
      if(request.method!=='POST'||request.headers.get('Origin')!==url.origin) return json({error:'Request denied.'},403);
      if(Number(request.headers.get('Content-Length'))>2097152) return json({error:'Preview exceeds 2 MB.'},413);
      const data=new Uint8Array(await request.arrayBuffer());
      if(data.length>2097152 || data[0]!==255 || data[1]!==216 || data[2]!==255) return json({error:'Invalid picture preview.'},400);
      const path='/media/'+crypto.randomUUID()+'.jpg';
      await env.BUCKET.put(path.slice(1),data);
      return json({path});
    }
    if(route!=='/api/admin') return response(files['/admin.html'],'text/html;charset=utf-8');
    if(request.method==='GET') return json(await read(env.BUCKET));
    if(request.method!=='PUT'||request.headers.get('Origin')!==url.origin) return json({error:'Request denied.'},403);
    let input;
    try {input=await request.json()} catch {return json({error:'Invalid data.'},400)}
    if(!valid(input?.catalog)||typeof input.version!=='string') return json({error:'Review the product fields and homepage selections.'},400);
    const onlyIf=input.version==='initial'?{etagDoesNotMatch:'*'}:{etagMatches:input.version};
    const saved=await env.BUCKET.put(key,JSON.stringify(input.catalog),{onlyIf});
    return saved?json({version:saved.etag}):json({error:'Another edit was saved first. Reload to view the latest version.'},409);
  }
  if(request.method!=='GET'&&request.method!=='HEAD') return response('Method not allowed','text/plain',405);
  if(/^\/media\/[a-f0-9-]{36}\.jpg$/.test(route)) {
    const photo=await env.BUCKET.get(route.slice(1));
    return photo?response(photo.body,'image/jpeg'):response('Missing image','text/plain',404);
  }
  const name=route==='/'?'/index.html':route;
  if(!Object.hasOwn(files,name)) return response('Not found','text/plain',404);
  if(name.endsWith('.html')) { const state=await read(env.BUCKET);return response(page(files[name],state.catalog).replace('</body>','<script src="/sync.js" data-version="'+escape(state.version)+'"></script></body>'),'text/html;charset=utf-8'); }
  if(name.endsWith('.png')) return response(Uint8Array.from(atob(files[name]), c=>c.charCodeAt(0)), 'image/png');
  const types={mjs:'text/javascript',webmanifest:'application/manifest+json',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
  return response(files[name],types[name.split('.').pop()]||'text/plain');
}};
