import type { Player, World } from './types.ts';
import type { TripPresentation } from './tripPresentation.ts';

// Keep the v25 storage key and physical state. Discard retired flags rather
// than allowing an old save (including an in-flight departure) to revive them.
export function cleanCircuitWorld(world:World):World {
  const clean={...world} as World & Record<string,unknown>;
  for(const key of ['factionExpenses','roadOrders','warSupplyTags','warSupport'])delete clean[key];
  if(world.war)clean.war={owners:world.war.owners,influence:world.war.influence,offers:world.war.offers};
  clean.events=world.events?.filter(e=>e.kind!=='washout'&&(e.kind!=='region'||e.effect==='dust-storm'));
  clean.radioReports=world.radioReports?.filter(r=>r.kind!=='capture'&&r.kind!=='washout'&&(r.kind!=='region'||r.effect==='dust-storm'&&!!r.route));
  return clean;
}
export function cleanCircuitPlayer(player:Player):Player {
  const clean={...player} as Player & Record<string,unknown>;
  delete clean.roadOrderReceipts;
  clean.reports=player.reports?.filter(r=>r.kind!=='capture'&&r.kind!=='washout'&&(r.kind!=='region'||r.effect==='dust-storm'&&!!r.route));
  clean.journal=player.journal?.filter(n=>!n.report||n.report.kind!=='capture'&&n.report.kind!=='washout'&&(n.report.kind!=='region'||n.report.effect==='dust-storm'&&!!n.report.route));
  return clean;
}
export function cleanCircuitTrip(trip:TripPresentation|null):TripPresentation|null {
  return trip?{...trip,departureWorld:cleanCircuitWorld(trip.departureWorld),departureReports:trip.departureReports?.filter(r=>r.kind!=='capture'&&r.kind!=='washout'&&(r.kind!=='region'||r.effect==='dust-storm'&&!!r.route))}:null;
}
