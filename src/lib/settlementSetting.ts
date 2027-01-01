// Original material culture follows the physical stock economy. These are
// permanent, first-hand local observations, never undisclosed market reports.
export const EXPANDED_SETTLEMENTS={
  dusty_oasis:{
    landmark:"Moisture farms and sheltered crop terraces; local supplies and textiles, imported components",
    observation:"At the end of a shift, the grower sets aside a cup of water for a passing traveler. The custom survives even among families settled here for generations. Failed pumps threaten local supplies.",
    track:'fungus-farm', droughtSensitive:true, mechanical:true,
  },
  ash_depot:{
    landmark:"Solar fuel cell stills and worker yards; medpacks are brought in",
    observation:"The distillery crews work in the open and send their wages home to their kin. At dusk the elders settle disputes over the shared tanks. Sick workers depend on medpacks from outside.",
    track:'solar-distillery', droughtSensitive:false, mechanical:true,
  },
  metal_hill:{
    landmark:"Ammo foundry and droid component workshops; supplies come from outside",
    observation:"Apprentices hand tools to their masters handle first, an old custom of the traveling clans. A repair droid works beside the casting bench. The foundry cannot feed its own shifts.",
    track:'industry', droughtSensitive:false, mechanical:true,
  },
  bottle_cap_canyon:{
    landmark:"Terraced farms, textile workshops and a small clinic; imported fuel cells",
    observation:"A family will bring a stranger to the clinic before asking his name, but afterwards his kin are expected to repay the care. The irrigation pumps and the clinic both need fuel cells.",
    track:'oasis', droughtSensitive:true, mechanical:true,
  },
  salt_flats:{
    landmark:"Fuel cell works and shaded ammo shops; supplies arrive by caravan",
    observation:"Salt dust gets into every unprotected fitting. Before a caravan departs, its driver ties a plain cord to the cargo strap for the return journey. The workers depend on imported supplies.",
    track:'wind', droughtSensitive:false, mechanical:true,
  },
  cinder_crossing:{
    landmark:"Freight yard, ammo workshops and a field clinic; supplies arrive by convoy",
    observation:"Freight agreements are made before two witnesses, even when the cargo is logged by a droid. Families of missing drivers wait at the yard. Both the workshops and the clinic rely on imported supplies.",
    track:'oasis', droughtSensitive:false, mechanical:true,
  },
  dunham:{
    landmark:"Fuel cell depot and landing yard; medpacks are imported",
    observation:"Cargo seals carry the mark of the driver's family as well as the depot number. A pilot still asks local guides about the winds before departing. The workers rely on medpacks from outside.",
    track:'wind', droughtSensitive:false, mechanical:true,
  },
  marlow:{
    landmark:"Ammo works and a communal cistern; workers depend on imported supplies",
    observation:"In the shift shelter a seat is left empty for those who did not return. No one explains the custom to outsiders. The ammo workshops rely on supplies from other towns.",
    track:'industry', droughtSensitive:false, mechanical:true,
  },
  brookfield:{
    landmark:"Irrigated terraces and communal pumps; fuel cells keep them running",
    observation:"The water keeper knows each family's share without consulting the terminal. A guest is given the first cup before anyone discusses a price. The distribution pumps depend on fuel cells.",
    track:'oasis', droughtSensitive:true, mechanical:true,
  },
  garrison:{
    landmark:"Droid component repair yards and a prosthetic clinic; textiles are imported",
    observation:"When a driver fails to return, the yard keeps his cargo aside for his kin. Technicians reuse worn prosthetic fittings when they can. The workshops and clinic use textiles brought across the basin.",
    track:'industry', droughtSensitive:false, mechanical:true,
  },
} as const;
export function expandedSettlement(id:string){
  return Object.hasOwn(EXPANDED_SETTLEMENTS,id)?EXPANDED_SETTLEMENTS[id as keyof typeof EXPANDED_SETTLEMENTS]:undefined;
}
