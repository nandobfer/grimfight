import { blade } from "../rig/blades.ts"
import { handle } from "../rig/handles.ts"
import { guard } from "../rig/guards.ts"
import { core } from "../rig/cores.ts"
import { gleam } from "../rig/lighting.ts"
import type { ItemRig } from "../rig/types.ts"

export const deathblade: ItemRig = {
    category: "completed",
    parts: [
        ...[-1, 1].map((sign) => ({ x: 33 + sign * 6, y: 67 + sign * 6, angle: 45 + sign * 9, svg: blade("silver", 19, 66, sign * 6) })),
        { x: 33, y: 67, angle: 45, svg: handle("silver") + guard("silver", 69, 21) + core("#ff003b", 9) },
        { svg: gleam(33, 67, 10) },
    ],
}
