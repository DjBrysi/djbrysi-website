-- Apply only to the new isolated CLUB_DB, after checking schema and backup.
CREATE TABLE IF NOT EXISTS members(email TEXT PRIMARY KEY, display_name TEXT, status TEXT NOT NULL DEFAULT 'Invited' CHECK(status IN ('Invited','Active','Suspended')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS member_audit(id INTEGER PRIMARY KEY,email TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,old_status TEXT,new_status TEXT,old_name TEXT,new_name TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS member_invites(id INTEGER PRIMARY KEY,digest TEXT UNIQUE NOT NULL,approval INTEGER NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,expires TEXT NOT NULL,revoked TEXT,accepted TEXT,recipient TEXT,claim TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS mix_requests(id TEXT PRIMARY KEY,listener_name TEXT NOT NULL,email TEXT NOT NULL,mix_name TEXT NOT NULL,dedication TEXT NOT NULL DEFAULT '',tracks TEXT NOT NULL,track_count INTEGER NOT NULL,mixing_order TEXT NOT NULL,additional_tracks TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'Pending',admin_notes TEXT NOT NULL DEFAULT '',mix_url TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,scheduled_at TEXT,mix_type TEXT);
CREATE TABLE IF NOT EXISTS mix_notifications(id TEXT PRIMARY KEY,request_id TEXT NOT NULL,notification_type TEXT NOT NULL,recipient TEXT NOT NULL,delivery_status TEXT NOT NULL,provider_message_id TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS club_rate(bucket TEXT PRIMARY KEY,minute INTEGER NOT NULL,hits INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS club_rate_minute ON club_rate(minute);
CREATE INDEX IF NOT EXISTS club_mix_email ON mix_requests(email);
INSERT OR IGNORE INTO members(email,display_name,status) VALUES('brysi84@gmail.com','Brysi','Active');
CREATE TABLE IF NOT EXISTS club_content(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,link TEXT NOT NULL,available_on TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS club_polls(id TEXT PRIMARY KEY,question TEXT NOT NULL,options_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('draft','open','closed')),revision INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS club_poll_votes(poll_id TEXT NOT NULL,email TEXT NOT NULL,choice INTEGER NOT NULL,voted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(poll_id,email));
CREATE TABLE IF NOT EXISTS member_achievements(email TEXT NOT NULL,badge_id TEXT NOT NULL,earned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(email,badge_id));
CREATE TABLE IF NOT EXISTS brysi_posts(id TEXT PRIMARY KEY,kind TEXT,title TEXT,details TEXT,day TEXT,link TEXT,published INTEGER,revision INTEGER);
CREATE TABLE IF NOT EXISTS pier_track_approvals(archive_key TEXT PRIMARY KEY,track_id TEXT NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
