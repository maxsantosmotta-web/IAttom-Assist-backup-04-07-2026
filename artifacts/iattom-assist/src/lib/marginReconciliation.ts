export function parseBrlCents(s:string):number|null{
  if(!/^\d{1,10}([,.]\d{1,2})?$/.test(s.trim()))return null;
  const [whole,fraction=""]=s.trim().replace(",",".").split(".");
  return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}
export function contributionMargin(revenue:string,cost:string,confirmed:boolean){
  const r=parseBrlCents(revenue),c=parseBrlCents(cost);
  if(!confirmed||r===null||c===null||r<=0)return null;
  return {revenue:r,cost:c,contribution:r-c,percentage:100*(r-c)/r};
}
