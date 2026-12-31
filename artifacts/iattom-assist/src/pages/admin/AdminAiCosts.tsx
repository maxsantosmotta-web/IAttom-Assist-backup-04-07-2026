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
import {Checkbox} from "@/components/ui/checkbox";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
import {contributionMargin} from "@/lib/marginReconciliation";
const BASE=import.meta.env.BASE_URL.replace(/\/$/,"");
type Amount={currency:string;amount:number};
type Provider={provider:string;status:"available"|"partial"|"not_configured"|"unavailable";totals:Amount[];lines:(Amount&{line:string})[];unknown:number;note:string};
type Report={from:string;to:string;providers:Provider[];marginCoverage:string;automaticMargin:null};
const stateLabels={available:"Consultado",partial:"Parcial",not_configured:"Não configurado",unavailable:"Indisponível"};
const money=(value:number,currency:string)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency,maximumFractionDigits:6}).format(value);
export function AdminAiCosts(){
  const {getToken}=useAuth();const [days,setDays]=useState("7");
  const [revenue,setRevenue]=useState(""),[cost,setCost]=useState(""),[confirmed,setConfirmed]=useState(false);
  const q=useQuery({queryKey:["admin-ai-costs",days],queryFn:async({signal})=>{
    const token=await getToken();if(!token)throw new Error("Sessão indisponível");
    const res=await fetch(BASE+"/api/admin/management/ai-costs?days="+days,{headers:{Authorization:"Bearer "+token},signal,cache:"no-store"});
    if(!res.ok)throw new Error("Consulta indisponível");return res.json() as Promise<Report>;
  },retry:false});
  const margin=contributionMargin(revenue,cost,confirmed);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/admin/analytics" className="inline-flex gap-1 items-center text-sm text-primary mb-3"><ArrowLeft className="w-4 h-4"/> Análises</Link><h2 className="text-2xl font-bold text-white">Custos operacionais de IA</h2><p className="text-sm text-muted-foreground mt-1">Valores reportados pelos fornecedores, por moeda.</p></div><Button variant="outline" size="sm" disabled={q.isFetching} onClick={()=>void q.refetch()} className="gap-2"><RefreshCw className={q.isFetching?"h-4 w-4 animate-spin":"h-4 w-4"}/> Atualizar</Button></div>
    <Select value={days} onValueChange={v=>{setDays(v);setRevenue("");setCost("");setConfirmed(false)}}><SelectTrigger className="w-48" aria-label="Período"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="7">Últimos 7 dias fechados</SelectItem><SelectItem value="30">Últimos 30 dias fechados</SelectItem></SelectContent></Select>
    {q.data&&<p className="text-xs text-muted-foreground">{q.data.from.slice(0,10)} até {q.data.to.slice(0,10)} (UTC; data final exclusiva).</p>}
    {q.isPending&&<p className="text-sm text-muted-foreground">Consultando fornecedores…</p>}{q.isError&&<p role="alert" className="text-sm text-amber-300">Não foi possível consultar os custos.</p>}
    <div className="grid gap-3 sm:grid-cols-3">{q.data?.providers.map(p=><Card key={p.provider} className="p-4 bg-[#0d1015] border-white/[0.07] space-y-3"><div className="flex flex-wrap justify-between gap-2 items-center"><h3 className="font-semibold">{p.provider}</h3><Badge variant="outline" className={p.status==="available"?"text-emerald-300 border-emerald-300/20":"text-amber-300 border-amber-300/20"}>{stateLabels[p.status]}</Badge></div>
    {p.totals.length?p.totals.map(t=><p className="text-xl font-bold text-white" key={t.currency}>{money(t.amount,t.currency)}</p>):<p className="text-sm text-muted-foreground">{p.status==="available"?"Nenhuma cobrança informada no período":"Sem valor confirmado"}</p>}
    <p className="text-xs text-muted-foreground">{p.note}</p>{p.unknown>0&&<p className="text-xs text-amber-300">{p.unknown} registros sem valor monetário líquido verificável.</p>}</Card>)}</div>
    {q.data?.providers.some(p=>p.lines.length>0)&&<Card className="overflow-hidden bg-[#0d1015] border-white/[0.07]"><div className="overflow-x-auto"><table className="w-full min-w-[540px] text-sm"><thead><tr>{["Fornecedor","Serviço","Custo informado"].map(h=><th key={h} className="p-4 text-left text-xs text-muted-foreground">{h}</th>)}</tr></thead><tbody>{q.data.providers.flatMap(p=>p.lines.map(l=><tr key={p.provider+l.line+l.currency} className="border-t border-white/5"><td className="p-4">{p.provider}</td><td className="p-4 break-all">{l.line}</td><td className="p-4 whitespace-nowrap">{money(l.amount,l.currency)}</td></tr>))}</tbody></table></div></Card>}
    <Card className="bg-[#0d1015] border-white/[0.07] p-4 space-y-4"><h3 className="font-semibold text-white">Margem de contribuição</h3><Badge variant="outline" className="text-amber-300 border-amber-300/20">Cálculo automático indisponível</Badge><p className="text-sm text-muted-foreground">{q.data?.marginCoverage??"Requer conciliação de receita líquida e custos variáveis na mesma moeda."}</p>
    <div className="border-t border-white/10 pt-4 space-y-3"><h4 className="text-sm font-medium">Conciliação manual (não salva)</h4><div className="grid sm:grid-cols-2 gap-3"><div><Label htmlFor="reconciled-revenue">Receita líquida do período (R$)</Label><Input id="reconciled-revenue" inputMode="decimal" value={revenue} onChange={e=>{setRevenue(e.target.value);setConfirmed(false)}} placeholder="0,00"/></div><div><Label htmlFor="reconciled-cost">Custos variáveis totais (R$)</Label><Input id="reconciled-cost" inputMode="decimal" value={cost} onChange={e=>{setCost(e.target.value);setConfirmed(false)}} placeholder="0,00"/></div></div><div className="flex gap-2 items-start"><Checkbox id="margin-confirm" checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/><Label htmlFor="margin-confirm" className="text-xs leading-relaxed">Confirmei todos os valores no mesmo período e em reais, sem duplicar taxas ou despesas.</Label></div>
    {margin&&<div className="grid grid-cols-2 gap-3"><div><p className="text-xs text-muted-foreground">Contribuição</p><p className="font-bold text-xl text-white">{money(margin.contribution/100,"BRL")}</p></div><div><p className="text-xs text-muted-foreground">Margem</p><p className="font-bold text-xl text-white">{margin.percentage.toLocaleString("pt-BR",{maximumFractionDigits:2})}%</p></div></div>}
    {confirmed&&!margin&&<p role="alert" className="text-xs text-amber-300">Informe valores numéricos válidos e receita maior que zero.</p>}<p className="text-xs text-muted-foreground">O resultado manual não é lucro líquido contábil e não substitui os relatórios de recebimentos e faturas.</p></div></Card>
  </div>;
}
