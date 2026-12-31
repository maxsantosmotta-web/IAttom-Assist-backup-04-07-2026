// Administrative estimates only. No generation, payment, or credit writes.
export const COST_UNITS = [
 {id:"product_discovery",label:"Buscar produtos",reference:24000},
 {id:"product_validation",label:"Validar produto",reference:24000},
 {id:"campaign",label:"Criar campanha",reference:47000},
 {id:"content",label:"Criar conteúdo",reference:40000},
 {id:"video_script",label:"Scripts de vídeo",reference:18000},
 {id:"prompt_creation",label:"Criar prompt",reference:null},
 {id:"iattom_help",label:"IAttom Help",reference:null},
 {id:"image",label:"Gerar imagem",reference:970000},
 {id:"video_effect",label:"Imagem com efeito",reference:null},
 {id:"video",label:"Gerar vídeo",reference:null},
] as const;
export type CostId=typeof COST_UNITS[number]["id"];
export type DebitRow={feature:string|null;balance_type:string|null;video_effect:boolean;n: number|string};
export type RateRow={module:string;unit_micros:number|string|null;updated_at:Date|string;actor_id:number};
const ids=new Set<string>(COST_UNITS.map(x=>x.id));
export function validRate(id:unknown,rate:unknown):id is CostId {
 return typeof id==="string"&&ids.has(id)&&(rate===null||(typeof rate==="number"&&Number.isSafeInteger(rate)&&rate>=0&&rate<=100000000000));
}
export function summarizeUnitCosts(debits:DebitRow[],rates:RateRow[]){
 const counts=new Map<string,number>();let unknownDebits=0;
 for(const d of debits){
  const n=Number(d.n);if(!Number.isSafeInteger(n)||n<0)throw new Error("Invalid debit count");
  const image=/^creativeImage([123])$/.exec(d.feature??"");
  const id=image?"image":d.balance_type==="video"?(d.video_effect?"video_effect":"video"):d.feature;
  if(!id||!ids.has(id)||id==="image"&&!image){unknownDebits+=n;continue;}
  counts.set(id,(counts.get(id)??0)+n*(image?Number(image[1]):1));
 }
 const current=new Map(rates.map(r=>[r.module,r]));
 const rows=COST_UNITS.map(m=>{
  const rate=current.get(m.id);const unitMicros=rate?rate.unit_micros===null?null:Number(rate.unit_micros):m.reference;
  if(!validRate(m.id,unitMicros))throw new Error("Invalid stored rate");
  const quantity=counts.get(m.id)??0;
  return {id:m.id,label:m.label,quantity,unitMicros,rateSource:rate?"configured":m.reference===null?"missing":"historical",referenceMicros:m.reference,updatedAt:rate?.updated_at??null,totalMicros:unitMicros===null?(quantity===0?0:null):unitMicros*quantity};
 });
 const knownMicros=rows.reduce((s,r)=>s+(r.totalMicros??0),0);
 const missing=rows.filter(r=>r.quantity>0&&r.unitMicros===null).map(r=>r.id);
 return {rows,knownMicros,unknownDebits,missing,complete:missing.length===0&&unknownDebits===0};
}
