import { assert, describe, expect, it } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import sharp from "sharp"
import type { Creature } from "../../src/game/creature/Creature"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { getJsonAtlasImpactFrames, parseJsonAtlasAnimationName, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_FRAME_SIZE, impactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { packingProblems } from "../../scripts/fire-atlas/pack"
import { CREATURE_RIGS, exportedRigMigration, type CreatureRigEntry } from "../../scripts/creature-rig/creatures"
import { rigCatalogProblems } from "../support/rigCatalog"
import { legacyPage, lpcTimingReference, LPC_TIMING_REFERENCE, TIMING_REFERENCES } from "../../scripts/creature-rig/reference"
import { legacyAttackPlayedFrames } from "../../src/game/creature/visual/LegacyAttackSheets"
import { clipProblems } from "../../scripts/creature-rig/clips"
import { airborneProblems, GROUND_TOLERANCE } from "../../scripts/creature-rig/airborne"
import { LPC_SHOOT_ATTACK_ROWS, LPC_SPRITESHEET_SHOOT_ANIMATION, lpcSpritesheetAnimation } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { RIG_ATLAS_MIGRATIONS, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"

// GRI-35/GRI-36/GRI-47: every rigged creature (Dranho, Iago, Zombie, Mordred) against its committed PNG + JSON
// and the timing of the legacy visual it replaced (SVG or LPC).

const root = process.cwd()
const publicFile = (path: string) => join(root, "public/assets", path)
const actions = SVG_SPRITESHEET_ANIMATIONS.map((animation) => animation.key)
const directions = ["up", "left", "down", "right"]
const OPAQUE = 128

type CommittedAtlas = JsonAtlasData & {
    clips: NonNullable<JsonAtlasData["clips"]>
    animations: Record<string, string[]>
    meta: {
        size: { w: number; h: number }
        image: string
        feet: { x: number; y: number }
        origin: { x: number; y: number }
        creature: string
        legacy: CreatureRigEntry["legacy"]
        formOf?: string
    }
}

function readAtlas(entry: CreatureRigEntry): CommittedAtlas {
    return JSON.parse(readFileSync(publicFile(entry.atlasPath), "utf8")) as CommittedAtlas
}

async function decodePng(entry: CreatureRigEntry) {
    const { data, info } = await sharp(publicFile(entry.texturePath)).raw().toBuffer({ resolveWithObject: true })
    return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height, channels: info.channels }
}

/** A committed frame put back at its place in the full 64x64 source frame, as the game draws it. */
function sourceFrame(png: Awaited<ReturnType<typeof decodePng>>, frame: CommittedAtlas["frames"][string]): Uint8Array {
    const size = SVG_SPRITESHEET_FRAME_SIZE
    const pixels = new Uint8Array(size * size * 4)
    const trim = frame.spriteSourceSize!
    for (let y = 0; y < frame.frame.h; y++) {
        for (let x = 0; x < frame.frame.w; x++) {
            const from = ((frame.frame.y + y) * png.width + frame.frame.x + x) * 4
            pixels.set(png.data.subarray(from, from + 4), ((trim.y + y) * size + trim.x + x) * 4)
        }
    }
    return pixels
}

function lowestOpaqueRow(png: Awaited<ReturnType<typeof decodePng>>, frame: CommittedAtlas["frames"][string]): number {
    let lowest = -1
    for (let y = 0; y < frame.frame.h; y++) {
        for (let x = 0; x < frame.frame.w; x++) {
            if (png.data[((frame.frame.y + y) * png.width + frame.frame.x + x) * 4 + 3] >= OPAQUE) lowest = y
        }
    }
    return frame.spriteSourceSize!.y + lowest
}

const inventory = JSON.parse(readFileSync(join(root, "docs/evidence/gri-36/inventory.json"), "utf8")) as {
    creatures: { creature: string; before: { rgbaBytes: number; layout: string; visual: string }; after: { rgbaBytes: number } }[]
}

/** The migration an exported atlas is played through (built from the export entry, listed or not). */
function migrationOf(entry: CreatureRigEntry) {
    return { name: entry.name, kind: entry.kind, legacy: entry.legacy.layout }
}

it("exports the pilots of the rig pipeline (a light caster, a melee fighter and a monster) and the migrated characters", () => {
    expect(CREATURE_RIGS.map((entry) => entry.name)).toEqual(expect.arrayContaining(["dranho", "iago", "jadis", "zombie", "mordred", "megumin", "fandral"]))
    expect(new Set(CREATURE_RIGS.map((entry) => entry.kind))).toEqual(new Set(["character", "monster"]))
    expect(new Set(CREATURE_RIGS.map((entry) => entry.legacy.layout))).toEqual(new Set(["svg", "lpc", "procedural"]))
})

it("exports Maximus (GRI-48), the first character replacing an LPC sheet, next to the sheet and never over it", () => {
    const maximus = CREATURE_RIGS.find((entry) => entry.name === "maximus")!
    expect(maximus).toMatchObject({ kind: "character", legacy: { path: "spritesheets/characters/maximus.png", layout: "lpc" }, timing: TIMING_REFERENCES.lpc })
    expect([maximus.texturePath, maximus.atlasPath]).toEqual(["spritesheets/characters/maximus-rig.png", "spritesheets/characters/maximus-rig.json"])
    expect(maximus.portraitPath).toBe("portraits/maximus-rig.webp")
    expect(existsSync(publicFile("portraits/maximus.webp"))).toBe(true)
})

it("plays every migrated creature from an exported atlas of the same kind and legacy layout, written where the game loads it", () => {
    expect(RIG_ATLAS_MIGRATIONS.length).toBeGreaterThan(0)
    expect(rigCatalogProblems(CREATURE_RIGS, RIG_ATLAS_MIGRATIONS)).toEqual([])
})

it("keeps an atlas valid after its creature is reverted for good (entry removed from the migration list)", () => {
    for (const entry of CREATURE_RIGS) {
        const reverted = RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== entry.name)
        expect(rigCatalogProblems(CREATURE_RIGS, reverted), entry.name).toEqual([])
    }
    // A migration without its exported atlas, or with another layout, is still caught.
    expect(rigCatalogProblems(CREATURE_RIGS, [...RIG_ATLAS_MIGRATIONS, { name: "ghost", kind: "monster", legacy: "lpc" }])).toHaveLength(1)
    expect(rigCatalogProblems(CREATURE_RIGS, [{ name: "chichi", kind: "character", legacy: "svg" }])).toHaveLength(1)
})

it("catches an atlas written over the legacy visual it replaced", () => {
    const chichi = CREATURE_RIGS.find((entry) => entry.name === "chichi")!
    const overwriting = { ...chichi, texturePath: chichi.legacy.path }
    expect(rigCatalogProblems([overwriting], []).length).toBeGreaterThan(0)
})

it("keeps a character that replaced an LPC sheet apart from it: `<name>-rig` next to the legacy `<name>.png`", () => {
    const lpcCharacters = CREATURE_RIGS.filter((entry) => entry.kind === "character" && entry.legacy.layout === "lpc")
    expect(lpcCharacters.map((entry) => entry.name)).toContain("chichi")
    for (const entry of lpcCharacters) {
        expect(entry.legacy.path).toBe(`spritesheets/characters/${entry.name}.png`)
        expect(entry.texturePath).toBe(`spritesheets/characters/${entry.name}-rig.png`)
        expect(entry.atlasPath).toBe(`spritesheets/characters/${entry.name}-rig.json`)
    }
    // Characters that replaced an SVG sheet keep their atlas next to it.
    expect(rigAtlasPaths({ name: "dranho", kind: "character", legacy: "svg" })).toEqual({
        texturePath: "spritesheets/characters/dranho.png",
        atlasPath: "spritesheets/characters/dranho.json",
        legacyPath: "spritesheets/characters/dranho.svg",
    })
})

it("exports Lizwan (GRI-52) next to the LPC sheet and never over it", () => {
    const lizwan = CREATURE_RIGS.find((entry) => entry.name === "lizwan")!
    expect(lizwan).toMatchObject({ kind: "character", legacy: { path: "spritesheets/characters/lizwan.png", layout: "lpc" }, timing: TIMING_REFERENCES.lpc })
    expect([lizwan.texturePath, lizwan.atlasPath]).toEqual(["spritesheets/characters/lizwan-rig.png", "spritesheets/characters/lizwan-rig.json"])
    expect(lizwan.portraitPath).toBe("portraits/lizwan-rig.webp")
    expect(existsSync(publicFile("portraits/lizwan.webp"))).toBe(true)
})

it("plays only exported atlases through the migration list, with the same kind and legacy layout", () => {
    // An exported atlas may be out of the list: removing its entry reverts that creature for good
    // (its atlas stays exported and committed until the files are dropped).
    for (const migration of RIG_ATLAS_MIGRATIONS) {
        const entry = CREATURE_RIGS.find(({ name }) => name === migration.name)
        expect(entry, migration.name).toBeDefined()
        expect(migration).toEqual({ name: entry!.name, kind: entry!.kind, legacy: entry!.legacy.layout, ...(migration.forms ? { forms: migration.forms } : {}) })
        expect(entry!.formOf, migration.name).toBeUndefined()
        // A creature's forms (GRI-56) are exported too, with its kind and legacy layout.
        for (const form of migration.forms ?? []) {
            expect(CREATURE_RIGS.find(({ name }) => name === form), form).toMatchObject({ kind: migration.kind, legacy: { layout: migration.legacy }, formOf: migration.name })
        }
    }
    for (const entry of CREATURE_RIGS.filter(({ formOf }) => formOf)) {
        expect(RIG_ATLAS_MIGRATIONS.find(({ name }) => name === entry.formOf)?.forms, entry.name).toContain(entry.name)
    }
})

describe.each(CREATURE_RIGS.map((entry) => [entry.name, entry] as const))("%s rig atlas (committed PNG + JSON)", (_name, entry) => {
    const atlas = readAtlas(entry)

    it("has the five standard actions in the four directions, all frames present", () => {
        const expected = actions.flatMap((action) => directions.map((direction) => `${action}_${direction}`)).sort()
        expect(Object.keys(atlas.animations).sort()).toEqual(expected)
        for (const [name, frames] of Object.entries(atlas.animations)) {
            expect(() => parseJsonAtlasAnimationName(name)).not.toThrow()
            expect(frames.length).toBeGreaterThan(0)
            for (const frame of frames) expect(atlas.frames[frame], `${name} -> ${frame}`).toBeDefined()
        }
    })

    it("lists its initial frame first: the frame the creature (and its body) is created with", () => {
        expect(Object.keys(atlas.frames)[0]).toBe(entry.initialFrame)
    })

    it("keeps every frame at the full 64x64 source size, trimmed inside its drawing area", () => {
        for (const [name, frame] of Object.entries(atlas.frames)) {
            expect(frame.sourceSize, name).toEqual({ w: SVG_SPRITESHEET_FRAME_SIZE, h: SVG_SPRITESHEET_FRAME_SIZE })
            const trim = frame.spriteSourceSize!
            const animation = name.replace(/_\d+$/, "") as keyof typeof atlas.clips
            const { action } = parseJsonAtlasAnimationName(animation)
            const margin = entry.drawMargins?.[action as keyof NonNullable<CreatureRigEntry["drawMargins"]>] ?? 0
            const size = SVG_SPRITESHEET_FRAME_SIZE + margin * 2
            expect(atlas.clips[animation]?.drawArea).toEqual(margin ? { x: -margin, y: -margin, w: size, h: size } : undefined)
            expect(trim.x, name).toBeGreaterThan(-margin)
            expect(trim.y, name).toBeGreaterThan(-margin)
            expect(trim.x + trim.w, name).toBeLessThan(size - margin)
            expect(trim.y + trim.h, name).toBeLessThan(size - margin)
        }
    })

    it("packs frames inside the page without overlaps, on a transparent RGBA page", async () => {
        const rects = new Map<string, { id: string; x: number; y: number; width: number; height: number }>()
        for (const frame of Object.values(atlas.frames)) {
            const { x, y, w, h } = frame.frame
            rects.set(`${x},${y},${w},${h}`, { id: `${x},${y}`, x, y, width: w, height: h })
        }
        expect(packingProblems({ width: atlas.meta.size.w, height: atlas.meta.size.h, placements: [...rects.values()] }, 1)).toEqual([])

        const png = await decodePng(entry)
        expect(png.channels).toBe(4)
        expect({ w: png.width, h: png.height }).toEqual(atlas.meta.size)
        const covered = new Uint8Array(png.width * png.height)
        for (const frame of Object.values(atlas.frames)) {
            for (let y = frame.frame.y; y < frame.frame.y + frame.frame.h; y++) {
                for (let x = frame.frame.x; x < frame.frame.x + frame.frame.w; x++) covered[y * png.width + x] = 1
            }
        }
        let strayPixels = 0
        for (let index = 0; index < covered.length; index++) if (!covered[index] && png.data[index * 4 + 3] !== 0) strayPixels++
        expect(strayPixels).toBe(0)
    })

    it("names its creature and the legacy visual it replaced, which stays in public/ for the reversal", () => {
        expect(atlas.meta.creature).toBe(entry.name)
        expect(atlas.meta.formOf).toBe(entry.formOf)
        expect(atlas.meta.legacy).toEqual(entry.legacy)
        if (entry.legacy.layout === "procedural") expect(entry.legacy).not.toHaveProperty("path")
        else expect(existsSync(publicFile(entry.legacy.path))).toBe(true)
        expect(entry.texturePath).not.toBe(entry.legacy.path)
    })

    it("stands on the standard feet pivot with the game's creature origin", () => {
        expect(atlas.meta.feet).toEqual(entry.feet)
        expect(atlas.meta.origin).toEqual(entry.origin)
        const creature = readFileSync(join(root, "src/game/creature/Creature.ts"), "utf8")
        expect(creature).toContain(`this.setOrigin(${entry.origin.x}, ${entry.origin.y})`)

        if (entry.legacy.layout === "svg") {
            const svg = readFileSync(publicFile(entry.legacy.path), "utf8")
            // Legacy sheets use unprefixed, full-name or abbreviated IDs (e.g. mc-shadow).
            const shadow = /<ellipse id="(?:[\w-]+-)?shadow" cx="([\d.]+)" cy="([\d.]+)"/.exec(svg)
            assert.isNotNull(shadow, entry.legacy.path)
            // The feet pivot sits on the legacy shadow center. ragnaros.svg draws his shadow one row
            // lower than the standard SVG creatures; the atlas keeps the shared pivot (GRI-71), within
            // the ground tolerance of that shadow.
            expect(atlas.meta.feet.x).toBe(Number(shadow[1]))
            expect(Math.abs(atlas.meta.feet.y - Number(shadow[2]))).toBeLessThanOrEqual(GROUND_TOLERANCE)
        }
    })

    // Walking creatures stand on their feet line; a flying one (`entry.locomotion`, GRI-59) keeps its
    // shadow on the feet pivot and its whole body above it, measured like the exporter (`airborne.ts`).
    it.runIf(!entry.locomotion)("stands on the ground in its idle and channel frames (no origin jumps)", async () => {
        const png = await decodePng(entry)
        const groundRows = new Set<number>()
        for (const [name, frames] of Object.entries(atlas.animations)) {
            if (!name.startsWith("idle") && !name.startsWith("casting")) continue
            for (const frameName of new Set(frames)) groundRows.add(lowestOpaqueRow(png, atlas.frames[frameName]))
        }
        expect(groundRows.size).toBe(1)
        const [groundRow] = groundRows
        expect(Math.abs(groundRow - atlas.meta.feet.y)).toBeLessThanOrEqual(1)
    })

    it.runIf(!entry.locomotion)("never drops the body below the ground line in any frame", async () => {
        const png = await decodePng(entry)
        for (const [name, frame] of Object.entries(atlas.frames)) {
            expect(lowestOpaqueRow(png, frame), name).toBeLessThanOrEqual(atlas.meta.feet.y + 1)
        }
    })

    it.runIf(Boolean(entry.locomotion))("flies in every frame: body above the feet line, shadow on the feet pivot", async () => {
        const png = await decodePng(entry)
        for (const [name, frame] of Object.entries(atlas.frames)) {
            // The right direction is the mirror of the left one: its feet pivot is on the mirrored column.
            const feet = name.includes("_right_") ? { x: SVG_SPRITESHEET_FRAME_SIZE - atlas.meta.feet.x, y: atlas.meta.feet.y } : atlas.meta.feet
            expect(airborneProblems(name, sourceFrame(png, frame), SVG_SPRITESHEET_FRAME_SIZE, feet, entry.locomotion!), name).toEqual([])
        }
    })

    it("lands attacks at the same moment and loops at the same length as the legacy visual", () => {
        const impacts = getJsonAtlasImpactFrames(atlas)
        expect([...impacts.keys()].sort()).toEqual(["attacking1", "attacking2"])
        for (const direction of directions) {
            for (const action of ["attacking1", "attacking2"] as const) {
                const frames = atlas.animations[`${action}_${direction}`]
                expect(impactFraction(impacts.get(action)!, frames.length)).toBeCloseTo(entry.timing.impactFractions[action], 9)
            }
            for (const action of ["idle", "walking", "casting"] as const) {
                const name = `${action}_${direction}` as const
                const frameRate = atlas.clips[name]!.frameRate!
                expect(Math.abs(atlas.animations[name].length / frameRate - entry.timing.cycles[action])).toBeLessThanOrEqual(1 / frameRate + 1e-9)
            }
        }
    })

    it("marks the right direction as the mirror of the left one", () => {
        for (const action of actions) {
            expect(atlas.clips[`${action}_right`]?.mirroredFrom).toBe("left")
            expect(atlas.clips[`${action}_left`]?.mirroredFrom).toBeUndefined()
        }
    })

    it("uses less RGBA texture memory than the legacy page, as recorded in the inventory", async () => {
        const measured = entry.legacy.layout === "lpc" ? await sharp(publicFile(entry.legacy.path)).metadata() : undefined
        const page = legacyPage(entry.legacy.layout, measured ? { width: measured.width!, height: measured.height! } : undefined, entry.legacy.attacks, entry.legacyAttack)
        const extra = entry.legacyAttack ? await sharp(publicFile(entry.legacyAttack.path)).metadata() : undefined
        const legacyBytes = (page.width * page.height * (page.textures ?? 1) + (extra ? extra.width! * extra.height! : 0)) * 4
        const atlasBytes = atlas.meta.size.w * atlas.meta.size.h * 4
        expect(atlasBytes).toBeLessThan(legacyBytes)

        const row = inventory.creatures.find((creature) => creature.creature === entry.name)!
        expect(row.before).toMatchObject({ rgbaBytes: legacyBytes, layout: entry.legacy.layout, visual: entry.legacy.path ?? "procedural", frames: page.playedFrames + (entry.legacyAttack ? legacyAttackPlayedFrames(entry.legacyAttack) : 0) })
        expect(row.after.rgbaBytes).toBe(atlasBytes)
    })

    it("loads through its JsonAtlasCreatureVisualDefinition factory without manual changes", async () => {
        const anims = new FakeAnimationManager()
        const impacts = new Map<string, number>()
        const files: { texture?: string; atlas?: string; metadata?: string } = {}
        const cache = new Map<string, unknown>()
        let feetRow: number | undefined
        const host = {
            name: entry.name,
            scene: { anims, cache: { json: cache } },
            setAttackAnimationImpactFrame: (action: string, frame: number) => impacts.set(action, frame),
            setVisualFeetRow: (row: number | undefined) => (feetRow = row),
        } as unknown as Creature
        // The factory the game registers migrated creatures with (`migratedCreatureVisual`), for the
        // migration the atlas was exported for (valid even after a creature is reverted for good).
        const visual = JsonAtlasCreatureVisualDefinition.fromMigration(exportedRigMigration(entry), entry.initialFrame)

        visual.preload({ load: {
            atlas: (_key: string, texture: string, data: string) => {
                files.texture = texture.split("?")[0]
                files.atlas = data.split("?")[0]
            },
            json: (key: string, data: string) => {
                files.metadata = data.split("?")[0]
                cache.set(key, JSON.parse(readFileSync(publicFile(files.metadata), "utf8")))
            },
        } } as unknown as Phaser.Scene)
        expect(files).toEqual({ texture: entry.texturePath, atlas: entry.atlasPath, metadata: entry.atlasPath })
        expect(basename(files.texture!)).toBe(atlas.meta.image)
        const image = await sharp(publicFile(files.texture!)).metadata()
        expect([image.width, image.height]).toEqual([atlas.meta.size.w, atlas.meta.size.h])
        visual.createAnimations(host)

        for (const action of actions) {
            for (const direction of directions) {
                const animation = anims.get(creatureAnimationKey(entry.name, action, direction))
                expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(atlas.animations[`${action}_${direction}`])
                expect(animation.frameRate).toBe(atlas.clips[`${action}_${direction}` as keyof typeof atlas.clips]!.frameRate)
            }
        }
        expect(Object.fromEntries(impacts)).toEqual(Object.fromEntries(getJsonAtlasImpactFrames(atlas)))
        // The creature learns where its feet are, so visual scale changes can keep them on the ground.
        expect(feetRow).toBe(entry.feet.y)

        for (const key of cache.keys()) cache.set(key, { frames: atlas.frames })
        expect(() => visual.createAnimations(host)).toThrow(`Atlas animation metadata not found for "${entry.name}"`)
        cache.clear()
        expect(() => visual.createAnimations(host)).toThrow(`Atlas animation metadata not found for "${entry.name}"`)
    })

    it("reports missing metadata or an animation frame missing from the atlas", () => {
        const visual = JsonAtlasCreatureVisualDefinition.fromMigration(migrationOf(entry), entry.initialFrame)
        const creatureWith = (data: unknown) => ({
            name: entry.name,
            scene: { anims: new FakeAnimationManager(), cache: { json: { get: () => data } } },
            setAttackAnimationImpactFrame() {},
        }) as unknown as Creature
        expect(() => visual.createAnimations(creatureWith(undefined))).toThrow(/metadata not found/)
        const frames = { ...atlas.frames }
        delete frames[entry.initialFrame]
        expect(() => visual.createAnimations(creatureWith({ ...atlas, frames }))).toThrow(/references missing frame/)
    })
})

it("keeps every Demonic body frame above the ground line (the shadow is translucent and not counted)", async () => {
    const demonic = CREATURE_RIGS.find(({ name }) => name === "demonic")!
    const atlas = readAtlas(demonic)
    const png = await decodePng(demonic)
    for (const [name, frame] of Object.entries(atlas.frames)) expect(lowestOpaqueRow(png, frame), name).toBeLessThan(atlas.meta.feet.y)
})

it.each(["demonic", "skeleton_archer"])("validates both %s shots against the shooting row and counts its legacy frames once", name => {
    const shooter = CREATURE_RIGS.find(entry => entry.name === name)!
    const zombie = CREATURE_RIGS.find(({ name }) => name === "zombie")!
    const row = LPC_SPRITESHEET_SHOOT_ANIMATION
    const fraction = (row.impactFrame - 1) / row.usedFramesPerRow
    const atlas = readAtlas(shooter)
    expect(atlas.meta.legacy).toMatchObject({ attacks: LPC_SHOOT_ATTACK_ROWS })
    expect(shooter.timing.impactFractions).toEqual({ attacking1: fraction, attacking2: fraction })
    expect(zombie.timing).toEqual(LPC_TIMING_REFERENCE)
    expect(lpcTimingReference().impactFractions).not.toEqual(shooter.timing.impactFractions)
    expect(clipProblems(shooter.skin.clips, shooter.poses, shooter.timing)).toEqual([])
    expect(clipProblems(shooter.skin.clips, shooter.poses, zombie.timing)).toHaveLength(2)
    expect(clipProblems(zombie.skin.clips, zombie.poses, shooter.timing)).toHaveLength(2)
    for (const action of ["attacking1", "attacking2"] as const) {
        for (const direction of directions) expect(atlas.animations[`${action}_${direction}`]).toHaveLength(row.usedFramesPerRow)
    }
    const expectedFrames = directions.length * (lpcSpritesheetAnimation("idle").usedFramesPerRow + lpcSpritesheetAnimation("walking").usedFramesPerRow + row.usedFramesPerRow)
    expect(inventory.creatures.find(({ creature }) => creature === shooter.name)?.before).toMatchObject({ frames: expectedFrames })
})
