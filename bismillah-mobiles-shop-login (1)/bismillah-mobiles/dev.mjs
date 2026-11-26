import './build.mjs';
const {default:worker} = await import('./dist/server/index.js');
import http from 'node:http';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const file='.local/catalog.json';
const origin='http://localhost:4173';
const bucket={
  get(key){if(key?.startsWith("media/")){const path=".local/"+key;return fs.existsSync(path)?{body:fs.readFileSync(path)}:null;}if(!fs.existsSync(file))return null;const data=fs.readFileSync(file,'utf8');return {etag:createHash('sha256').update(data).digest('hex'),json:()=>JSON.parse(data)}},
  put(key,value,{onlyIf}={}){if(key.startsWith("media/")){fs.mkdirSync(".local/media",{recursive:true});fs.writeFileSync(".local/"+key,value);return;}const prev=this.get();if(onlyIf.etagDoesNotMatch&&prev||onlyIf.etagMatches&&prev?.etag!==onlyIf.etagMatches)return null;fs.mkdirSync('.local',{recursive:true});fs.writeFileSync(file+'.tmp',value);fs.renameSync(file+'.tmp',file);return this.get()}
};
http.createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='localhost:4173'||(req.headers.origin && req.headers.origin!==origin)){res.writeHead(403).end();return}
    const headers=new Headers();
    if(req.headers.origin)headers.set('Origin',req.headers.origin);
    for(const name of ['cookie','content-type'])if(req.headers[name])headers.set(name,req.headers[name]);
    const parts=[];for await(const part of req)parts.push(part);
    const result=await worker.fetch(new Request(new URL(req.url,origin),{method:req.method,headers,body:parts.length?Buffer.concat(parts):undefined}),{BUCKET:bucket,SHOP_AUTH_JSON:process.env.SHOP_AUTH_JSON||(fs.existsSync('.local/auth.json')?fs.readFileSync('.local/auth.json','utf8'):'')});
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500).end('Local preview error')}
}).listen(4173,'127.0.0.1',()=>console.log('Bismillah Mobiles: http://localhost:4173'));
