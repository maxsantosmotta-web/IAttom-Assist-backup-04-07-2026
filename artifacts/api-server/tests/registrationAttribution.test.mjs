import test from "node:test";
import assert from "node:assert/strict";
import {acceptedSource,isFreshRegistration} from "../src/lib/adminManagementUsers.ts";
import {formatUser} from "../src/lib/adminManagementUsers.ts";
test("only known attribution values and new accounts are accepted",()=>{
 const now=Date.parse("2026-12-31T10:00:00Z");
 assert.ok(acceptedSource("E-mail marketing"));assert.ok(acceptedSource("Google Play Store"));assert.ok(!acceptedSource("Brevo"));assert.ok(!acceptedSource("Não identificado"));
 assert.ok(isFreshRegistration(now-120000,now-180000,now));
 assert.ok(!isFreshRegistration(now-31*60000,now-32*60000,now));
 assert.ok(!isFreshRegistration(now-120000,now,now));
 assert.ok(!isFreshRegistration(now-120000,now-25*3600000,now));
});
test("persisted attribution wins; missing historical source is not invented",()=>{
 const row={id:1,clerkId:"fixture",email:"fixture@example.invalid",name:null,role:"user",plan:"free",createdAt:"2026-12-31T10:00:00Z",recordedSource:"Google Play Store"};
 assert.equal(formatUser(row,{privateMetadata:{iattomRegistrationSource:"Instagram"}}).source,"Google Play Store");
 assert.equal(formatUser({...row,recordedSource:null}).source,"Não identificado");
});
