import fs from 'node:fs';
import path from 'node:path';

const files = {};
const binaryExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.ico']);

function collect(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collect(file);
    } else {
      const ext = path.extname(file).toLowerCase();
      const relativePath = '/' + path.relative('storefront', file).split(path.sep).join('/');
      if (binaryExts.has(ext)) {
        files[relativePath] = fs.readFileSync(file, 'base64');
      } else {
        files[relativePath] = fs.readFileSync(file, 'utf8');
      }
    }
  }
}

collect('storefront');
fs.mkdirSync('dist/server', { recursive: true });
fs.writeFileSync(
  'dist/server/index.js',
  'const files=' + JSON.stringify(files) + ';\nconst seed=' + fs.readFileSync('seed.json', 'utf8') + ';\n' + fs.readFileSync('worker.mjs', 'utf8')
);
