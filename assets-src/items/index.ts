import { sword } from "./pilots/sword.ts"
import { deathblade } from "./pilots/deathblade.ts"
import { trinityforce } from "./pilots/trinityforce.ts"
import type { ItemRig } from "./rig/types.ts"

export const itemRigs: Readonly<Record<string, ItemRig>> = { sword, deathblade, trinityforce }
