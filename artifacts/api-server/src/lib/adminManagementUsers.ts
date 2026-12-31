export const SOURCES = ['Instagram','Facebook','E-mail marketing','Pesquisa Google','Google Play Store','Acesso direto','Outros','Não identificado'] as const;
export type RegistrationSource = typeof SOURCES[number];
export type AccessRecord = { lastActiveAt?: number | null; lastSignInAt?: number | null; privateMetadata?: Record<string,unknown> };
export type UserRow = { id:number; clerkId:string; name:string|null; email:string; plan:string; planSelected?:boolean; recordedSource?:string|null; role:string; createdAt:Date|string; };
export const PLAN_LABELS: Record<string,string> = {free:'FREE',pro:'START',business:'PREMIUM',agency:'PRO'};
export function registrationSource(meta?:Record<string,unknown>): RegistrationSource {
  // Only read explicit, server-owned first-touch metadata. Do not infer from OAuth or purchases.
  const source = meta?.iattomRegistrationSource;
  return typeof source==='string' && (SOURCES as readonly string[]).includes(source) ? source as RegistrationSource : 'Não identificado';
}
export function accessDate(record?:AccessRecord): string|null {
  const timestamps=[record?.lastActiveAt,record?.lastSignInAt].filter((value):value is number=>typeof value==='number' && Number.isFinite(value) && value>0 && value<=8640000000000000);
  return timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : null;
}
export function activityStatus(value:string|null,now=Date.now()):string {
  if(!value)return 'Sem registro';
  const elapsed=now-Date.parse(value);
  if(!Number.isFinite(elapsed)||elapsed<0)return 'Sem registro';
  const days=Math.floor(elapsed/86400000);
  return days<=7?'Ativo (7 dias)':days<=30?'Inativo (8–30 dias)':'Inativo (+30 dias)';
}
export function localDay(value:Date|string):string {
  const dt=new Date(value); if(!Number.isFinite(dt.getTime()))return '';
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(dt);
  const get=(type:string)=>parts.find(p=>p.type===type)?.value;
  return [get('year'),get('month'),get('day')].join('-');
}
export function formatUser(row:UserRow,record?:AccessRecord,now=Date.now()){
  const lastAccessAt=accessDate(record);
  return {id:row.id,name:row.name,email:row.email,role:row.role,plan:row.planSelected===false?"SEM PLANO":(PLAN_LABELS[row.plan]??row.plan),createdAt:new Date(row.createdAt).toISOString(),lastAccessAt,activity:activityStatus(lastAccessAt,now),source:registrationSource(row.recordedSource?{iattomRegistrationSource:row.recordedSource}:record?.privateMetadata)};
}
export function csvCell(value:unknown):string {
  let text=String(value??'');
  if(/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function userCsv(rows:ReturnType<typeof formatUser>[]):string{
  const header=['Nome','E-mail','Função','Plano','Cadastro','Último acesso','Atividade','Origem'];
  const body=rows.map(r=>[r.name,r.email,r.role,r.plan,r.createdAt,r.lastAccessAt,r.activity,r.source]);
  return '\uFEFF'+[header,...body].map(r=>r.map(csvCell).join(';')).join('\r\n');
}

export const ALLOWED_ATTRIBUTION=SOURCES.filter(s=>s!=="Não identificado");
export function acceptedSource(value:unknown): value is Exclude<RegistrationSource,"Não identificado"> {
  return typeof value==="string"&&(ALLOWED_ATTRIBUTION as readonly string[]).includes(value);
}
export function isFreshRegistration(createdAt:number,capturedAt:number,now:number=Date.now()){
  return Number.isFinite(createdAt)&&Number.isFinite(capturedAt)&&createdAt>0&&capturedAt>0&&
    createdAt<=now+30000&&now-createdAt<=30*60*1000&&capturedAt<=createdAt+60000&&
    capturedAt>=createdAt-24*60*60*1000&&capturedAt<=now+30000;
}
