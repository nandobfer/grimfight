import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { composeFrameSvg, extractSvgContent } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { rasterize } from "../../scripts/creature-rig/render"
import { apply, partMatrix, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"

// GRI-55 (GRI-36 art review): nothing Statikk draws, boots, sword and golden slash arcs included,
// falls below the feet line, in any pose of any clip (walk included) or view.
const OPAQUE = 128
const SCALE = 2
const views: readonly RigView[] = ["side", "front", "back"]
const entry = CREATURE_RIGS.find(({ name }) => name === "statikk")!
const margin = Math.max(0, ...Object.values(entry.drawMargins ?? {}).map((value) => value ?? 0))
const defs = entry.skin.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")
const size = (entry.rig.frameSize + margin * 2) * SCALE

/** Lowest painted row (exclusive edge, frame pixels) of a raster of the frame plus its margin. */
async function paintedBottom(pose: string, view: RigView): Promise<number> {
    const pixels = await rasterize(composeFrameSvg(entry.rig, entry.skin, defs, entry.poses[pose], view, { renderSize: size, layers: "figure", margin }), size)
    for (let y = size - 1; y >= 0; y--) {
        for (let x = 0; x < size; x++) if (pixels[(y * size + x) * 4 + 3] >= OPAQUE) return (y + 1) / SCALE - margin
    }
    return -margin
}

it("keeps Statikk's figure (body, sword and slash arcs; shadow aside) on or above the feet line in every clip pose and view", async () => {
    const posesInClips = [...new Set(entry.skin.clips.flatMap((clip) => clip.frames.map((frame) => frame.pose)))]
    expect(posesInClips.some((pose) => pose.startsWith("walk"))).toBe(true)
    const below: string[] = []
    for (const view of views) {
        for (const name of posesInClips) {
            const bottom = await paintedBottom(name, view)
            if (bottom > entry.feet.y) below.push(`${view} ${name}: ${bottom}`)
        }
    }
    expect(below).toEqual([])
}, 120000)

// GRI-55 review: seen from behind, the long cut's golden band stays on the blade. On the impact frame and
// on every follow-through frame that still shows it, the band covers the sword tip (no gap between trail
// and blade). The tip comes from the sword art itself: the grip placement of `b-sword` and the blade tip of `st-sword`.
it("keeps the attacking1 band on the blade tip seen from behind, on the impact and the follow-through", async () => {
    const back = readFileSync(join(process.cwd(), entry.skinDir, "parts/back.svg"), "utf8")
    const sword = readFileSync(join(process.cwd(), entry.skinDir, "parts/defs.svg"), "utf8")
    const grip = back.match(/id="b-sword"><use href="#st-sword" transform="translate\(([\d.]+) ([\d.]+)\)"/)!
    const tipY = Math.max(...[...sword.match(/<g id="st-sword">[\s\S]*?<\/g>/)![0].matchAll(/L0 ([\d.]+)/g)].map((match) => Number(match[1])))
    const restTip = { x: Number(grip[1]), y: Number(grip[2]) + tipY }
    const sweepOnly = { ...entry.skin, drawOrder: { ...entry.skin.drawOrder, back: ["b-sweep"] } }
    const clip = entry.skin.clips.find(({ action }) => action === "attacking1")!
    const impact = clip.frames.findIndex((frame) => frame.impact)
    const shown = clip.frames.slice(impact).filter((frame) => (entry.poses[frame.pose].effects?.sweep ?? 0) > 0)
    expect(shown.length).toBeGreaterThanOrEqual(2)
    const gaps: string[] = []
    for (const { pose } of shown) {
        const tip = apply(partMatrix(entry.rig, solveSkeleton(entry.rig, entry.poses[pose], "back"), "back", "weapon"), restTip)
        const pixels = await rasterize(composeFrameSvg(entry.rig, sweepOnly, defs, entry.poses[pose], "back", { renderSize: size, layers: "figure", margin }), size)
        let covered = false
        for (let dy = -1; dy <= 1 && !covered; dy++) {
            for (let dx = -1; dx <= 1 && !covered; dx++) {
                const x = Math.round((tip.x + margin + dx) * SCALE)
                const y = Math.round((tip.y + margin + dy) * SCALE)
                covered = pixels[(y * size + x) * 4 + 3] > 0
            }
        }
        if (!covered) gaps.push(`${pose}: tip at ${tip.x.toFixed(1)},${tip.y.toFixed(1)}`)
    }
    expect(gaps).toEqual([])
}, 60000)
