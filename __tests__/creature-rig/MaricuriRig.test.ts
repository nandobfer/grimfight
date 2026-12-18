import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { MARICURI_POSES, MARICURI_SKIN } from "../../assets-src/creatures/maricuri/maricuri.skin"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { apply, partMatrix, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { MARICURI_RELEASE_POINTS } from "../../src/game/creature/classes/MaricuriAlchemy"
import type { JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"

const entry = CREATURE_RIGS.find(rig => rig.name === "maricuri")!
const png = `public/assets/${entry.texturePath}`
const json = `public/assets/${entry.atlasPath}`
const atlas: JsonAtlasData = JSON.parse(readFileSync(json, "utf8"))

it("starts each flask at the center of its posed hand effect on the actual release frame", () => {
    for (const clip of MARICURI_SKIN.clips) {
        const cast = clip.action === "casting"
        if (!cast && clip.action !== "attacking1" && clip.action !== "attacking2") continue
        const ticks = clip.frames.flatMap(frame => Array.from({ length: frame.hold ?? 1 }, () => frame))
        const release = cast ? 0 : ticks.findIndex(frame => frame.impact)
        const pose = MARICURI_POSES[ticks[release].pose]
        for (const direction of ["up", "down", "left", "right"] as const) {
            const view = direction === "up" ? "back" : direction === "down" ? "front" : "side"
            const matrix = partMatrix(entry.rig, solveSkeleton(entry.rig, pose, view), view, "handL")
            const center = apply(matrix, { x: (cast ? 21 : 21.5) + (view === "side" ? 7.5 : 0), y: 44 })
            const name = atlas.animations![`${clip.action}_${direction}`]![release]
            const hand = MARICURI_RELEASE_POINTS[name]
            expect(hand?.x, name).toBeCloseTo(direction === "right" ? entry.rig.frameSize - center.x : center.x, 2)
            expect(hand?.y, name).toBeCloseTo(center.y, 2)
        }
    }
})

it("keeps her goggles, hair, coat and belted vials in every played pose, with the uncorking flash attached to the throwing hand", () => {
    for (const view of ["front", "back", "side"] as const) {
        const parts = MARICURI_SKIN.parts.filter(part => part.view === view && MARICURI_SKIN.drawOrder[view].includes(part.id))
        for (const clip of MARICURI_SKIN.clips) {
            const ticks = clip.frames.flatMap(frame => Array.from({ length: frame.hold ?? 1 }, () => frame))
            expect(ticks).toHaveLength(SVG_SPRITESHEET_ANIMATIONS.find(row => row.key === clip.action)!.usedFramesPerRow)
            const impact = ticks.findIndex(frame => frame.impact)
            if (clip.action === "attacking1" || clip.action === "attacking2") {
                expect(impact + 1).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[clip.action])
                expect(ticks.slice(impact - 2, impact).map(frame => MARICURI_POSES[frame.pose].effects?.vial)).toEqual([1, 1])
                expect(MARICURI_POSES[ticks[impact].pose].effects?.splash).toBe(1)
                expect(ticks[ticks.length - 1].pose).not.toBe(ticks[impact].pose)
            }
            for (const [i, frame] of ticks.entries()) {
                const pose = MARICURI_POSES[frame.pose]
                const visible = parts.filter(part => !part.effect || pose.effects?.[part.effect])
                const ids = visible.map(part => part.id)
                for (const slot of ["goggles", "locks", "head", "torso", "pelvis", "belt"]) expect(ids, frame.pose).toContain(`${view}-${slot}`)
                expect(ids.includes(`${view}-large`)).toBe(clip.action === "casting" && i === 0)
                expect(ids.includes(`${view}-vial`)).toBe(impact > 0 && i > 0 && i < impact)
                for (const part of visible.filter(part => part.effect)) expect(part).toMatchObject({ layer: "fx", bone: "handL" })
            }
        }
    }
})

it("fits the download budget and keeps all opaque pixels inside the original frame and above the floor", async () => {
    expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(300_000)
    expect(entry.drawMargins).toBeUndefined()
    expect(atlas.meta?.feet).toEqual({ x: 32, y: 56 })
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (const [name, { frame, spriteSourceSize, sourceSize }] of Object.entries(atlas.frames)) {
        expect(sourceSize).toEqual({ w: 64, h: 64 })
        const xs: number[] = [], ys: number[] = []
        for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
            const alpha = data[((frame.y + y) * info.width + frame.x + x) * 4 + 3]
            if (alpha < OPAQUE_ALPHA) continue
            xs.push(spriteSourceSize!.x + x)
            ys.push(spriteSourceSize!.y + y)
        }
        expect(xs.length, name).toBeGreaterThan(0)
        expect(Math.min(...xs, ...ys), name).toBeGreaterThan(0)
        expect(Math.max(...xs), name).toBeLessThan(63)
        expect(Math.max(...ys), name).toBeLessThanOrEqual(entry.feet.y)
    }
})
