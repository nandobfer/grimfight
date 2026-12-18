import type { ClipDef, PartDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { QUADRUPED_CAST_FRAMES, QUADRUPED_WALK_FRAMES } from "./quadrupedPoses.ts"

const CLIPS: readonly ClipDef[] = [
    { action: "idle", frameRate: 6, frames: [{ pose: "idle_0", hold: 2 }, { pose: "idle_1", hold: 2 }] },
    { action: "walking", frameRate: 10, frames: Array.from({ length: QUADRUPED_WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })) },
    { action: "attacking1", frameRate: 10, frames: [
        { pose: "idle_0" }, { pose: "swipe_ready", hold: 2 }, { pose: "swipe_windup" },
        { pose: "swipe_hit", impact: true }, { pose: "swipe_follow", hold: 2 }, { pose: "idle_0" },
    ] },
    { action: "attacking2", frameRate: 10, frames: [
        { pose: "bite_ready", hold: 3 }, { pose: "bite_launch" }, { pose: "bite_hit", impact: true }, { pose: "bite_follow" },
    ] },
    { action: "casting", frameRate: 8, frames: Array.from({ length: QUADRUPED_CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })) },
]

/** Options of a quadruped skin. */
export interface QuadrupedSkinOptions {
    /**
     * Source of the shadow and effect parts (`<view>-shadow`, `-roar`, `-swipe`, `-bite`), relative to
     * the skin directory. Defaults to the shared `../rig/quadrupedFx.svg`.
     */
    fxSource?: string
}

/** Shared rig part names and painter's order; the skins supply their own silhouettes and paint. */
export function quadrupedSkin(name: string, outline: string, longTail: boolean, { fxSource = "../rig/quadrupedFx.svg" }: QuadrupedSkinOptions = {}): SkinDef {
    const parts: PartDef[] = []
    function order(view: RigView, prefix: string): string[] {
        const part = (suffix: string, bone: string, layer: PartDef["layer"] = "body", effect?: string) => {
            const id = `${prefix}-${suffix}`
            parts.push({ id, bone, view, layer, effect })
            return id
        }
        const leg = (end: "front" | "hind", side: "L" | "R") =>
            (["Upper", "Lower", "Paw"] as const).map((segment) => part(`${end}-${segment.toLowerCase()}-${side.toLowerCase()}`, `${end}${segment}${side}`))
        const tail = view === "front" ? [] : [part("tail", "tail"), ...(longTail ? [part("tail-tip", "tailTip")] : [])]
        const shadow = part("shadow", "shadow", "shadow")
        const rump = part("rump", "hips")
        const chest = part("chest", "chest")
        const collar = part("collar", "neck")
        const head = part("head", "head")
        const fx = [part("swipe", "fxHand", "fx", "swipe"), part("bite", "fxHand", "fx", "bite")]
        const roar = part("roar", "fxAura", "fx", "roar")
        if (view === "front") return [shadow, roar, ...leg("hind", "L"), ...leg("hind", "R"), rump, chest, ...leg("front", "L"), ...leg("front", "R"), collar, part("jaw", "jaw"), head, ...fx]
        if (view === "back") return [shadow, ...fx, roar, ...leg("front", "L"), ...leg("front", "R"), head, chest, collar, rump, ...leg("hind", "L"), ...leg("hind", "R"), ...tail]
        return [shadow, roar, ...leg("hind", "R"), ...leg("front", "R"), ...tail, rump, chest, part("neck", "neck"), ...leg("hind", "L"), ...leg("front", "L"), collar, part("jaw", "jaw"), head, ...fx]
    }
    const drawOrder = { front: order("front", "f"), back: order("back", "b"), side: order("side", "s") }
    return {
        name,
        sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", fxSource],
        parts,
        drawOrder,
        outline: { color: outline, alphaThreshold: 150 },
        palette: { outline },
        clips: CLIPS,
    }
}
