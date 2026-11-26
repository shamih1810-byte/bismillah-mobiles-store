import fs from 'node:fs';
import path from 'node:path';
const files = {};
function collect(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,entry.name);
    if (entry.isDirectory()) collect(file);
    else if (!file.endsWith('.jpg')) files['/'+path.relative('storefront',file).split(path.sep).join('/')] = fs.readFileSync(file,file.endsWith('.png')?'base64':'utf8');
  }
}
collect('storefront');
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js','const files='+JSON.stringify(files)+';\nconst seed='+fs.readFileSync('seed.json','utf8')+';\n'+fs.readFileSync('worker.mjs','utf8'));
