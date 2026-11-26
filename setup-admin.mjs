import fs from 'node:fs';
import { randomBytes, randomUUID, pbkdf2Sync } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

let email = process.argv[2]?.trim().toLowerCase();
let password = process.argv[3];

if (!email) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  email = (await terminal.question('Shop admin email: ')).trim().toLowerCase();
  if (!password) {
    const chosen = await terminal.question('Enter password (leave blank to auto-generate): ');
    if (chosen.trim()) password = chosen.trim();
  }
  terminal.close();
}

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  throw Error('Enter a valid email address.');
}

const dir = '.local';
const path = dir + '/auth.json';
fs.mkdirSync(dir, { recursive: true });

const config = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : { accounts: {}, secret: randomBytes(32).toString('hex') };
if (!config.secret) config.secret = randomBytes(32).toString('hex');
if (!config.accounts) config.accounts = {};

const finalPassword = password || randomBytes(18).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = pbkdf2Sync(finalPassword, salt, 100000, 32, 'sha256').toString('hex');

config.accounts[email] = {
  salt,
  hash,
  revision: randomUUID()
};

fs.writeFileSync(path, JSON.stringify(config), { mode: 0o600 });
console.log(`Admin account [${email}] successfully configured.`);
if (!password) {
  console.log('Generated password:', finalPassword);
}
console.log('Saved to .local/auth.json. Restart your dev server to apply.');
