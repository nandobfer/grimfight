import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { variants } from "../parts/physical-impact.ts"
import { plume } from "../parts/threshold-smoke.ts"

export const thresholdSmoke: FxRigDefinition = {
    ...variants,
    id: "threshold-smoke",
    seed: 200,
    width: 128,
    height: 96,
    resolution: 2,
    palette: { rim: "#34445c", mid: "#93aabe", lit: "#ebf7ff" },
    defs: (p) => `<radialGradient id="mist" cx="42%" cy="33%" r="65%">
    <stop stop-color="${p.lit}" stop-opacity=".86"/><stop offset=".46" stop-color="${p.mid}" stop-opacity=".74"/>
    <stop offset=".77" stop-color="${p.rim}" stop-opacity=".48"/><stop offset="1" stop-color="${p.rim}" stop-opacity="0"/></radialGradient>`,
    layers: [{ id: "veil", draw: (t, r) => plume(t, r) }],
}
