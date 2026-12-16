/**
 * Dranho skin for the humanoid rig (GRI-35). Owner decision D3 (15/12/2026): keep Dranho's
 * identity (purple robe and hood, gold runes, arcane glow on the hands) with a new silhouette,
 * proportions, contour and 3/4 perspective. Art lives in ./parts/*.svg.
 */
import { HUMANOID_CLIPS } from "../rig/poses.ts"
import type { PartDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Parts every view shares: shadow, halo, hand glows, limbs and robe. */
function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-hood`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    ...commonParts("side"),
    { id: "s-head", bone: "head", view: "side", layer: "body" },
]

const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]

export const DRANHO_SKIN: SkinDef = {
    name: "dranho",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-aura-back", "f-boot-l", "f-boot-r", "f-skirt", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-hood", "f-orb", "f-burst", "f-aura-front"],
        // Facing away: what happens in front of Dranho is behind him on screen.
        back: ["b-shadow", "b-orb", "b-burst", "b-aura-back", "b-boot-l", "b-boot-r", "b-skirt", "b-torso", ...armL("b"), ...armR("b"), "b-hood", "b-aura-front"],
        // Far arm and far boot behind the robe, near arm over the head.
        side: ["s-shadow", "s-aura-back", ...armR("s"), "s-boot-r", "s-boot-l", "s-skirt", "s-torso", "s-head", "s-hood", ...armL("s"), "s-orb", "s-burst", "s-aura-front"],
    },
    outline: { color: "#1e123f", alphaThreshold: 150 },
    palette: {
        outline: "#1e123f",
        robeLight: "#9f7aea",
        robe: "#6d28d9",
        robeDark: "#3b1784",
        hood: "#7c3aed",
        gold: "#f5b941",
        goldLight: "#fde68a",
        skin: "#f2cdb7",
        hair: "#5b3520",
        boots: "#2a154f",
        arcane: "#c4b5fd",
    },
    clips: HUMANOID_CLIPS,
}
