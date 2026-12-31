import test from "node:test";
import assert from "node:assert/strict";
import {contributionMargin,parseBrlCents} from "../src/lib/marginReconciliation.ts";
test("only valid reconciled amounts produce margin",()=>{
 assert.equal(parseBrlCents("100,50"),10050);
 assert.equal(parseBrlCents("1.234,56"),null);
 assert.equal(contributionMargin("100","40",false),null);
 assert.equal(contributionMargin("0","40",true),null);
 assert.deepEqual(contributionMargin("100","40",true),{revenue:10000,cost:4000,contribution:6000,percentage:60});
 assert.equal(contributionMargin("100","120",true).percentage,-20);
});
