type Obj=Record<string,unknown>;
type Provider="OpenAI"|"fal.ai"|"HeyGen";
type Entry={line:string;currency:string;amount:number};
type Report={provider:Provider;status:"available"|"partial"|"not_configured"|"unavailable";totals:{currency:string;amount:number}[];lines:Entry[];unknown:number;note:string};
type Adapter={provider:Provider;url:string;headers:Record<string,string>;cursorField:string;cursorParam:string;parse:(data:Obj)=>{entries:Entry[];unknown:number}};
const obj=(x:unknown):Obj=>x&&typeof x==="object"&&!Array.isArray(x)?x as Obj:{};
function rows(x:unknown):Obj[]{if(!Array.isArray(x))throw new Error("Invalid provider response");return x.map(obj);}
function currency(value:unknown):string|null{return typeof value==="string"&&/^[A-Za-z]{3}$/.test(value)?value.toUpperCase():null;}
function money(value:unknown):number|null{return typeof value==="number"&&Number.isFinite(value)?value:null;}
function summarize(provider:Provider,status:Report["status"],entries:Entry[],unknown:number,note:string):Report{
  const totals=new Map<string,number>(),lines=new Map<string,Entry>();
  for(const e of entries){
    totals.set(e.currency,(totals.get(e.currency)??0)+e.amount);
    const id=e.currency+";"+e.line;
    const current=lines.get(id);lines.set(id,{...e,amount:(current?.amount??0)+e.amount});
  }
  return {provider,status,totals:[...totals].map(([currency,amount])=>({currency,amount})),lines:[...lines.values()].sort((a,b)=>a.line.localeCompare(b.line)),unknown,note};
}
export function closedUtcWindow(days:number,now=Date.now()){
  const end=Math.floor(now/86400000)*86400;
  return {start:end-days*86400,end};
}
async function collect(adapter:Adapter,fetcher:typeof fetch,signal:AbortSignal){
  const entries:Entry[]=[];let unknown=0,cursor:string|undefined;
  const seen=new Set<string>();
  for(let i=0;i<10;i++){
    const url=new URL(adapter.url);
    if(cursor)url.searchParams.set(adapter.cursorParam,cursor);
    const response=await fetcher(url,{method:"GET",headers:adapter.headers,signal,redirect:"error"});
    if(!response.ok)throw new Error("Billing lookup unavailable");
    const data=obj(await response.json());
    const parsed=adapter.parse(data);
    entries.push(...parsed.entries);unknown+=parsed.unknown;
    if(data.has_more===false)return {entries,unknown,truncated:false};
    if(data.has_more!==true)throw new Error("Missing pagination state");
    const next=data[adapter.cursorField];
    if(typeof next!=="string"||!next||seen.has(next))throw new Error("Invalid pagination cursor");
    seen.add(next);cursor=next;
  }
  return {entries,unknown,truncated:true};
}
function openaiAdapter(key:string,project:string,start:number,end:number):Adapter{
  const u=new URL("https://api.openai.com/v1/organization/costs");
  u.searchParams.set("start_time",String(start));u.searchParams.set("end_time",String(end));
  u.searchParams.set("bucket_width","1d");u.searchParams.set("limit","31");
  u.searchParams.append("project_ids",project);u.searchParams.append("group_by","project_id");u.searchParams.append("group_by","line_item");
  return {provider:"OpenAI",url:u.href,headers:{Authorization:"Bearer "+key},cursorField:"next_page",cursorParam:"page",parse:data=>{
    const entries:Entry[]=[];let unknown=0;
    for(const bucket of rows(data.data))for(const item of rows(bucket.results)){
      if(item.project_id!==project)throw new Error("Unscoped cost result");
      const amount=obj(item.amount),value=money(amount.value),unit=currency(amount.currency);
      if(value===null||unit===null){unknown++;continue;}
      entries.push({line:typeof item.line_item==="string"?item.line_item:"Sem detalhamento",currency:unit,amount:value});
    }
    return {entries,unknown};
  }};
}
function falAdapter(key:string,keyId:string,start:number,end:number):Adapter{
  const u=new URL("https://api.fal.ai/v1/models/billing-events");
  u.searchParams.set("start",new Date(start*1000).toISOString());u.searchParams.set("end",new Date(end*1000).toISOString());
  u.searchParams.set("source","billed");u.searchParams.set("api_key_id",keyId);u.searchParams.set("limit","100");
  return {provider:"fal.ai",url:u.href,headers:{Authorization:"Key "+key},cursorField:"next_cursor",cursorParam:"cursor",parse:data=>{
    const entries:Entry[]=[];let unknown=0;
    for(const row of rows(data.billing_events)){
      const amount=money(row.cost_total);
      if(amount===null){unknown++;continue;}
      // This feed reports provider-calculated USD cost for billed requests; not reconciled invoice totals.
      entries.push({line:typeof row.endpoint_id==="string"?row.endpoint_id:"Sem detalhamento",currency:"USD",amount});
    }
    return {entries,unknown};
  }};
}
function heygenAdapter(key:string,keyId:string,start:number,end:number):Adapter{
  const u=new URL("https://api.heygen.com/v3/requests");
  u.searchParams.set("start_time",String(start));u.searchParams.set("end_time",String(end));u.searchParams.set("api_key_id",keyId);u.searchParams.set("limit","100");
  return {provider:"HeyGen",url:u.href,headers:{"X-Api-Key":key},cursorField:"next_token",cursorParam:"token",parse:data=>{
    const entries:Entry[]=[];let unknown=0;
    for(const row of rows(data.data)){
      if(obj(row.api_key).id!==keyId)throw new Error("Unscoped cost result");
      if(row.charge_recorded!==true){unknown++;continue;}
      if(row.charge===null)continue;
      const charge=obj(row.charge),value=money(charge.amount_usd);
      // A partial refund or charge from another pool cannot be converted from credits into money.
      if(value===null||charge.refunded!==false||typeof charge.other_pools!=="number"||charge.other_pools!==0){unknown++;continue;}
      entries.push({line:typeof row.endpoint==="string"?row.endpoint:"Sem detalhamento",currency:"USD",amount:value});
    }
    return {entries,unknown};
  }};
}
type Env=Record<string,string|undefined>;
export async function getAiCostReports(days:number,env:Env,fetcher:typeof fetch=fetch,now=Date.now()){
  const {start,end}=closedUtcWindow(days,now);
  const config=[
    {provider:"OpenAI" as const,key:env.IATTOM_COST_OPENAI_ADMIN_KEY,scope:env.IATTOM_COST_OPENAI_PROJECT_ID,build:openaiAdapter,note:"Custos reportados pelo projeto OpenAI dedicado."},
    {provider:"fal.ai" as const,key:env.IATTOM_COST_FAL_BILLING_KEY,scope:env.IATTOM_COST_FAL_GENERATION_KEY_ID,build:falAdapter,note:"Valores reportados nos eventos faturados, sujeitos à conciliação da fatura."},
    {provider:"HeyGen" as const,key:env.IATTOM_COST_HEYGEN_READ_KEY,scope:env.IATTOM_COST_HEYGEN_GENERATION_KEY_ID,build:heygenAdapter,note:"Somente cobranças com valor monetário conhecido; créditos e reembolsos sem valor líquido não são convertidos."},
  ];
  const providers=await Promise.all(config.map(async c=>{
    if(!c.key?.trim()||!c.scope?.trim())return summarize(c.provider,"not_configured",[],0,"Falta configurar a credencial de consulta e o identificador do projeto/chave dedicado.");
    try{
      const adapter=c.build(c.key.trim(),c.scope.trim(),start,end);
      const p=await collect(adapter,fetcher,AbortSignal.timeout(12000));
      return summarize(c.provider,p.unknown||p.truncated?"partial":"available",p.entries,p.unknown,c.note+(p.truncated?" Limite de páginas atingido; total parcial.":""));
    }catch{return summarize(c.provider,"unavailable",[],0,"Consulta ao fornecedor indisponível ou resposta sem escopo verificável.");}
  }));
  return {from:new Date(start*1000).toISOString(),to:new Date(end*1000).toISOString(),providers,automaticMargin:null,marginCoverage:"A margem automática exige receitas líquidas conciliadas de Stripe e Google Play Store, outros custos variáveis e valores na mesma moeda."};
}
