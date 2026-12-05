// The old delivery phase remains in saved data; the free-roam van is usable
// immediately and never progresses or awards that historic storyline.
export function configureFreeRoam(van){
  van.phase=3;
}
export function freeRoamTarget({destination, heist, damagedVan, activity}){
  return destination ?? heist ?? damagedVan ?? activity ?? null;
}
