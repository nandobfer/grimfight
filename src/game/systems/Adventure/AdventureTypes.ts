import type { RunLaunch } from "../Run/RunConfiguration"

import { melee } from './Heroes/AdventureA08'
import { specialists } from './Heroes/AdventureA10'
export const pioneers = ["maximus", "laherce", "megumin"] as const
import { ranged } from './Heroes/AdventureA09'
export const pilots = [...new Set([...pioneers,...melee,...ranged,...specialists])]
export type Pilot = (typeof pilots)[number]
import type { Config } from "./Dungeon/DungeonGenerator"
export type Launch =
    RunLaunch | { kind: "adventure"; hero: Pilot; config: Config; roster?:import('./Expedition/AdventurePersistence').AdventureRoster; session?: import("./Multiplayer/AdventureSession").AdventureSession }
export const training = {
    level: 1,
    speedFactor: 1.8,
    halfLife: 90,
    detection: 320,
    sight: 448,
    memory: 3000,
    territory: 12,
    near: 16,
    far: 20,
    chaseCap: 0.8,
    patrolFactor: 0.6,
    /** Fraction of the attack range where a chase stops; the attack range itself is unchanged. */
    approach: { melee: 0.5, ranged: 0.8 } as import('./AdventureApproach').Approach,
    /** Fraction of the attack range under which a ranged enemy backs away from its target. */
    kite: 0.55,
    halfAngle: { ...Object.fromEntries(ranged.map(name=>[name,20])), ...Object.fromEntries([...melee,...specialists].map(name=>[name,55])), statikk:55, rokmora:55, maximus: 55, laherce: 20, megumin: 20,
        remulo:20,silvano:20,zairon:20,helyna:20,melo:20,jacrost:20,melisandre:20,dranho:20,rodolfo:20,neryssa:20 } as Record<Pilot,number>,
    alignment: 0.8,
    margin: 0.05,
}
export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }
export type AdventureCommand = {
    encounterId: string
    playerId: string
    sequence: number
    moveX: number
    moveY: number
    aimX: number
    aimY: number
    /** Device that produced a non-zero aim: a mouse aim never stops a hero from attacking on their own. */
    aimSource?: AimSource
    interaction?: "key" | Point
}
export const aimSources = ["mouse", "touch"] as const
export type AimSource = (typeof aimSources)[number]
export type Phase = "playing" | "paused" | "victory" | "defeat"
export type AdventureView = {
    formation?:import('./Party/AdventureParty').PartyView
    touch?: import('./AdventureTouchInput').AdventureTouchInput
    action?: string
    actionTarget?: import('./AdventureInteraction').Interactive
    group?: string
    notice?: string
    host?: boolean
    expedition?:import('./Expedition/ExpeditionRuntime').ExpeditionView
    config: Config
    preview?: { map: import("./Dungeon/DungeonGenerator").DungeonLayout; walls: Rect[]; hero: Point }
    phase: Phase
    hero: Pilot
    hp: number
    max: number
    shield: number
    mana: number
    capacity: number
    ability: string
    remaining: number
}
