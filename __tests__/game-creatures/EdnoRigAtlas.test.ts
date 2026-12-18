import { afterEach, expect, it, vi } from "vitest"
import { readFileSync, statSync } from "node:fs"
import { createRequire } from "node:module"
import sharp from "sharp"
import { EDNO_POSES, EDNO_RIG, EDNO_SKIN } from "../../assets-src/creatures/edno/edno.skin"
import { visibleParts, extractSvgContent } from "../../scripts/creature-rig/compose"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import { apply } from "../../scripts/creature-rig/skeleton"
import { decodePortrait, renderRigPortrait } from "../../scripts/creature-rig/portrait"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { EDNO_DIE_FACES, ednoShieldGrant } from "../../src/game/creature/classes/EdnoAegis"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { characterPortraitPath, rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import type { JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { createCreatureScene } from "../support/creatureWorld"
import { installAnimationClock } from "../support/phaserAnimationClock"

const original = CreatureVisualRegistry.get("edno")!
const RandomDataGenerator = createRequire(import.meta.url)("phaser/src/math/random-data-generator/RandomDataGenerator.js") as typeof Phaser.Math.RandomDataGenerator
const base = "public/assets/spritesheets/characters/edno"
const atlas = JSON.parse(readFileSync(`${base}.json`, "utf8")) as JsonAtlasData
const directions = ["up", "left", "down", "right"] as const
afterEach(() => {
    CreatureVisualRegistry.register("edno", original)
    vi.restoreAllMocks()
})

it("keeps the full shield kit and attaches every spell and contact flash to its pivot", () => {
    for (const clip of EDNO_SKIN.clips) {
        const row = SVG_SPRITESHEET_ANIMATIONS.find(r => r.key === clip.action)!
        expect(clip.frames).toHaveLength(row.usedFramesPerRow)
        const impact = clip.frames.findIndex(f => f.impact)
        if (clip.action === "attacking1" || clip.action === "attacking2") {
            expect(impact + 1).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[clip.action])
            expect(new Set(clip.frames.slice(impact - 2, impact).map(f => f.pose)).size).toBe(2)
        }
        for (const view of ["front", "side", "back"] as const) {
            for (const [i, frame] of clip.frames.entries()) {
                const parts = visibleParts(EDNO_RIG, EDNO_SKIN, EDNO_POSES[frame.pose], view)
                const slots = new Map(parts.map(({ part, matrix }) => [part.id.slice(view.length + 1), matrix]))
                for (const slot of ["shield", "torso", "hair", "bootL", "bootR", "coat", "fistL", "fistR"]) expect(slots.has(slot), `${view}/${frame.pose}/${slot}`).toBe(true)
                expect(slots.has("impact")).toBe(impact >= 0 && (i === impact || i === impact + 1))
                expect(slots.has("rune")).toBe(clip.action === "casting")
                for (const fx of ["impact", "rune", "spark"]) if (slots.has(fx)) expect(slots.get(fx)).toEqual(slots.get("shield"))
                if (view === "back") {
                    const wrist = apply(slots.get("fistL")!, EDNO_RIG.joints.back.handL)
                    // Midpoint of the left leather strap in parts/shield.svg.
                    const grip = apply(slots.get("shield")!, { x: 23.5 - 5, y: 42.5 })
                    expect(Math.hypot(wrist.x - grip.x, wrist.y - grip.y), frame.pose).toBeLessThan(0.01)
                }
            }
        }
    }
})

it("fits every opaque pixel inside the logical frame, above the feet, within the download budget", async () => {
    expect(statSync(`${base}.png`).size + statSync(`${base}.json`).size).toBeLessThanOrEqual(300_000)
    const { data, info } = await sharp(`${base}.png`).raw().toBuffer({ resolveWithObject: true })
    for (const [name, entry] of Object.entries(atlas.frames)) {
        const { frame, spriteSourceSize: trim } = entry
        expect(entry.sourceSize).toEqual({ w: 64, h: 64 })
        for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
            if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
            const px = trim!.x + x, py = trim!.y + y
            if (px <= 0 || px >= 63 || py <= 0 || py > 56) throw Error(`${name}: pixel at ${px},${py}`)
        }
    }
})

it("exports the idle front portrait losslessly and follows the debug choice", async () => {
    const defs = EDNO_SKIN.sources.map(file => extractSvgContent(readFileSync(`assets-src/creatures/edno/${file}`, "utf8"))).join("\n")
    const portrait = await renderRigPortrait(EDNO_RIG, EDNO_SKIN, defs, EDNO_POSES, 4)
    const image = await decodePortrait("public/assets/portraits/edno-rig.webp")
    expect(portrait.pose).toBe("idle_0")
    expect([image.width, image.height]).toEqual([64, 64])
    expect(Buffer.from(image.data).equals(Buffer.from(portrait.pixels))).toBe(true)
    expect(characterPortraitPath("edno", new Set(["edno"]))).toBe("portraits/edno.webp")
    const migration = rigAtlasMigration("edno")
    if (migration) {
        expect(migration).toEqual({ name: "edno", kind: "character", legacy: "svg" })
        expect(original).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(characterPortraitPath("edno", new Set())).toBe("portraits/edno-rig.webp")
    }
})

it("intercepts the hostile member of the projectile group, not the shield zone or friendly fire", () => {
    const overlap = vi.fn().mockReturnValue({ destroy: vi.fn() })
    const { scene } = createCreatureScene({ state: "fighting", playerTeam: {}, enemyTeam: {}, projectiles: {}, physics: { add: { existing() {}, overlap } } })
    const unit = CharacterRegistry.create("edno", scene, "guard")
    unit.team = scene.playerTeam
    const barrier = new EdnoSpectralShield(unit, 1, () => {})
    try {
        const [zone, , collide] = overlap.mock.calls.find(([, other]) => other === scene.projectiles)!
        const shot = { active: true, owner: { team: scene.playerTeam }, destroy: vi.fn() }
        const hit = () => collide(zone, shot)
        hit()
        expect(shot.destroy).not.toHaveBeenCalled()
        Object.assign(shot.owner, { team: scene.enemyTeam })
        hit()
        expect(shot.destroy).toHaveBeenCalledOnce()
    } finally {
        barrier.cleanup()
    }
})

it.each(["atlas", "svg"])("%s: reproduces both attack rolls and all seven Aegis frames without changing the shared animation", mode => {
    const migration = { name: "edno", kind: "character", legacy: "svg" } as const
    CreatureVisualRegistry.register("edno", mode === "svg" ? SvgSpritesheetCreatureVisualDefinition.character("edno") : JsonAtlasCreatureVisualDefinition.fromMigration(migration))
    const { scene, anims } = createCreatureScene({ state: "fighting", cache: { json: { get: () => atlas } } })
    const unit = CharacterRegistry.create("edno", scene, "guard")
    unit.maxHealth = unit.baseMaxHealth
    expect(unit.maxHealth).toBeGreaterThan(0)
    const calls = anims.createCalls
    CharacterRegistry.create("edno", scene, "second")
    expect(anims.createCalls).toBe(calls)
    for (const row of SVG_SPRITESHEET_ANIMATIONS) for (const dir of directions) {
        expect(anims.get(`edno-${row.key}-${dir}`).frames).toHaveLength(row.usedFramesPerRow)
    }
    for (const action of ["attacking1", "attacking2"] as const) expect(unit.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
    const actual = new RandomDataGenerator(["GRI-85"])
    const reference = new RandomDataGenerator(["GRI-85"])
    const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(actual.weightedPick.bind(actual))
    for (let i = 0; i < 12; i++) {
        expect(unit.getAttackingAnimation()).toBe(`attacking${reference.weightedPick([1, 2])}`)
        expect(actual.frac()).toBe(reference.frac()) // next gameplay draw
    }
    expect(pick.mock.calls).toEqual(Array.from({ length: 12 }, () => [[1, 2]]))
    const clock = installAnimationClock(unit, directions.map(dir => ({ key: `edno-casting-${dir}`, frames: anims.get(`edno-casting-${dir}`).frames.length })))
    const roll = vi.spyOn(unit, "rollDestiny").mockImplementation(max => actual.between(1, max))
    for (const dir of directions) {
        unit.facing = dir
        const key = `edno-casting-${dir}`
        const sharedRate = anims.get(key).frameRate
        const expectedRoll = reference.between(1, EDNO_DIE_FACES)
        unit.castAbility()
        expect(roll).toHaveBeenLastCalledWith(EDNO_DIE_FACES)
        expect(unit.shield).toBeCloseTo(ednoShieldGrant(unit.maxHealth, expectedRoll))
        expect(actual.frac()).toBe(reference.frac())
        expect(clock.state.currentAnim?.key).toBe(key)
        expect(clock.state.frameRate).toBe(14)
        expect(clock.state.repeat).toBe(0)
        expect(unit.manaLocked).toBe(true)
        const start = clock.now
        const seen = new Set<number>()
        while (clock.state.isPlaying && clock.now - start < 600) {
            seen.add(clock.state.currentFrame!.index)
            clock.step(1)
        }
        expect([...seen]).toEqual([1, 2, 3, 4, 5, 6, 7])
        expect(Math.abs(clock.now - start - 500)).toBeLessThanOrEqual(1)
        expect(anims.get(key).frameRate).toBe(sharedRate)
    }
})
