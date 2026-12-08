// Cabin rows are authoritative only when a complete count reconciles with the
// separately verified aircraft total. Never overwrite a published total from
// a partial cabin list or silently interpret unknown counts as zero.
export function reconcileAircraftSeats(aircraft={},cabins=[]){
  const rows=(Array.isArray(cabins)?cabins:[]).filter(c=>c&&c.active!==false);
  const expected=aircraft.total_seats??aircraft.totalSeats;
  const validCount=value=>value!==null&&value!==undefined&&value!==""&&Number.isSafeInteger(Number(value))&&Number(value)>=0;
  const sums=new Map();
  let knownSeats=0,missing=0;
  for(const row of rows){
    const name=String(row.cabin_name??row.cabinName??"").trim();
    const count=row.seat_count??row.seatCount;
    if(!name||!validCount(count)){missing++;continue}
    knownSeats+=Number(count);
    sums.set(name,(sums.get(name)||0)+Number(count));
  }
  const complete=rows.length>0&&missing===0;
  const verified=validCount(expected);
  const reconciled=complete&&verified&&knownSeats===Number(expected);
  return {knownSeats,missing,complete,reconciled,configuration:reconciled?Object.fromEntries(sums):null};
}
