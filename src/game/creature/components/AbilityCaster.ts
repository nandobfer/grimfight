import type {Creature} from "../Creature"

/** Attribute delayed effects to the physical unit, even after a replay ends. */
export const abilityCasters=new WeakMap<Creature,Creature>()
export const replayActors=new WeakMap<Creature,Creature>()
export const replayIds=new WeakMap<Creature,string>()
