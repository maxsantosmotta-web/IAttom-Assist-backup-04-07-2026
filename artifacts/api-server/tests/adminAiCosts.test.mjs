import test from "node:test";
import assert from "node:assert/strict";
import {getAiCostReports,closedUtcWindow} from "../src/lib/adminAiCosts.ts";
const now=Date.parse("2026-12-31T21:20:00Z");
const env={IATTOM_COST_OPENAI_ADMIN_KEY:"fake",IATTOM_COST_OPENAI_PROJECT_ID:"proj_fixture",IATTOM_COST_FAL_BILLING_KEY:"fake",IATTOM_COST_FAL_GENERATION_KEY_ID:"fal_fixture",IATTOM_COST_HEYGEN_READ_KEY:"fake",IATTOM_COST_HEYGEN_GENERATION_KEY_ID:"hey_fixture"};
const response=x=>new Response(JSON.stringify(x),{status:200});
test("no credentials: no external request and no fabricated amount",async()=>{
 const r=await getAiCostReports(7,{},()=>{throw Error("Must not call")},now);
 assert.ok(r.providers.every(p=>p.status==="not_configured"&&p.totals.length===0));assert.equal(r.automaticMargin,null);
 assert.equal(closedUtcWindow(7,now).end,Date.parse("2026-12-31T00:00:00Z")/1000);
});
test("only scoped provider cost data, pagination and currency separation",async()=>{
 const r=await getAiCostReports(7,env,async url=>{
  if(url.hostname==="api.openai.com"){
   assert.equal(url.searchParams.get("project_ids"),"proj_fixture");
   const next=url.searchParams.has("page");
   return response({data:[{results:[{project_id:"proj_fixture",line_item:"text",amount:{currency:next?"brl":"usd",value:next?2:1.25}}]}],has_more:!next,next_page:next?null:"next"});
  }
  if(url.hostname==="api.fal.ai"){assert.equal(url.searchParams.get("source"),"billed");assert.equal(url.searchParams.get("api_key_id"),"fal_fixture");return response({billing_events:[{endpoint_id:"fixture",cost_total:.03}],has_more:false});}
  assert.equal(url.searchParams.get("api_key_id"),"hey_fixture");
  return response({data:[{api_key:{id:"hey_fixture"},charge_recorded:true,charge:{amount_usd:2,refunded:false,other_pools:0},endpoint:"video"},{api_key:{id:"hey_fixture"},charge_recorded:true,charge:{amount_usd:null,refunded:false,other_pools:0}}],has_more:false});
 },now);
 assert.deepEqual(r.providers[0].totals,[{currency:"USD",amount:1.25},{currency:"BRL",amount:2}]);assert.equal(r.providers[1].totals[0].amount,.03);assert.equal(r.providers[2].status,"partial");assert.equal(r.providers[2].unknown,1);assert.equal(r.automaticMargin,null);
 assert.ok(!JSON.stringify(r).includes("fake"));
});
test("wrong project scope and failed providers do not become zero costs",async()=>{
 const r=await getAiCostReports(7,env,async url=>url.hostname==="api.openai.com"?response({data:[{results:[{project_id:"foreign",amount:{currency:"usd",value:900}}]}],has_more:false}):new Response("",{status:403}),now);
 assert.ok(r.providers.every(p=>p.status==="unavailable"&&p.totals.length===0));
});
