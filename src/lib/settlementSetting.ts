// Original setting additions deliberately follow the existing stock economy.
// The landscape references are development art, not a new UI layer.
export const EXPANDED_SETTLEMENTS={
  dusty_oasis:{
    landmark:'Fungus terraces and moisture farms beneath living canopies; irrigation pumps need spare parts',
    observation:'Broad fungal canopies shade the moisture farms. Growers trade food and drinking water, and need parts for their irrigation pumps.',
    track:'fungus-farm',
  },
  ash_depot:{
    landmark:'Solar distilleries and ceramic heat towers refine fuel; medicine is imported',
    observation:'Copper stills and sun-heated ceramic towers refine fuel. The workshop families depend on imported medicine.',
    track:'solar-distillery',
  },
} as const;
export function expandedSettlement(id:string){
  return Object.hasOwn(EXPANDED_SETTLEMENTS,id)?EXPANDED_SETTLEMENTS[id as keyof typeof EXPANDED_SETTLEMENTS]:undefined;
}
