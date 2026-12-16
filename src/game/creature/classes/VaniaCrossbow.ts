/**
 * Where Vania's bolt is drawn leaving the crossbow (GRI-58). Pure (no Phaser): the class, the tests and the
 * rig sources read the same table.
 *
 * The rig atlas draws the crossbow away from the sprite origin: the shot happens at shoulder height,
 * held out in front. `VANIA_ATLAS_MUZZLE` is the crossbow's prod (where the string snaps and the
 * bolt sits) on the impact frame of each attack and direction, in frame pixels from the sprite
 * origin (0.5, 0.75 of the 64x64 frame). It is measured from the rig (`VaniaRig.test.ts` fails when
 * the art and this table drift apart). The legacy LPC sheet keeps the old launch point: the origin.
 */
import type { Direction } from "../components/CreatureFacing"

export type VaniaAttack = "attacking1" | "attacking2"

export interface MuzzleOffset {
    x: number
    y: number
}

export const VANIA_ATLAS_MUZZLE: Readonly<Record<VaniaAttack, Readonly<Record<Direction, MuzzleOffset>>>> = {
    attacking1: {
        up: { x: -9.2, y: -17.6 },
        left: { x: -21.1, y: -17.2 },
        down: { x: -3.8, y: -6.4 },
        right: { x: 21.1, y: -17.2 },
    },
    attacking2: {
        up: { x: -8.7, y: -16.5 },
        left: { x: -21.2, y: -16.4 },
        down: { x: -3.7, y: -5.8 },
        right: { x: 21.2, y: -16.4 },
    },
}

const DIRECTIONS: readonly Direction[] = ["up", "left", "down", "right"]

/** Attack and direction an animation key draws (`vania-attacking2-left`), if it is an attack. */
export function vaniaShotFrame(animationKey: string | undefined): { attack: VaniaAttack; direction: Direction } | undefined {
    const [, action, direction] = animationKey?.split("-") ?? []
    if (action !== "attacking1" && action !== "attacking2") return undefined
    if (!DIRECTIONS.includes(direction as Direction)) return undefined
    return { attack: action, direction: direction as Direction }
}

/**
 * World point the bolt (and the Silver Bolt light) is drawn from: the crossbow on the impact frame
 * of the attack being drawn with the rig atlas; the sprite origin otherwise (legacy sheet, or no
 * attack animation playing). Presentation only: the arrow's hit body always flies from the origin.
 */
export function vaniaMuzzle(
    origin: { x: number; y: number; scaleX: number; scaleY: number },
    shot: { attack: VaniaAttack; direction: Direction } | undefined,
    atlas: boolean
): { x: number; y: number } {
    if (!atlas || !shot) return { x: origin.x, y: origin.y }
    const offset = VANIA_ATLAS_MUZZLE[shot.attack][shot.direction]
    return { x: origin.x + offset.x * origin.scaleX, y: origin.y + offset.y * origin.scaleY }
}
