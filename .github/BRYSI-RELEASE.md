# Brysi release preparation

The current code is **not yet ready for production activation**. Development stays available at its existing branch hostname. Only the exact canonical HTTPS production origin can be enabled. Never set release flags or merge to main without Bryan's approval.

## Cloudflare Pages configuration (production environment only)

- Set `BRYSI_DEPLOYMENT=production` and, only after the final release checklist is signed off, `BRYSI_RELEASE_ENABLED=1`. Leave the release flag absent until approved. Preview uses existing settings.
- Create a production Cloudflare Access application covering the admin pages and protected API paths; allow only the owner account. Set `BRYSI_ACCESS_AUDIENCE` to that application's AUD tag; it must not match the development application. Use the existing Access team. Check the Access policy on all admin HTML URLs and endpoints (including live and SoundCloud administration). Public archive match reads must remain available.
- Verify production D1 binding `DB` and production R2 binding `AUDIO_PREVIEWS` explicitly point at the intended stores. A configuration flag cannot prove database separation. Back up first; decide which verified members, previews and catalogue records should be migrated; do not copy test sessions or test requests into live reports.
- Configure production Resend and Twitch/SoundCloud secrets as applicable. Never put secrets in this repository.
- Leave `BRYSI_MEMBER_EMAILS_ENABLED` unset until the production Resend sender, D1 schema and test recipient have been verified and Bryan approves enabling real member notifications. Then set it to `1` in production only. Development remains test-only regardless of this flag.
- Verify host-only session cookies and login/registration origin checks. Reauthenticate on the new domain.
- Existing public website behavior and legacy test endpoints must not be broadened accidentally.

## Remaining blockers

- Real acknowledgements and status notifications are coded but off until release and member-email flags are both enabled. Production only emails new requests with verified-recipient records; imported/legacy requests are never automatically opted in. Keep the legacy mix-request endpoint preview-only. Test provider acceptance, rejection and unknown outcomes using controlled recipients, confirm no test sends reach members, and reconcile notification history before retrying. Production status updates and email sends are separate operations; check the saved request and notification history if delivery is interrupted.
- Register production Twitch OAuth redirect and update callback handling. Verify check-in/reaction behavior from a regular viewer account; do not grant admin privileges to public viewers.
- Check invitation links and all front-end preview/test wording and hardcoded branch URLs.
- Verify actual D1 schema and backups, R2 permissions/registered previews, Cloudflare Access policies and secrets in production. Test as the owner, a regular member, a suspended member and a signed-out visitor; use mobile and desktop.
- Verify production and development release builds, perform smoke tests, and agree rollback before an explicitly approved deployment.
