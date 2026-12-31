import {Router,type IRouter} from "express";
import {sql} from "drizzle-orm";
import {db} from "@workspace/db";
import {requireAdmin,type AdminRequest} from "../middlewares/requireAdmin.js";
import {getAiCostReports,closedUtcWindow} from "../lib/adminAiCosts.js";
import {summarizeUnitCosts,validRate,type DebitRow,type RateRow} from "../lib/adminUnitCosts.js";
const router:IRouter=Router();
router.get("/admin/management/ai-costs",requireAdmin,async(req,res):Promise<void>=>{
  res.setHeader("Cache-Control","private, no-store");
  const days=req.query.days===undefined?7:Number(req.query.days);
  if(![7,30].includes(days)){res.status(400).json({error:"Período inválido"});return;}
  res.json(await getAiCostReports(days,process.env));
});
router.get("/admin/management/unit-costs",requireAdmin,async(req,res):Promise<void>=>{
 res.setHeader("Cache-Control","private, no-store");
 const days=req.query.days===undefined?7:Number(req.query.days);
 if(![7,30].includes(days)){res.status(400).json({error:"Período inválido"});return;}
 const {start,end}=closedUtcWindow(days);
 try{
  const from=new Date(start*1000).toISOString(),to=new Date(end*1000).toISOString();
  const [debits,rates]=await Promise.all([
   db.execute(sql`SELECT feature,balance_type,coalesce(description LIKE 'Vídeo com Efeito entregue • requestId:%',false) AS video_effect,count(*)::int AS n FROM public.credits_transactions WHERE type='debit' AND amount<0 AND created_at >= ${from}::timestamptz AT TIME ZONE 'UTC' AND created_at < ${to}::timestamptz AT TIME ZONE 'UTC' GROUP BY 1,2,3`),
   db.execute(sql`SELECT DISTINCT ON(module) module,unit_micros,updated_at,actor_id FROM iattom_admin_costs.unit_rate_revision ORDER BY module,id DESC`),
  ]);
  res.json({from,to,...summarizeUnitCosts(debits.rows as DebitRow[],rates.rows as RateRow[])});
 }catch(err){req.log.error({err},"Admin unit-cost estimate failed");res.status(503).json({error:"Estimativa indisponível"});}
});
router.put("/admin/management/unit-costs/:module",requireAdmin,async(req,res):Promise<void>=>{
 res.setHeader("Cache-Control","private, no-store");
 const module=req.params.module,rate=req.body?.unitMicros;
 if(!validRate(module,rate)){res.status(400).json({error:"Custo unitário inválido"});return;}
 try{
  await db.execute(sql`INSERT INTO iattom_admin_costs.unit_rate_revision(module,unit_micros,actor_id) VALUES (${module},${rate},${(req as AdminRequest).adminUserId})`);
  res.json({ok:true});
 }catch(err){req.log.error({err},"Admin unit-cost update failed");res.status(503).json({error:"Não foi possível gravar o custo"});}
});
export default router;
