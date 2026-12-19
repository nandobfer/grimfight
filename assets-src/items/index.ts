import { sword } from "./pilots/sword.ts"
import { deathblade } from "./pilots/deathblade.ts"
import { trinityforce } from "./pilots/trinityforce.ts"
import type { ItemRig } from "./rig/types.ts"
import { bloodthirster } from "./blades/bloodthirster.ts"
import { infinityedge } from "./blades/infinityedge.ts"
import { guinsoo } from "./blades/guinsoo.ts"
import { lichbane } from "./blades/lichbane.ts"
import { flickerblade } from "./blades/flickerblade.ts"
import { witsend } from "./blades/witsend.ts"

export const itemRigs: Readonly<Record<string, ItemRig>> = {
    sword, deathblade, trinityforce,
    bloodthirster, infinityedge, guinsoo, lichbane, flickerblade, witsend,
}
