/**
 * Where Reno's ice shard leaves his bow on the rig atlas (GRI-61): the release point of each shot on
 * its impact frame, relative to the sprite origin, in frame pixels (64x64 frame, origin 0.5, 0.75).
 * Dependency-free data for the class; `__tests__/creature-visual/RenoBow.test.ts` checks it against
 * the release point the skin draws (`renoReleasePoint` in assets-src/creatures/reno/reno.skin.ts), so
 * a change of the bow poses that moves the flash fails until this table follows it.
 *
 * The legacy LPC visual has no bow: there the shard keeps leaving from the sprite origin.
 */
import type { Direction } from "../components/CreatureFacing"

export type RenoShot = "attacking1" | "attacking2"

export interface FrameOffset {
    x: number
    y: number
}

export const RENO_SHOT_RELEASE: Readonly<Record<RenoShot, Readonly<Record<Direction, FrameOffset>>>> = {
    attacking1: {
        up: { x: -14.1, y: -18.7 },
        left: { x: -19.5, y: -17.3 },
        down: { x: -14.1, y: -18.7 },
        right: { x: 19.5, y: -17.3 },
    },
    attacking2: {
        up: { x: -10.9, y: -13.1 },
        left: { x: -17.2, y: -11.3 },
        down: { x: -10.9, y: -13.1 },
        right: { x: 17.2, y: -11.3 },
    },
}

/** World offset of the release point for a shot, with the sprite's scale. */
export function renoShotOffset(shot: RenoShot, facing: Direction, scaleX: number, scaleY: number): FrameOffset {
    const offset = RENO_SHOT_RELEASE[shot][facing]
    return { x: offset.x * scaleX, y: offset.y * scaleY }
}
