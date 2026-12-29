// Original material culture follows the physical stock economy. These are
// permanent, first-hand local observations, never undisclosed market reports.
export const EXPANDED_SETTLEMENTS={
  dusty_oasis:{
    landmark:'Fungus terraces over sealed moisture farms; worn irrigation pumps require spare parts',
    observation:'The canopy is cultivated, not wild. Workers cut dead fungal tissue away from the condensers; a failed pump can ruin both the crop and the drinking supply.',
    track:'fungus-farm', droughtSensitive:true, mechanical:true,
  },
  ash_depot:{
    landmark:'Solar distilleries and scorched ceramic heat towers; medicine comes from outside',
    observation:'The stills stand behind screens of burnt ceramic. Workers take their shifts under the sun; the distillery has no supply of its own medicines.',
    track:'solar-distillery', droughtSensitive:false, mechanical:true,
  },
  metal_hill:{
    landmark:'Subterranean casting galleries with bronze measuring rings; food is brought down from the surface',
    observation:'The castings are measured against rings cut into the old rock. Apprentices are not allowed to speak near the gauges; nobody agrees on what the marks originally meant. The galleries cannot feed their own shifts.',
    track:'industry', droughtSensitive:false, mechanical:true,
  },
  bottle_cap_canyon:{
    landmark:'Cliff pharmaculture and a mineral grotto clinic; pumps and sterile equipment depend on fuel',
    observation:'In the grotto, medicine is stored in stone recesses above the damp. The old filtration machinery is never switched off by choice. Cultivated terraces and the clinic both need fuel.',
    track:'oasis', droughtSensitive:true, mechanical:true,
  },
  salt_flats:{
    landmark:'Salt mirror arrays and shaded cartridge works; drinking water must be hauled in',
    observation:'The mirrors are turned by a worn, uneven mechanism from an earlier age. The salt consumes every unprotected fitting. The cartridge workers bring their drinking water from elsewhere.',
    track:'wind', droughtSensitive:false, mechanical:true,
  },
  cinder_crossing:{
    landmark:'Cliffside freight junction, armory and field surgery; food arrives by convoy',
    observation:'Waystones record the passage of freight; some are older than the roads. The armory and surgery share the cliff lifts. Supplies for the patients and for the shifts come over the same exposed routes.',
    track:'oasis', droughtSensitive:false, mechanical:true,
  },
  dunham:{
    landmark:'Wind-driven fuel works built into a defunct observatory; medicine is imported',
    observation:'The observatory no longer follows the sky. Its old bearings support the wind-driven stills, and obsolete star charts are cut into the stamped fuel seals. The workers rely on medicine brought from outside.',
    track:'wind', droughtSensitive:false, mechanical:true,
  },
  marlow:{
    landmark:'Ceramic firing chambers beneath old cisterns; cartridge production uses imported water',
    observation:'The firing chambers lie below cisterns whose depth no one can establish. The older vents return a delayed echo after the furnaces fall quiet. The cartridge works cannot run without water from other towns.',
    track:'industry', droughtSensitive:false, mechanical:true,
  },
  brookfield:{
    landmark:'Terraces fed by a buried river and mechanical sluices; fuel runs the distribution pumps',
    observation:'The water comes up from a buried river no one has traced to its source. The sluice keeper records each household allotment on a cut stone ledger. The distribution pumps need fuel.',
    track:'oasis', droughtSensitive:true, mechanical:true,
  },
  garrison:{
    landmark:'Repair galleries inside an extinct volcanic vent, beside a prosthetic clinic; food is imported',
    observation:'The repair yards use the cold volcanic shaft as a freight lift. The clinic reclaims old prosthetic fittings for its patients. The shafts and surgery depend on food brought in across the basin.',
    track:'industry', droughtSensitive:false, mechanical:true,
  },
} as const;
export function expandedSettlement(id:string){
  return Object.hasOwn(EXPANDED_SETTLEMENTS,id)?EXPANDED_SETTLEMENTS[id as keyof typeof EXPANDED_SETTLEMENTS]:undefined;
}
