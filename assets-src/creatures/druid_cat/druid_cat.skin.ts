import { proportionedQuadrupedRig } from "../rig/quadruped.ts"
import { quadrupedActionPoses } from "../rig/quadrupedPoses.ts"
import { quadrupedSkin } from "../rig/quadrupedSkin.ts"

/** `druid_cat` remains the runtime texture key for Helyna's jaguar. */
export const DRUID_CAT_RIG = proportionedQuadrupedRig("quadruped-jaguar", { length: 1, width: -0.5 })
export const DRUID_CAT_SKIN = quadrupedSkin("druid_cat", "#312018", true)
export const DRUID_CAT_POSES = quadrupedActionPoses({
    walk: { stride: 28, knee: 36, bob: 0.7, nod: 2, tail: 12, lift: 2.35, roll: 1.2 },
    rear: 1.5,
    reach: 5.5,
    leap: 5,
    roar: -2,
})
