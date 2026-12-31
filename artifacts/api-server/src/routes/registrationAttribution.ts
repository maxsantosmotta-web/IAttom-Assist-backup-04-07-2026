import {Router,type IRouter} from "express";
import {clerkClient} from "@clerk/express";
import {db,adminRegistrationSource} from "@workspace/db";
import {requireAuth,type AuthenticatedRequest} from "../middlewares/requireAuth.js";
import {acceptedSource,isFreshRegistration} from "../lib/adminManagementUsers.js";
const router:IRouter=Router();
// Attribution is optional analytics, not an authorization claim. Never blocks registration/login.
router.post("/auth/registration-source",requireAuth,async(req,res):Promise<void>=>{
  res.setHeader("Cache-Control","private, no-store");
  const {source,capturedAt}=req.body??{};
  if(!acceptedSource(source)||typeof capturedAt!=="number"||!Number.isFinite(capturedAt)){
    res.status(400).json({error:"Origem inválida"});return;
  }
  const {clerkUserId}=req as AuthenticatedRequest;
  try{
    const user=await clerkClient.users.getUser(clerkUserId);
    if(!isFreshRegistration(user.createdAt,capturedAt)){res.json({recorded:false,reason:"not_new"});return;}
    // Preserve first source and never alter a previously recorded attribution.
    const result=await db.insert(adminRegistrationSource).values({clerkUserId,source,capturedAt:new Date(capturedAt)}).onConflictDoNothing().returning({source:adminRegistrationSource.source});
    res.json({recorded:result.length>0});
  }catch(err){req.log.error({err},"Registration attribution unavailable");res.status(503).json({error:"Registro de origem indisponível"});}
});
export default router;
