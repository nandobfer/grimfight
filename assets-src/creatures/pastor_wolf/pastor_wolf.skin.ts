import { proportionedQuadrupedRig } from "../rig/quadruped.ts"
import { quadrupedActionPoses } from "../rig/quadrupedPoses.ts"
import { quadrupedSkin } from "../rig/quadrupedSkin.ts"

export const PASTOR_WOLF_RIG = proportionedQuadrupedRig("quadruped-pastor_wolf", { length: 1.5, width: -0.6, neck: 1 })
export const PASTOR_WOLF_SKIN = quadrupedSkin("pastor_wolf", "#101b32", true)
export const PASTOR_WOLF_POSES = quadrupedActionPoses({
    walk: { stride: 29, knee: 34, bob: 0.9, nod: 4, tail: 13, lift: 2.3, roll: 1.4 },
    rear: 2,
    reach: 4,
    leap: 5,
    roar: 6,
    scale: 1.27,
})
