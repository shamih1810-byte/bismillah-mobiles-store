# Bismillah Mobiles
This project includes the storefront, installable web app, and catalogue admin.
## Open in Antigravity
Extract the ZIP. Open the folder containing package.json in Antigravity. With Node.js 22 or newer installed, open its terminal and run `npm run dev`. No dependency installation is needed. Open http://localhost:4173 and visit /admin to manage the local catalogue. Stop and restart the command after editing source files.
## Editing and data
The storefront/ folder contains the pages, styles, browser scripts and icons. worker.mjs handles requests, owner sign-in checks and catalogue updates. seed.json is the starting sample inventory. Local edits are saved in .local/catalog.json and do not publish to the live store. The preview runs on loopback and treats the local user as the administrator. Use the hosted admin to update live inventory.
## Publishing
The deployed website uses the Sites publishing workflow, hosted ChatGPT identity and an R2 binding named BUCKET. Run npm run build to generate dist/server/index.js. The local preview server is for development only. Opening a folder in Antigravity does not connect it to the hosted release. Preserve the hosting manifest and publish source changes through the existing Sites project.
## Install on a phone
Open the live site in a browser and use Install app or Add to Home Screen. Installed and browser versions read the same live catalogue. A connection is required for shopping and admin edits.
