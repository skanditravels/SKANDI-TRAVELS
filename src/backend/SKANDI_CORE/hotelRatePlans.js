// Property Director uses existing physical rooms, selling configurations and
// distribution mappings as authority. Local rate-plan metadata never replaces
// a provider offer or the supplier's binding cancellation conditions.
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const text=v=>typeof v==="string"?v.trim():"";
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const roomKey=r=>text(r.id||r.code||r.key);
const physicalKey=r=>[text(r.id),text(r.code)].filter(Boolean);
const fail=message=>{throw new Error(message)};
function date(v){
  if(!v)return;
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))fail("Use a valid rate plan date.");
  const stamp=Date.parse(v+"T00:00:00Z");
  if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==v)fail("Use a valid rate plan date.");
}
export function validateHotelRatePlans(details,commercial,oldDetails={},oldCommercial={}){
  const plans=commercial?.hotelRatePlans;
  const previous=arr(oldCommercial.hotelRatePlans);
  if(plans==null)return;
  const changed=!same(plans,oldCommercial.hotelRatePlans)||["rooms","sellingRooms","channels","mappings"].some(key=>!same(details[key],oldDetails[key]))||!same(commercial.ruleDraft?.prices,oldCommercial.ruleDraft?.prices);
  if(!changed)return;
  if(!Array.isArray(plans)||plans.length>100||plans.some(row=>!row||typeof row!=="object"||Array.isArray(row)))fail("Enter up to 100 hotel rate plans.");
  const codes=new Set(),sells=arr(details.sellingRooms),rooms=arr(details.rooms),channels=arr(details.channels),mappings=arr(details.mappings),priceRows=arr(commercial.ruleDraft?.prices);
  for(const plan of plans){
    const code=text(plan.code).toUpperCase();
    if(!/^[A-Z0-9][A-Z0-9._-]{0,79}$/.test(code)||codes.has(code))fail("Hotel rate plan codes must be unique system codes.");
    codes.add(code);
    if(!text(plan.name)||text(plan.name).length>200)fail("Enter a rate plan name.");
    const selling=sells.filter(row=>roomKey(row)===plan.sellingRoomId);
    if(selling.length!==1)fail("Choose a valid selling configuration for each rate plan.");
    const physical=rooms.filter(row=>physicalKey(row).includes(text(selling[0].physId)));
    if(physical.length!==1)fail("The rate plan selling configuration must link to one physical room.");
    if(plan.active===true&&selling[0].active===false)fail("An active rate plan requires an active selling configuration.");
    if(plan.channelId){
      const linked=channels.filter(row=>row.id===plan.channelId);
      if(linked.length!==1)fail("Choose an existing property channel for the rate plan.");
      if(plan.active===true&&linked[0].active===false)fail("An active rate plan requires an active channel.");
      const mapping=mappings.filter(row=>row.roomId===plan.sellingRoomId&&row.channelId===plan.channelId);
      if(mapping.length!==1||!text(mapping[0].roomCode)||!text(mapping[0].rateCode))fail("Complete the room and rate codes in the Distribution Matrix before linking the rate plan.");
    }
    if(!["RO","BB","HB","HB+","FB","FB+","AI","UAI","SC","OTHER","UNKNOWN"].includes(plan.board))fail("Choose a board plan, or explicitly mark it unknown.");
    if(!["REFUNDABLE","NON_REFUNDABLE","CONDITIONAL","SUPPLIER_TERMS","UNKNOWN"].includes(plan.flexibility))fail("Choose a rate flexibility classification.");
    date(plan.validFrom);date(plan.validTo);
    if(plan.validFrom&&plan.validTo&&plan.validFrom>plan.validTo)fail("Rate plan end date cannot precede its start date.");
    for(const key of ["minStay","maxStay"]){const n=plan[key];if(n!==undefined&&n!==null&&n!==""&&(typeof n!=="number"||!Number.isSafeInteger(n)||n<1||n>3660))fail("Stay limits must be positive whole nights.");}
    if(plan.minStay&&plan.maxStay&&plan.minStay>plan.maxStay)fail("Minimum stay cannot exceed maximum stay.");
    if(plan.priceRuleCode&&priceRows.filter(row=>row.code===plan.priceRuleCode).length!==1)fail("Choose an existing commercial price proposal for this rate plan.");
    if(typeof plan.active!=="boolean")fail("Choose whether the rate plan is active in the staff registry.");
  }
}
export function validateHotelDistributionLinks(details,old={}){
  const keys=["rooms","sellingRooms","channels","mappings"];
  if(!keys.some(key=>!same(details[key],old[key])))return;
  const rooms=arr(details.rooms),sells=arr(details.sellingRooms),channels=arr(details.channels),mappings=arr(details.mappings);
  const oldRooms=arr(old.rooms),oldSells=arr(old.sellingRooms),oldChannels=arr(old.channels),oldMappings=arr(old.mappings);
  // Do not introduce or worsen duplicate identities; leave existing conflicts
  // editable so staff can explicitly reconcile them without losing references.
  const rejectNewDuplicates=(current,previous,keys,message)=>{
    const count=rows=>{const counts=new Map();for(const row of rows)for(const key of new Set(keys(row).filter(Boolean)))counts.set(key,(counts.get(key)||0)+1);return counts;};
    const before=count(previous);
    for(const [key,total] of count(current))if(total>1&&total>(before.get(key)||0))fail(message);
  };
  rejectNewDuplicates(rooms,oldRooms,physicalKey,"Physical room identifiers must be unique.");
  rejectNewDuplicates(sells,oldSells,row=>[roomKey(row)],"Selling configuration identifiers must be unique.");
  rejectNewDuplicates(channels,oldChannels,row=>[text(row.id)],"Property channel identifiers must be unique.");
  const mappingKey=row=>text(row.roomId)&&text(row.channelId)?[JSON.stringify([row.roomId,row.channelId])]:[];
  rejectNewDuplicates(mappings,oldMappings,mappingKey,"Only one distribution mapping is allowed per selling configuration and channel.");
  const hasPhysical=(rows,id)=>!!text(id)&&rows.filter(row=>physicalKey(row).includes(text(id))).length===1;
  const hasSelling=(rows,id)=>!!text(id)&&rows.filter(row=>roomKey(row)===id).length===1;
  const hasChannel=(rows,id)=>!!text(id)&&rows.filter(row=>row.id===id).length===1;
  for(const row of sells){
    const prior=oldSells.find(x=>roomKey(x)&&roomKey(x)===roomKey(row));
    const oldValid=prior&&hasPhysical(oldRooms,prior.physId);
    if((!prior||row.physId!==prior.physId||oldValid)&&!hasPhysical(rooms,row.physId))fail("Every new or changed selling configuration requires an existing physical room.");
  }
  for(const row of mappings){
    const prior=oldMappings.find(x=>x.roomId===row.roomId&&x.channelId===row.channelId&&same(x,row));
    const valid=hasSelling(sells,row.roomId)&&hasChannel(channels,row.channelId);
    const oldValid=prior&&hasSelling(oldSells,prior.roomId)&&hasChannel(oldChannels,prior.channelId);
    if((!prior||oldValid)&&!valid)fail("Distribution mappings must reference an existing selling configuration and channel.");
  }
}

// Explain persisted setup gaps before a live supplier quote is requested.
// Valid mapping metadata alone can never release supplier inventory.
export function hotelDistributionFindings(details={},commercial={},today=new Date().toISOString().slice(0,10)){
  const rooms=arr(details.rooms), sells=arr(details.sellingRooms).filter(row=>row?.active!==false);
  const channels=arr(details.channels).filter(row=>row?.active!==false&&text(row?.propId));
  const mappings=arr(details.mappings), plans=arr(commercial.hotelRatePlans);
  const issues=[];
  if(!rooms.length)issues.push({fieldPath:"details.rooms",section:"ROOMS",issue:"Record a physical room and its occupancy limits."});
  if(!sells.length)issues.push({fieldPath:"details.sellingRooms",section:"ROOMS",issue:"Add an active selling configuration linked to a physical room."});
  if(!channels.length)issues.push({fieldPath:"details.channels",section:"CHANNELS",issue:"Link an active property channel with its supplier property ID."});
  for(const sell of sells){
    const name=text(sell.name)||roomKey(sell)||"Selling configuration";
    const matched=rooms.filter(room=>text(sell.physId)&&physicalKey(room).includes(text(sell.physId)));
    const room=matched[0];
    if(matched.length!==1||!Number.isSafeInteger(room?.maxGuests)||room.maxGuests<1||
      ["adults","children","infants"].some(key=>Number.isSafeInteger(room?.[key])&&room[key]>room.maxGuests)){
      issues.push({fieldPath:"details.rooms",section:"ROOMS",issue:name+" requires one physical room with consistent capacity."});
    }
    const channelIds=new Set(channels.filter(channel=>{
      const matches=mappings.filter(mapping=>mapping?.roomId===roomKey(sell)&&mapping?.channelId===channel.id);
      return matches.length===1&&text(matches[0].roomCode)&&text(matches[0].rateCode);
    }).map(channel=>channel.id));
    if(!channelIds.size){
      issues.push({fieldPath:"details.mappings",section:"ROOMS",issue:name+" has no complete active room and rate mapping."});
    }else if(!plans.some(plan=>plan?.active===true&&plan.sellingRoomId===roomKey(sell)&&channelIds.has(plan.channelId)&&
      (!plan.validFrom||plan.validFrom<=today)&&(!plan.validTo||plan.validTo>=today)&&
      text(plan.board)&&plan.board!=="UNKNOWN"&&text(plan.flexibility)&&plan.flexibility!=="UNKNOWN")){
      issues.push({fieldPath:"commercial.hotelRatePlans",section:"ROOMS",issue:name+" has no current mapped rate with confirmed board and terms."});
    }
  }
  return issues;
}
