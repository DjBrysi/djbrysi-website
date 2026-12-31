# DJ Brysi — release history

Initial consolidated AI handover: 23 December 2026. Source: merged PRs #1–#44 and main commit 736c13b01c2a0b444a1f9c33988ed2abf0a6d925. These entries describe code history, not fresh verification of live production or private data. See [pull request history](https://github.com/DjBrysi/djbrysi-website/pulls?q=is%3Apr+is%3Amerged).

## 31 December 2026 — Match Pier CDs that open with an intro file (issue #48, Claude)
- When a CD has one unnumbered "Start" or "Intro" file, "Import a whole series" leaves it unmatched and matches the numbered tracks. Add a test.

## 30 December 2026 — Import two-disc Pier sets together (issue #48, Claude)
- "Import a whole series" now queues every disc of a set as its own private CD, matched by the disc folder name in the archive. Unlisted folders are skipped, never guessed.
- Match releases kept inside another release's folder to themselves, explain folders that are not MP3, and leave files unmatched when a disc is only listed as one continuous mix. Add tests.

## 30 December 2026 — Open and close each stored Pier series (issue #48, Claude)
- Make each series under Stored CDs in the owner-only Upload Centre open and close, with its CD count, plus "Open all" and "Close all".
- Remember which series are open on this device, and open a series when a new CD is stored in it. Add a test.

## 30 December 2026 — Remove a stored private Pier CD (issue #48, Claude)
- Add "Remove CD" to each stored CD in the owner-only Upload Centre. It asks first, names the exact copy, and deletes that copy's audio and track list from private storage.
- Refuse CDs approved for members until playback is disabled. Keep release artwork. Show when each copy was stored, so duplicates can be told apart. Add tests.

## 30 December 2026 — Owner-only test of the Pier member player (issue #48, Claude)
- Add /mix-admin/pier-test: the live archive page and member player, for the owner only. It plays CDs with a recorded permission while member playback stays off.
- Reuse the member playback code behind owner sign-in. No change to the public page, public player, member API or streaming switch. Add tests.

## 30 December 2026 — Bulk import for private Pier CDs (issue #48, Claude)
- Add "Import a whole series" to the owner-only Pier CD Upload Centre: choose one series folder, check the matches, and store each CD as a private draft.
- Skip stored, multi-disc, incomplete and blocked releases. Retry short outages, clean up an unfinished CD, and carry on where it stopped.
- No change to rights approval, member playback, the streaming switch or the storage API. Add tests.

## 30 December 2026 — Faster Pier archive covers (issue #48, Claude)
- Show 155 small covers in the archive grid. Full-size artwork still loads when a release is opened, and is used if a small cover is missing.
- Name Ben Trengove in the Klub Klassics heading, as printed on the sleeves.
- Mark covers as lazy before setting their address. Add tests for both changes.

## 30 December 2026 — Remove two blank Pier entries (issue #48, Claude)
- Remove the empty "Edition unconfirmed" 19 and 22 placeholders. They had no tracks, artwork or USB copy; Ben T and Mikey B 19 and 22 are unchanged.

## 30 December 2026 — Pier tracklists found online (issue #48, Claude)
- Add 1,162 tracks for 51 releases that had no tracklist. Each is labelled "Found online; not checked against a sleeve".
- Source: tracklists in the video descriptions of the YouTube channel hardcoreboyish2. Six of its other lists were compared with releases already in the archive and matched apart from small spelling and naming differences.
- 166 tracks the source could not name are shown as "Not identified". Nine discs whose track count differs from the USB are labelled. Data only; no audio.

## 30 December 2026 — Pier tracklists from USB file names (issue #48, Claude)
- Add 84 tracks for 5 releases: Battle of the DJ's (Round 1), Future Anthems 2 and 3, Mikey B 39 disc 1 and Ben T 67 (order from file tags, which have no track 17). Names come from the USB audio files, not a printed sleeve.
- The 16 other back covers without tracklists were checked by eye; none prints one. Data only.

## 30 December 2026 — Mikey B 25 cover and Danny Walsh editions joined (issue #48, Claude)
- Add the correct Mikey B Volume 25 front cover supplied by Bryan, trimmed of black borders. The USB folder held the Ben T 25 sleeve by mistake.
- Join eight split Danny Walsh tracklists (A7, A8, B1–B6) and the Donk Monkz B4 bonus disc to their A Series / B Series releases, so sleeve and tracks share one entry. A8, B3, B4 and B5 were checked against their sleeves; B4 numbering now follows the sleeve, which skips 11.
- Any CD audio previously stored under the dj name "Danny Walsh" or "Donk Monkz!" would need re-linking to the new names; the owner-only store was not inspected.

## 30 December 2026 — Tracklists from the new Pier sleeves (issue #48, Claude)
- Add 224 tracks for 14 releases: Future Anthems 19–25, Mikey B 34, 35 and 40, Ben T 7, A10, B7 and Bouncy Anthems Volume 2. Read from the sleeves; Mikey B 34 comes from its USB file tags because the sleeve is too small to read.
- Sleeve misprints are corrected only where USB file names confirm them. Bonus discs with no printed list stay blank. Data only.

## 30 December 2026 — More Pier sleeves found in release folders (issue #48, Claude)
- Every release folder without complete artwork was checked by eye, including embedded MP3 covers and Bryan's older Wigan Pier folder. Add 65 images for 63 releases; some originals are only 200 px and stay small.
- Not used: wrong images (Mikey B 25 and 32, LFO sleeves, council crest) and Spanish Special, whose discs ask for no internet upload.
- Collection heading now reads "Future Anthems — DJ Welly", as Bryan confirmed every Future Anthems is DJ Welly. Edition keys unchanged.

## 30 December 2026 — Pier sleeve artwork and tracklists (issue #48, Claude)
- Publish original sleeve artwork for 91 USB releases (134 WebP files, max 1600 px wide) through the existing frontArtwork/backArtwork release fields. Sleeves already live are kept; combined front/back sheets are used for both sides. Spanish Special (WP-M039) is left out because its sleeve requests no internet upload.
- Add sleeve tracklists for 26 releases (1,460 to 1,964 rows). Partial lists for Mikey B Rewound Part 1 and Future Anthems 1 are replaced by the fuller sleeve versions. Artists not printed on a sleeve are shown as Unknown; Ben T volumes 8 and 11 have no printed track numbers. A1-A4 and A8 were already live and are unchanged.
- No audio, rights, streaming, auth or storage changes. Bryan explicitly approved publishing artwork and tracklists only.

## Unreleased — USB release inventory (issue #48, ChatGPT)
- Add all 195 USB inventory release groups (264 disc groups, 3,811 audio files), using existing edition keys where possible and appending 92 releases. Retain five previous release rows not matched to USB and all existing tracklist rows. USB-derived edition and disc mappings remain inferred unless explicitly labelled. No filenames, local paths, hashes, new artwork, audio or rights changes committed.
- Upload centre groups USB releases, displays expected disc counts and file counts, supports four-CD editions and uses labelled CD1/CD2 order even where folder order differs. Older entries are retained separately; Ben T Volume 56 CD 1 retains its production key. Warn on source file-count mismatch. Spanish special no-internet-upload warning retained.
- Four targeted inventory/layout tests and changed script syntax checks passed. Existing tracklists preserved, not replaced or expanded by this inventory-only change; review and owner release approval pending.

## Unreleased — private Pier release artwork (issue #48, ChatGPT)
- Owner can select and permanently save original front/back images against any stored CD of the release. Release-scoped private R2 keys are separate from audio, use validated JPEG/PNG/WebP signatures and 10 MB bounds, and reject overwriting existing original covers. Images remain owner-only: no member or public cover delivery, even with CD streaming enabled. No D1 schema change, rights setting change or media upload performed by the assistant.
- 13 targeted tests passed, including release-key isolation, authenticated storage/read, immutable original and anonymous/member/foreign-origin rejection. GitHub full CI, deployed-preview interaction and real private storage test still required. Cover replacement and approved member/public artwork delivery remain separate future work. Production release not authorised.

## Unreleased — Pier archive library layout (issue #48, ChatGPT)
- Group archive release cards by collection, including Future Anthems, Klub Klassics and live/special events. Separate front/back cover frames; existing rear-only artwork stays labelled, missing sides stay unavailable. Add disc-specific tracklist controls without altering catalogue edition keys.
- Existing member-gated CD player gains disc selection, track names, elapsed CD position and +/-15-second controls. Existing private uploader prioritises split import, shows cumulative track positions and grouped stored drafts, and previews local front/back files without uploading them.
- No new media, storage/API/database/auth or streaming configuration changes. Owner-reported existing private pilot succeeded; 10 targeted Node tests passed (including seven existing access/manifest tests). Changed scripts parse. Local browser launch failed because Chromium executable is missing; desktop/mobile preview acceptance, real playback regression, separate artwork persistence/import and full CI remain outstanding. Await owner approval before production release.

## 29 December — full Build Your Own Mix catalogue (issue #47, PR #104)
- Remove the 100-result cap for all collections and searches; preserve the default duplicate grouping and the Show alternative versions / playable-only options. Batch DOM insertion and reset the results scroll on filter changes. The 30-track mix limit, member preview eligibility and permissions remain unchanged.
- Four targeted Node tests passed with a 4,976-track synthetic catalogue and mocked DOM; all page inline scripts parse. Full pre-merge CI passed (run 52612730315). Owner explicitly approved production release. Cloudflare preview deployment succeeded; signed-in desktop/mobile and production verification are tracked in #47.

## Unreleased — Workers fetch compatibility (issue #51)
- Owner confirmed the deployed dashboard reports upstream_network. Use a global-receiver-preserving fetch wrapper and manual redirect handling for older Workers compatibility dates; reject redirects without forwarding credentials. Add sanitized request/redirect states and regression fixtures modelling Workers runtime requirements. Eleven targeted Node tests and changed JS syntax checks passed locally; tests model the runtime receiver and redirect requirements but do not call the live API. Actual production data remains unverified; release awaits explicit approval.

## 28 December — Cloudflare reporting diagnostics (issue #51, PR #97)
- Owner screenshot confirmed the authenticated traffic endpoint returned HTTP 502 after Phase 2 deployment. Exact upstream cause remains unverified.
- Prepare validated GraphQL literal arguments, explicit group order, bounded timeout, and safe error classifications. Return structured unavailable states rather than gateway errors; retain owner-only access, secret isolation, production gate and no-store responses. Do not display fake zeros.
- Nine targeted Node tests and changed JS syntax checks passed locally; pre/post-merge CI passed. Owner approved PR #97, deployed as e466cd1 at 23:54 UTC. Owner-side live check showed upstream_network; no real traffic figures verified.

## 28 December — private Cloudflare traffic reporting (issue #51, PR #95, ChatGPT)
- Add a separate Cloudflare traffic panel to the Analytics Centre: rolling 7/30-day visits and page views, daily UTC breakdown, top public pages, country, device and referrer domain counts. Auto-refresh while visible every 15 minutes; short isolate-local cache. Excludes known bots, development hostnames and known admin/private paths; cannot identify the owner’s own public-site visits. Arbitrary page paths grouped as Other public pages, never returned verbatim.
- Server-only read token and property configuration, existing owner JWT authentication and production gate; responses private/no-store. No new tracking or database changes. Missing credentials, upstream errors or capped group results show unavailable rather than fabricated zero counts.
- Seven targeted tests and JS syntax checks passed locally; pre/post-merge GitHub Actions Tests passed. Owner explicitly approved release; merged as 7d33b24. Cloudflare Pages production deployment successful at 23:39 UTC, including Functions compilation. Custom-domain check returned HTTP 403 in cloud browser. Real Cloudflare GraphQL/API coverage and signed-in desktop/mobile checks outstanding; production-only configuration prevents live figures in previews.

## 28 December — Brysi Analytics Centre phase 1 (issue #51, PR #93, ChatGPT)
- Consolidate the protected SoundCloud performance dashboard with an adjacent website/Club activity section, navigation shortcuts and Control Centre label. Preserve existing SoundCloud, supporter and live-set views and branding.
- Read existing homepage loads and member/request/session aggregates for 7, 30 or 90 UTC calendar dates (including partial today); active members are a current total. Missing daily rows are not zero-filled, and retained sessions are not historical sign-in counts or unique visitors.
- Cloudflare reporting remains a separate signed-in dashboard; no Cloudflare credential/configuration, new telemetry, schema changes, public stats or access changes. Native player listening and Search Console are later work.
- Six targeted Node tests and changed JS syntax checks passed locally, including SQLite-boundary/coverage tests, unauthenticated access rejection and a mocked DOM period/refresh/error test. Chromium executable unavailable locally, so desktop/mobile visual and signed-in preview checks remain outstanding. Owner approved the isolated sample-data design review and explicitly authorised production release. Merged into production main as 4085b58; post-merge GitHub Actions Tests passed (run 52405073264). No sample fixture was merged. The browser received HTTP 403 during custom-domain verification; Cloudflare production delivery and authenticated figures are not yet independently verified.

## 28 December — About Me full-width layout (issue #68, PR #92, ChatGPT)
- Match the homepage graffiti section banners, centre the original uncropped DJ image, expand biography to the full content width and give the existing Madjicman tribute its own panel.
- Place Friends of Brysi directly after About, preserving all eight cards, artwork, links and biographies.
- Owner confirmed the preview looks good on mobile and desktop and explicitly approved release on 28 December 2026. Five targeted tests and pre-release CI passed; production merge and live verification evidence tracked in #68 and PR #92.

## Unreleased - undo for Mark time (issue #46, Claude)
- In "Edit tracklist", pressing Mark time shows an "Undo time" button on that row. It puts back the previous start time, or blank, along with any "check this" marker. Press it again to step back through several presses.
- Typing a start time, or a move that swaps times between rows, clears the undo for the rows affected, so undo never overwrites newer work.
- Nothing is saved to the website until Save tracklist is pressed. Tests: tests/mark-time-undo.test.mjs added.
- Owner approved the release on 28 December. Live check to be recorded on issue #46.

## Unreleased - remove the Artwork choice when uploading (issue #46, Claude)
- The "Artwork" list is gone from the upload form. A recording uploaded without a front cover uses the Brysi logo. Existing recordings and "Edit details" are not changed.
- Opening "Edit details" or "Edit tracklist" closes whichever of them was open, on any recording. Unsaved typing is kept in the closed panel.
- Not yet approved or deployed.

## 25 December - grouped recordings and wider track names (issue #46, PR #89, Claude)
- Stored recordings in the upload centre are grouped by series, as on the website, with a count and how many are not published. Groups open and close, and stay that way when the list reloads.
- "Edit details" and "Edit tracklist" are buttons beside the others. The page is wider, and in the tracklist editor the row buttons sit under the names, so long names fit.
- Released with owner approval as 484f1c1.

## 25 December - download stored covers (issue #46, PR #88, Claude)
- "Edit recording details" has buttons to download the full-size front and back covers of any stored recording, published or private.
- Released with owner approval as f49debe.

## 25 December - more genres, and deleting a recording (issue #46, PR #87, Claude)
- The upload centre offers Old Skool, House and Techno. Each has its own section and filter in the mix library, shown once a published mix uses it.
- Existing recordings keep their genre.
- The upload centre has a Delete button on private recordings. It asks "ARE YOU SURE?", then permanently removes the MP3, waveform, covers (including replaced ones) and tracklist.
- A published recording must be unpublished before it can be deleted. The covers key still cannot delete anything.
- Released with owner approval as a2b738c.

## 25 December - save the cover from an MP3 (issue #46, PR #86, Claude)
- "Save picture" in the upload centre downloads the cover found inside the chosen MP3, unchanged and named after the MP3. Nothing needs to be uploaded first.
- Released with owner approval as d0cdbc1.

## 25 December - tidy capitals from a .cue file (issue #46, PR #85, Claude)
- Importing a .cue file now turns SHOUTED and all-lower-case artists and titles into Title Case. Initials such as DJ, BCD and NPG, mixed-case names and "feat"/"vs" are respected.
- Applies to new .cue imports only. Saved tracklists, typed rows and TXT imports are not changed.
- Released with owner approval as 198ab1f.

## 25 December - front cover from inside the MP3 (issue #46, PR #84, Claude)
- Choosing an MP3 in the upload centre now finds the cover stored inside it, shows it and uses it as the front cover. A cover chosen by hand always wins, and "Don't use it" removes it.
- The picture is read in the browser from the start of the file. Covers over 5 MB are not used, and the page says so. Existing recordings and back covers are not changed.
- Released with owner approval as e88a723.

## 25 December - website link stays in the app (issue #46, PR #83, Claude)
- "View website" in the Brysi Player upload centre now opens in the same window, because the installed app showed the new tab outside itself.
- Leaving the upload centre during an upload, or with one waiting to be resumed, now asks first.
- Released with owner approval as 92e1fca. Not tested in the installed app by the assistant.

## 25 December - covers that still stay blank, and a website link in the upload centre (issue #46, PR #82, Claude)
- The owner reported an empty back cover again after PR #79. Two faults in that fix were reproduced: a slow cover was thrown away and restarted after 8 seconds, and a cover that hung four times stayed blank until a refresh.
- A slow cover is now left to finish while a second copy is asked for alongside it. Missing covers are asked for up to ten more times, and again when the connection returns or the visitor comes back to the page.
- Library covers load six at a time and show a moving shimmer while they wait. The recording's length is fetched after the first covers, or after 10 seconds, instead of competing with them.
- The Brysi Player upload centre has a "View website" link. It opens a new tab so an upload in progress is not interrupted.
- Released with owner approval as 0c6d820. The same tests on the live site passed. Not tested on an iPhone.

## 24 December - limited key for covers and tracklists (issue #46, PR #80, Claude)
- A new endpoint, /api/brysi-covers, lets an assistant holding a separate key replace covers and tracklists on recordings that already exist. It cannot upload, publish, rename or delete recordings, and does not read member data. It can list recording titles, including unpublished ones.
- Off until the owner saves BRYSI_COVERS_KEY as a Cloudflare secret (32 characters or more) and the site is redeployed. Deleting the secret and redeploying turns it off. The owner sign-in and upload centre are unchanged.
- Replaced covers and tracklists are kept in private storage. A cover can be put back with the same key.
- Released with owner approval as 5e32d63. Requests without the key are refused on the live site; the owner has since saved the key.

## 24 December - covers that stay blank (issue #46, PR #79, Claude)
- The owner reported covers sometimes not loading in the mix library, shown as empty boxes. Not reproduced: the stored images and the live server responses are sound.
- A cover that fails or stalls is now asked for again, up to three times. Before, one failure showed the logo and a stalled cover stayed blank until a refresh.
- Enlarging a cover shows the small copy at once and swaps in the full-size one when it arrives.
- Cover and audio requests no longer run three table-creation statements each time, and a storage error is retried once.
- Released with owner approval as cd7071b. All 45 library covers loaded in three phone-sized visits to the live site.

## 24 December - tidier tracklist download (issue #46, PR #78, Claude)
- "Export TXT backup" is now "Download tracklist (TXT)". It lists the rows as they stand in the editor, one per line, as [H:MM:SS] Artist - Title, and can be imported again.
- Released with owner approval as 3935853. New script confirmed on the live site; the signed-in page was not checked by Claude.

## 24 December - move tracks up and down (issue #46, PR #77, Claude)
- Each row in the tracklist editor has up and down buttons. Swapping two tracks keeps the start times in order: the earlier time stays on the upper row. Moves go into the local draft and are only published by Save tracklist.
- Remove asks "Are you sure" and names the track first.
- Released with owner approval as c406b4b. New script confirmed on the live site; the signed-in page was not checked by Claude.

## 24 December - Trance Classics CD Pack section (issue #46, PR #76, Claude)
- The mix library has a separate "Trance Classics CD Pack" section and filter button, straight after Trance Classics. Any mix titled "Trance Classics CD..." goes there; Trance Classics Vol 1 to 5 stay where they are.
- The owner uploaded CD1 to CD10. All ten are published and their file sizes match the originals. Tracklists and back covers are still to be added.
- Released with owner approval as a388df5. Section, order and covers checked on the live site.

## 23 December - "Get the app" at the top (issue #52, PR #75, Claude)
- A "Get the app" button now sits at the top left of the homepage header and replaces the menu link. One tap installs where the browser allows it; otherwise it leads to the steps in the card. It hides inside the installed app.
- Released with owner approval as 218cfa1. The owner's screenshots show the button in Samsung Internet and hidden in the installed app.

## 23 December - installable app (issue #52, PR #74, Claude)
- The site can be installed to a phone or computer and opens full screen: manifest, icons (the original logo, unaltered, on a dark purple and orange background) and a "Get the app" card in Connect with steps for iPhone, Samsung Internet, other Android browsers and computers. The card and its menu link hide inside the installed app.
- Lock screen, headphone and car controls for Brysi Player: current track, artist and cover, play/pause, seek, and skip between tracks, then on to the next recording.
- sw.js stores only the offline page and its logo. Audio, artwork, member pages and API replies are never cached, and administration pages are left alone.
- To remove the service worker later, publish an sw.js that unregisters itself. Deleting the file is not enough: missing addresses return the homepage, so installed copies would keep the old one.
- Not included: offline mixes, notifications, app stores, and music that carries on between pages.
- Released with owner approval as 01be0af. Install, offline page and playback checked live in Edge; the owner confirmed the app and lock screen work on their phone. iPhone still to be tested.

## Unreleased — consistent Friends of Brysi cards (issue #68, ChatGPT)
- Match all eight cards to the same 160px square media frame with uncropped original artwork; stack consistently on narrow screens. Replace six descriptions supplied by the owner and retain all existing links. Pending release approval.

## 23 December — mentor logos (issue #68, PR #71, ChatGPT)
- Replace initials on the Make Me A DJ and Kenny Hayes / Rebound Studio cards with both exact owner-supplied PNGs. Preserve aspect ratios and use a stacked layout on narrow screens. Owner approved production merge d242b53. Pre/post-merge CI passed; both original images loaded on the standard live homepage and preserve their ratios. Mobile visual check remains outstanding.

## 23 December — About Me and Friends of Brysi (issue #68, PR #69, ChatGPT)
- Add the owner-supplied DJ journey: Virtual DJ, Make Me A DJ, Out The Box, Kenny Hayes at Rebound Studio, and Grapey. Add two mentor cards with supplied links; remove Sammy P. Keep all other profiles and existing branding. Include a tribute to Jay Stevens (Madjicman), who ran Out The Box. Initials used pending approved logo assets. Owner approved merge 285c222; pre- and post-merge CI passed. Live standard homepage confirmed the tribute and profile changes; mobile visual and external destination checks remain outstanding.

## 23 December — Club notification reliability and invitation code recovery (issue #47, PRs #65–#66, ChatGPT)
- Let people who already have a verification email return to code entry after reload using their original name and email, without sending another code. Approval-pending members get a link to return after approval.
- Four mocked browser-flow tests and one real-function test using in-memory SQLite and mocked email pass. No changes to membership gates, expiry, rate limits or approvals. Notification read actions now queue while background refreshes run; three additional regression tests passed. Both PR and final combined GitHub Actions Tests passed. Owner approved production merge (#65 7ecd0bb, #66 e270eb4); live /join and /join?v=2 confirmed recovery control, /members confirmed updated notification script reference. Real invite delivery, parallel read-click behavior on live, and mobile visual QA remain unverified.

## Unreleased — stable homepage section links (issue #47, ChatGPT)
- Re-align direct section links while dynamic homepage content loads, and stop alignment on intentional interaction or after 12 seconds. Regression tests added. Pending review and release approval.

## 23 December — Club dashboard navigation (issue #47, ChatGPT)
- Replace retired Pier Mixes anchor with links to the native mix library, Track Finder, My Tracks and Live; preserve mix builder and archive shortcuts.
- Retain the member section fragment on successful sign-in and keep the public-site return link available when signed out. Logout still clears the fragment.
- Add navigation and sign-in regression tests. No auth, database or publication changes. Merged with owner approval in PR #63 (73a7f42); production delivery not independently verified. Owner reports My Tracks link reaches #tracks but viewport lands earlier; follow-up above.

## 23 December - countdown when checking start times (issue #46, PR #62, Claude)
- Play starts 5 seconds before a track's start time, which made correct times sound 5 seconds out. The panel now counts down to the start and shows NOW when it arrives.
- Released with owner approval as 1230a6b.

## 23 December - clearer Mark time and closer start times (issue #46, PR #61, Claude)
- Play and Mark time messages now show in the panel that stays on screen. They were below the last track, so Mark time looked broken, especially before any audio had played.
- Start times found from a .cue file are one second earlier, matching how the owner sets them by hand.
- Released with owner approval as f76dcab.

## 23 December - tracklists and start times from rekordbox (issue #46, PR #60, Claude)
- The upload centre accepts the .cue file rekordbox saves beside each recording. It fills in artists, titles and start times, and leaves out tracks rekordbox logged twice. Works for new uploads and existing recordings. TXT import is unchanged.
- rekordbox logs when a track starts playing, which is earlier than where it takes over. The page listens to the bass after each logged time to find the takeover point. Doubtful times are marked to check, each row has a Play button, and saving asks first if any are still unchecked. Nothing is saved or published automatically.
- Checked against 181 start times the owner had set by hand in seven mixes: 64% within 5 seconds, 72% within 15, 88% within 30. The usual gap per genre comes from those same mixes, so new mixes may do slightly worse.
- The .cue file is read in the browser only. PC folder names inside it are dropped and never uploaded.
- The MP3, .cue and front cover can be dropped onto the upload form together.
- Tests: tests/brysi-cue.test.mjs added. Released with owner approval as f88a7d2. First live import: Put Me In A Trance Vol 5.

## 23 December - live page reliability (issue #49, PR #59, Claude)
- A stream that drops and restarts within 30 minutes of last being seen live keeps the same session, so check-ins, the current track and reactions carry on and the night counts as one set. A deliberate new stream inside that window also counts as the same set.
- If a Twitch lookup fails, use the last confirmed live stream for up to 10 minutes. The viewer panel stays on screen through up to three minutes of failed refreshes.
- The listener dashboard switches from Test to Real once Brysi is live, unless a mode was picked by hand.
- Adds one table to LIVE_DB, live_stream_sessions, created automatically. It holds stream times only, no viewer details.
- Tests: tests/live-session.test.mjs added. Released with owner approval as be280c8 and checked live while offline. Not yet tested on a real stream.

## 23 December - lighter header and Unrestricted Bounce images (issue #56, PR #58, Claude)
- Use WebP versions of the graffiti background and the Unrestricted Bounce banner at the same dimensions: about 5.4 MB down to 0.7 MB in total. Same pictures, no redesign.
- Keep both original PNG files. The branded sign-in email still uses brysi-graffiti-v4.png because many email apps cannot show WebP.
- Pages other than the homepage pick up the lighter background once a visitor's cached stylesheet expires (up to four hours).
- Released with owner approval as 113eb39 and checked live.

## 23 December - faster cover artwork (issue #56, PR #57, Claude)
- Serve 640 px display copies of custom covers on cards, the player and Track Finder. Enlarging a cover still opens the original. Originals are never altered or deleted.
- Copies are stored under brysi-artwork-small/ in R2 and tied to the original's ETag, so a replaced cover never shows an old copy. Without a matching copy the original is served.
- New uploads create the copy automatically. After release the owner must press Create fast-loading covers once in the upload centre for existing covers.
- Published artwork may be reused by the visitor's own browser for up to an hour, so a replaced or unpublished cover can linger there that long. Admin responses stay no-store, and the approval check still runs on every request that reaches the server.
- Tests: tests/artwork-size.test.mjs added.
- Released with owner approval as 0ee7385. The owner created the copies. All 27 published covers were then measured live at 1.7 MB in total, down from about 56 MB. Owner confirmed Samsung Internet works.

## 23 December - test repairs (PR #55, Claude)
- Repair five outdated tests in brysi-player and brysi-track-finder; no website code changed. Add a test that publishing needs both confirmation and rights evidence.
- Run the tests and browser script syntax checks on every pull request and on main (.github/workflows/tests.yml). To run locally: node --test tests/*.test.mjs (Node 22.13 or later).

## 23 December - bare domain fix (issue #45, PR #54, Claude)
- Redirect djbrysi.co.uk to www.djbrysi.co.uk, keeping path and query. The bare domain previously served the homepage while the player, Club, archive and mix builder returned 404.
- Point canonical, sharing, robots and sitemap URLs at www. Correct the Leaflet stylesheet integrity value and keep event popup titles clear of the close button.
- Tests: tests/canonical-domain.test.mjs added. Five older tests in brysi-player and brysi-track-finder already failed on main before this change and were repaired separately.
- Released with owner approval as e1dd4bf. Redirect, player, map and signed-out access checked on the live domain; Samsung Internet and signed-in checks remain open in #45.

## 23 December — current baseline
- Main commit 736c13b: prevent stale HTML on the custom domain, HTML cache revalidation rules. Owner reported recovery after earlier desktop/phone inconsistency.
- #44: larger native My Tracks artwork cards; remove eight duplicate SoundCloud embeds.
- #43: common public/admin waveform renderer.
- #42: stable waveform placeholders, Pier Mixes #2 coming soon, synchronization of Pier #1 tracklist editing.
- #41: unified grouped/searchable mix library, front/back cover display and waveform detail.

## Native music and upload centre (PRs #26–#40)
- #26 native Brysi Player, mini player, private upload centre; #27 multipart upload path (up to 500 MB, in-page resume/retry); #28 branded player and explicit publishing.
- #29 tracklist-driven Now Playing and seek with confirmed complete starts; #30 consolidate hosted mixes and hide exact published duplicates only; #31 Find a Track native-first plus deduplicated legacy links.
- #32 fix anchor/header spacing; #33 custom artwork and individual tracks; #34 editable title/genre; #35 TXT import with review.
- #36 front/back covers; #37 sticky timestamp editor playback and +/-15s; #38 local draft recovery, save/publish guard and TXT backup.
- #39 CDJ-style waveform and candidate transition points via local audio analysis; #40 calibration using browser-local corrections and persisted public waveform (not a trained ML model).

## Archive and club (PRs #19–#25)
- #19 supplied original sleeve scans with matched editions; #20 tidier release groups/larger artwork; #21 YouTube links including releases without complete lists; #22 researched tracklists and external links for additional editions (some partial).
- #23 private gated continuous CD upload/playback, R2 range support and D1 metadata; #24 split-track upload and sequential playback (gapless behavior not guaranteed); #25 Club Brysi homepage promotion.

## Membership, Live Experience and site-wide design (PRs #11–#18)
- #11 selected public release; #12 live audience check-ins/reactions, private dashboard and basic abuse controls (verify production activation).
- #13 Club Brysi sign-in, invitations, notifications, playlists/favourites, member content/polls, mix requests/admin, archive and SoundCloud analytics.
- #14 branded sign-in email; #15–#18 graffiti header, full nav/social icons, active headphones marker and shared header on archive/build-your-own-mix pages.

## Foundation (PRs #1–#10)
- #1 SEO foundation; #2 Live Experience; #3 remove testing schedule; #4 searchable genre-filtered collections; #5 bookings and press kit; #6 mobile navigation/touch targets/layout stability.
- #7 cross-mix track finder; #8 Pier Mixes #1; #9–#10 friends / Jobba branding assets.

## Ongoing changelog format

Add date, short summary, PR and issue numbers, testing evidence, known limitations and actual release status. Do not record private data. Main merges and production smoke checks must be distinguished.
