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
