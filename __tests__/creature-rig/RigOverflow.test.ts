import { readFileSync } from "node:fs"
import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { buildCreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { trimRect, cropRgba } from "../../scripts/fire-atlas/trim"
import { renderRigFrame } from "../../scripts/creature-rig/render"
import { flipHorizontal } from "../../scripts/creature-rig/outline"
import { HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid"
import type { SkinDef } from "../../scripts/creature-rig/types"

const defs = '<g id="blade"><path d="M-38 20 H40 L36 24 H-37 Z" fill="#3fc4ff" /></g>'
const skin: SkinDef = {
    name: "overflow-test", sources: [], palette: {}, clips: [],
    parts: [{ id: "blade", view: "front", layer: "body", bone: "torso" }],
    drawOrder: { front: ["blade"], side: [], back: [] }, outline: { color: "#181421", alphaThreshold: 128 },
}

describe("attack atlas drawing margin", () => {
    it("rejects a crossing part unless that action allows overflow, keeping the logical frame when trimmed", async () => {
        const ordinary = await renderRigFrame(HUMANOID_RIG, skin, defs, {}, "front", 2)
        expect(ordinary.cutParts).toEqual(["blade"])
        const margin = HUMANOID_RIG.frameSize
        const render = await renderRigFrame(HUMANOID_RIG, skin, defs, {}, "front", 2, margin, undefined, margin)
        expect(render.size).toBe(192)
        expect(render.cut).toBe(false)
        const trim = trimRect(render.pixels, render.size, render.size)
        const json = buildCreatureAtlasJson({
            app: "test", image: "test.png", pageSize: { width: trim.width, height: trim.height }, frameSize: margin,
            origin: { x: 0.5, y: 0.75 }, feet: { x: 32, y: 56 }, supersample: 2, source: "test", uniqueFrames: 1,
            creature: "test", legacy: { path: "test.png", layout: "lpc" }, initialFrame: "test",
            frames: [{ name: "test", at: { x: 0, y: 0 }, trim: { ...trim, x: trim.x - margin, y: trim.y - margin } }], clips: [],
        })
        expect(json.frames.test.sourceSize).toEqual({ w: 64, h: 64 })
        expect(json.frames.test.trimmed).toBe(true)
        expect(json.frames.test.spriteSourceSize.x).toBeLessThan(0)
    })

    it("identifies a rotated part beyond the drawing margin even outside the inspection raster", async () => {
        const pose = { bones: { torso: { rot: -33, x: -400 } } }
        const frame = await renderRigFrame(HUMANOID_RIG, skin, defs, pose, "front", 2, 0, undefined, 64)
        expect(frame.cut).toBe(true)
        expect(frame.cutParts).toEqual(["blade"])
    })

    it.each(["arthas", "lalatina"])("%s mirrors the attack artwork and its offset through the center of the logical frame", async (name) => {
        const stem = `public/assets/spritesheets/characters/${name}-rig`
        const { frames, animations } = JSON.parse(readFileSync(`${stem}.json`, "utf8"))
        const { data, info } = await sharp(`${stem}.png`).raw().toBuffer({ resolveWithObject: true })
        // Arthas also raises Frostmourne past the frame in his casting loop (GRI-90).
        for (const action of name === "arthas" ? ["attacking1", "attacking2", "casting"] : ["attacking1", "attacking2"]) {
            for (const [index, name] of animations[`${action}_left`].entries()) {
                const left = frames[name]
                const right = frames[animations[`${action}_right`][index]]
                const pixels = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => cropRgba(data, info.width, { x, y, width: w, height: h })
                expect(right.spriteSourceSize.x).toBe(64 - left.spriteSourceSize.x - left.frame.w)
                expect(right.spriteSourceSize.y).toBe(left.spriteSourceSize.y)
                expect(pixels(right.frame)).toEqual(flipHorizontal(pixels(left.frame), left.frame.w, left.frame.h))
            }
        }
    })
})
