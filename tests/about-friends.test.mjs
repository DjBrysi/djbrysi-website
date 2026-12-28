import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const friends=html.match(/<section class="section" id="friends">[\s\S]*?<\/section>/)[0];
const about=html.match(/<section class="section about-section" id="about">[\s\S]*?<\/section>/)[0];
test('Friends of Brysi keeps existing linked profiles, adds requested mentors and removes Sammy P',()=>{
 const cards=[...friends.matchAll(/<article class="friend-card(?: friend-logo-card)?">[\s\S]*?<\/article>/g)].map(m=>m[0]);
 for(const name of ['GRAPEY / SALAMANCO','DJ TIM BUTTERFIELD','JOE TAYLOR','SCREWY','KAI GEORGE','JOBBA','MAKE ME A DJ','KENNY HAYES']) assert.equal(cards.filter(x=>x.includes('<h3>'+name+'</h3>')).length,1,name);
 assert.equal(cards.length,8);
 assert.doesNotMatch(friends,/SAMMY P/);
 assert.match(cards.find(x=>x.includes('MAKE ME A DJ')),/href="https:\/\/makemeadj\.com\/" rel="noopener noreferrer"/);
 assert.match(cards.find(x=>x.includes('KENNY HAYES')),/href="https:\/\/www\.facebook\.com\/reboundukmusic\/" rel="noopener noreferrer"/);
});
test('About Me includes the supplied milestones and existing DJ image and Twitch link',()=>{
 for(const phrase of ['Virtual DJ','Make Me A DJ','Out The Box','Jay Stevens (Madjicman)','Rest in peace, Madjicman','Kenny Hayes at Rebound Studio','Grapey','Club Brysi','Music Brings People Together.','brysi-dj.png','https://www.twitch.tv/brysi84'])assert.ok(about.includes(phrase),phrase);
});

test('mentor logo cards use the original complete images with correct intrinsic dimensions',()=>{
 for(const [name,width,height,digest] of [['make-me-a-dj-logo.png',245,81,'65d30d625fd3222e324bb72d83480abff6691d7db4395cd7066b48ccc0534981'],['rebound-studio-logo.png',1019,431,'4b6f7049ffc71449e6fa55589774651dbdad5be9e196a1424d85ca8806933cbd']]){
  assert.ok(friends.includes('src="'+name+'"'));
  const bytes=readFileSync(new URL('../'+name,import.meta.url));
  assert.equal(bytes.readUInt32BE(16),width);assert.equal(bytes.readUInt32BE(20),height);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
 }
 assert.match(html,/#friends \.friend-logo img\{[^}]*object-fit:contain/);
});

test('all eight cards share a consistent image format and owner-supplied descriptions',()=>{
 const cards=[...friends.matchAll(/<article class="friend-card friend-logo-card">[\s\S]*?<\/article>/g)].map(m=>m[0]);
 assert.equal(cards.length,8);for(const card of cards)assert.match(card,/class="(?:friend-avatar friend-avatar-photo )?friend-logo"/);
 const descriptions={"GRAPEY / SALAMANCO":"Unrestricted Bounce Resident and OG Pier Head","DJ TIM BUTTERFIELD":"Unrestricted Bounce Resident and OG Pier Head","JOE TAYLOR":"Wales' Number 1 DJ and OG Pier Head","SCREWY":"Unrestricted Bounce Resident and OG Pier Head","KAI GEORGE":"North West's Youngest Bounce DJ","JOBBA":"Lifelong Friend, Author and owner of Rebel Skull Productions"};
 for(const [name,description] of Object.entries(descriptions))assert.ok(cards.find(c=>c.includes('<h3>'+name+'</h3>'))?.includes('<p>'+description+'</p>'),name);
 assert.match(html,/#friends \.friend-logo\{[^}]*max-width:160px[^}]*aspect-ratio:1\/1/);
 assert.match(html,/#friends \.friend-logo img\{[^}]*object-fit:contain/);
 assert.equal((friends.match(/data-soundcloud-profile=/g)||[]).length,5);
});

test('About uses the standard full-width heading and keeps the original photograph centred and uncropped',()=>{
 assert.match(about,/<header class="section-heading">[\s\S]*?<\/header>\s*<div class="about-copy"><img[^>]+class="dj-photo"[^>]+src="brysi-dj\.png\?v=20261014-15"[^>]*>/);
 assert.match(html,/#about\.about-section\{display:block\}/);
 assert.match(html,/#about \.dj-photo\{[^}]*width:min\(100%,420px\)[^}]*height:auto[^}]*object-fit:contain[^}]*margin:0 auto/);
 assert.match(about,/<aside class="about-tribute" aria-labelledby="madjicman-tribute"><h3 id="madjicman-tribute">In memory of Madjicman<\/h3>[\s\S]*?Jay Stevens \(Madjicman\)[\s\S]*?<\/aside>/);
 assert.ok(html.indexOf(about)<html.indexOf(friends));
 assert.match(about,/05 \/ BEHIND THE DECKS/);
 assert.match(friends,/06 \/ THE CREW/);
});
