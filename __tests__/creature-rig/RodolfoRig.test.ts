import { readFileSync, statSync } from "node:fs"
import { expect, it } from "vitest"
import { RODOLFO_POSES as poses, RODOLFO_RIG as rig, RODOLFO_SKIN as skin } from "../../assets-src/creatures/rodolfo/rodolfo.skin"
import { extractSvgContent, visibleParts } from "../../scripts/creature-rig/compose"
import { RIG_SUPERSAMPLE } from "../../scripts/creature-rig/creatures"
import { decodePortrait, renderRigPortrait } from "../../scripts/creature-rig/portrait"
import { apply } from "../../scripts/creature-rig/skeleton"
import { SVG_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"

it("matches the SVG playback counts even for held poses, in every direction", () => {
    const atlas: CreatureAtlasJson = JSON.parse(readFileSync("public/assets/spritesheets/characters/rodolfo.json", "utf8"))
    for (const { key, usedFramesPerRow } of SVG_SPRITESHEET_ANIMATIONS) {
        for (const direction of ["up", "down", "left", "right"]) {
            expect(atlas.animations[`${key}_${direction}`]).toHaveLength(usedFramesPerRow)
        }
    }
})

it.each(["front", "back", "side"] as const)("keeps the crystal and staff in Rodolfo's hand throughout every %s clip", (view) => {
    for (const clip of skin.clips) {
        for (const [index, frame] of clip.frames.entries()) {
            const visible = visibleParts(rig, skin, poses[frame.pose], view)
            const slot = (name: string) => visible.find(({ part }) => part.id === `${view}-${name}`)
            const grip = rig.joints[view].handR
            const hand = apply(slot("grip")!.matrix, grip)
            const staff = slot("staff")!.matrix
            expect(apply(staff, grip).x).toBeCloseTo(hand.x)
            expect(apply(staff, grip).y).toBeCloseTo(hand.y)
            expect(slot("crystal")!.matrix).toEqual(staff)
            // The walking forearm foreshortens on the forward swing; the weapon follows it.
            const gripMatrix = slot("grip")!.matrix
            const area = (m: typeof staff) => m[0] * m[3] - m[1] * m[2]
            expect(area(staff)).toBeGreaterThan(0)
            expect(area(staff)).toBeCloseTo(area(gripMatrix))
            if (clip.action === "casting") expect(slot("fate")!.matrix).toEqual(staff)
            else expect(slot("fate")).toBeUndefined()
            if (frame.impact) {
                expect(index).toBeGreaterThanOrEqual(2)
                expect(slot("light")).toBeDefined()
                const orb = apply(slot("water")!.matrix, rig.joints[view].fxHand)
                const palm = apply(slot("palm")!.matrix, rig.joints[view].handL)
                if (view === "side") expect(orb.x).toBeLessThan(palm.x)
                else if (view === "back") expect(orb.y).toBeLessThan(palm.y)
                else expect(orb.y).toBeGreaterThan(palm.y)
                expect(clip.frames[index + 1]).toBeDefined()
            } else if (!clip.action.startsWith("attacking")) expect(slot("water")).toBeUndefined()
        }
    }
})

it("exports the first frontal idle portrait losslessly with clear corners", async () => {
    const defs = skin.sources.map((file) => extractSvgContent(readFileSync(`assets-src/creatures/rodolfo/${file}`, "utf8"))).join("\n")
    const portrait = await renderRigPortrait(rig, skin, defs, poses, RIG_SUPERSAMPLE)
    const { data, width, height } = await decodePortrait("public/assets/portraits/rodolfo-rig.webp")
    expect(portrait.pose).toBe("idle_0")
    expect([width, height]).toEqual([64, 64])
    expect(Buffer.from(data).equals(Buffer.from(portrait.pixels))).toBe(true)
    for (const corner of [0, 63, 64 * 63, 64 * 64 - 1]) expect(data[corner * 4 + 3]).toBe(0)
})

it("keeps the combined atlas download within the migration budget", () => {
    const bytes = (ext: string) => statSync(`public/assets/spritesheets/characters/rodolfo.${ext}`).size
    expect(bytes("png") + bytes("json")).toBeLessThanOrEqual(300_000)
})
