import { Router, type IRouter } from "express";
import { and, eq, isNotNull, notIlike } from "drizzle-orm";
import { db, users } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import { getUncachableStripeClient } from "../lib/stripeClient.js";
import { normalizePaymentEvent, PAYMENT_EVENT_TYPES, type PaymentEvent } from "../lib/adminPaymentEvents.js";

const router: IRouter = Router();
const CAP=1000;
router.get("/admin/management/payments", requireAdmin, async (req,res): Promise<void>=>{
  res.setHeader("Cache-Control","private, no-store");
  const days = req.query.days === undefined ? 7 : Number(req.query.days);
  if (![7,14,29].includes(days)) { res.status(400).json({error:"Período inválido"}); return; }
  const end = Math.floor(Date.now()/1000);
  const start = end - days*86400;
  try {
    const records=await db.select({id:users.id,email:users.email,customerId:users.stripeCustomerId}).from(users)
      .where(and(isNotNull(users.stripeCustomerId),eq(users.role,"user"),notIlike(users.email,"%@deleted.iattom.invalid")));
    const customers=new Map(records.filter(row=>row.customerId).map(row=>[row.customerId!,{id:row.id,email:row.email}]));
    const stripe=await getUncachableStripeClient();
    const events=await stripe.events.list({types:[...PAYMENT_EVENT_TYPES],created:{gte:start,lte:end},limit:100}).autoPagingToArray({limit:CAP+1});
    const rows=events.slice(0,CAP).map(event=>normalizePaymentEvent(event as unknown as PaymentEvent,customers)).filter(row=>row!==null);
    res.json({rows,truncated:events.length>CAP,from:new Date(start*1000).toISOString(),to:new Date(end*1000).toISOString(),
      coverage:{stripe:"Eventos de falha e encerramento de assinaturas vinculados a clientes cadastrados, no período consultado.",googlePlay:"Histórico de recusas e cancelamentos ainda não disponível nesta integração."}});
  } catch(err) {
    req.log.error({err},"Admin payment event lookup failed");
    res.status(503).json({error:"Consulta ao provedor de pagamentos indisponível."});
  }
});
export default router;
