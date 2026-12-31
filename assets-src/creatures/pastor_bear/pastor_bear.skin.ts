import { proportionedQuadrupedRig } from "../rig/quadruped.ts"
import { quadrupedActionPoses } from "../rig/quadrupedPoses.ts"
import { quadrupedSkin } from "../rig/quadrupedSkin.ts"

export const PASTOR_BEAR_RIG = proportionedQuadrupedRig("quadruped-pastor_bear", { height: 0.4, width: 0.3 })
export const PASTOR_BEAR_SKIN = quadrupedSkin("pastor_bear", "#26190f", false)
export const PASTOR_BEAR_POSES = quadrupedActionPoses({
    walk: { stride: 20, knee: 24, bob: 1.25, nod: 6, tail: 4, lift: 1.45, roll: 3 },
    rear: 5,
    reach: 3.4,
    leap: 1,
    roar: 5,
    scale: 1.5,
})
