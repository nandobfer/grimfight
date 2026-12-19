import { afterEach, describe, expect, it, vi } from "vitest"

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

// The damage numbers stay real; the spy only lets the test see each one the player is shown.
vi.mock("../../src/game/ui/DamageNumbers", async (importOriginal) => {
    const actual = (await importOriginal()) as typeof import("../../src/game/ui/DamageNumbers")
    return { ...actual, showDamageText: vi.fn(actual.showDamageText) }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SoulKnife } from "../../src/game/objects/Projectile/SoulKnife"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { createCombatArena } from "../support/combatArena"
import { createRequire } from "node:module"

void Game

const name = "freud"
/** Distance at which the arcade overlap of a small projectile touches the target's 64x64 body. */
const CONTACT_RADIUS = 16
const registered = CreatureVisualRegistry.get(name)!
afterEach(() => {
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, registered)
})

describe("Psychic Blades land on the target (GRI-68)", () => {
    it.each(["normal", "critical", "lethal", "absorbed"])("resolves %s contact once, shielding only actual bonus damage", (kind) => {
        const arena = createCombatArena()
        const freud = arena.addPlayer(CharacterRegistry.create(name, arena.scene, name))
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 100, 0)
        freud.target = target
        freud.attributes.power.reset(30)
        vi.spyOn(freud, "tryCrit").mockReturnValue(kind !== "normal")
        if (kind === "lethal") target.health = 1
        const take = target.takeDamage.bind(target)
        const hits = vi.spyOn(target, "takeDamage").mockImplementation((...args) =>
            kind === "absorbed" && args[5] === "Mente Afiada" ? 0 : take(...args))
        const shield = vi.spyOn(freud, "gainShield")
        const onHit = vi.spyOn(freud, "onHit")
        freud.landAttack()
        const overlap = arena.overlaps.find(o => o.projectile instanceof SoulKnife)!
        arena.resolveProjectiles()
        overlap.callback(overlap.projectile, target)
        const bonus = kind === "critical" || kind === "absorbed"
        expect(hits.mock.calls.map(c => [c[2], c[3], c[5]])).toEqual([
            ["normal", kind !== "normal", "Attack"], ...(bonus ? [["dark", true, "Mente Afiada"]] : []),
        ])
        expect(onHit).toHaveBeenCalledExactlyOnceWith(target)
        expect(shield).toHaveBeenCalledTimes(kind === "critical" ? 1 : 0)
        if (kind === "critical") {
            expect(shield.mock.calls[0][0]).toBeGreaterThan(0)
            expect(shield.mock.calls[0][0]).toBe(hits.mock.results[1].value)
        }
    })

    it.each(["idle", "refresh", "destroy"])("reacts to movement without steering an earlier shot; removes observers on %s", (end) => {
        const arena = createCombatArena()
        const Emitter = createRequire(import.meta.url)("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
        Object.assign(arena.scene, { events: new Emitter() })
        const freud = arena.addPlayer(CharacterRegistry.create(name, arena.scene, name))
        const far = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 180, 0)
        const near = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 0, 48)
        const before = near.listenerCount("move")
        arena.scene.events.emit("gamestate", "fighting")
        freud.target = far
        freud.landAttack()
        const knife = arena.overlaps.find(o => o.projectile instanceof SoulKnife)!.projectile as SoulKnife
        const { x, y } = knife.body.velocity
        const fire = vi.spyOn(SoulKnife.prototype, "fire")
        const start = vi.spyOn(freud, "startAttack")
        vi.spyOn(freud, "getAdjacentEnemies").mockReturnValue([near])
        freud.frozen = true
        near.emit("move")
        freud.frozen = false
        near.setActive(false)
        near.emit("move")
        expect(start).not.toHaveBeenCalled()
        near.setActive(true)
        near.emit("move")
        expect(freud.target === near).toBe(true)
        expect(start).toHaveBeenCalledOnce()
        const key = arena.lastPlay(freud)!
        const action = (["attacking1", "attacking2"] as const).find(a => key === creatureAnimationKey(name, a, freud.facing))!
        expect(action).toBeDefined()
        const impact = freud.getAttackAnimationImpactFrame(action)
        const count = arena.scene.anims.get(key).frames.length
        expect(fire).not.toHaveBeenCalled()
        for (let index = 1; index <= count; index++) {
            freud.emit("animationupdate", { key }, { index })
            expect(fire).toHaveBeenCalledTimes(index < impact ? 0 : 1)
        }
        freud.emit("animationcomplete", { key })
        expect(fire).toHaveBeenCalledExactlyOnceWith(near)
        const reactive = fire.mock.contexts[0]
        expect(reactive).not.toBe(knife)
        expect(reactive.active).toBe(true)
        expect(reactive.body.velocity.x).toBeCloseTo(0, 6)
        expect(reactive.body.velocity.y).toBeCloseTo(reactive.speed, 6)
        expect(knife.body.velocity).toMatchObject({ x, y })
        expect(knife.active).toBe(true)
        reactive.destroy()
        knife.destroy()
        if (end === "idle") arena.scene.events.emit("gamestate", "idle")
        else if (end === "refresh") freud.refreshStats()
        else freud.destroy()
        expect(near.listenerCount("move")).toBe(before)
    })
    it.each(["atlas"] as const)("%s: each attack's Soul Knife flies to the target, takes health and shows its damage number there", (visual) => {
        expect(CreatureVisualRegistry.get(name)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)

        const arena = createCombatArena()
        const freud = arena.addPlayer(CharacterRegistry.create(name, arena.scene, `freud-${visual}`), 0, 0)
        // One target that neither splits nor dies, healed before each attack.
        const target: Creature = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 96, 72)
        freud.target = target
        vi.spyOn(freud, "updateFacingDirection").mockImplementation(() => undefined)

        const launched: { knife: SoulKnife; from: { x: number; y: number }; at: unknown }[] = []
        const fire = SoulKnife.prototype.fire
        vi.spyOn(SoulKnife.prototype, "fire").mockImplementation(function (this: SoulKnife, ...args: Parameters<SoulKnife["fire"]>) {
            launched.push({ knife: this, from: { x: this.x, y: this.y }, at: args[0] })
            return fire.apply(this, args)
        })
        const shownCalls = vi.mocked(showDamageText).mock.calls
        const takeDamage = target.takeDamage.bind(target)
        const hits: { before: number; after: number; shown: { x: number; y: number; value: unknown }[] }[] = []
        target.takeDamage = (...args: Parameters<Creature["takeDamage"]>) => {
            const before = target.health
            const shownBefore = shownCalls.length
            const result = takeDamage(...args)
            if (args[1] === freud) hits.push({ before, after: target.health, shown: shownCalls.slice(shownBefore).map(([, x, y, value]) => ({ x, y, value })) })
            return result
        }

        const played = new Set<string>()
        for (let attack = 0; attack < (["attacking1", "attacking2"] as const).length * 2; attack++) {
            target.health = target.maxHealth
            const hitsBefore = hits.length
            freud.startAttack()
            const key = arena.lastPlay(freud)!
            const action = (["attacking1", "attacking2"] as const).find((candidate) => key === creatureAnimationKey(name, candidate, freud.facing))!
            expect(action, key).toBeDefined()
            played.add(action)
            arena.playAnimation(freud)

            // One knife, thrown from Freud at his target on the impact frame...
            expect(launched).toHaveLength(attack + 1)
            const { knife, from, at } = launched[attack]
            expect(knife.owner).toBe(freud)
            expect(from).toEqual({ x: freud.x, y: freud.y })
            expect(at).toBe(target)
            expect(hits).toHaveLength(hitsBefore)

            // ...launched along the line to the target (off both axes) at its own speed...
            const velocity = { x: knife.body.velocity.x, y: knife.body.velocity.y }
            const toTarget = { x: target.x - from.x, y: target.y - from.y }
            const distance = Math.hypot(toTarget.x, toTarget.y)
            expect(Math.hypot(velocity.x, velocity.y), `${visual} ${action} speed`).toBeCloseTo(knife.speed, 6)
            expect(velocity.x / knife.speed, `${visual} ${action} direction x`).toBeCloseTo(toTarget.x / distance, 6)
            expect(velocity.y / knife.speed, `${visual} ${action} direction y`).toBeCloseTo(toTarget.y / distance, 6)

            // ...that flies there: the overlap is delivered only once the knife reaches the target.
            const STEP_MS = 16
            let flown = 0
            for (; flown < 600 && Math.hypot(target.x - knife.x, target.y - knife.y) > CONTACT_RADIUS; flown += STEP_MS) {
                knife.setPosition(knife.x + (knife.body.velocity.x * STEP_MS) / 1000, knife.y + (knife.body.velocity.y * STEP_MS) / 1000)
                expect(hits).toHaveLength(hitsBefore)
            }
            expect(Math.hypot(target.x - knife.x, target.y - knife.y), `${visual} ${action}: the knife never reached the target`).toBeLessThanOrEqual(CONTACT_RADIUS)
            // Close to the straight-line flight time at the knife's speed.
            expect(flown).toBeLessThanOrEqual(Math.ceil(((distance - CONTACT_RADIUS) / knife.speed) * 1000 / STEP_MS + 1) * STEP_MS)
            arena.resolveProjectiles()
            const landed = hits.slice(hitsBefore)
            expect(landed.length, `${visual} ${action}`).toBeGreaterThanOrEqual(1)
            for (const hit of landed) {
                const lost = hit.before - hit.after
                expect(lost, `${visual} ${action}`).toBeGreaterThan(0)
                expect(hit.shown, `${visual} ${action}`).toEqual([{ x: target.x, y: target.y, value: Math.round(lost) }])
            }
            expect(knife.active).toBe(false)
            // The knife is spent: delivering again lands nothing more.
            arena.resolveProjectiles()
            expect(hits.length).toBe(hitsBefore + landed.length)
        }
        expect(played).toEqual(new Set((["attacking1", "attacking2"] as const)))
    })
})
