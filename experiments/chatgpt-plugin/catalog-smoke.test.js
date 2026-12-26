import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { startOfficial } from "./server-official.js";

test("private and public MCP routes expose intended catalogs and protect account tools", async () => {
  Object.assign(process.env,{
    MCP_RESOURCE_URL:"https://mcp.example.test/mcp",
    IATTOM_ACCOUNT_API_URL:"https://api.example.test/",
    IATTOM_OPERATION_API_URL:"https://api.example.test/",
    CLERK_PUBLISHABLE_KEY:"pk_test_"+Buffer.from("clerk.example.test$").toString("base64"),
    CLERK_SECRET_KEY:"sk_test_fixture",
    CHATGPT_MCP_WRITES_ENABLED:"true",
    CHATGPT_PRODUCTION_RELEASED:"true",
    CLERK_TELEMETRY_DISABLED:"1"
  });
  const server=startOfficial(0);
  await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  const request=async(path,method,params={})=>fetch(origin+path,{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json, text/event-stream"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})
  });
  try {
    for(const path of ["/mcp","/mcp-public"]){
      const metadata=await fetch(origin+"/.well-known/oauth-protected-resource"+path);
      assert.equal(metadata.status,200);
      assert.equal((await metadata.json()).resource,"https://mcp.example.test"+path);
      const listed=await request(path,"tools/list");
      assert.equal(listed.status,200);
      const raw=await listed.text();
      const result=raw.startsWith("{")?JSON.parse(raw):JSON.parse(raw.split("\n").find(line=>line.startsWith("data: ")).slice(6));
      const tools=result.result.tools;
      const account=tools.find(t=>t.name==="consultar_minha_conta");
      assert.equal(account._meta.securitySchemes[0].type,"oauth2");
      assert.equal(tools.find(t=>t.name==="conhecer_iattom")._meta.securitySchemes[0].type,"noauth");
      assert.equal(tools.some(t=>t.name==="executar_modulo_iattom"),path==="/mcp");
      assert.equal(tools.some(t=>t.name==="criar_campanha_iattom"),path==="/mcp-public");
      const anon=await request(path,"tools/call",{name:"consultar_minha_conta",arguments:{}});
      assert.equal(anon.status,401);
      assert.match(anon.headers.get("www-authenticate"),new RegExp("/.well-known/oauth-protected-resource"+path));
      await anon.text();
    }
  } finally {server.closeAllConnections(); await new Promise(resolve=>server.close(resolve));}
});
