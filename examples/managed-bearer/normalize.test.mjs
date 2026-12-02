import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAgentToken} from './normalize.mjs';

const cases=[
 ["header only","Bearer synthetic-a",{},true],
 ["body only",undefined,{agent_token:"synthetic-a"},true],
 ["matching both","Bearer synthetic-a",{agent_token:"synthetic-a"},true],
 ["conflicting both","Bearer synthetic-a",{agent_token:"synthetic-b"},false],
 ["malformed header","Basic synthetic-a",{agent_token:"synthetic-a"},false],
 ["empty header","Bearer ",{},false],
 ["duplicated header",["Bearer synthetic-a","Bearer synthetic-a"],{},false],
 ["merged header","Bearer synthetic-a, Bearer synthetic-b",{},false],
 ["empty body",undefined,{agent_token:""},false],
 ["non-string body","Bearer synthetic-a",{agent_token:42},false],
 ["missing",undefined,{},false],
 ["case insensitive scheme","bearer synthetic-a",{},true],
 ["line break","Bearer synthetic-a\n",{},false],
 ["body line break",undefined,{agent_token:"synthetic-a\n"},false],
 ["null body","Bearer synthetic-a",null,false],
 ["array body","Bearer synthetic-a",[],false]
];
for(const [name,header,body,want] of cases)test(name,()=>{
 const actual=normalizeAgentToken(header,body);
 assert.equal(actual.ok,want);
 if(want)assert.equal(actual.token,"synthetic-a");
 else {assert.equal(Object.hasOwn(actual,"token"),false);assert.ok(!JSON.stringify(actual).includes("synthetic-"));}
});
