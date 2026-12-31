import test from "node:test";
import assert from "node:assert/strict";
import {normalizePaymentEvent} from "../src/lib/adminPaymentEvents.ts";
const customers=new Map([["cus_test",{id:4,email:"fixture@example.invalid"}]]);
function event(type,object){return {id:"evt_fixture",type,created:1798718400,livemode:false,data:{object}}}
test("declined payment is distinguished from generic failure and no sensitive details leave the provider object",()=>{
  const r=normalizePaymentEvent(event("payment_intent.payment_failed",{customer:"cus_test",amount:1990,currency:"brl",last_payment_error:{decline_code:"insufficient_funds",message:"secret"},client_secret:"SECRET"}),customers);
  assert.equal(r.kind,"declined");assert.equal(r.amount,1990);assert.equal(r.currency,"BRL");assert.equal(r.liveMode,false);assert.ok(!JSON.stringify(r).includes("secret"));assert.ok(!JSON.stringify(r).includes("SECRET"));
  assert.equal(normalizePaymentEvent(event("payment_intent.payment_failed",{customer:"cus_test"}),customers).kind,"failed");
});
test("subscription cancellation is not a failed payment or money movement",()=>{const r=normalizePaymentEvent(event("customer.subscription.deleted",{customer:{id:"cus_test"},amount:100,currency:"brl"}),customers);assert.equal(r.kind,"canceled");assert.equal(r.amount,null);assert.equal(r.currency,null)});
test("linked charge is not counted twice and foreign events are excluded",()=>{assert.equal(normalizePaymentEvent(event("charge.failed",{customer:"cus_test",payment_intent:"pi_test"}),customers),null);assert.equal(normalizePaymentEvent(event("payment_intent.payment_failed",{customer:"cus_other"}),customers),null);assert.equal(normalizePaymentEvent(event("charge.failed",{customer:"cus_test",failure_code:"card_declined"}),customers).kind,"declined")});
