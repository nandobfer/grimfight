import { RIG_ACTION_ORDER, RIG_PLAYBACK } from "../../scripts/creature-rig/reference"
const standard = RIG_PLAYBACK.get("dranho")!
export const standardClips = RIG_ACTION_ORDER.map((key,index) => ({ key, frameCount: standard[index][0] }))
export const standardImpacts = { attacking1: standard[2][2]!, attacking2: standard[3][2]! }
export const impactFraction = (impact: number, count: number) => (impact - 1) / count
export const shortIdleClips = RIG_ACTION_ORDER.map((key,index) => ({ key, frameCount: RIG_PLAYBACK.get("clover")![index][0] }))
