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
import { bow } from "./pilots/bow.ts"
import { lastwhisper } from "./pilots/lastwhisper.ts"
import { giantslayer } from "./pilots/giantslayer.ts"
import { krakenslayer } from "./pilots/krakenslayer.ts"
import { goldcollector } from './firearms/goldcollector.ts'
import { rapidfirecannon } from './firearms/rapidfirecannon.ts'
import { hextechgunblade } from './firearms/hextechgunblade.ts'

export const itemRigs: Readonly<Record<string, ItemRig>> = {
    sword, deathblade, trinityforce,
    bloodthirster, infinityedge, guinsoo, lichbane, flickerblade, witsend,
    bow, lastwhisper, giantslayer, krakenslayer,
    goldcollector, rapidfirecannon, hextechgunblade,
}
