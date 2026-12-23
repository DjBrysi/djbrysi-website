import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const friends=html.match(/<section class="section" id="friends">[\s\S]*?<\/section>/)[0];
const about=html.match(/<section class="section about-section" id="about">[\s\S]*?<\/section>/)[0];
test('Friends of Brysi keeps existing linked profiles, adds requested mentors and removes Sammy P',()=>{
 const cards=[...friends.matchAll(/<article class="friend-card">[\s\S]*?<\/article>/g)].map(m=>m[0]);
 for(const name of ['GRAPEY / SALAMANCO','DJ TIM BUTTERFIELD','JOE TAYLOR','SCREWY','KAI GEORGE','JOBBA','MAKE ME A DJ','KENNY HAYES']) assert.equal(cards.filter(x=>x.includes('<h3>'+name+'</h3>')).length,1,name);
 assert.equal(cards.length,8);
 assert.doesNotMatch(friends,/SAMMY P/);
 assert.match(cards.find(x=>x.includes('MAKE ME A DJ')),/href="https:\/\/makemeadj\.com\/" rel="noopener noreferrer"/);
 assert.match(cards.find(x=>x.includes('KENNY HAYES')),/href="https:\/\/www\.facebook\.com\/reboundukmusic\/" rel="noopener noreferrer"/);
});
test('About Me includes the supplied milestones and existing DJ image and Twitch link',()=>{
 for(const phrase of ['Virtual DJ','Make Me A DJ','Out The Box','Jay Stevens (Madjicman)','Rest in peace, Madjicman','Kenny Hayes at Rebound Studio','Grapey','Club Brysi','Music Brings People Together.','brysi-dj.png','https://www.twitch.tv/brysi84'])assert.ok(about.includes(phrase),phrase);
});
