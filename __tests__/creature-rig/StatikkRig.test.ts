import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { composeFrameSvg, extractSvgContent } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { rasterize } from "../../scripts/creature-rig/render"
import type { RigView, SkinDef } from "../../scripts/creature-rig/types"

// GRI-55 (GRI-36 art review): nothing Statikk draws, sword and golden slash arcs included, falls
// below the feet line. The planted poses (idle, attacks, casting) stay on or above it; the generic
// walk cycle lets the stepping boot dip as on every armed humanoid (Arthas), and the sword never
// reaches lower than that boot.
const OPAQUE = 128
const SCALE = 2
const views: readonly RigView[] = ["side", "front", "back"]
const entry = CREATURE_RIGS.find(({ name }) => name === "statikk")!
const margin = Math.max(0, ...Object.values(entry.drawMargins ?? {}).map((value) => value ?? 0))
const defs = entry.skin.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")
const size = (entry.rig.frameSize + margin * 2) * SCALE

/** Lowest painted row (exclusive edge, frame pixels) of a raster of the frame plus its margin. */
async function paintedBottom(skin: SkinDef, pose: string, view: RigView): Promise<number> {
    const pixels = await rasterize(composeFrameSvg(entry.rig, skin, defs, entry.poses[pose], view, { renderSize: size, layers: "figure", margin }), size)
    for (let y = size - 1; y >= 0; y--) {
        for (let x = 0; x < size; x++) if (pixels[(y * size + x) * 4 + 3] >= OPAQUE) return (y + 1) / SCALE - margin
    }
    return -margin
}

const withoutSword: SkinDef = {
    ...entry.skin,
    drawOrder: Object.fromEntries(Object.entries(entry.skin.drawOrder).map(([view, ids]) => [view, ids.filter((id) => !id.endsWith("-sword"))])) as SkinDef["drawOrder"],
}

it("keeps Statikk's figure (body, sword and slash arcs; shadow aside) on or above the feet line in every planted pose and view", async () => {
    const below: string[] = []
    for (const view of views) {
        for (const name of Object.keys(entry.poses).filter((pose) => !pose.startsWith("walk"))) {
            const bottom = await paintedBottom(entry.skin, name, view)
            if (bottom > entry.feet.y) below.push(`${view} ${name}: ${bottom}`)
        }
    }
    expect(below).toEqual([])
}, 120000)

it("never lets the sword hang lower than the stepping boot while walking", async () => {
    const lower: string[] = []
    for (const view of views) {
        for (const name of Object.keys(entry.poses).filter((pose) => pose.startsWith("walk"))) {
            const figure = await paintedBottom(entry.skin, name, view)
            const body = await paintedBottom(withoutSword, name, view)
            if (figure > body) lower.push(`${view} ${name}: ${figure} > ${body}`)
        }
    }
    expect(lower).toEqual([])
}, 120000)
