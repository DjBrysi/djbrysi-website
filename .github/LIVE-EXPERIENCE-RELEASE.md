# Release 1: Live Experience
This branch is based on main. It deliberately excludes Club Brysi, Mix Admin, Wigan Pier Archive, SoundCloud analytics, Twitch chat OAuth and Rekordbox sync. Nothing on main is changed until Bryan approves.

## Preview
- Cloudflare Pages must build branch release-live-experience. Expected hostname: https://release-live-experience.djbrysi-website.pages.dev.
- Configure preview environment: BRYSI_LIVE_PREVIEW_ENABLED=1, LIVE_DB pointing to the isolated brysi-live-preview D1 database, BRYSI_LIVE_PREVIEW_AUDIENCE (the owner-only Access app AUD for this branch), and BRYSI_LIVE_RATE_SECRET (random secret of at least 32 characters). Never commit the value.
- Allow the exact release preview hostname in the owner-only preview Access application for /live-listeners (and .html), /api/live-checkin and /api/live-reactions. Public /api/live-viewer must not be behind Access. The branch currently redirects to the project-wide Cloudflare Pages Access login. Keep existing preview protection in place; the owner can test browser functionality through Access; anonymous requests are exercised with local tests until production or a separately approved scoped test-access configuration; configure BRYSI_LIVE_PREVIEW_AUDIENCE for the application covering the dashboard. The production public endpoint must stay outside Access.
- Test mode is forced server-side on the public release preview. Use private dashboard Test mode to set a test track. Test two independent browsers, duplicate nickname rejection, each reaction, changing a reaction, closed tracks, owner-only data and mobile layout.
- Test records never count toward the real attendance totals.

## Production (only after approval)
- Configure BRYSI_DEPLOYMENT=production and production LIVE_DB pointing to a separate new production D1 with backups and verified isolation from preview (do not alter the existing DB binding). Configure BRYSI_LIVE_RATE_SECRET (separate random secret), Twitch credentials, owner-only Access app and distinct BRYSI_ACCESS_AUDIENCE. Keep BRYSI_RELEASE_ENABLED absent until approved. Public /api/live-viewer is intentionally separate from owner-only APIs.
- Cloudflare Access must cover both admin page paths and the two admin APIs; verify unauthorized access. Configure edge rate limiting on /api/live-viewer, especially GET/poll traffic. Built-in POST throttling is 15 requests per minute per IP, stored as short-lived HMAC hashes. A shared IP can hit this limit. Nicknames are self-entered and are not verified identities; cookie ownership blocks other browsers from voting as an existing nickname for that stream, not initial impersonation or deliberate use of multiple identities.
- Confirm Twitch live/offline, stream session, mobile accessibility, manual track controls and reaction counts on a real test stream. Confirm dashboard names never reach public responses.
- Enable release only after signoff. Rollback: remove BRYSI_RELEASE_ENABLED and redeploy the last known good main commit in Cloudflare; retain DB backup. Never copy preview check-ins to production.

## Local tests
Run node --test tests/live-viewer.test.mjs (Node 22+ with node:sqlite). Local SQLite adapter tests are not a substitute for actual Cloudflare D1, Access or browser verification.
