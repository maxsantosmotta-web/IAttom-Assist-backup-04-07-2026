import { useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, CreditCard, AlertCircle, CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from "@/components/ui/select";
const BASE=import.meta.env.BASE_URL.replace(/\/$/,"");
type PaymentEvent={id:string;email:string;provider:string;kind:"declined"|"failed"|"canceled";reason:string;amount:number|null;currency:string|null;createdAt:string;liveMode:boolean};
type Result={rows:PaymentEvent[];truncated:boolean;from:string;to:string;coverage:{stripe:string;googlePlay:string}};
const labels={declined:"Recusado",failed:"Falha",canceled:"Cancelado"};
function money(r:PaymentEvent){
  if(r.amount===null||!r.currency)return "—";
  if(r.currency==="BRL")return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(r.amount/100);
  return r.amount.toLocaleString("pt-BR")+" unidade(s) mínima(s) "+r.currency;
}
const date=(s:string)=>new Date(s).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
export function AdminPaymentEvents(){
  const {getToken}=useAuth();
  const [days,setDays]=useState("7");
  const [kind,setKind]=useState("all");
  const query=useQuery({queryKey:["admin-payment-events",days],queryFn:async({signal})=>{
    const token=await getToken();if(!token)throw new Error("Sessão indisponível");
    const res=await fetch(BASE+"/api/admin/management/payments?days="+days,{headers:{Authorization:"Bearer "+token},signal,cache:"no-store"});
    if(!res.ok)throw new Error("Consulta indisponível");
    return res.json() as Promise<Result>;
  },retry:false});
  const rows=query.data?.rows;
  const visible=rows?.filter(r=>kind==="all"||r.kind===kind)??[];
  return <div className="space-y-6">
    <div className="flex flex-wrap justify-between items-start gap-3"><div><p className="text-xs text-primary uppercase tracking-widest font-medium mb-1">Financeiro</p><h2 className="text-2xl font-bold text-white">Pagamentos</h2><p className="text-sm text-muted-foreground mt-1">Recusas, falhas e encerramentos de assinaturas.</p></div><Button size="sm" variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()} className="gap-2"><RefreshCw className={query.isFetching?"h-4 w-4 animate-spin":"h-4 w-4"}/> Atualizar</Button></div>
    <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">{([{kind:"declined",label:"Recusados",Icon:CreditCard},{kind:"failed",label:"Outras falhas",Icon:AlertCircle},{kind:"canceled",label:"Cancelamentos",Icon:CircleX}] as const).map(({kind,label,Icon})=><Card key={kind} className="p-4 bg-[#0d1015] border-white/[0.07]"><Icon className="w-5 h-5 text-primary mb-3"/><p className="text-2xl font-bold text-white">{rows?rows.filter(r=>r.kind===kind).length:"—"}</p><p className="text-sm text-muted-foreground">{label}</p></Card>)}</div>
    <div className="flex flex-wrap gap-2"><Select value={days} onValueChange={setDays}><SelectTrigger className="w-40" aria-label="Período"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="7">Últimos 7 dias</SelectItem><SelectItem value="14">Últimos 14 dias</SelectItem><SelectItem value="29">Últimos 29 dias</SelectItem></SelectContent></Select><Select value={kind} onValueChange={setKind}><SelectTrigger className="w-44" aria-label="Tipo de evento"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todos os eventos</SelectItem><SelectItem value="declined">Recusados</SelectItem><SelectItem value="failed">Outras falhas</SelectItem><SelectItem value="canceled">Cancelamentos</SelectItem></SelectContent></Select></div>
    {query.isError&&<p role="alert" className="text-sm text-amber-300">Não foi possível consultar os eventos. Tente atualizar.</p>}
    {query.data?.truncated&&<p role="status" className="text-sm text-amber-300">Resultado parcial: limite de eventos atingido. Selecione um período menor.</p>}
    <Card className="overflow-hidden bg-[#0d1015] border-white/[0.07]"><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead className="bg-white/[0.025]"><tr>{["Data e hora","Usuário","Evento","Valor da tentativa","Origem","Ambiente"].map(h=><th key={h} className="px-4 py-3 text-left text-xs text-muted-foreground">{h}</th>)}</tr></thead><tbody>
    {query.isPending?<tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Consultando provedor…</td></tr>:query.isError?<tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Dados indisponíveis.</td></tr>:visible.length?visible.map(r=><tr key={r.id} className="border-t border-white/5"><td className="p-4 whitespace-nowrap">{date(r.createdAt)}</td><td className="p-4 break-all">{r.email}</td><td className="p-4"><Badge variant="outline" className="text-amber-300 border-amber-300/20">{labels[r.kind]}</Badge></td><td className="p-4">{money(r)}</td><td className="p-4">{r.provider}</td><td className="p-4">{r.liveMode?"Oficial":"Teste"}</td></tr>):<tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Nenhum evento encontrado no período e filtro selecionados.</td></tr>}
    </tbody></table></div></Card>
    <div className="text-xs text-muted-foreground space-y-1"><p>Stripe: eventos recentes vinculados aos clientes cadastrados. São tentativas de pagamento, não valores recebidos.</p><p>Google Play Store: histórico de recusas e cancelamentos ainda não disponível nesta integração.</p></div>
  </div>;
}
