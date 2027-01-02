import test from "node:test";
import assert from "node:assert/strict";
import {coordinationFromComments,QUEUE_URL} from "../lib/commandCoordination.mjs";
const comment = (id,body,login="souzalrns") => ({id,body,user:{login},created_at:"2026-12-28T20:00:00Z"});
test("an instruction or third-party comment does not confirm the connection",()=>{
 const r=coordinationFromComments([comment(1,"Teste: GPT: LRNS-HANDSHAKE-01 confirmado"),comment(2,"GPT: LRNS-HANDSHAKE-01 confirmado","someone")]);
 assert.equal(r.confirmation,null);
 assert.equal(r.messages.length,2);
});
test("confirmation is a recorded event, links are constructed from stable trusted source",()=>{
 const r=coordinationFromComments([comment(2,"GPT: LRNS-HANDSHAKE-01 confirmado\nEvidência"),comment(3,"not a confirmation")],true);
 assert.equal(r.confirmation.url,QUEUE_URL+"#issuecomment-2");
 assert.equal(r.messages[0].id,3);
 assert.equal(r.partial,true);
});
