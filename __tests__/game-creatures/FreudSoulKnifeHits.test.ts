import { afterEach, describe, expect, it, vi } from "vitest"

// GRI-68: with the atlas and with the legacy sheet, every Psychic Blades attack throws a Soul Knife
// that flies the real launch path and lands on the target: health drops and the damage number shows
// on it. Real creatures, projectiles and damage numbers on the Phaser runtime stub; only the arcade
// overlap is delivered by the combat arena.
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
import { FREUD_ATTACK_SHEET, LEGACY_ATTACK_ACTIONS } from "../../src/game/creature/visual/LegacyAttackSheets"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SoulKnife } from "../../src/game/objects/Projectile/SoulKnife"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { createCombatArena } from "../support/combatArena"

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
    it.each(["atlas", "legacy"] as const)("%s: each attack's Soul Knife flies to the target, takes health and shows its damage number there", (visual) => {
        CreatureVisualRegistry.register(name, migratedCreatureVisual(name, new Set(visual === "legacy" ? [name] : [])))
        expect(CreatureVisualRegistry.get(name)).toBeInstanceOf(visual === "legacy" ? SpritesheetCreatureVisualDefinition : JsonAtlasCreatureVisualDefinition)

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
        for (let attack = 0; attack < LEGACY_ATTACK_ACTIONS.length * 2; attack++) {
            target.health = target.maxHealth
            const hitsBefore = hits.length
            freud.startAttack()
            const key = arena.lastPlay(freud)!
            const action = LEGACY_ATTACK_ACTIONS.find((candidate) => key === creatureAnimationKey(name, candidate, freud.facing))!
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
        expect(played).toEqual(new Set(LEGACY_ATTACK_ACTIONS))
        if (visual === "legacy") expect(arena.scene.anims.get(creatureAnimationKey(name, "attacking1", "down")).frames[0].textureKey).toBe(FREUD_ATTACK_SHEET.textureKey)
    })
})
