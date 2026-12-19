import type { FxRigDefinition, FxCurve } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients } from "./fire.ts"
export const violet = {
    ...fire,
    hot: "#fffaff",
    gold: "#ffccff",
    sun: "#e076ff",
    orange: "#aa39ff",
    red: "#6214db",
    ash: "#723ca2",
    cold: "#301e58",
}
export const fade: FxCurve = [
    [0, 1],
    [0.63, 1],
    [1, 0],
]
export const nuclear = {
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette: violet,
    defs: gradients,
    seed: 146,
} satisfies Partial<FxRigDefinition>
