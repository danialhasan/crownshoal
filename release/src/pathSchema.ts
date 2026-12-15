// Frozen vocabulary shared by the browser, the counter and the private report.
// Never extend it from the DOM or accept action arguments.
export const modes = ['menu','solo','multiplayer','sandbox'] as const
export type PathMode = typeof modes[number]
export const buttons = new Set(`
adoptBalance applyOrders approveExpansion approveTimer attack backPanel balance bot branch build campaign campaignApprove campaignFinish campaignPreference cancel cancelMove cancelPlan center chattertest chooseLook city claim clearField clearOrders close contact copy copyTransfer deselect disasters discard discardGroupAndEnd display doctrine economy end enter expandMap explored factory fillbots finish fleet flow focus follow forget full gift give giveRandom
group:add group:all group:applyRule group:back group:bulkRules group:cancel group:changeStop group:clear group:confirm group:cycle group:dispatch group:division group:doneStop group:drop group:earlier group:edit group:engage group:fire group:focus group:inspect group:job group:later group:list group:map group:more group:new group:pin group:prefer group:priority group:radius group:reinforce group:release group:removeDivision group:removeStop group:retarget group:route group:save group:send group:start group:stop group:unit group:unmark group:unname group:view
help history host house housing impact industry inspect inspectField inviteBack inviteBot join joinBot joinExpansion journal
keep:baseTrain keep:build keep:city keep:clear keep:direct keep:district keep:drop keep:enqueue keep:field keep:focus keep:found keep:harvest keep:hq keep:mapCancel keep:minefield keep:once keep:pause keep:place keep:placeField keep:plan keep:queue keep:raise keep:repeat keep:resume keep:site keep:stop keep:town keep:train keep:units keep:up keep:work
leave liveMap local locate manage market menu minus move nextunit offerTimer online passHost passHostNow pause peace placeField plan planAhead plus power proposeTimer ranking ready recover refreshClient rejectExpansion rejectTimer rematch remove removeOrder renewExpansion replace replaceNow replayScene resign resource resume reveal reviewOrders sandbox separate skipRivals solo sound soundtest speed standings start step study supply supplyCopy supplyFind supplyMap supplyResume supplyReturn surrender switchCity takeover tech tipCampaign tipFocus tipPreview tower trace train transfer tune unfollow unitBook unitMore unitRecruit unitSector unitZone unpin viewCare viewFactory visit watch
directObjective directStop townUnits foundCity siteMove settle samUpgrade equipSAM offerExpansion otherButton mapTap setupSubmit choice lineup era opponents difficulty size mode pace
`.trim().split(/\s+/))

export type Counts = [string, number][]
export type Batch = { v:1, mode:PathMode, counts:Counts }
export const maxActions = 48
export const depth = 4
export function validBatch(input: unknown): input is Batch {
  if (!input || typeof input !== 'object' || Object.keys(input).sort().join() !== 'counts,mode,v') return false
  const {v,mode,counts}=input as Batch
  if (v!==1 || !modes.includes(mode) || !Array.isArray(counts) || !counts.length || counts.length>maxActions) return false
  let last='', total=0
  for (const pair of counts) {
    if (!Array.isArray(pair) || pair.length!==2) return false
    const [key,n]=pair
    if (typeof key!=='string' || key.length>100 || key<=last || !Number.isInteger(n) || n<1 || (total+=n)>maxActions) return false
    const tokens=key.split('/')
    if (tokens.length>depth || !tokens.every(t=>buttons.has(t))) return false
    last=key
  }
  return true
}
