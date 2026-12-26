import test from "node:test";
import assert from "node:assert/strict";
import { createIattomClient } from "./iattom-client.js";
const baseUrl = "https://example.invalid";
test("default transport rejects writes and legacy routes", async () => {
 const client = createIattomClient({baseUrl,token:"unit-test",fetchImpl:()=>{throw Error("unexpected network")}});
 await assert.rejects(client("/api/chatgpt/operations/execute",{method:"POST",body:{}}),/Operation not enabled/);
 await assert.rejects(client("/api/ai/content"),/Operation not enabled/);
});
test("explicit transport allows only canonical operations", async () => {
 const client = createIattomClient({baseUrl,token:"unit-test",allowWrites:true,fetchImpl:async (url,options)=>({url:String(url),method:options.method})});
 assert.deepEqual(await client("/api/chatgpt/operations/save",{method:"POST",body:{}}),{url:baseUrl+"/api/chatgpt/operations/save",method:"POST"});
 await assert.rejects(client("/api/help/chat",{method:"POST",body:{}}),/Operation not enabled/);
});
test("rejects insecure origins",()=>assert.throws(()=>createIattomClient({baseUrl:"http://example.invalid",token:"unit-test"}),/Invalid API origin/));

import { oauthRecovery, upstreamOauthRecovery } from "./oauth-recovery.js";
const mcpRoot = "https://example.invalid";
test("401 returns route-specific OAuth recovery metadata", async () => {
 for (const path of ["/mcp", "/mcp-public"]) {
  const result = await upstreamOauthRecovery(new Response("{}", { status:401 }), mcpRoot+path);
  assert.equal(result.isError,true);
  assert.match(result._meta["mcp/www_authenticate"][0],new RegExp("/.well-known/oauth-protected-resource"+path+'"'));
  assert.match(result._meta["mcp/www_authenticate"][0], /error="invalid_token"/);
 }
});
test("403 distinguishes profile scope from plan restrictions; response remains readable",async()=>{
 const body=new Response(JSON.stringify({error:"plan_required"}),{status:403});
 assert.equal(await upstreamOauthRecovery(body,mcpRoot+"/mcp-public"),null);
 assert.equal((await body.json()).error,"plan_required");
 const profile=new Response(JSON.stringify({error:"Profile scope required"}),{status:403});
 assert.match((await upstreamOauthRecovery(profile,mcpRoot+"/mcp-public"))._meta["mcp/www_authenticate"][0],/insufficient_scope/);
});
test("successful requests, 404 and temporary failures don't trigger reconnection",async()=>{
 for(const status of [200,404,429,503]) assert.equal(await upstreamOauthRecovery(new Response("{}",{status}),mcpRoot+"/mcp"),null);
});
