// First playable fragment of «Смена 32», separate from the retired story and
// its one-time delivery wage. All campaign data and cash are saved together in
// the existing economy record. Future save versions are never overwritten.
export const CAMPAIGN_VERSION=1;
export const CAMPAIGN_REWARDS=Object.freeze({agree:35,steal:55});
export function restoreCampaign(raw){
  if(raw==null)return {version:CAMPAIGN_VERSION,stage:'meet',choice:null,theftReported:false,rewardClaimed:false};
  if(typeof raw!=='object' || raw.version!==CAMPAIGN_VERSION)return null;
  const choice=raw.choice==='agree'||raw.choice==='steal'?raw.choice:null;
  if(typeof raw.rewardClaimed!=='boolean'||typeof raw.theftReported!=='boolean')return null;
  if(raw.stage==='meet' && raw.choice===null && !raw.rewardClaimed && !raw.theftReported)
    return {version:CAMPAIGN_VERSION,stage:'meet',choice:null,theftReported:false,rewardClaimed:false};
  if(raw.stage==='drive' && choice && !raw.rewardClaimed && (choice==='steal'||!raw.theftReported))
    return {version:CAMPAIGN_VERSION,stage:'drive',choice,theftReported:raw.theftReported,rewardClaimed:false};
  if(raw.stage==='done' && choice && raw.rewardClaimed && (choice==='steal'||!raw.theftReported))
    return {version:CAMPAIGN_VERSION,stage:'done',choice,theftReported:raw.theftReported,rewardClaimed:true};
  // Ambiguous or malformed state is left untouched, not reset to a state
  // from which the same one-time reward could be paid again.
  return null;
}
export function startCampaign(c,choice){
  if(!c||c.stage!=='meet'||!Object.hasOwn(CAMPAIGN_REWARDS,choice))return false;
  Object.assign(c,{stage:'drive',choice,theftReported:false,rewardClaimed:false});return true;
}
export function markCampaignTheft(c){
  if(!c||c.stage!=='drive'||c.choice!=='steal'||c.theftReported)return false;
  c.theftReported=true;return true;
}
export function cancelCampaign(c){
  if(!c||c.stage!=='drive')return false;
  Object.assign(c,{stage:'meet',choice:null,theftReported:false,rewardClaimed:false});return true;
}
export function completeCampaign(c,van,garage){
  if(!c||c.stage!=='drive'||c.rewardClaimed||!van.driving||Math.abs(van.speed)>=1.4||van.condition<=0||Math.hypot(van.x-garage.x,van.y-garage.y)>=4)return 0;
  const reward=CAMPAIGN_REWARDS[c.choice];c.stage='done';c.rewardClaimed=true;return reward;
}
export function campaignTarget(c,mechanic,van,garage){
  if(!c||c.stage==='done')return null;
  if(c.stage==='meet')return {...mechanic,name:'Кувалда · мастерская',exact:true};
  return van.driving?{...garage,name:'Первая смена · автосервис',exact:true}:{x:van.x,y:van.y,name:'Первая смена · фургон',exact:true};
}
export function campaignRepairPrice(base,c){
  return c?.stage==='done'&&c.choice==='agree'?Math.ceil(base*.8):c?.stage==='done'&&c.choice==='steal'?Math.ceil(base*1.2):base;
}
