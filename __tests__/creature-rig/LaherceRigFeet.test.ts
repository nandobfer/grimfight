import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { composeFrameSvg, extractSvgContent } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS, RIG_SUPERSAMPLE } from "../../scripts/creature-rig/creatures"
import { rasterize } from "../../scripts/creature-rig/render"
import type { RigView } from "../../scripts/creature-rig/types"

const OPAQUE = 128
const views: readonly RigView[] = ["side", "front", "back"]

/** Lowest painted row (exclusive edge, frame pixels) of a raster drawn at `scale` per frame pixel. */
function bodyBottom(pixels: Uint8Array, size: number, scale: number): number {
    for (let y = size - 1; y >= 0; y--) {
        for (let x = 0; x < size; x++) if (pixels[(y * size + x) * 4 + 3] >= OPAQUE) return (y + 1) / scale
    }
    return 0
}

it("keeps Laherce's body (boots included, shadow and contour aside) on or above the feet line in every pose and view", async () => {
    const entry = CREATURE_RIGS.find(({ name }) => name === "laherce")!
    const defs = entry.skin.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")
    const size = entry.rig.frameSize * RIG_SUPERSAMPLE
    const below: string[] = []
    for (const view of views) {
        for (const [name, pose] of Object.entries(entry.poses)) {
            const svg = composeFrameSvg(entry.rig, entry.skin, defs, pose, view, { renderSize: size, layers: "body" })
            const bottom = bodyBottom(await rasterize(svg, size), size, RIG_SUPERSAMPLE)
            if (bottom > entry.feet.y) below.push(`${view} ${name}: ${bottom}`)
        }
    }
    expect(below).toEqual([])
}, 120000)
