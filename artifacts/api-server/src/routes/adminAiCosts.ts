import {Router,type IRouter} from "express";
import {requireAdmin} from "../middlewares/requireAdmin.js";
import {getAiCostReports} from "../lib/adminAiCosts.js";
const router:IRouter=Router();
router.get("/admin/management/ai-costs",requireAdmin,async(req,res):Promise<void>=>{
  res.setHeader("Cache-Control","private, no-store");
  const days=req.query.days===undefined?7:Number(req.query.days);
  if(![7,30].includes(days)){res.status(400).json({error:"Período inválido"});return;}
  res.json(await getAiCostReports(days,process.env));
});
export default router;
