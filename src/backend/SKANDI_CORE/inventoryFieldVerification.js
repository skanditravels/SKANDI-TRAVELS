// Keep the deployed module path for existing Wix imports. Publication depends
// on supplied facts only. Attribution belongs in the staff audit, never in
// the public record or in an editable field.
export function requiredPublicationFields(type){
  const category={
    HOTEL:[["parentEntityId"],["details.address"],["details.checkinTime"],["details.checkoutTime"]],
    GUIDED_TOUR:[["parentEntityId"],["details.meetingPoint"],["details.durationMinutes"]],
    ACTIVITY:[["parentEntityId"],["details.startLocation","details.meetingPoint"],["details.durationMinutes"]],
    PARTNER_TICKET:[["parentEntityId"],["details.meetingLocation"],["details.validityType"]],
    TRANSFER:[["parentEntityId"],["details.airportId"],["details.fromLocation"],["details.toLocation"]],
    CAR_RENTAL:[["parentEntityId","details.airportId"],["details.pickupLocation"],["details.vehicleCategory"]],
    PACKAGE:[["parentEntityId"],["details.packageType"]],
    ANCILLARY:[["details.extraType"],["details.description"]],
    FLIGHT:[["details.airlineId"],["details.flightNumber"],["details.originAirportId"],["details.destinationAirportId"]]
  }[type];
  return category?[["name"],["code"],...category]:[];
}

// Provider is passed only by server-side import and refresh workflows.
// A manual correction on a linked record must remain a manual entry.
export function inventoryInputOrigin(session,provider=""){
  const profile=session?.profile;
  const skId=String(profile?.skId||profile?.agentId||"").trim().toUpperCase();
  const actor={skId:/^[A-Z]{2}[0-9]{4}$/.test(skId)?skId:null};
  if(!provider)return {kind:"MANUAL",...actor};
  if(!["DUFFEL","TIQETS","FLEET_TEMPLATE"].includes(provider))throw new Error("INVENTORY_SOURCE_UNSUPPORTED");
  return {kind:"PROVIDER",provider,...actor};
}

// Include creates and nested changes without adding any field values to
// history. Keep arrays such as rooms as one field, independent of ordering.
export function inventoryInputFields(before,after,changes=[]){
  const fields=[];
  for(const path of ["name","code","slug","parentEntityId","supplierEntityId","status","active","customerVisible",
    "staffVisible","alteaVisible","source","sourceReference","featured","searchable","sortPriority","media"]){
    const next=after?.[path];
    if(!before&&(next==null||next===""))continue;
    if(JSON.stringify(before?.[path])!==JSON.stringify(next))fields.push(path);
  }
  for(const section of ["details","commercial","operations","seo","publication"]){
    const old=before?.[section]||{},current=after?.[section]||{};
    for(const key of new Set([...Object.keys(old),...Object.keys(current)])){
      if(!/^[a-z][a-z0-9_]{0,63}$/i.test(key)||["verification","fieldVerification","fieldVerificationState","inputOrigin"].includes(key))continue;
      if(!before&&(current[key]==null||current[key]===""))continue;
      if(JSON.stringify(old[key])!==JSON.stringify(current[key]))fields.push(section+"."+key);
    }
  }
  for(const [table,section] of [["inventory_entity_relations","relations"],["inventory_media_assets","media"]]){
    if(!fields.includes(section)&&changes.some(change=>change.table===table))fields.push(section);
  }
  return fields;
}
