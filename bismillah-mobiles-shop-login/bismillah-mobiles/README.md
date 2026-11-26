# Bismillah Mobiles
Open the extracted project folder in Antigravity. Use Node.js 22 or later. In its terminal run:
1. `node setup-admin.mjs` — enter the shop email, then store the generated password privately. Repeat for a second administrator if needed. Running it again for the same email rotates that password.
2. `npm run dev` — open http://localhost:4173/admin and sign in. Public storefront: http://localhost:4173.
The local catalogue and pictures are in .local/. Keep that directory when updating. The local preview accepts requests only from this computer. Local copies on different devices have separate catalogues.
For production use a single hosted instance with a shared BUCKET binding and set SHOP_AUTH_JSON as a server-side secret from .local/auth.json through your host's secret settings. Do not commit, share, or upload .local/. Serve the app over HTTPS. Accounts are required for admin only. Shop views check for updates every 15 seconds. Open admin pages warn when another device saves while an edit is underway. Concurrent saves are checked on the server.
