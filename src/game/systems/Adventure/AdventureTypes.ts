import type { RunLaunch } from "../Run/RunConfiguration"

export const pilots = ["maximus", "laherce", "megumin"] as const
export type Pilot = (typeof pilots)[number]
export type Launch = RunLaunch | { kind: "adventure"; hero: Pilot }
export const training = {
    level: 2,
    speedFactor: 1.8,
    halfLife: 90,
    detection: 330,
    halfAngle: { maximus: 55, laherce: 20, megumin: 20 },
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
}
export type Phase = "playing" | "paused" | "victory" | "defeat"
export type AdventureView = {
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
