import { describe, expect, it, onTestFinished, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return runtime
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { Lizwan } from "../../src/game/creature/classes/Lizwan"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import { Nightedge } from "../../src/game/systems/Items/completed/Nightedge"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { permissive } from "../support/phaserRuntimeStub"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { LudensTempest } from "../../src/game/systems/Items/artifact/LudensTempest"
import { createCombatArena } from "../support/combatArena"

void Game

class BurstGraphic extends Phaser.GameObjects.Sprite {
    clear = vi.fn().mockReturnThis()
    fillStyle = vi.fn().mockReturnThis()
    fillCircle = vi.fn().mockReturnThis()
    lineStyle = vi.fn().mockReturnThis()
    strokeCircle = vi.fn().mockReturnThis()
    lineBetween = vi.fn().mockReturnThis()
    fillTriangle = vi.fn().mockReturnThis()
}

class TextLayer extends Phaser.GameObjects.Sprite {
    text = ""
    setText(text: string) { this.text = text; return this }
    setOrigin() { return this }
    setShadow() { return this }
}

function setup() {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(arena.playerTeam, { saveCurrentCharacters() {} })
    Object.assign(scene, { saveProgress() {} })
    const caster = arena.addPlayer(new Lizwan(scene, "caster"), 500, 500)
    const enemy = (x: number, y = 0) => {
        const unit = arena.addEnemy(new Skeleton(scene, "skeleton"), 200 + x, 200 + y)
        unit.health = 1000
        vi.spyOn(unit, "takeDamage")
        return unit
    }
    const target = enemy(0)
    const item = new LudensTempest(scene)
    const ap = caster.abilityPower
    const regen = caster.manaPerSecond
    expect(caster.requestEquip(item)).toBe(item)
    const damage = vi.spyOn(caster, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
    caster.target = target
    const cast = () => {
        scene.state = "fighting"
        caster.emit("cast")
    }
    const group = new Phaser.GameObjects.Group(scene)
    const bursts = () => group.getChildren().filter((child): child is BurstGraphic => child instanceof BurstGraphic)
    Object.assign(scene, {
        perRoundFx: group,
        add: permissive({ sprite: scene.add.sprite, graphics: () => new BurstGraphic(scene, 0, 0, "") }),
    })
    onTestFinished(() => { for (const graphic of bursts()) graphic.destroy() })
    return { ...arena, caster, target, item, enemy, ap, regen, damage, cast, bursts }
}

describe("Ludens Tempest", () => {
    it("resolves and draws a fresh hit at the target on each of two mana-driven casts", () => {
        const { caster, target, scene, item, bursts } = setup()
        const clock = new CombatClock()
        const numbers: (Phaser.GameObjects.Sprite & { layers: TextLayer[] })[] = []
        Object.assign(scene.add, {
            text: () => new TextLayer(scene, 0, 0, ""),
            container: (x: number, y: number, layers: TextLayer[]) => {
                const entry = Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), { layers })
                numbers.push(entry)
                return entry
            },
        })
        scene.state = "fighting"
        new Dot({ damageType: "poison", duration: 10000, tickRate: 1000, tickDamage: 1, target, user: caster, abilityName: caster.abilityName }).start()
        const start = caster.startCastingAbility.bind(caster)
        const attempts: { time: number; mana: number }[] = []
        vi.spyOn(caster, "startCastingAbility").mockImplementation(() => {
            attempts.push({ time: clock.nowMs, mana: caster.mana })
            start()
        })
        // Snapshot after Lizwan's own poison, immediately before the cast listeners run.
        const ability = caster.castAbility.bind(caster)
        const snapshots: { hp: number; texts: number; graphics: Set<BurstGraphic> }[] = []
        vi.spyOn(caster, "castAbility").mockImplementation(() => {
            const result = ability()
            snapshots.push({ hp: target.health, texts: numbers.length, graphics: new Set(bursts()) })
            return result
        })
        for (let i = 0; i < 2; i++) {
            target.setPosition(200 + i * 70, 200 + i * 30)
            const half = (caster.maxMana - caster.mana) * 500 / caster.manaPerSecond
            caster.regenMana(clock.advance(half))
            expect(attempts).toHaveLength(i)
            expect(bursts()).toHaveLength(i)
            caster.regenMana(clock.advance(half + 1))
            expect(attempts[i]).toEqual({ time: clock.nowMs, mana: caster.maxMana })
            expect(caster.mana).toBe(0)
            expect(target.takeDamage).toHaveBeenLastCalledWith(caster.abilityPower * 2, caster, "dark", false, false, item.name)
            const before = snapshots[i]
            const loss = before.hp - target.health
            expect(loss, `cast ${i + 1} at ${clock.nowMs} ms`).toBeGreaterThan(0)
            const texts = numbers.slice(before.texts)
            expect(texts).toHaveLength(1)
            expect(texts[0]).toMatchObject({ x: target.x, y: target.y - 18, visible: true, alpha: 1 })
            expect(texts[0].scale).toBeGreaterThan(0)
            expect(texts[0].layers).toHaveLength(2)
            for (const layer of texts[0].layers) {
                expect(layer).toMatchObject({ visible: true, alpha: 1, text: String(Math.round(loss)) })
                expect(layer.scale).toBeGreaterThan(0)
            }
            const fresh = bursts().filter(g => !before.graphics.has(g))
            expect(fresh).toHaveLength(1)
            expect(fresh[0]).toMatchObject({ x: target.x, y: target.y, visible: true, alpha: 1, scale: 1 })
            expect(fresh[0].fillCircle).toHaveBeenCalledWith(0, 0, expect.any(Number))
            expect(fresh[0].strokeCircle).toHaveBeenCalled()
        }
    })

    it("includes the main team around a targeted summon, up to the inclusive edge", () => {
        const { caster, target, enemyTeam, enemy, cast, item, scene } = setup()
        const summon = new Skeleton(scene, "skeleton")
        summon.master = target
        enemyTeam.minions.add(summon)
        summon.refreshStats()
        summon.teleportTo(240, 200)
        vi.spyOn(summon, "takeDamage")
        const inside = [summon, target, enemy(100), enemy(168)]
        const outside = enemy(169)
        caster.target = summon
        caster.attributes.power.reset(100)
        cast()
        for (const unit of inside) expect(unit.takeDamage).toHaveBeenCalledExactlyOnceWith(50, caster, "dark", false, false, item.name)
        expect(outside.takeDamage).not.toHaveBeenCalled()
    })

    it("shares area damage with a Night Edge wearer who cannot be selected as the primary target", () => {
        const { caster, target, enemy, cast, item, scene } = setup()
        const wearer = enemy(64)
        new Nightedge(scene).applyModifier(wearer)
        scene.state = "fighting"
        wearer.health = wearer.maxHealth
        wearer.takeDamage(wearer.maxHealth, caster, "true")
        expect(wearer.active).toBe(true)
        expect(wearer.canBeTargeted).toBe(false)
        const hp = wearer.health
        const hit = vi.spyOn(wearer, "takeDamage")
        caster.attributes.power.reset(100)
        caster.target = wearer
        cast()
        expect(hit).not.toHaveBeenCalled()
        caster.target = target
        cast()
        for (const unit of [target, wearer]) {
            expect(unit.takeDamage).toHaveBeenCalledExactlyOnceWith(100, caster, "dark", false, false, item.name)
        }
        expect(wearer.health).toBeLessThan(hp)
    })

    it("cancels the burst when Night Edge expires before the targeted Slime finishes splitting", () => {
        const { caster, target, scene, addEnemy, cast, frame, bursts, damage } = setup()
        const slime = addEnemy(new Slime(scene), 264, 200)
        new Nightedge(scene).applyModifier(slime)
        const drop = vi.spyOn(slime, "removeFromEnemyTarget")
        scene.state = "fighting"
        slime.takeDamage(slime.maxHealth, caster, "true")
        expect(slime.canBeTargeted).toBe(false)
        expect(slime.isInvulnerable).toBe(false)
        const duration = drop.mock.calls[0][0]!
        frame(duration - 1)
        expect(slime.canBeTargeted).toBe(false)

        // Start the split via secondary damage just before Night Edge restores selection.
        caster.target = target
        slime.armor = 0
        caster.attributes.power.reset(slime.health - slime.maxHealth * slimeSplitHealthThreshold + 1)
        cast()
        expect(slime.isInvulnerable).toBe(true)
        frame(1)
        expect(slime.active && slime.canBeTargeted && slime.isInvulnerable).toBe(true)
        expect(target.active).toBe(true)
        const previous = new Set(bursts())
        const hp = target.health
        damage.mockClear()
        caster.target = slime
        cast()
        expect(bursts().filter(graphic => !previous.has(graphic))).toHaveLength(0)
        expect(damage).not.toHaveBeenCalled()
        expect(target.health).toBe(hp)
    })

    it("gives a targeted summon the full burst while nearby Slime halves are splitting", () => {
        const { caster, target, enemyTeam, addEnemy, cast, item, scene } = setup()
        const summon = new Skeleton(scene, "skeleton")
        summon.master = target
        enemyTeam.minions.add(summon)
        summon.refreshStats()
        summon.teleportTo(400, 200) // The summoner is outside the burst.
        vi.spyOn(summon, "takeDamage")
        const slime = addEnemy(new Slime(scene), 380, 200)
        scene.state = "fighting"
        slime.health = slime.maxHealth * slimeSplitHealthThreshold + 1
        slime.takeDamage(2, caster, "true")
        const halves = enemyTeam.getChildren().filter(unit => unit instanceof Slime)
        expect(halves).toHaveLength(2)
        for (const [index, half] of halves.entries()) {
            half.teleportTo(380 + index * 40, 200)
            expect(half.active).toBe(true)
            expect(half.canBeTargeted).toBe(false)
            vi.spyOn(half, "takeDamage")
        }
        caster.target = summon
        caster.attributes.power.reset(100)
        cast()
        expect(summon.takeDamage).toHaveBeenCalledExactlyOnceWith(200, caster, "dark", false, false, item.name)
        for (const half of halves) expect(half.takeDamage).not.toHaveBeenCalled()
    })

    it("hits only the active enemies in the inclusive target-centered circle, immediately", () => {
        const { caster, target, enemy, cast, bursts, overlaps, item } = setup()
        const inside = [target, enemy(128), enemy(-80, 90), enemy(0, -128)]
        const inactive = enemy(1)
        inactive.active = false
        const outside = [inactive, enemy(129), enemy(100, 100), enemy(300, 300)]
        caster.attributes.power.reset(100)
        cast()
        for (const unit of inside) {
            expect(unit.takeDamage).toHaveBeenCalledExactlyOnceWith(50, caster, "dark", false, false, item.name)
            expect(unit.health).toBeLessThan(1000)
        }
        for (const unit of outside) expect(unit.takeDamage).not.toHaveBeenCalled()
        expect(bursts()).toMatchObject([{ x: 200, y: 200 }])
        expect(overlaps).toHaveLength(0)
    })

    it("uses the full base against one target and forwards the resolved crit", () => {
        const { caster, target, damage, cast, item } = setup()
        caster.attributes.power.reset(100)
        damage.mockReturnValue({ value: 350, crit: true })
        cast()
        expect(damage).toHaveBeenCalledExactlyOnceWith(200)
        expect(target.takeDamage).toHaveBeenCalledExactlyOnceWith(350, caster, "dark", true, false, item.name)
    })

    it("freezes the fractional split before the first casualty and ignores friendly units", () => {
        const { caster, target, enemy, cast, damage, addPlayer, scene } = setup()
        const ally = addPlayer(new Lizwan(scene, "ally"), 201, 200)
        const friendlyHit = vi.spyOn(ally, "takeDamage")
        enemy(10)
        enemy(20)
        caster.attributes.power.reset(100)
        vi.mocked(target.takeDamage).mockImplementationOnce(() => {
            target.active = false
            caster.attributes.power.reset(300)
            return 0
        })
        cast()
        expect(damage.mock.calls.map(([value]) => value)).toEqual(Array(3).fill(200 / 3))
        expect(friendlyHit).not.toHaveBeenCalled()
    })

    it("does not retarget or flash on missing, inactive or untargetable targets", () => {
        const { caster, target, enemy, cast, damage, bursts } = setup()
        enemy(1)
        caster.target = undefined
        cast()
        caster.target = target
        target.active = false
        cast()
        target.active = true
        target.canBeTargeted = false
        cast()
        expect(damage).not.toHaveBeenCalled()
        expect(bursts()).toHaveLength(0)
    })

    it("keeps stats and one activation per copy through refresh, removal and re-equip", () => {
        const { caster, scene, ap, regen, item, target, cast, bursts } = setup()
        caster.refreshStats()
        caster.refreshStats()
        expect(caster.abilityPower).toBeCloseTo(ap * 1.3)
        expect(caster.manaPerSecond).toBe(regen + 3)
        caster.target = target
        cast()
        cast()
        expect(target.takeDamage).toHaveBeenCalledTimes(2)
        scene.state = "idle"
        caster.unequipItem(item)
        caster.target = target
        cast()
        expect(bursts()).toHaveLength(2)
        scene.state = "idle"
        caster.requestEquip(item)
        caster.target = target
        cast()
        expect(bursts()).toHaveLength(3)
        scene.state = "idle"
        caster.requestEquip(new LudensTempest(scene))
        caster.target = target
        cast()
        expect(bursts()).toHaveLength(5)
        expect(target.takeDamage).toHaveBeenCalledTimes(5)
    })
})
