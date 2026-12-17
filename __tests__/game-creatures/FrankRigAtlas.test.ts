import { describe, expect, it, vi, afterEach } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-60: Frank on his rig atlas and on his legacy LPC sheet, built for real on the Phaser runtime stub.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

/** Tint `showDamageText` gives poison damage numbers. */
const POISON_NUMBER_COLOR = "#9ccc65"

/** Text layer double that keeps what `showDamageText` writes on it (text and color). */
class FloatingTextLayer {
    text = ""
    color = ""
    setText(text: string) {
        this.text = text
        return this
    }
    setColor(color: string) {
        this.color = color
        return this
    }
    setOrigin() {
        return this
    }
    setShadow() {
        return this
    }
    setScale() {
        return this
    }
    setBlendMode() {
        return this
    }
}

/** Container double that keeps the position and visibility the damage number gets. */
class FloatingTextContainer {
    x = 0
    y = 0
    visible = true
    alpha = 1
    front?: FloatingTextLayer
    back?: FloatingTextLayer
    /** The layers actually placed in the container (what Phaser draws with it). */
    constructor(readonly layers: FloatingTextLayer[]) {}
    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
        return this
    }
    setVisible(visible: boolean) {
        this.visible = visible
        return this
    }
    setDepth() {
        return this
    }
    setAlpha(alpha: number) {
        this.alpha = alpha
        return this
    }
    setScale() {
        return this
    }
    setRotation() {
        return this
    }
}

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Frank } from "../../src/game/creature/classes/Frank"
import { FRANK_ATTACK_ROW } from "../../src/game/creature/classes/FrankAttack"
import type { Creature } from "../../src/game/creature/Creature"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcSpritesheetAnimation } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import { FRANK_POSES, FRANK_SKIN } from "../../assets-src/creatures/frank/frank.skin"
import { extractSvgContent } from "../../scripts/creature-rig/compose"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths({ name: "frank", kind: "character", legacy: "lpc" }).atlasPath), "utf8")) as JsonAtlasData

function buildFrank(scene: Game): Frank {
    return CharacterRegistry.create("frank", scene, `frank-${Math.random()}`) as Frank
}

const registered = CreatureVisualRegistry.get("frank")!
afterEach(() => {
    CreatureVisualRegistry.register("frank", registered)
    vi.restoreAllMocks()
})

describe("Frank's attack contract (GRI-60)", () => {
    it("reuses the LPC thrust row, landing later than the LPC default", () => {
        expect(FRANK_ATTACK_ROW.startingFrame).toBe(lpcSpritesheetAnimation("attacking1").startingFrame)
        expect(FRANK_ATTACK_ROW.usedFramesPerRow).toBe(lpcSpritesheetAnimation("attacking1").usedFramesPerRow)
        expect(FRANK_ATTACK_ROW.impactFrame).toBeGreaterThan(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
        expect(FRANK_ATTACK_ROW.impactFrame).toBeLessThanOrEqual(FRANK_ATTACK_ROW.usedFramesPerRow)
    })

    it("leaves the base strike choice of the other creatures as it was", () => {
        const rnd = (phaser.runtime as unknown as { Math: { RND: { weightedPick: (items: unknown[]) => unknown } } }).Math.RND
        const { scene } = createCreatureScene()
        const dranho = CharacterRegistry.create("dranho", scene, "dranho-strikes")
        const draw = vi.spyOn(rnd, "weightedPick")
        expect(attacks).toContain(dranho.getAttackingAnimation())
        expect(draw).toHaveBeenCalledWith([1, 2])
    })

    it("picks attacking1/attacking2 like the other classes (no own `attacking` animation)", () => {
        const { scene } = createCreatureScene()
        const frank = buildFrank(scene)
        for (let pick = 0; pick < 20; pick++) expect(attacks).toContain(frank.getAttackingAnimation())
    })

    it("chooses the strike without drawing from the gameplay RNG that rolls the loot", () => {
        const rnd = (phaser.runtime as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
        const draws = Object.keys(rnd)
            .filter((key) => typeof rnd[key] === "function")
            .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
        const { scene } = createCreatureScene()
        const frank = buildFrank(scene)
        const other = buildFrank(scene)
        for (const draw of draws) draw.mockClear()

        const played = Array.from({ length: 6 }, () => frank.getAttackingAnimation())
        expect(new Set(played)).toEqual(new Set(attacks))
        for (const [index, animation] of played.entries()) expect(animation).toBe(attackVariantAt(index))
        // Per creature: another Frank starts its own alternation.
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })
})

/** The art of one part: its group plus every `<use>` target it pulls in, as the exporter composes it. */
function partArt(defs: string, id: string, seen = new Set<string>()): string {
    if (seen.has(id)) return ""
    seen.add(id)
    const start = defs.search(new RegExp(`<g id="${id}"[\\s>]`))
    if (start < 0) return ""
    let depth = 0
    const tag = /<(\/?)g[\s>]/g
    tag.lastIndex = start
    let end = defs.length
    for (let match = tag.exec(defs); match; match = tag.exec(defs)) {
        depth += match[1] ? -1 : 1
        if (depth === 0) {
            end = match.index + match[0].length
            break
        }
    }
    const group = defs.slice(start, end)
    const used = [...group.matchAll(/href="#([^"]+)"/g)].map((match) => partArt(defs, match[1], seen))
    return [group, ...used].join("\n")
}

describe("Frank's rig skin", () => {
    it("wears torn, bloody clothes in every view, on every part every clip draws", () => {
        const dir = join(process.cwd(), "assets-src/creatures/frank")
        const defs = FRANK_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(dir, source), "utf8"))).join("\n")
        const kit: Record<string, RegExp> = {
            torso: /#fr-shirt\b/,
            upperArmL: /#fr-shirt(-far)?\b/,
            upperArmR: /#fr-shirt(-far)?\b/,
            pelvis: /#fr-pants\b/,
            thighL: /#fr-pants(-far)?\b/,
            thighR: /#fr-pants(-far)?\b/,
            shinL: /#fr-pants(-far)?\b/,
            shinR: /#fr-pants(-far)?\b/,
        }
        for (const view of ["front", "back", "side"] as const) {
            const drawn = new Set(FRANK_SKIN.drawOrder[view])
            for (const [bone, cloth] of Object.entries(kit)) {
                const parts = FRANK_SKIN.parts.filter((part) => part.view === view && part.bone === bone)
                expect(parts.length, `${view} ${bone}`).toBeGreaterThan(0)
                for (const part of parts) {
                    expect(drawn.has(part.id), `${part.id} is drawn`).toBe(true)
                    expect(partArt(defs, part.id), `${part.id} is clothed`).toMatch(cloth)
                }
            }
            const torso = FRANK_SKIN.parts.find((part) => part.view === view && part.bone === "torso")!
            expect(partArt(defs, torso.id), `${torso.id} is bloodied`).toMatch(/#fr-blood\b/)
        }
    })

    it("exports his portrait from the first idle pose in the front view", () => {
        const firstIdle = FRANK_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(FRANK_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })

    it("draws the impact jolt over the head when he strikes facing away (up)", () => {
        const back = FRANK_SKIN.drawOrder.back
        expect(back.indexOf("b-jolt")).toBeGreaterThan(back.indexOf("b-head"))
        for (const pose of ["atk1_grab", "atk2_hook"]) {
            // The jolt leaves the head's column (beside the raised striking hand).
            expect(Math.abs(FRANK_POSES[pose].views?.back?.fxHand?.x ?? 0), pose).toBeGreaterThan(8)
        }
    })
})

describe("Frank on his rig atlas", () => {
    it("is registered with the atlas written next to his LPC sheet", () => {
        const visual = CreatureVisualRegistry.get("frank")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("frank")
    })

    it("plays both strikes from the atlas, each landing once on the impact frame the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const frank = buildFrank(scene)
        const impacts = getJsonAtlasImpactFrames(atlas)
        expect(anims.exists(creatureAnimationKey("frank", "attacking", "down"))).toBe(false)

        for (const action of attacks) {
            expect(frank.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            const key = creatureAnimationKey("frank", action, "down")
            const frames = anims.get(key).frames
            expect(frames.map((frame) => frame.textureFrame)).toEqual(atlas.animations![`${action}_down`])

            const hits: number[] = []
            Object.assign(frank, { anims: { get: () => null }, play: () => frank })
            frank.onAnimationFrame(key, frank.getAttackAnimationImpactFrame(action), () => hits.push(1))
            for (let index = 1; index <= frames.length; index++) frank.emit("animationupdate", { key }, { index })
            frank.emit("animationcomplete")
            expect(hits).toEqual([1])
        }
    })

    it("in a fight, drains life on the impact of every third attack only: the target loses health, Frank heals and the poison hit plays on the target", () => {
        type Fx = { type: string; x: number; y: number; owner: unknown; frame: number; health: number }
        const fx: Fx[] = []
        let frame = 0
        // The real `showDamageText` draws on these doubles: text layers and their container keep their state.
        const numbers: FloatingTextContainer[] = []
        const add = permissive({
            text: () => permissive(new FloatingTextLayer()),
            container: (_x: number, _y: number, layers: FloatingTextLayer[]) => {
                const container = permissive(new FloatingTextContainer(layers))
                numbers.push(container)
                return container
            },
        })
        const { scene } = createCreatureScene({
            state: "fighting",
            add,
            // Called by takeDamage once the health is taken: `health` is the target's health after that hit.
            onHitFx: (type: string, x: number, y: number, owner: Creature) => void fx.push({ type, x, y, owner, frame, health: owner.health }),
        })
        const frank = buildFrank(scene)
        const target = buildFrank(scene) as Creature
        frank.refreshStats()
        target.refreshStats()
        target.setPosition(140, 90)
        frank.setPosition(100, 90)
        frank.target = target
        frank.health = frank.maxHealth / 2
        Object.assign(frank, { anims: { get: () => null }, play: () => frank })

        // The real attack path (CreatureCombat.startAttack -> onAnimationFrame -> landAttack); the spies only record.
        let played = { key: "", impact: 0 }
        const onAnimationFrame = frank.onAnimationFrame.bind(frank)
        vi.spyOn(frank, "onAnimationFrame").mockImplementation((key, impact, ...rest) => {
            played = { key, impact }
            onAnimationFrame(key, impact, ...rest)
        })
        let landedOn: number[] = []
        const landAttack = frank.landAttack.bind(frank)
        vi.spyOn(frank, "landAttack").mockImplementation(() => {
            landedOn.push(frame)
            landAttack()
        })

        for (let attack = 1; attack <= 6; attack++) {
            landedOn = []
            const before = { target: target.health, frank: frank.health, fx: fx.length, numbers: numbers.length }
            frank.startAttack()
            for (frame = 1; frame <= FRANK_ATTACK_ROW.usedFramesPerRow; frame++) frank.emit("animationupdate", { key: played.key }, { index: frame })
            frank.emit("animationcomplete")

            const drains = attack % 3 === 0
            const hits = fx.slice(before.fx).filter((hit) => hit.owner === target)
            expect(played.impact, `attack ${attack}`).toBeGreaterThan(1)
            expect(landedOn, `attack ${attack} lands once, on its impact frame`).toEqual([played.impact])
            expect(hits.every((hit) => hit.frame === played.impact), `attack ${attack} hits on the impact`).toBe(true)
            expect(hits.filter((hit) => hit.type === "normal"), `attack ${attack} basic hit`).toHaveLength(1)
            const poison = hits.filter((hit) => hit.type === "poison")
            expect(poison, `attack ${attack} drain hit`).toHaveLength(drains ? 1 : 0)
            for (const hit of poison) expect({ x: hit.x, y: hit.y }).toEqual({ x: target.x, y: target.y })
            // The drain's floating number as drawn: a visible poison-tinted text over the target (not
            // over Frank) that reads the health the drain took.
            // Only a poison-tinted layer drawn inside a shown container counts.
            const drainNumbers = numbers
                .slice(before.numbers)
                .filter((number) => number.visible && number.alpha > 0 && number.layers.some((layer) => layer.color === POISON_NUMBER_COLOR))
            expect(drainNumbers, `attack ${attack} drain number`).toHaveLength(drains ? 1 : 0)
            if (drains) {
                const basic = hits.find((hit) => hit.type === "normal")!
                const drained = basic.health - poison[0].health
                expect(drained, `attack ${attack} drain takes health`).toBeGreaterThan(0)
                const [number] = drainNumbers
                const shown = number.layers.find((layer) => layer.color === POISON_NUMBER_COLOR)!
                expect(shown.text, `attack ${attack} number reads the drained health`).toBe(String(Math.round(drained)))
                expect(Math.abs(number.x - target.x), `attack ${attack} number x`).toBeLessThanOrEqual(2)
                expect(number.y, `attack ${attack} number above the target`).toBeLessThan(target.y)
                expect(number.y, `attack ${attack} number near the target`).toBeGreaterThanOrEqual(target.y - 24)
            }
            expect(target.health, `attack ${attack} target health`).toBeLessThan(before.target)
            if (drains) expect(frank.health, `attack ${attack} heals Frank`).toBeGreaterThan(before.frank)
            else expect(frank.health, `attack ${attack} does not heal Frank`).toBe(before.frank)
        }
    })
})

describe("Frank back on his legacy LPC sheet (debug menu)", () => {
    it("plays the thrust row in both attacks, with the class's impact frame, under the same keys", () => {
        const legacy = migratedCreatureVisual("frank", new Set(["frank"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("frank")
        CreatureVisualRegistry.register("frank", legacy)

        const { scene, anims } = createCreatureScene()
        const frank = buildFrank(scene)

        for (const action of attacks) {
            expect(frank.getAttackAnimationImpactFrame(action)).toBe(FRANK_ATTACK_ROW.impactFrame)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("frank", action, direction)).frames
                const start = FRANK_ATTACK_ROW.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: FRANK_ATTACK_ROW.usedFramesPerRow }, (_, index) => start + index))
            }
        }
        expect(anims.exists(creatureAnimationKey("frank", "casting", "down"))).toBe(false)
    })

    it("a saved Frank comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildFrank(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("frank", migratedCreatureVisual("frank", new Set(["frank"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("frank", reloaded, dto.id) as Frank
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
