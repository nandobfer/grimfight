import { registerFixtureVisual } from "../support/fixtureVisual"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { impactFraction } from "../support/rigClips"
import { CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// Mordred playing his rig atlas (GRI-47) in a fight: the real Rogue class, Creature, Monster and
// CreatureGroup run here; only the Phaser engine is replaced by the permissive runtime stub.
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

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { Monster } from "../../src/game/creature/monsters/Monster"
import { facingFromAngle } from "../../src/game/creature/components/CreatureFacing"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import type { Creature } from "../../src/game/creature/Creature"
import { createCreatureScene } from "../support/creatureWorld"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { permissive } from "../support/phaserRuntimeStub"

void Game

const CELL = 64
/** Board rows start at 0, as in the game's grid; above the board there is no row. */
const rowOf = (y: number) => Math.floor(y / CELL)
const migration = CREATURE_RIG_CATALOG.find((entry) => entry.name === "mordred")!
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", migration.atlasPath), "utf8")) as JsonAtlasData

/**
 * The sprite's animation state, as Phaser keeps it: `play` replaces the animation (stopping the one
 * before, like Phaser does) and frames advance through `animationupdate`.
 */
function observeAnimation(creature: Creature) {
    const sprite = {
        key: "",
        frame: 0,
        playing: false,
        plays: [] as Phaser.Types.Animations.PlayAnimationConfig[],
        advanceTo(index: number) {
            for (let next = sprite.frame + 1; next <= index; next++) {
                sprite.frame = next
                creature.emit("animationupdate", { key: sprite.key }, { index: next })
            }
        },
    }
    Object.assign(creature, {
        anims: {
            get: () => null,
            get currentAnim() {
                return sprite.key ? { key: sprite.key } : null
            },
            get currentFrame() {
                return sprite.frame ? { index: sprite.frame } : null
            },
            get isPlaying() {
                return sprite.playing
            },
        },
        play: (config: string | Phaser.Types.Animations.PlayAnimationConfig, ignoreIfPlaying = false) => {
            const play = typeof config === "string" ? { key: config } : config
            if (ignoreIfPlaying && sprite.playing && sprite.key === play.key) return creature
            if (sprite.playing) {
                sprite.playing = false
                creature.emit("animationstop")
            }
            sprite.plays.push(play)
            sprite.key = play.key!
            sprite.frame = (play.startFrame ?? 0) + 1
            sprite.playing = true
            return creature
        },
    })
    return sprite
}

class Dummy extends Monster {
    constructor(scene: Game) {
        registerFixtureVisual("test-monster")
        super(scene, "test-monster")
        this.baseMaxHealth = 10_000
    }
}

/** Record actual atlas emissions, independently of the victim's blood particles. */
function arena() {
    const bursts: Phaser.GameObjects.Sprite[] = []
    const { scene, anims } = createCreatureScene({
        state: "fighting",
        grid: permissive({
            worldToCell: (_x: number, y: number) => (y < 0 ? null : { row: rowOf(y), col: 1 }),
            getBandForRow: () => null,
            updateCharacterCount() {},
        }),
        events: new Phaser.Events.EventEmitter(),
        time: permissive({ timeScale: 1, delayedCall: () => permissive({ remove() {} }) }),
        onHitFx() {},
    })
    const sprite = scene.add.sprite
    scene.add.sprite = (x, y, key, frame) => {
        const fx = sprite.call(scene.add, x, y, key, frame)
        if (typeof key === "string" && key.startsWith("fx-shadow-step")) {
            fx.texture.key = key
            bursts.push(fx)
        }
        return fx
    }
    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = new CreatureGroup(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })

    const mordred = CharacterRegistry.create("mordred", scene, "mordred-test") as Creature
    playerTeam.add(mordred)
    mordred.refreshStats()
    mordred.teleportTo(2 * CELL, 2 * CELL)

    const addEnemy = (x: number, y: number) => {
        const enemy = new Dummy(scene)
        enemyTeam.add(enemy)
        enemy.refreshStats()
        enemy.teleportTo(x, y)
        return enemy
    }
    return { scene, anims, mordred, addEnemy, bursts }
}

describe("Mordred on his rig atlas (GRI-47)", () => {
    it("is registered with his atlas from characters/mordred-rig, not the LPC sheet", () => {
        const visual = CreatureVisualRegistry.get("mordred")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        const loaded: string[] = []
        visual!.preload({
            load: { atlas: (_key: string, texture: string) => loaded.push(texture), json: () => undefined },
        } as unknown as Phaser.Scene)
        expect(loaded[0].split("?")[0]).toBe(migration.texturePath)
        expect(loaded[0]).not.toContain("characters/mordred.png")
    })

    it("lands both strikes on the atlas impact frames, at the same moment as the LPC sheet", () => {
        const { mordred } = arena()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of ["attacking1", "attacking2"] as const) {
            expect(mordred.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            const frames = atlas.animations![`${action}_down`]!.length
            expect(impactFraction(impacts.get(action)!, frames)).toBeCloseTo(RIG_TIMING.melee.impactFractions[action], 9)
        }
        expect(impacts.get("attacking1")).toBe(impacts.get("attacking2"))
    })

    it.each([
        { reason: "missing", data: undefined },
        { reason: "missing the animations object", data: { frames: atlas.frames } },
    ])("fails explicitly when the loaded atlas metadata is $reason", ({ data }) => {
        const { scene } = createCreatureScene({ cache: { json: { get: () => data } } })
        expect(() => CharacterRegistry.create("mordred", scene, "mordred-invalid")).toThrow(
            'Atlas animation metadata not found for "mordred"'
        )
    })

    it("Shadow Step: smoke where he leaves and where he lands, behind the farthest enemy, hit, facing it and drawn on its row at once", () => {
        const { mordred, addEnemy, bursts } = arena()
        const near = addEnemy(3 * CELL, 2 * CELL)
        const far = addEnemy(2 * CELL, 6 * CELL)
        far.facing = "up"
        const start = { x: mordred.x, y: mordred.y }
        const health = { near: near.health, far: far.health }

        mordred.castAbility()

        expect(mordred.target).toBe(far)
        expect(Math.hypot(mordred.x - far.x, mordred.y - far.y)).toBeLessThan(Math.hypot(mordred.x - near.x, mordred.y - near.y))
        // Behind: on the side the target is not facing ("up"), so below it.
        expect(mordred.y).toBeGreaterThan(far.y)
        expect(far.health).toBeLessThan(health.far)
        expect(near.health).toBe(health.near)

        expect(bursts).toHaveLength(2)
        expect(bursts[0]).toMatchObject({ ...start, texture: { key: "fx-shadow-step-departure" } })
        expect(bursts[1]).toMatchObject({ x: mordred.x, y: mordred.y, texture: { key: "fx-shadow-step-arrival" } })

        expect(mordred.facing).toBe(facingFromAngle(Math.atan2(far.y - mordred.y, far.x - mordred.x)))
        expect(mordred.depth).toBe(rowOf(mordred.y))
        expect(mordred.casting).toBe(false)
    })

    it("regenerates for two independent casts with the actual wall-clamped landing", () => {
        const { scene, mordred, addEnemy, bursts } = arena()
        const enemy = addEnemy(5 * CELL, 5 * CELL)
        enemy.facing = "up"
        scene.arenaBounds = { left: 0, top: 0, right: enemy.x, bottom: enemy.y }
        const begin = mordred.startCastingAbility.bind(mordred)
        const start = vi.spyOn(mordred, "startCastingAbility").mockImplementation(() => {
            expect(mordred.mana).toBe(mordred.maxMana)
            begin()
        })
        const published = vi.fn()
        scene.events.on("creature-cast", published)
        const mana: number[] = []
        const original = mordred.castAbility.bind(mordred)
        vi.spyOn(mordred, "castAbility").mockImplementation(() => {
            mana.push(mordred.mana)
            original()
        })
        const hit = vi.spyOn(enemy, "takeDamage")
        for (let i = 0; i < 2; i++) {
            const hp = enemy.health
            const from = { x: mordred.x, y: mordred.y }
            const remaining = ((mordred.maxMana - mordred.mana) * 1000) / mordred.manaPerSecond
            mordred.regenMana(remaining - 1)
            expect(start).toHaveBeenCalledTimes(i)
            mordred.regenMana(2)
            expect(mana[i]).toBe(0)
            expect(hit).toHaveBeenCalledTimes(i + 1)
            expect(published).toHaveBeenCalledTimes(i + 1)
            expect(published.mock.calls[i][0]).toBe(mordred)
            expect(enemy.health).toBeLessThan(hp)
            expect(mordred.y).toBeLessThanOrEqual(enemy.y)
            expect(bursts[2 * i]).toMatchObject(from)
            expect(bursts[2 * i + 1]).toMatchObject({ x: mordred.x, y: mordred.y })
        }
        expect(new Set(bursts).size).toBe(4)
        scene.events.off("creature-cast", published)
    })

    it("drops enemy targets even when no enemy can be selected", () => {
        const { mordred, addEnemy, bursts } = arena()
        const enemy = addEnemy(CELL, CELL)
        enemy.target = mordred
        enemy.canBeTargeted = false
        const start = [mordred.x, mordred.y, enemy.health]
        mordred.castAbility()
        expect(enemy.target).toBeUndefined()
        expect(mordred.canBeTargeted).toBe(false)
        expect(mordred.casting).toBe(false)
        expect([mordred.x, mordred.y, enemy.health]).toEqual(start)
        expect(bursts).toHaveLength(0)
    })

    it("Shadow Step onto the first board row draws him on row 0 at once, not on the row he left", () => {
        const { mordred, addEnemy } = arena()
        mordred.teleportTo(2 * CELL, 4 * CELL + CELL / 2)
        addEnemy(3 * CELL, 4 * CELL + CELL / 2)
        // Facing down: Mordred lands above it, still on the first row.
        const far = addEnemy(2 * CELL, CELL - 4)
        far.facing = "down"
        expect(mordred.depth).toBe(rowOf(mordred.y))

        mordred.castAbility()

        expect(mordred.target).toBe(far)
        expect(rowOf(mordred.y)).toBe(0)
        expect(mordred.depth).toBe(0)
    })

    it("Shadow Step turns the walk he was playing toward the target before the damage lands, on the same frame", () => {
        const { mordred, addEnemy } = arena()
        const sprite = observeAnimation(mordred)
        addEnemy(3 * CELL, 2 * CELL)
        const far = addEnemy(2 * CELL, 6 * CELL)
        far.facing = "up"
        mordred.facing = "right"
        mordred.play(creatureAnimationKey("mordred", "walking", "right"), true)
        sprite.frame = 3
        const shownAtDamage: string[] = []
        const takeDamage = far.takeDamage.bind(far)
        far.takeDamage = (...args: Parameters<typeof far.takeDamage>) => {
            shownAtDamage.push(`${sprite.key}#${sprite.frame}`)
            return takeDamage(...args)
        }

        mordred.castAbility()

        expect(mordred.facing).not.toBe("right")
        expect(shownAtDamage).toEqual([`${creatureAnimationKey("mordred", "walking", mordred.facing)}#3`])
    })

    it("Shadow Step during a strike turns the strike toward the target, keeping its frame, its single impact and its end", () => {
        const { mordred, addEnemy } = arena()
        const sprite = observeAnimation(mordred)
        addEnemy(3 * CELL, 2 * CELL)
        const far = addEnemy(2 * CELL, 6 * CELL)
        far.facing = "up"
        mordred.facing = "right"
        const before = creatureAnimationKey("mordred", "attacking1", "right")
        const frames = atlas.animations!["attacking1_right"]!.length
        const impact = mordred.getAttackAnimationImpactFrame("attacking1")
        expect(impact).toBeGreaterThan(2)
        const hits: number[] = []
        let ended = 0
        mordred.onAnimationFrame(
            before,
            impact,
            () => hits.push(sprite.frame),
            () => (ended += 1)
        )
        sprite.advanceTo(2)

        mordred.castAbility()

        const turned = creatureAnimationKey("mordred", "attacking1", mordred.facing)
        expect(turned).not.toBe(before)
        expect(sprite.key).toBe(turned)
        expect(sprite.frame).toBe(2)
        expect(ended).toBe(0)
        expect(sprite.plays.at(-1)).toMatchObject({ key: turned, repeat: 0, frameRate: sprite.plays[0].frameRate })

        sprite.advanceTo(frames)
        mordred.emit("animationupdate", { key: before }, { index: impact })
        mordred.emit("animationcomplete")
        expect(hits).toEqual([impact])
        expect(ended).toBe(1)
    })

    describe("Shadow Step turning a strike keeps its timing on Phaser's frame clock", () => {
        const STEP = 1000 / 60
        type Trigger = "none" | "before the impact" | "inside the impact"

        /** Game time of the strike's impact and end, with Shadow Step cast at `trigger` (or not at all). */
        function strikeTimeline(trigger: Trigger) {
            const { mordred, addEnemy } = arena()
            const clock = installAnimationClock(
                mordred,
                Object.entries(atlas.animations!).map(([name, frames]) => {
                    const [action, direction] = name.split("_")
                    return { key: creatureAnimationKey("mordred", action, direction), frames: frames!.length }
                })
            )
            addEnemy(3 * CELL, 2 * CELL)
            const far = addEnemy(2 * CELL, 6 * CELL)
            far.facing = "up"
            mordred.facing = "right"
            const key = creatureAnimationKey("mordred", "attacking1", "right")
            const impact = mordred.getAttackAnimationImpactFrame("attacking1")
            const timeline = { impacts: [] as number[], end: -1, turnedTo: "", facing: "" }
            const cast = () => {
                mordred.castAbility()
                timeline.turnedTo = clock.state.currentAnim!.key
                timeline.facing = mordred.facing
            }

            mordred.onAnimationFrame(
                key,
                impact,
                () => {
                    timeline.impacts.push(clock.now)
                    if (trigger === "inside the impact") cast()
                },
                () => (timeline.end = clock.now)
            )
            while (timeline.end < 0 && clock.now < 10_000) {
                clock.step(STEP)
                // Mana fills mid wind-up: one frame before the impact, a few steps into it.
                if (
                    trigger === "before the impact" &&
                    !timeline.turnedTo &&
                    clock.state.currentFrame!.index === impact - 1 &&
                    clock.state.accumulator >= 2 * STEP
                )
                    cast()
            }
            return { ...timeline, impact }
        }

        it.each<Trigger>(["before the impact", "inside the impact"])(
            "cast %s: the turned strike lands and ends exactly when the same strike would without the teleport",
            (trigger) => {
                const plain = strikeTimeline("none")
                const turned = strikeTimeline(trigger)

                expect(plain.impacts).toHaveLength(1)
                expect(plain.end).toBeGreaterThan(plain.impacts[0])
                expect(turned.facing).not.toBe("right")
                expect(turned.turnedTo).toBe(creatureAnimationKey("mordred", "attacking1", turned.facing))
                expect(turned.impacts).toEqual(plain.impacts)
                expect(turned.end).toBe(plain.end)
            }
        )
    })

    it("repeated Mordreds share one texture and one set of animations", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("mordred", scene, "mordred-a")
        const created = anims.createCalls
        for (let copy = 0; copy < 3; copy++) CharacterRegistry.create("mordred", scene, `mordred-${copy}`)

        expect(anims.createCalls).toBe(created)
        for (const direction of ["up", "left", "down", "right"]) {
            const animation = anims.get(creatureAnimationKey("mordred", "attacking2", direction))
            expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["mordred"]))
        }
    })
})
