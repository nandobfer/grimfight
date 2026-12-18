import { blade } from "../rig/blades.ts"
import { handle } from "../rig/handles.ts"
import { guard } from "../rig/guards.ts"
import { core } from "../rig/cores.ts"
import { gleam } from "../rig/lighting.ts"
import type { ItemRig } from "../rig/types.ts"

export const sword: ItemRig = {
    category: "component",
    parts: [
        { x: 32, y: 68, angle: 45, svg: blade("steel", 23, 82) + handle("steel") + guard("steel", 54, 9) + core("#308aca", 5) },
        { svg: gleam(65, 23, 9) },
    ],
}
