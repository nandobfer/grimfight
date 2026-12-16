import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { composeFrameSvg, extractSvgContent } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS, RIG_SUPERSAMPLE } from "../../scripts/creature-rig/creatures"
import { outlineMask } from "../../scripts/creature-rig/outline"
import { rasterize } from "../../scripts/creature-rig/render"
import type { RigView } from "../../scripts/creature-rig/types"

const entry = CREATURE_RIGS.find((candidate) => candidate.name === "jadis")!
const defs = entry.skin.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")
const size = entry.rig.frameSize
const threshold = entry.skin.outline.alphaThreshold
const views: RigView[] = ["front", "back", "side"]

/** Lowest painted row edge (exclusive) of the body layer: no shadow, no effects. */
function bottomEdge(pixels: Uint8Array, width: number, solid: (index: number) => boolean): number {
    for (let y = width - 1; y >= 0; y--) {
        for (let x = 0; x < width; x++) if (solid(y * width + x)) return y + 1
    }
    return 0
}

async function silhouette(poseName: string, view: RigView) {
    const pose = entry.poses[poseName]
    const fine = size * RIG_SUPERSAMPLE
    const detailed = await rasterize(composeFrameSvg(entry.rig, entry.skin, defs, pose, view, { renderSize: fine, layers: "body" }), fine)
    const body = await rasterize(composeFrameSvg(entry.rig, entry.skin, defs, pose, view, { renderSize: fine, layers: "body" }), size)
    const contour = outlineMask(body, size, size, threshold)
    return {
        sole: bottomEdge(detailed, fine, (index) => detailed[index * 4 + 3] >= threshold) / RIG_SUPERSAMPLE,
        withContour: bottomEdge(body, size, (index) => body[index * 4 + 3] >= threshold || contour[index] === 1),
    }
}

describe("Jadis walk keeps the boots on the ground line", () => {
    const walk = entry.skin.clips.find((clip) => clip.action === "walking")!
    const poses = [...new Set(walk.frames.map((frame) => frame.pose))]

    it.each(views)("no %s walk frame paints the body below the feet or its contour lower than at rest", async (view) => {
        const rest = await silhouette(entry.skin.clips.find((clip) => clip.action === "idle")!.frames[0].pose, view)
        for (const pose of poses) {
            const frame = await silhouette(pose, view)
            expect({ pose, sole: frame.sole <= entry.feet.y, contour: frame.withContour <= rest.withContour }).toEqual({ pose, sole: true, contour: true })
        }
    }, 120_000)
})
