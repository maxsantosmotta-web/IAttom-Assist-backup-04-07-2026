import {useState} from "react";
import {useAuth} from "@clerk/react";
import {useQuery} from "@tanstack/react-query";
import {Link} from "wouter";
import {ArrowLeft,RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
import {parseBrlCents} from "@/lib/marginReconciliation";
const BASE=import.meta.env.BASE_URL.replace(/\/$/,"");
type Row={id:string;label:string;quantity:number;unitMicros:number|null;rateSource:"historical"|"configured"|"missing";referenceMicros:number|null;totalMicros:number|null;updatedAt:string|null};
type Report={from:string;to:string;rows:Row[];knownMicros:number;unknownDebits:number;missing:string[];complete:boolean};
const money=(value:number,max=2)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:max}).format(value);
const numberInput=(v:number|null)=>v===null?"":(v/1000000).toFixed(6).replace(/0+$/,"").replace(/\.$/,"").replace(".",",");
function parseRate(value:string):number|null|undefined{
 const s=value.trim();if(!s)return null;if(!/^\d{1,6}([,.]\d{1,6})?$/.test(s))return undefined;
 const [a,b=""]=s.replace(",",".").split(".");const n=Number(a)*1000000+Number(b.padEnd(6,"0"));return n<=100000000000?n:undefined;
}
export function AdminAiCosts(){
 const {getToken}=useAuth();const [days,setDays]=useState("7");
 const [drafts,setDrafts]=useState<Record<string,string>>({}),[saving,setSaving]=useState<string|null>(null),[message,setMessage]=useState("");
 const [revenue,setRevenue]=useState(""),[other,setOther]=useState("0");
 const q=useQuery({queryKey:["admin-unit-costs",days],queryFn:async({signal})=>{
  const token=await getToken();if(!token)throw Error("Sessão indisponível");
  const res=await fetch(BASE+"/api/admin/management/unit-costs?days="+days,{headers:{Authorization:"Bearer "+token},signal,cache:"no-store"});if(!res.ok)throw Error("Consulta indisponível");return res.json() as Promise<Report>;
 },retry:false});
 const save=async(row:Row)=>{
  const rate=parseRate(drafts[row.id]??numberInput(row.unitMicros));if(rate===undefined){setMessage("Informe um custo válido (até seis casas decimais).");return;}
  setSaving(row.id);setMessage("");try{const token=await getToken();if(!token)throw Error();const res=await fetch(BASE+"/api/admin/management/unit-costs/"+encodeURIComponent(row.id),{method:"PUT",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({unitMicros:rate})});if(!res.ok)throw Error();await q.refetch();setDrafts(old=>{const copy={...old};delete copy[row.id];return copy});setMessage("Custo unitário salvo.");}catch{setMessage("Não foi possível salvar. Nenhuma regra de créditos foi alterada.");}finally{setSaving(null);}
 };
 const earnings=parseBrlCents(revenue),extras=parseBrlCents(other);
 const contribution=q.data?.complete&&earnings!==null&&earnings>0&&extras!==null ? earnings/100-q.data.knownMicros/1000000-extras/100 : null;
 return <div className="space-y-6">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/admin/analytics" className="inline-flex gap-1 items-center text-sm text-primary mb-3"><ArrowLeft className="w-4 h-4"/> Análises</Link><h2 className="text-2xl font-bold text-white">Custos operacionais de IA</h2><p className="text-sm text-muted-foreground mt-1">Estimativa por consumo registrado e custo unitário em reais. Não altera planos nem créditos.</p></div><Button variant="outline" size="sm" disabled={q.isFetching||saving!==null} onClick={()=>void q.refetch()} className="gap-2"><RefreshCw className={q.isFetching?"h-4 w-4 animate-spin":"h-4 w-4"}/> Atualizar</Button></div>
  <Select value={days} onValueChange={v=>{setDays(v);setRevenue("");setOther("0")}}><SelectTrigger className="w-52" aria-label="Período"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="7">Últimos 7 dias fechados</SelectItem><SelectItem value="30">Últimos 30 dias fechados</SelectItem></SelectContent></Select>
  {q.data&&<p className="text-xs text-muted-foreground">{q.data.from.slice(0,10)} até {q.data.to.slice(0,10)} (UTC; data final exclusiva).</p>}
  {q.isPending&&<p className="text-sm text-muted-foreground">Calculando consumo…</p>}{q.isError&&<p role="alert" className="text-sm text-amber-300">Não foi possível consultar os custos.</p>}
  {q.data&&<>
  <div className="grid gap-3 sm:grid-cols-2"><Card className="p-4 bg-[#0d1015] border-white/[0.07]"><p className="text-sm text-muted-foreground">Custo estimado dos débitos registrados</p><p className="text-2xl font-bold text-white">{money(q.data.knownMicros/1000000)}</p><Badge variant="outline" className={q.data.complete?"text-emerald-300":"text-amber-300"}>{q.data.complete?"Débitos classificados":"Subtotal parcial"}</Badge></Card><Card className="p-4 bg-[#0d1015] border-white/[0.07]"><p className="text-sm text-muted-foreground">Débitos sem classificação</p><p className="text-2xl font-bold text-white">{q.data.unknownDebits}</p><p className="text-xs text-muted-foreground">{q.data.missing.length} módulos utilizados sem custo definido.</p></Card></div>
  <Card className="p-4 bg-[#0d1015] border-white/[0.07] space-y-3"><h3 className="text-lg font-semibold">Tabela de custos unitários</h3><p className="text-xs text-muted-foreground">Referências históricas de junho de 2026. Atualize para o custo médio vigente de cada operação. A taxa atual é aplicada ao período consultado, não representa fatura histórica.</p>
  <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead><tr>{["Operação","Quantidade","Custo unitário (R$)","Subtotal estimado",""].map((h,i)=><th key={i} className="p-3 text-left text-xs text-muted-foreground">{h}</th>)}</tr></thead><tbody>{q.data.rows.map(row=><tr key={row.id} className="border-t border-white/5"><td className="p-3"><p className="font-medium">{row.label}</p><p className="text-xs text-muted-foreground">{row.rateSource==="historical"?"Referência histórica":row.rateSource==="missing"?"Não informado":row.unitMicros===null?"Sem custo informado":"Configurado"}</p></td><td className="p-3 tabular-nums">{row.quantity}</td><td className="p-3"><Input aria-label={`Custo unitário de ${row.label}`} inputMode="decimal" className="w-32" placeholder="Não informado" value={drafts[row.id]??numberInput(row.unitMicros)} onChange={e=>setDrafts(old=>({...old,[row.id]:e.target.value}))}/></td><td className="p-3 whitespace-nowrap">{row.totalMicros===null?"Não calculado":money(row.totalMicros/1000000,6)}</td><td className="p-3"><Button variant="outline" size="sm" disabled={saving!==null||!(row.id in drafts)} onClick={()=>void save(row)}>{saving===row.id?"Salvando…":"Salvar"}</Button></td></tr>)}</tbody></table></div>
  {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
  <p className="text-xs text-muted-foreground">Contagem de débitos por operação; pacotes de imagens são multiplicados pela quantidade solicitada. Não inclui gerações sem débito, falhas sem registro, nem reflete necessariamente reembolsos ou o custo efetivo do fornecedor.</p></Card>
  <Card className="p-4 bg-[#0d1015] border-white/[0.07] space-y-4"><h3 className="font-semibold">Margem estimada</h3><p className="text-sm text-muted-foreground">Informe a receita líquida conciliada do mesmo período e outros custos variáveis. O custo de IA é calculado pela tabela acima.</p><div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="net-revenue">Receita líquida (R$)</Label><Input id="net-revenue" inputMode="decimal" value={revenue} onChange={e=>setRevenue(e.target.value)} placeholder="0,00"/></div><div><Label htmlFor="other-cost">Outros custos variáveis (R$)</Label><Input id="other-cost" inputMode="decimal" value={other} onChange={e=>setOther(e.target.value)}/></div></div>
  {contribution!==null&&earnings!==null&&earnings>0?<div className="grid grid-cols-2 gap-3"><div><p className="text-xs text-muted-foreground">Contribuição estimada</p><p className="font-bold text-xl">{money(contribution)}</p></div><div><p className="text-xs text-muted-foreground">Margem estimada</p><p className="font-bold text-xl">{(100*contribution/(earnings/100)).toLocaleString("pt-BR",{maximumFractionDigits:2})}%</p></div></div>:<p className="text-xs text-amber-300">{q.data.complete?"Informe uma receita válida e maior que zero.":"Preencha os custos dos módulos utilizados e verifique os débitos não classificados."}</p>}
  <p className="text-xs text-muted-foreground">Estimativa gerencial, não lucro contábil. Não soma custos de fornecedores em duplicidade.</p></Card></>}
 </div>;
}
