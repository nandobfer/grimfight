import { describe, expect, it } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { composeFrameSvg, extractSvgContent } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS, RIG_SUPERSAMPLE } from "../../scripts/creature-rig/creatures"
import { parseHexColor } from "../../scripts/creature-rig/outline"
import {
    decodePortrait,
    encodePortraitWebp,
    opaqueCorners,
    PORTRAIT_PELVIS_REACH,
    PORTRAIT_SIZE,
    portraitCrop,
    posedJoint,
    renderRigPortrait,
} from "../../scripts/creature-rig/portrait"
import type { PartDef, PoseLibrary, RigDef, SkinDef } from "../../scripts/creature-rig/types"
import { rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"

const joints = { root: { x: 32, y: 56 }, pelvis: { x: 32, y: 42 }, head: { x: 32, y: 28 } }
const rig: RigDef = {
    name: "portrait-test",
    frameSize: 64,
    bones: [{ name: "root" }, { name: "pelvis", parent: "root" }, { name: "head", parent: "pelvis" }],
    joints: { front: joints, back: joints, side: joints },
    rootBone: "root",
}

const OUTLINE = "#ff00ff"
const HEAD_TOP = 14
const defs = [
    `<g id="shadow"><ellipse cx="32" cy="56" rx="12" ry="3" fill="#000" /></g>`,
    `<g id="torso"><rect x="24" y="26" width="16" height="20" fill="#6d28d9" /></g>`,
    `<g id="face"><circle cx="32" cy="${HEAD_TOP + 8}" r="8" fill="#f2cdb7" /></g>`,
    `<g id="eyes"><rect x="28" y="20" width="8" height="2" fill="#ffffff" /></g>`,
    `<g id="flood"><rect x="-64" y="-64" width="192" height="192" fill="#fde68a" /></g>`,
].join("\n")

const poses: PoseLibrary = { idle_0: {}, raised: { bones: { head: { y: -4 } } } }

function skin(portrait?: SkinDef["portrait"], extraOrder: string[] = []): SkinDef {
    return {
        name: "portrait-test",
        sources: [],
        parts: [
            { id: "shadow", bone: "root", view: "front", layer: "shadow" },
            { id: "torso", bone: "pelvis", view: "front", layer: "body" },
            { id: "face", bone: "head", view: "front", layer: "body" },
            { id: "flood", bone: "root", view: "front", layer: "fx" },
        ],
        drawOrder: { front: ["shadow", "torso", "face", ...extraOrder], back: [], side: [] },
        outline: { color: OUTLINE, alphaThreshold: 128 },
        palette: {},
        clips: [{ action: "idle", frameRate: 4, frames: [{ pose: "idle_0", hold: 2 }] }],
        portrait,
    }
}

const alphaAt = (pixels: Uint8Array, x: number, y: number) => pixels[(y * PORTRAIT_SIZE + x) * 4 + 3]

describe("rig portrait export", () => {
    it("renders a 64x64 portrait with transparent corners, the figure in the middle and the 1 px contour", async () => {
        const { pixels } = await renderRigPortrait(rig, skin(), defs, poses, RIG_SUPERSAMPLE)

        expect(pixels).toHaveLength(PORTRAIT_SIZE * PORTRAIT_SIZE * 4)
        expect(opaqueCorners(pixels, PORTRAIT_SIZE)).toEqual([])
        expect(alphaAt(pixels, PORTRAIT_SIZE / 2, PORTRAIT_SIZE / 2)).toBe(255)
        const outline = parseHexColor(OUTLINE)
        let contour = 0
        for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index] === outline.r && pixels[index + 1] === outline.g && pixels[index + 2] === outline.b && pixels[index + 3] === 255) contour++
        }
        expect(contour).toBeGreaterThan(0)
        // Transparent pixels carry no color, so a lossless round trip can be compared exactly.
        for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index + 3] === 0) expect([pixels[index], pixels[index + 1], pixels[index + 2]]).toEqual([0, 0, 0])
        }
    })

    it("gives the same pixels on every run", async () => {
        const first = await renderRigPortrait(rig, skin(), defs, poses, RIG_SUPERSAMPLE)
        const second = await renderRigPortrait(rig, skin(), defs, poses, RIG_SUPERSAMPLE)
        expect(Buffer.compare(Buffer.from(first.pixels), Buffer.from(second.pixels))).toBe(0)
        expect(second.crop).toEqual(first.crop)
    })

    it("crops from 1 px above the silhouette down toward the pelvis, centered on the head joint", async () => {
        const { crop, pose } = await renderRigPortrait(rig, skin(), defs, poses, RIG_SUPERSAMPLE)
        const head = posedJoint(rig, poses.idle_0, "front", "head")
        const pelvis = posedJoint(rig, poses.idle_0, "front", "pelvis")

        expect(pose).toBe("idle_0")
        expect(crop.y).toBe(HEAD_TOP - 1)
        expect(crop.size).toBe(Math.round(PORTRAIT_PELVIS_REACH * (pelvis.y - crop.y)))
        expect(Math.abs(crop.x + crop.size / 2 - head.x)).toBeLessThanOrEqual(0.5)
        expect([crop.x, crop.y, crop.size].every(Number.isInteger)).toBe(true)
    })

    it("uses the skin's own pose and crop instead of the defaults", async () => {
        const raised = await renderRigPortrait(rig, skin({ pose: "raised" }), defs, poses, RIG_SUPERSAMPLE)
        const standard = await portraitCrop(rig, skin(), defs, poses.idle_0, RIG_SUPERSAMPLE)
        expect(raised.pose).toBe("raised")
        expect(raised.crop.y).toBeLessThan(standard.y)

        const crop = { x: 12, y: 8, size: 40 }
        expect((await renderRigPortrait(rig, skin({ crop }), defs, poses, RIG_SUPERSAMPLE)).crop).toEqual(crop)

        await expect(renderRigPortrait(rig, skin({ pose: "missing" }), defs, poses, RIG_SUPERSAMPLE)).rejects.toThrow(/not in the pose library/)
        await expect(renderRigPortrait(rig, skin({ crop: { x: 0, y: 0, size: 0 } }), defs, poses, RIG_SUPERSAMPLE)).rejects.toThrow(/invalid portrait crop/)
    })

    it("draws portrait-only parts over the head and rejects them on any other bone", async () => {
        const eyes: PartDef = { id: "eyes", bone: "head", view: "front", layer: "fx" }
        const plain = await renderRigPortrait(rig, skin(), defs, poses, RIG_SUPERSAMPLE)
        const detailed = await renderRigPortrait(rig, skin({ parts: [eyes] }), defs, poses, RIG_SUPERSAMPLE)
        expect(Buffer.compare(Buffer.from(plain.pixels), Buffer.from(detailed.pixels))).not.toBe(0)

        const svg = composeFrameSvg(rig, skin(), defs, poses.idle_0, "front", { renderSize: 64, layers: "figure", extraParts: [eyes] })
        expect(svg.lastIndexOf('href="#eyes"')).toBeGreaterThan(svg.lastIndexOf('href="#face"'))

        await expect(renderRigPortrait(rig, skin({ parts: [{ ...eyes, bone: "pelvis" }] }), defs, poses, RIG_SUPERSAMPLE)).rejects.toThrow(/must follow the head bone/)
        await expect(renderRigPortrait(rig, skin({ parts: [{ ...eyes, id: "face" }] }), defs, poses, RIG_SUPERSAMPLE)).rejects.toThrow(/declared twice/)
    })

    it("refuses a portrait that paints its corners (the round avatar would cut it)", async () => {
        await expect(renderRigPortrait(rig, skin(undefined, ["flood"]), defs, { ...poses, idle_0: { effects: { flood: 1 } } }, RIG_SUPERSAMPLE)).rejects.toThrow(
            /top-left, top-right, bottom-left, bottom-right corner/
        )
    })

    it("leaves the shadow out and keeps the frame viewBox when no crop is given", () => {
        const figure = composeFrameSvg(rig, skin(), defs, poses.idle_0, "front", { renderSize: 64, layers: "figure", viewBox: { x: 18, y: 13, size: 28 } })
        expect(figure).not.toContain('href="#shadow"')
        expect(figure).toContain('viewBox="18 13 28 28"')
        expect(composeFrameSvg(rig, skin(), defs, poses.idle_0, "front", { renderSize: 64, layers: "all" })).toContain('viewBox="0 0 64 64"')
    })

    it("survives a lossless WebP round trip pixel for pixel", async () => {
        const { pixels } = await renderRigPortrait(rig, skin(), defs, poses, RIG_SUPERSAMPLE)
        const decoded = await decodePortrait(await encodePortraitWebp(pixels))
        expect([decoded.width, decoded.height]).toEqual([PORTRAIT_SIZE, PORTRAIT_SIZE])
        expect(Buffer.compare(Buffer.from(decoded.data), Buffer.from(pixels))).toBe(0)
    })
})

describe("committed rig portraits", () => {
    const characters = CREATURE_RIGS.filter((entry) => entry.kind === "character" && !entry.formOf)

    it("every rigged character has a rig portrait path and monsters have none", () => {
        expect(characters.map((entry) => entry.name)).toEqual(expect.arrayContaining(["dranho", "iago", "dracula"]))
        for (const entry of characters) expect(entry.portraitPath).toBe(rigPortraitPath(entry.name))
        for (const entry of CREATURE_RIGS.filter((creature) => creature.kind === "monster" || creature.formOf)) expect(entry.portraitPath).toBeUndefined()
    })

    for (const entry of characters) {
        it(`${entry.name}: the committed portrait is what the rig renders, with transparent corners`, async () => {
            const file = join(process.cwd(), "public/assets", entry.portraitPath!)
            expect(existsSync(file), `${entry.portraitPath} is committed`).toBe(true)
            const entryDefs = entry.skin.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")

            const rendered = await renderRigPortrait(entry.rig, entry.skin, entryDefs, entry.poses, RIG_SUPERSAMPLE)
            const committed = await decodePortrait(file)

            expect([committed.width, committed.height]).toEqual([PORTRAIT_SIZE, PORTRAIT_SIZE])
            expect(opaqueCorners(committed.data, PORTRAIT_SIZE)).toEqual([])
            expect(Buffer.compare(Buffer.from(committed.data), Buffer.from(rendered.pixels))).toBe(0)
        })
    }
})
