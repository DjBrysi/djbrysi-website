# DJ Brysi — roadmap and outstanding work

Baseline: 23 December 2026, main at 736c13b01c2a0b444a1f9c33988ed2abf0a6d925 before these documentation changes. See CHANGELOG.md for 44 merged implementation PRs and the subsequent cache fix. Merged/code present is not a fresh live QA sign-off. User previously reported that the player, mixes, tracks and cache recovery worked. No new production functional change is authorized by this roadmap.

## Current capabilities — already implemented in source

| Area | Merged capability / next check |
|---|---|
| Design and navigation | Painted header, centered logo, all menu links/social icons, active state, shared headers, mobile layout and anchor spacing. Regression check on mobile/custom domain. |
| Club Brysi | Branded sign-in emails, invitations, member area, notification center, exclusive content, polls, achievements, mix requests, playlists, favourites, saved tracks, listening room, completed mixes, previews and discovery UI. Verify end-to-end; improve existing features rather than duplicate them. |
| Live | Twitch links, broadcasts, check-in, reactions, private listener dashboard. Verify production activation and member identity/guest behavior. |
| Brysi Player | Native hosted mixes/tracks, searchable grouped library, front/back artwork, tracklist and timestamp playback, Now Playing, +/-15s, CDJ-style waveform/zoom, upcoming Pier Mixes #2 placeholder, My Tracks gallery. Verify on live and mobile. |
| Upload centre | Private audio, 500 MB multipart path, edit metadata, custom dual artwork, TXT tracklist import, rekordbox .cue import with automatic start times (PR #60), sticky timing editor, real waveform and suggested transitions, local draft recovery and publish guards. Confirm all flows and upload new content as authorized. |
| Track Finder | Native-player-first track search with timestamps when confirmed; unduplicated legacy SoundCloud links. Improve coverage/accuracy and discovery. |
| Wigan Pier Archive | Release groups, supplied artwork and research tracklists, YouTube links/search fallback, private upload centre for continuous or split CDs with gated streaming. More research and authorised content needed. |
| Business / community | Booking and press kit, friends, events, Unrestricted Bounce, about/contact/socials, SEO, SoundCloud analytics integration. Verify content and links. |

## Prioritized GitHub backlog

| Priority | Issue | Scope / next action |
|---|---|---|
| P0 | [#45](https://github.com/DjBrysi/djbrysi-website/issues/45) | Bare-domain redirect released and checked live (PR #54). Still to do: verify live custom domains/core playback; regression check stale HTML, deep links, phone/laptop and Samsung Internet. |
| P1 | [#46](https://github.com/DjBrysi/djbrysi-website/issues/46) | Complete native music catalogue; artwork, tracklists/timestamps, waveform consistency, upload resilience and playback QA. |
| P1 | [#56](https://github.com/DjBrysi/djbrysi-website/issues/56) | Faster cover artwork released and checked live (PR #57), including Samsung Internet. Lighter header and Unrestricted Bounce images released and checked live (PR #58). Issue closed. |
| P1 | [#47](https://github.com/DjBrysi/djbrysi-website/issues/47) | Club Brysi end-to-end QA: sign-in, notifications/invitations, member journeys and permissions. Confirmed manual single-use WhatsApp invite sharing in release design; automated integration still unverified. Notification read-action queue and invitation code recovery released (PRs #65–#66); live page assets confirmed and combined CI passed. Real invitation email, signed-in interaction and mobile verification remain required. |
| P1 | [#48](https://github.com/DjBrysi/djbrysi-website/issues/48) | Complete Pier archive artwork/tracklists, correct missing/partial editions, YouTube link verification, continuous and split-CD playback after rights clearance. |
| P1 | [#49](https://github.com/DjBrysi/djbrysi-website/issues/49) | Live Experience QA. Fixes for stream restarts, Twitch failures and the dashboard mode released (PR #59). Still needs a real stream test. Still to decide: member nickname reuse (confirmed missing), moderated live shoutouts and owner acknowledgement. |
| P2 | [#50](https://github.com/DjBrysi/djbrysi-website/issues/50) | Mix Roulette (genre filters), improve existing member achievements/collection, saved items and playlists, Brysi Top 10, Track Finder enhancements. |
| P2 | [#51](https://github.com/DjBrysi/djbrysi-website/issues/51) | Phase 1 private Analytics Centre merged into production main with owner approval (PR #93; 4085b58; post-merge CI passed): 7/30/90-day existing aggregate website/Club reporting, coverage labels and Cloudflare shortcut. Cloudflare Pages production delivery verified; signed-in custom-domain data remains unverified. Phase 2 PR #95 owner-approved and deployed as 7d33b24 (Cloudflare Pages success at 23:39 UTC; pre/post-merge CI passed): production-only read-only Cloudflare visits/page views, breakdowns, 7/30-day refresh. Custom-domain browser returned HTTP 403; owner confirmed the private dashboard renders but the Cloudflare endpoint returned HTTP 502 at 23:46 UTC. Diagnostic/query compatibility PR #97 deployed as e466cd1 at 23:54 UTC; pre/post CI passed. Owner confirmed upstream_network on signed-in dashboard. Workers fetch compatibility PR #98 owner-approved, merged and deployed as 231fdd4 at 00:01 UTC on 29 December; pre/post-merge CI passed. Owner screenshot at 00:02 UK confirmed signed-in custom-domain 7-day Cloudflare traffic totals and daily/page/country breakdowns rendering. Connectivity blocker resolved; 30-day/mobile acceptance checks remain outstanding. Twitch private reporting PR #100 owner-approved and deployed aa75fc6 at 00:17 UTC 29 December; pre/post CI passed; owner reported it looked good. Historical stream metrics require separate authorised source. Owner confirmed manual SoundCloud Top Listeners import works. Official API/export does not expose private Insights; supported data source remains outstanding. PR #101 owner-approved disabled receiving API deployed ee3d5b6 00:44 UTC 29 December; pre/post CI passed. Scope: dedicated service identity read and append SoundCloud Insights only, no overwrite or admin access; feature flag remains off. Owner generated short-lived service identity and explicitly approved separate exact-path Service Auth Access app/policy; owner application unchanged. PR #102 one-off read-only connection-test workflow merged 134cd0c and Pages deployed 01:04 UTC 29 December, pre/post CI passed. Browser custom-domain check returned Site Unavailable. Restricted main-only GitHub environment, encrypted owner-entered secrets and owner approval gate configured. Approved connection test on 29 December passed unauthenticated denial but failed authenticated HTTP 200; temporary operator flag reset to 0 and production redeployed successfully. PR #103 proposes compatible certificate fetch and redacted status diagnostics; five targeted Node tests and eight mocked runner cases passed, full CI pending. Live operator access remains unverified/disabled and authorised Insights source outstanding. Later: native player analytics, Search Console, and Brysi in Numbers public music stats with cached refresh and reliable trends; keep private analytics protected. |
| P3 | [#52](https://github.com/DjBrysi/djbrysi-website/issues/52) | Owner chose an installable website over app stores (no new fees). First version released (PRs #74 and #75): install card, header button, icons, offline page and lock-screen controls, confirmed working on the owner’s phone. Next: test on an iPhone. Later, if wanted: "Brysi is live" notifications and music that carries on between pages. |

| P2 | [#68](https://github.com/DjBrysi/djbrysi-website/issues/68) | About Me and Friends refresh released in PR #69 with tribute to Madjicman; standard homepage verified. Owner-supplied logos released in PR #71 and verified live; consistent cards merged in PR #73. Full-width About layout in PR #92; owner confirmed desktop/mobile preview and approved production release. Live verification and any remaining checks tracked in #68. |

### Owner content tasks

- Continue uploading original/authorized mixes and tracks, front/back artwork, TXT tracklists and confirmed transition timestamps.
- Prepare Pier Mixes #2 and publish only when ready.
- When the Wigan Pier collection arrives, inventory the CDs, reconcile editions and source artwork/tracklists, establish streaming permissions before making audio public.
- Confirm which old SoundCloud-only recordings should remain linked or be replaced by authorized native versions.
- Approve priorities, previews and functional production deployments.

### Phases and release discipline

Phase 3.1: native track finder delivered; remaining focus on shoutouts, Mix Roulette and public statistics.
Phase 3.2: verify and enhance existing achievements, My Brysi Collection, Top 10.
Phase 3.3: installable app (PWA); first version released, iPhone test outstanding.
Work one issue at a time, keep main stable, and update this roadmap when scope/status changes. No imposed launch dates.
