import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { ColdHit } from "../../src/game/fx/ColdHit"
import { cryomancerBlizzard } from "../../src/game/systems/MonsterAttacks/CryomancerBlizzardBalance"
import type { Strike } from "../../src/game/systems/MonsterAttacks/StrikeGeometry"
import { createTowerAbilityArena } from "../support/towerAbilityArena"

void Game
afterEach(() => vi.restoreAllMocks())

/**
 * Tower arena with a real Cryomancer: mana only from regeneration, the combat clock advanced by the
 * frame loop and the Cryomancer's own basic attacks played to their impact (projectiles never land,
 * so every health change comes from the Nevasca). Victims never cast.
 */
function blizzardArena() {
    const a = createTowerAbilityArena()
    const caster = a.spawn("skeleton_cryomancer", "enemy", 100, 200) as SkeletonCryomancer
    const victim = (x: number, y: number, team: "player" | "enemy" = "player") => {
        const unit = a.spawn("zombie", team, x, y)
        unit.manaLocked = true
        return unit
    }
    const step = (delta = 16) => {
        a.frame(delta)
        if (caster.attacking) a.playAnimation(caster)
    }
    const advance = (ms: number) => {
        for (let t = 0; t < ms; t += 16) step()
    }
    /** Frames until the next Nevasca starts; the mana read when the cast began and the warning. */
    const untilCast = (maxFrames = 4000) => {
        let cast: { manaAtStart: number; manaAfter: number; strike: Strike } | undefined
        let manaAtStart = 0
        const start = vi.spyOn(caster, "startCastingAbility")
        start.mockImplementation(function (this: SkeletonCryomancer) {
            manaAtStart = this.mana
            return SkeletonCryomancer.prototype.startCastingAbility.call(this)
        })
        const listener = () => (cast = { manaAtStart, manaAfter: caster.mana, strike: structuredClone(caster.blizzard.warning!) })
        caster.once("cast", listener)
        for (let i = 0; i < maxFrames && !cast; i++) step()
        caster.off("cast", listener)
        start.mockRestore()
        return cast
    }
    const nevasca = (unit: Creature) => vi.spyOn(unit, "takeDamage")
    const blizzardHits = (spy: ReturnType<typeof nevasca>) => spy.mock.calls.filter((call) => call[5] === "Nevasca")
    return { ...a, caster, victim, step, advance, untilCast, nevasca, blizzardHits }
}

/** Chainable stand-in for a Phaser game object that records every call made on it. */
function recorder() {
    const calls: unknown[][] = []
    const object: Record<string, unknown> = new Proxy({} as Record<string, unknown>, {
        // Assigned fields (a container's layers) read back as stored; every other member is a recorded call.
        get: (target, key) =>
            key === "then" ? undefined : key in target ? target[key as string] : (...args: unknown[]) => (calls.push([key, ...args]), object),
        has: () => true,
    })
    return { object, calls }
}

/**
 * Records the warning graphics, the damage texts and the cold contacts the scene creates from now
 * on. The game's own `onHitFx` dispatcher runs, so a `ColdHit` only appears if it really creates one.
 */
function watchDrawing(scene: Game) {
    const graphics: ReturnType<typeof recorder>[] = []
    const texts: ReturnType<typeof recorder>[] = []
    const contacts: ColdHit[] = []
    const played = new Map<ColdHit, string>()
    const existing = scene.add.existing.bind(scene.add)
    Object.assign(scene, { onHitFx: Game.prototype.onHitFx })
    Object.assign(scene.add, {
        existing: (object: unknown) => {
            if (object instanceof ColdHit) {
                contacts.push(object)
                Object.assign(object, { play: (key: string) => (played.set(object, key), object) })
            }
            return existing(object as never)
        },
        graphics: () => {
            const r = recorder()
            graphics.push(r)
            return r.object
        },
        text: () => {
            const r = recorder()
            texts.push(r)
            return r.object
        },
        bitmapText: () => {
            const r = recorder()
            texts.push(r)
            return r.object
        },
        container: () => recorder().object,
    })
    /** Last content written on any damage text. */
    const lastText = () => texts.flatMap((t) => t.calls.filter((c) => c[0] === "setText")).at(-1)?.[1]
    return { graphics, texts, contacts, played, lastText }
}

describe("Nevasca (Skeleton Cryomancer) in the Tower", () => {
    it("draws its own warning on the announced point and shows the cold hit and the damage on the victim, cast after cast", () => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        a.caster.target = target
        const drawing = watchDrawing(a.scene)
        const spy = a.nevasca(target)
        for (const round of [0, 1]) {
            const before = drawing.graphics.length
            const cast = a.untilCast()!
            expect(cast).toBeDefined()
            // One new warning graphic per cast, drawn on the announced circle.
            expect(drawing.graphics.length).toBe(before + 1)
            const ring = drawing.graphics[before]
            const { x, y } = cast.strike.points[0]
            expect(x).toBe(target.x)
            expect(ring.calls).toContainEqual(["fillCircle", x, y, cryomancerBlizzard.radius])
            expect(ring.calls).toContainEqual(["strokeCircle", x, y, cryomancerBlizzard.radius])
            expect(ring.calls.some((c) => c[0] === "destroy")).toBe(false)
            const health = target.health
            const contactsBefore = drawing.contacts.length
            const hitsBefore = a.blizzardHits(spy).length
            a.advance(cryomancerBlizzard.warning + 48)
            expect(a.blizzardHits(spy)).toHaveLength(hitsBefore + 1)
            const dealt = spy.mock.results.at(-1)!.value as number
            expect(dealt).toBeGreaterThan(0)
            expect(target.health).toBeCloseTo(health - dealt, 6)
            // Exactly one new cold contact sprite, on the victim, with the cold hit texture.
            const created = drawing.contacts.slice(contactsBefore)
            expect(created).toHaveLength(1)
            expect([created[0].x, created[0].y, created[0].sprite, drawing.played.get(created[0])]).toEqual([
                target.x,
                target.y,
                "fx-coldhit",
                "rig:fx-coldhit:contact",
            ])
            created[0].emit("animationcomplete")
            expect(drawing.lastText()).toBe(String(Math.round(dealt)))
            // The warning graphic of this cast is gone with its impact.
            expect(ring.calls.some((c) => c[0] === "destroy")).toBe(true)
            target.health = target.maxHealth
            if (round === 0) a.advance(2500)
        }
        expect(drawing.graphics[0]).not.toBe(drawing.graphics[1])
    })

    it("is the Cryomancer's only ability, cast by a full bar from regeneration", () => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        a.caster.target = target
        expect(a.caster.abilityName).toBe("Nevasca")
        const cast = a.untilCast()!
        expect(cast).toBeDefined()
        expect(cast.manaAtStart).toBe(a.caster.maxMana)
        expect(cast.manaAfter).toBe(0)
        expect(cast.strike.points[0]).toEqual({ x: target.x, y: target.y })
        expect(cast.strike.radius).toBe(cryomancerBlizzard.radius)
        expect(cast.strike.duration).toBe(cryomancerBlizzard.warning)
        expect(a.caster.casting).toBe(true)
        expect(a.lastPlay(a.caster)).toBe(a.caster.animator.keyFor("casting"))
    })

    it("freezes and deals cold damage from the ability power to each enemy inside, once, at the impact", () => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        const edge = a.victim(260 + cryomancerBlizzard.radius - 4, 200)
        const outside = a.victim(260 + cryomancerBlizzard.radius + 40, 200)
        const ally = a.victim(260, 210, "enemy")
        const hidden = a.victim(250, 200)
        const shielded = a.victim(270, 200)
        const summon = MonsterRegistry.create("zombie", a.scene)
        a.playerTeam.minions.add(summon)
        a.record(summon)
        summon.refreshStats()
        summon.teleportTo(260, 190)
        summon.manaLocked = true
        hidden.canBeTargeted = false
        a.caster.target = target
        const spies = [target, edge, outside, ally, hidden, shielded, summon].map(a.nevasca)
        a.untilCast()
        shielded.revivalProtectionUntil = a.clock.nowMs + 60_000
        const before = a.health([target, edge, outside, ally, hidden, shielded, summon])
        a.advance(cryomancerBlizzard.warning - 48)
        expect(spies.flatMap(a.blizzardHits)).toHaveLength(0)
        const damage = a.caster.blizzard.damage()
        a.advance(96)
        const hits = spies.map((spy) => a.blizzardHits(spy).length)
        expect(hits).toEqual([1, 1, 0, 0, 1, 0, 1])
        for (const call of spies.flatMap(a.blizzardHits)) expect(call.slice(0, 7)).toEqual([damage, a.caster, "cold", false, true, "Nevasca", undefined])
        const after = a.health([target, edge, outside, ally, hidden, shielded, summon])
        expect(after[0]).toBeLessThan(before[0])
        expect(after.slice(2, 4)).toEqual(before.slice(2, 4))
        expect(after[5]).toBe(before[5])
        for (const unit of [target, edge, hidden, summon]) expect(unit.frozen).toBe(true)
        for (const unit of [outside, ally, shielded]) expect(unit.frozen).toBe(false)
        expect(a.caster.casting).toBe(false)
        expect(a.caster.blizzard.active).toBe(false)
    })

    it("keeps the circle where it was announced: whoever leaves escapes, whoever enters is hit", () => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        const late = a.victim(380, 380)
        a.caster.target = target
        const [stays, enters] = [target, late].map(a.nevasca)
        const cast = a.untilCast()!
        target.teleportTo(380, 200)
        late.teleportTo(cast.strike.points[0].x, cast.strike.points[0].y)
        a.advance(cryomancerBlizzard.warning + 48)
        expect(a.blizzardHits(stays)).toHaveLength(0)
        expect(a.blizzardHits(enters)).toHaveLength(1)
    })

    it("still resolves on the announced area when the first target dies during the warning", () => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        const beside = a.victim(270, 210)
        a.caster.target = target
        const spy = a.nevasca(beside)
        a.untilCast()
        target.takeDamage(target.health * 10, a.caster, "true", false, false, "test")
        a.advance(cryomancerBlizzard.warning + 48)
        expect(a.blizzardHits(spy)).toHaveLength(1)
    })

    it("grows only with the effective ability power", () => {
        const raw = (ability: number, attack: number) => {
            const a = blizzardArena()
            const target = a.victim(260, 200)
            a.caster.target = target
            // Floor or difficulty scaling: the bases change and the stats are rebuilt.
            a.caster.baseAbilityPower *= ability
            a.caster.baseAttackDamage *= attack
            a.caster.refreshStats()
            const spy = a.nevasca(target)
            a.untilCast()
            a.advance(cryomancerBlizzard.warning + 48)
            return a.blizzardHits(spy)[0][0] as number
        }
        const base = raw(1, 1)
        expect(base).toBeGreaterThan(0)
        expect(raw(2, 1)).toBeCloseTo(base * 2, 6)
        expect(raw(1, 3)).toBeCloseTo(base, 6)
        expect(raw(2, 2)).toBeCloseTo(base * 2, 6)
    })

    it("keeps the full bar and announces nothing without a valid target", () => {
        const a = blizzardArena()
        const casts = vi.fn()
        a.caster.on("cast", casts)
        a.advance(15_000)
        expect(casts).not.toHaveBeenCalled()
        expect(a.caster.mana).toBe(a.caster.maxMana)
        expect(a.caster.blizzard.active).toBe(false)
        const target = a.victim(260, 200)
        a.step()
        expect(casts).toHaveBeenCalledTimes(1)
        expect(a.caster.blizzard.warning?.points[0]).toEqual({ x: target.x, y: target.y })
    })

    it("lets a running basic attack reach its impact before the warning starts", () => {
        const a = blizzardArena()
        const target = a.victim(200, 200)
        a.caster.target = target
        const fire = vi.spyOn(IceShard.prototype, "fire")
        while (a.caster.mana < a.caster.maxMana / 2) a.frame()
        a.caster.startAttack()
        expect(a.caster.attacking).toBe(true)
        // An outside gain (an item, an ally) fills the bar before the swing lands.
        a.caster.gainMana(a.caster.maxMana)
        a.frame()
        expect(a.caster.mana).toBe(a.caster.maxMana)
        expect(a.caster.attacking).toBe(true)
        expect(a.caster.blizzard.active).toBe(false)
        expect(fire).not.toHaveBeenCalled()
        a.playAnimation(a.caster)
        expect(fire).toHaveBeenCalledTimes(1)
        a.frame()
        expect(a.caster.blizzard.active).toBe(true)
        expect(fire).toHaveBeenCalledTimes(1)
    })

    it.each(["freeze", "death", "round end"] as const)("is cancelled by %s during the warning: no refund, no late impact", (cause) => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        a.caster.target = target
        const spy = a.nevasca(target)
        a.untilCast()
        a.advance(200)
        if (cause === "freeze") new Freeze(a.caster, target, 300).start()
        if (cause === "death") a.caster.emit("died", a.caster)
        if (cause === "round end") {
            a.scene.state = "idle"
            a.frame()
        }
        expect(a.caster.blizzard.active).toBe(false)
        expect(a.caster.casting).toBe(false)
        if (cause === "round end") a.scene.state = "fighting"
        a.advance(cryomancerBlizzard.warning * 2)
        expect(a.blizzardHits(spy)).toHaveLength(0)
        expect(a.caster.mana).toBeLessThan(a.caster.maxMana)
    })

    it("starts its basic attacks as before when the bar is about to fill, and the full bar waits for the swing", () => {
        const a = blizzardArena()
        const target = a.victim(200, 200)
        a.caster.target = target
        const fire = vi.spyOn(IceShard.prototype, "fire")
        const casts = vi.fn()
        a.caster.on("cast", casts)
        const swing = 1000 / a.caster.getAttackingSpeed()
        while (((a.caster.maxMana - a.caster.mana) / a.caster.manaPerSecond) * 1000 >= swing / 2 || a.caster.attacking) a.step()
        expect(a.caster.mana).toBeLessThan(a.caster.maxMana)
        const shots = fire.mock.calls.length
        a.caster.startAttack()
        expect(a.caster.attacking).toBe(true)
        // The bar fills during the swing: the shard is thrown at the impact, then the Nevasca goes out.
        for (let i = 0; i < 200 && a.caster.mana < a.caster.maxMana; i++) a.frame()
        expect(a.caster.mana).toBe(a.caster.maxMana)
        expect(a.caster.attacking).toBe(true)
        expect(casts).not.toHaveBeenCalled()
        a.playAnimation(a.caster)
        expect(fire.mock.calls.length).toBe(shots + 1)
        a.frame()
        expect(casts).toHaveBeenCalledTimes(1)
    })

    it("a frozen Cryomancer whose bar fills keeps it full and announces nothing", () => {
        const a = blizzardArena()
        a.advance(15_000)
        expect(a.caster.mana).toBe(a.caster.maxMana)
        const target = a.victim(260, 200)
        a.caster.target = target
        new Freeze(a.caster, target, 1000).start()
        const casts = vi.fn()
        a.caster.on("cast", casts)
        a.caster.startCastingAbility()
        a.advance(500)
        expect(casts).not.toHaveBeenCalled()
        expect(a.caster.blizzard.active).toBe(false)
        expect(a.caster.mana).toBe(a.caster.maxMana)
        a.advance(1500)
        expect(casts).toHaveBeenCalledTimes(1)
    })

    it("a lethal hit that fills the bar starts nothing", () => {
        const a = blizzardArena()
        const target = a.victim(260, 200)
        a.caster.target = target
        while (a.caster.mana < a.caster.maxMana - a.caster.manaOnHit) a.frame()
        const casts = vi.fn()
        a.caster.on("cast", casts)
        a.caster.takeDamage(a.caster.health * 10, target, "true", false, false, "test")
        a.advance(cryomancerBlizzard.warning * 2)
        expect(casts).not.toHaveBeenCalled()
        expect(a.caster.blizzard.active).toBe(false)
    })

    it("is cast by summoned copies with the same ability", () => {
        const a = blizzardArena()
        const summoned = MonsterRegistry.create("skeleton_cryomancer", a.scene) as SkeletonCryomancer
        a.enemyTeam.minions.add(summoned)
        a.record(summoned)
        summoned.refreshStats()
        summoned.teleportTo(120, 300)
        const target = a.victim(260, 300)
        summoned.target = target
        a.caster.manaLocked = true
        const casts = vi.fn()
        summoned.on("cast", casts)
        for (let i = 0; i < 2000 && !casts.mock.calls.length; i++) {
            a.frame()
            if (summoned.attacking) a.playAnimation(summoned)
        }
        expect(casts).toHaveBeenCalledTimes(1)
        expect(summoned.blizzard.warning?.points[0]).toEqual({ x: target.x, y: target.y })
    })
})
