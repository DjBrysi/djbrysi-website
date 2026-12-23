# DJ Brysi — shared AI maintenance instructions

Owner and final decision maker: Bryan (DJ Brysi).
Repository: https://github.com/DjBrysi/djbrysi-website
Production: https://www.djbrysi.co.uk
Hosting: Cloudflare Pages, project djbrysi-website; main is the production branch.

## Start every session here

1. Read AGENTS.md, this file, ROADMAP.md and CHANGELOG.md. Inspect the latest main commit, open issues and pull requests. Actual code and deployment evidence supersede historical descriptions.
2. Agree one issue with Bryan. Comment with the assistant name (ChatGPT or Claude), date, branch and scope. Check for existing work; do not work on the same issue/files concurrently without coordination.
3. Branch from current main (e.g. ai/claude/46-player-qa or ai/chatgpt/46-player-qa). Never overwrite another assistant's work, force-push main, reset history or deploy an old branch.
4. Keep commits small; open a draft PR early, reference the issue, and checkpoint working code and notes if a session is interrupted. Do not commit secrets or private information. The repo and issues are public.
5. Test the branch/preview, document results and limitations, get Bryan's explicit approval for a functional production release, then merge the reviewed PR into main. Cloudflare may deploy main automatically; merging is not merely a review action.
6. Verify the custom domain after deployment. Update the issue, roadmap and changelog with actual evidence; distinguish merged code, deployed release and completed user acceptance testing. Close an issue only when its criteria are satisfied.

## Architecture and boundaries

Static HTML/CSS/JavaScript frontend with Cloudflare Pages Functions under functions/, D1 database and R2 object storage. Inspect current paths before changing them. Main areas include index.html, members.html, pier-archive.html, Brysi Player and track finder frontend scripts, waveform code and /mix-admin routes. Cloudflare Access protects administration and private listener dashboards. Club Brysi uses member authentication and branded email codes; keep existing access controls and private/public boundaries. SoundCloud/Twitch integrations and fallback links remain useful where native content is unavailable.

Preview environments intentionally may not expose production catalogue/member data. Use controlled fixtures or permitted test data; do not switch on production access gates just to make a preview work. Never assume a preview error proves a production outage. Preserve rights/approval and publishing gates; do not publish private recordings, third-party CDs or personal data without verified authorization. Do not expose tokens, secrets, email addresses, member records, signed URLs or private configuration in public issues, code or prompts. No production database migrations, R2 deletions, access policy changes or irreversible operations without specific owner approval, backup and rollback plan.

## Brand rules

- Keep the original Brysi logo and headphones exactly as supplied. Never redraw or adapt them.
- Keep the distinctive orange/purple graffiti and spray-paint theme, shared centered header, labeled navigation, active headphones marker and social icons.
- Preserve the approved native player, artwork, mobile usability and existing functionality unless Bryan explicitly requests a redesign.
- Use supplied or authorized artwork; keep front/back cover support.

## QA / releases

Check the affected desktop and mobile layouts, Samsung Internet where practical, navigation/deep links and reloads, accessibility, authentic empty/loading/error states, and related regression flows. For playback, test play/pause, seek, volume, +/-15 seconds, now-playing timestamps, waveform zoom/overview, recording changes, single tracks and mobile behavior. For uploads, test private draft, metadata/artwork edits, TXT tracklist review, timestamp preservation, save-before-publish and interrupted upload handling. Test member/admin routes without bypassing auth. Run applicable repo tests and JS syntax checks (discover the actual test commands; do not claim unrun tests). Keep the existing HTML revalidation cache fix in _headers and version changed static assets where appropriate. Verify actual live URL and data after any approved release. If a regression occurs, discuss reverting the specific change rather than replacing the current live code with an older branch.

## Handover template (issue or PR comment)

- Assistant/date:
- Issue and branch:
- Starting main SHA and latest checkpoint:
- Completed / files changed:
- Tests run, results and evidence:
- Remaining work / known risks:
- Next action:
- Approval status and production deployment evidence (if any):

Neither assistant can assume access to the other's private chat history; use the repository and issue comments for continuity. If credits run out, record the checkpoint and mark the work paused rather than starting duplicate work.
