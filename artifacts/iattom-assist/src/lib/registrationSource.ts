const tagged:Record<string,string>={
  instagram:"Instagram",ig:"Instagram",facebook:"Facebook",fb:"Facebook",
  email:"E-mail marketing",email_marketing:"E-mail marketing",newsletter:"E-mail marketing",brevo:"E-mail marketing",
  google:"Pesquisa Google",google_search:"Pesquisa Google",
  google_play:"Google Play Store",google_play_store:"Google Play Store",play_store:"Google Play Store",
  direct:"Acesso direto",direto:"Acesso direto",
};
const within=(host:string,domain:string)=>host===domain||host.endsWith("."+domain);
export function classifyRegistrationSource(url:string,referrer:string):string|null{
  const current=new URL(url);
  // Do not capture a callback, authenticated page or provider redirect as an acquisition source.
  if(/\/(dashboard|admin)(\/|$)|\/sso-callback(\/|$)/.test(current.pathname))return null;
  const source=current.searchParams.get("utm_source")?.trim().toLowerCase().replace(/[\s-]+/g,"_");
  const medium=current.searchParams.get("utm_medium")?.trim().toLowerCase();
  if(source&&Object.hasOwn(tagged,source))return tagged[source];
  if(medium==="email"||medium==="e-mail")return "E-mail marketing";
  if(source)return "Outros";
  if(!referrer)return null;
  try{
    const ref=new URL(referrer),host=ref.hostname.toLowerCase();
    if(ref.origin===current.origin||within(host,"iattomassist.com.br")||within(host,"clerk.com")||within(host,"clerk.accounts.dev")||host==="accounts.google.com")return null;
    if(within(host,"instagram.com"))return "Instagram";
    if(within(host,"facebook.com")||within(host,"fb.com"))return "Facebook";
    if(host==="play.google.com"||host==="com.android.vending")return "Google Play Store";
    if(["google.com","www.google.com","google.com.br","www.google.com.br"].includes(host))return "Pesquisa Google";
    if(ref.protocol==="https:"||ref.protocol==="http:")return "Outros";
  }catch{}
  return null;
}
export const SOURCE_STORAGE_KEY="iattom_registration_source_v1";
export type CapturedSource={source:string;capturedAt:number};
export function captureRegistrationSource(){
  try {
    const old=readRegistrationSource();
    if(old)return;
    const source=classifyRegistrationSource(window.location.href,document.referrer);
    if(source)sessionStorage.setItem(SOURCE_STORAGE_KEY,JSON.stringify({source,capturedAt:Date.now()}));
  }catch{/* Optional analytics must never interrupt application startup. */}
}
export function readRegistrationSource():CapturedSource|null{
  try{
    const entry=JSON.parse(sessionStorage.getItem(SOURCE_STORAGE_KEY)??"null") as CapturedSource|null;
    if(entry&&typeof entry.source==="string"&&Number.isFinite(entry.capturedAt)&&Date.now()-entry.capturedAt<=86400000&&Date.now()>=entry.capturedAt)return entry;
    sessionStorage.removeItem(SOURCE_STORAGE_KEY);
  }catch{}
  return null;
}
export function clearRegistrationSource(){try{sessionStorage.removeItem(SOURCE_STORAGE_KEY)}catch{}}
