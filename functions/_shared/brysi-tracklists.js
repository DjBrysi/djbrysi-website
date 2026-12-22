// Sleeve transcription for the specific Pier Mixes #1 recording already uploaded.
const seedId='65fbe2db-65d4-46a8-9d12-3f7b79afcde8';
const seed=[["Camisra vs Madison Ave","Let Me Show U Baby (GH Booty)"],["DJ Schwede vs Gigi D'Agostino","Soldier of Bla Bla"],["Maximum Hustler vs Bros","I Owe U Module 1"],["Supafly","Got To Be Love (Alex K Remix)"],["Poppers Presents Aura","Every Little Time (Poppers Original Vocal Mix)"],["Kuta Productions","You Gotta Beat It 2003"],["Kings of Donk","More Dope Rhymes (KB Project Mix)"],["Piano Pirates","Make It On My Own (Club Mix)"],["Rezonance Q","Get On The Floor"],["Lisa Abbott","Blow Me Away (Styles & Breeze Mix)"],["Quango & Zunie","Music Is My Life 2003 (Bounce C Mix)"],["DJ Welly","Can't Get Enough (Original Mix)"],["Aldrich & Glennon","Mainline (Give It To Me Baby)"],["Lee S","Ride On Time 2005 (Da Full Package Mix)"],["DJ Disco","Get Up (Original Mix)"]].map(([artist,title])=>({artist,title,start:null}));
export const setupTracklists=env=>env.CLUB_DB.prepare('CREATE TABLE IF NOT EXISTS brysi_mix_tracklists (id TEXT PRIMARY KEY, tracks TEXT NOT NULL)').run();
export function validateTracks(tracks){
 if(!Array.isArray(tracks)||tracks.length>150)return null;let previous=-1;const result=[];
 for(const t of tracks){
  if(!t||typeof t.artist!=='string'||typeof t.title!=='string'||!t.artist.trim()||!t.title.trim()||t.artist.length>200||t.title.length>250)return null;
  if(t.start!==null){if(!Number.isFinite(t.start)||t.start<0||t.start>86400||t.start<=previous)return null;previous=t.start;}
  result.push({artist:t.artist.trim(),title:t.title.trim(),start:t.start});
 }return result;
}
export function tracksFor(row){
 if(row.track_json!=null){try{return validateTracks(JSON.parse(row.track_json))||[];}catch{return [];}}
 return row.id===seedId?seed:[];
}
export function withTracks(row){const {track_json,...publicRow}=row;return {...publicRow,tracks:tracksFor(row)};}
