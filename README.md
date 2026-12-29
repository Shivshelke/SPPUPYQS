# SYNAPSE SPPU PYQ

An Express portal for SPPU engineering question papers. MongoDB stores catalogue records and sessions. Cloudinary hosts uploaded files.

## Local setup

1. Install Node.js 22 and npm. Run `npm install`.
2. Configure `MONGODB_URI` and a long random `SESSION_SECRET` in a local, untracked .env file. Use a separate development database. Without a persistent secret, sessions expire across restarts or instances.
3. Configure the Cloudinary account for uploads and any Firebase, payments, email and AI integrations used by your deployment. Set `APP_URL` to the public origin for generated links.
4. Run `npm test` for catalogue regression tests. Run `npm run dev` and open http://localhost:3000. Production uses `npm start`.

## Catalogue

- `routes/api.js` handles public browsing. `lib/papers.js` validates search filters and page numbers.
- `GET /api/subjects?year=second&branch=Computer` returns distinct subject and pattern pairs.
- `GET /api/files?search=C%2B%2B&page=1` returns up to 24 items and a hasMore flag. Legacy requests without page return arrays.
- `public/js/catalog.js` handles retries and pagination. `public/js/main.js` handles browsing. Chat loads on demand from `public/js/chat.js`.
- Update versioned asset URLs in both public/index.html and public/sw.js together and bump the cache name when shipping changes.

## Release checks

Use staging to test login and logout, upload, PDF viewing, download permissions and premium purchases. Check both patterns for a shared subject, reload a copied link and test empty results, failed requests and pagination. Confirm the offline fallback after service worker activation. Review mobile performance, analytics consent, logs and database restore procedures before release.
