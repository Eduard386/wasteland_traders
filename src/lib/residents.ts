import type { World } from './types.ts';
export interface Resident {city:string;id:string;name:string;role:string}
export const RESIDENTS:readonly Resident[]=[
  {
    "city": "rust_town",
    "id": "ellis",
    "name": "Ellis",
    "role": "droid mechanic"
  },
  {
    "city": "rust_town",
    "id": "mara",
    "name": "Mara",
    "role": "spaceport parts warehouse keeper"
  },
  {
    "city": "metal_hill",
    "id": "owen",
    "name": "Owen",
    "role": "casting gallery machinist"
  },
  {
    "city": "metal_hill",
    "id": "ruth",
    "name": "Ruth",
    "role": "shift canteen keeper"
  },
  {
    "city": "iron_wells",
    "id": "silas",
    "name": "Silas",
    "role": "monolith keeper"
  },
  {
    "city": "iron_wells",
    "id": "nina",
    "name": "Nina",
    "role": "water trader"
  },
  {
    "city": "ash_depot",
    "id": "hank",
    "name": "Hank",
    "role": "solar distillery mechanic"
  },
  {
    "city": "ash_depot",
    "id": "june",
    "name": "June",
    "role": "distillery forewoman"
  },
  {
    "city": "dusty_oasis",
    "id": "cal",
    "name": "Cal",
    "role": "fungus grower"
  },
  {
    "city": "dusty_oasis",
    "id": "ida",
    "name": "Ida",
    "role": "moisture farm keeper"
  },
  {
    "city": "bottle_cap_canyon",
    "id": "nora",
    "name": "Nora",
    "role": "grotto physician"
  },
  {
    "city": "bottle_cap_canyon",
    "id": "sam",
    "name": "Sam",
    "role": "cliff terrace grower"
  },
  {
    "city": "salt_flats",
    "id": "jo",
    "name": "Jo",
    "role": "salt-mirror fuel broker"
  },
  {
    "city": "salt_flats",
    "id": "rafael",
    "name": "Rafael",
    "role": "cartridge workshop keeper"
  },
  {
    "city": "cinder_crossing",
    "id": "miriam",
    "name": "Miriam",
    "role": "field surgery supplier"
  },
  {
    "city": "cinder_crossing",
    "id": "dean",
    "name": "Dean",
    "role": "cliff armorer"
  },
  {
    "city": "dunham",
    "id": "ed",
    "name": "Ed",
    "role": "observatory still operator"
  },
  {
    "city": "dunham",
    "id": "lena",
    "name": "Lena",
    "role": "fuel seal clerk"
  },
  {
    "city": "marlow",
    "id": "ben",
    "name": "Ben",
    "role": "furnace supply sergeant"
  },
  {
    "city": "marlow",
    "id": "ada",
    "name": "Ada",
    "role": "cistern storekeeper"
  },
  {
    "city": "brookfield",
    "id": "will",
    "name": "Will",
    "role": "terrace grower"
  },
  {
    "city": "brookfield",
    "id": "rose",
    "name": "Rose",
    "role": "sluice keeper"
  },
  {
    "city": "garrison",
    "id": "frank",
    "name": "Frank",
    "role": "vent repair mechanic"
  },
  {
    "city": "garrison",
    "id": "eve",
    "name": "Eve",
    "role": "prosthetic clinic worker"
  }
];
export const residentsOf=(city:string,world?:World):readonly Resident[]=>{
  const local=RESIDENTS.filter(r=>r.city===city);
  return world?.opening?.clinic===city?[...local,{city,id:'home-mae',name:'Mae',role:'clinic helper'},{city,id:'home-len',name:'Len',role:'old neighbor'}]:local;
};
// The second resident leaves town under its first opposing occupation,
// returning only if the original side regains control. No fictional death.
export function presentResidents(world:World,city:string):readonly Resident[]{
  const local= residentsOf(city,world);
  const first=world.war?.captures.find(c=>c.cityId===city);
  return first&&world.war?.owners[city]!==first.from?local.filter((r,i)=>i===0||r.id==='home-len'):local;
}
