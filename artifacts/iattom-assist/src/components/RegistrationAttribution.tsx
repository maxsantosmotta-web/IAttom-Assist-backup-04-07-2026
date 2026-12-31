import {useEffect,useRef} from "react";
import {useAuth,useUser} from "@clerk/react";
import {clearRegistrationSource,readRegistrationSource} from "@/lib/registrationSource";
const BASE=import.meta.env.BASE_URL.replace(/\/$/,"");
export function RegistrationAttribution(){
  const {isLoaded,isSignedIn,getToken}=useAuth();
  const {user}=useUser();
  const attempted=useRef<string|null>(null);
  useEffect(()=>{
    if(!isLoaded||!isSignedIn||!user||attempted.current===user.id)return;
    const source=readRegistrationSource();
    if(!source)return;
    if(!user.createdAt||Date.now()-user.createdAt.getTime()>30*60000||source.capturedAt>user.createdAt.getTime()+60000){clearRegistrationSource();return;}
    attempted.current=user.id;
    void (async()=>{
      try{
        const token=await getToken();
        if(!token)return;
        const res=await fetch(BASE+"/api/auth/registration-source",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(source)});
        if(res.ok)clearRegistrationSource();
      }catch{/* No dependency between attribution and account access. */}
    })();
  },[isLoaded,isSignedIn,user,getToken]);
  return null;
}
