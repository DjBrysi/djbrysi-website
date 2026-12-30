# Pier CD Player V1
- Admin: /mix-admin/pier-cds (existing owner Access JWT required by middleware and API). Ensure the Cloudflare Access application covers /mix-admin/* and /api/mix-admin/*.
- Private test: choose archive edition and disc, load a local MP3, capture timestamp positions. No file transfer during local playback.
- Cloudflare Pages production: create a dedicated R2 bucket with public access disabled (no public dev URL/custom domain) and bind it as PIER_CD_AUDIO. Existing CLUB_DB is reused. API creates pier_cd_audio on first admin connection. No storage access until binding exists. Never bind a public bucket.
- Uploads use request streams (maximum 90,000,000 bytes per MP3); larger files require a future multipart implementation. Every new ID starts private. Objects use pier-cds/<UUID>.mp3. Owner removal deletes one stored copy (audio first, then its rows) after confirmation. Approved CDs must be disabled first. Release artwork is kept.
- BRYSI_PIER_STREAMING_ENABLED defaults OFF. Only set to 1 after authorised testing and rights have been verified. Each individual CD must also be rights-approved with evidence. Approving a newer version unapproves older versions for the same edition/disc.
- Members API uses existing active Club session middleware, checks feature flag and approval, and serves range requests from R2. No direct R2 URLs. Favorites/resume are browser-local in V1; no cross-device account sync or plays analytics.
- Test with original/authorised audio; run node --test tests/pier-cds.test.mjs. Test admin upload, stored seeking, anonymous/member access, disabled flag, explicit per-CD approval and revocation before enabling any live playback. Configure test bucket and separate DB in approved preview environment if available. Never enable streaming to test an uncleared CD.

## Split import
- Select release and disc, select up to 40 separate MP3s (90 MB per file), verify filename order and suggested positional tracklist matches. Durations read locally. Tracks retain original files and can play individually or advance sequentially. Gaps may occur at file boundaries; true gapless playback not yet verified.
- Each upload is staged privately under a batch UUID. The finalise operation verifies all part metadata and creates the CD and track manifest atomically in D1. Failed imports attempt to discard staging objects; interrupted browser sessions may leave private orphan objects for later cleanup. Rights approval and release flag remain mandatory.

## Series import
- Choose the folder that holds the CD folders. Each folder is matched to an archive release by its USB title. Only single-disc releases with the expected file count are queued; CDs already stored are skipped.
- Tracks match by position when the counts agree, otherwise by the number in the file name. Unmatched files are stored without a track match.
- Every CD is stored as a private draft through the existing split-import API. Series import never records permission or enables member playback.

## Owner test
- /mix-admin/pier-test shows the live archive page and member player to the owner only, using /api/mix-admin/pier-test. Both check the owner Access sign-in.
- It follows the member rules: only CDs with recorded permission appear. BRYSI_PIER_STREAMING_ENABLED stays off and members still get nothing. A recorded entry is not proof that rights are cleared.
