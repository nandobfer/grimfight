import { talon } from "../rig/ornaments.ts"
import { core } from "../rig/cores.ts"
import { gleam } from "../rig/lighting.ts"
import type { ItemRig } from "../rig/types.ts"

export const trinityforce: ItemRig = {
    category: "artifact",
    parts: [
        ...[0, 120, 240].map((angle) => ({ x: 50, y: 55, angle, svg: talon("gold") })),
        { x: 50, y: 55, svg: core("#00eeff", 11) + gleam(0, 0, 10) },
        { svg: gleam(42, 20, 7) },
    ],
}
