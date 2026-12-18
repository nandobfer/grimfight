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
import type { Creature } from "../../src/game/creature/Creature"
import { Archer } from "../../src/game/creature/classes/Archer"
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { Lizwan } from "../../src/game/creature/classes/Lizwan"
import { Rogue } from "../../src/game/creature/classes/Mordred"
import { Ragnaros } from "../../src/game/creature/classes/Ragnaros"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { LightningHit } from "../../src/game/fx/LightningHit"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { Ionicspark } from "../../src/game/systems/Items/completed/Ionicspark"
import { Bloodthirster, BLOODTHIRSTER_SHIELD_RATIO, BLOODTHIRSTER_THRESHOLD } from "../../src/game/systems/Items/completed/Bloodthirster"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"

const cellW = 80
const cellH = 50

function setup() {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    const plotDamage = vi.fn()
    Object.assign(scene, { events: new Phaser.Events.EventEmitter(), saveProgress() {} })
    Object.assign(scene.grid, { cellW, cellH })
    Object.assign(arena.playerTeam, { saveCurrentCharacters() {}, damageChart: { plotDamage, plotHealing: vi.fn() } })
    // Exercise real character abilities on the opposing side of the arena.
    Object.assign(arena.enemyTeam, { activeTraits: [] })
    Object.assign(arena.enemyTeam.minions, { activeTraits: [] })
    const holder = arena.addPlayer(new Archer(scene, "holder"), 300, 300)
    const ap = holder.abilityPower
    const armor = holder.armor
    const item = new Ionicspark(scene)
    expect(holder.requestEquip(item)).toBe(item)
    const caster = arena.addEnemy(new Archer(scene, "caster"), 300 + cellW, 300)
    caster.target = holder
    caster.maxHealth = caster.health = 1000
    caster.armor = 0
    scene.state = "fighting"
    const clock = new CombatClock()
    Object.assign(scene, { combatClock: clock })
    function clearArrows() {
        for (const { projectile, destroyed } of arena.overlaps) {
            if (!destroyed && projectile instanceof Arrow && projectile.active) projectile.destroy()
        }
    }
    onTestFinished(() => { EventBus.emit("gamestate", "idle") })
    function cast(unit: Creature = caster, keepArrows = false) {
        const remaining = (unit.maxMana - unit.mana) * 1000 / unit.manaPerSecond
        unit.regenMana(clock.advance(remaining + 1))
        if (!keepArrows) clearArrows()
    }
    return { ...arena, holder, caster, item, ap, armor, cast, clock, plotDamage }
}

class TextLayer extends Phaser.GameObjects.Sprite {
    text = ""
    setText(text: string) { this.text = text; return this }
    setOrigin() { return this }
    setShadow() { return this }
}

describe("Ionic Spark", () => {
    it("keeps the recipe, flat armor and base AP bonus across refreshes", () => {
        const { holder, ap, armor } = setup()
        expect(ItemRegistry.combinationResultFor("rod", "cloak")).toBe("ionicspark")
        expect(ItemRegistry.describe("ionicspark").descriptionLines).toEqual([
            "+25% AP", "+10 ARM", expect.stringMatching(/within 2 squares.*magic damage.*10% of their maximum health/),
        ])
        for (let i = 0; i < 3; i++) {
            expect(holder.abilityPower).toBe(ap + holder.baseAbilityPower * 0.25)
            expect(holder.armor).toBe(armor + 10)
            holder.refreshStats()
        }
    })

    it.each([
        [1, 0, 100], [2, 0, 100], [0, -2, 100], [2.001, 0, 0], [0, 2.001, 0], [1, 1, 100], [-1.5, 1.5, 0],
    ])("measures (%s, %s) in board cells at cast time", (x, y, loss) => {
        const { caster, holder, cast } = setup()
        caster.setPosition(holder.x + x * cellW, holder.y + y * cellH)
        cast()
        expect(caster.health).toBe(1000 - loss)
    })

    it("includes fractional arena row centers two cells apart but excludes a point just beyond", () => {
        const { scene, holder, caster, cast } = setup()
        scene.grid.cellH = 66.48
        holder.setPosition(300, 403)
        caster.setPosition(300, 535.96)
        cast()
        expect(caster.health).toBe(900)
        caster.setPosition(300, 535.96 + 1e-7)
        cast()
        expect(caster.health).toBe(900)
    })

    it.each([true, false])("checks Shadow Step before teleport (starts in range: %s)", (near) => {
        const { scene, addEnemy, addPlayer, holder, cast } = setup()
        const rogue = addEnemy(new Rogue(scene, "rogue"), holder.x + (near ? 1 : 4) * cellW, holder.y)
        rogue.target = holder
        rogue.armor = 0
        const destination = near ? addPlayer(new Archer(scene, "far"), holder.x + 6 * cellW, holder.y) : holder
        const hp = rogue.health
        cast(rogue)
        expect(rogue.target === destination).toBe(true)
        expect(Math.abs(rogue.x - destination.x)).toBeLessThan(cellW)
        expect(rogue.health).toBe(hp - (near ? rogue.maxHealth * 0.1 : 0))
    })

    it("uses the holder's position before local cast reactions move it", () => {
        const { holder, caster, cast } = setup()
        caster.once("cast", () => holder.setPosition(caster.x + 3 * cellW, caster.y))
        cast()
        expect(caster.health).toBe(900)
    })

    it("tracks both moving units, not their starting cells or later projectile positions", () => {
        const { caster, holder, cast, resolveProjectiles } = setup()
        holder.health = 10000
        caster.setPosition(holder.x + 3 * cellW, holder.y)
        cast(caster, true)
        expect(caster.health).toBe(1000)
        caster.setPosition(holder.x + cellW, holder.y)
        resolveProjectiles()
        expect(caster.health).toBe(1000)
        cast(caster, true)
        holder.setPosition(caster.x - 3 * cellW, caster.y)
        resolveProjectiles()
        expect(caster.health).toBe(900)
        cast()
        expect(caster.health).toBe(900)
        holder.setPosition(caster.x - cellW, caster.y)
        cast()
        expect(caster.health).toBe(800)
    })

    it("shows one fresh lightning hit and number per full mana bar, even for a volley hitting two targets", () => {
        const { scene, caster, holder, clock, addPlayer, overlaps, plotDamage } = setup()
        // The Node stub limits listeners to ten; each live arrow and the lightning FX own one.
        const bus = EventBus as unknown as import("node:events").EventEmitter
        const limit = bus.getMaxListeners()
        const baseline = bus.listenerCount("gamestate")
        bus.setMaxListeners(baseline + LAHERCE_VOLLEY_ARROWS + 1)
        onTestFinished(() => { bus.setMaxListeners(limit) })
        const other = addPlayer(new Archer(scene, "other"), holder.x, holder.y + 10)
        caster.target = other
        other.health = holder.health = 10000
        const numbers: TextLayer[][] = []
        Object.assign(scene, {
            onHitFx: Game.prototype.onHitFx,
            add: permissive({
                text: () => new TextLayer(scene, 0, 0, ""),
                container: (x: number, y: number, layers: TextLayer[]) => {
                    numbers.push(layers)
                    return new Phaser.GameObjects.Sprite(scene, x, y, "")
                },
            }),
        })
        const fx = vi.spyOn(scene, "onHitFx")
        const hits = new Set<LightningHit>()
        const local = vi.fn()
        caster.on("cast", local)
        const start = caster.startCastingAbility.bind(caster)
        const mana: number[] = []
        vi.spyOn(caster, "startCastingAbility").mockImplementation(() => {
            mana.push(caster.mana)
            start()
        })
        for (let i = 0; i < 2; i++) {
            const hp = caster.health
            const before = numbers.length
            const firstArrow = overlaps.length
            fx.mockClear()
            caster.regenMana(clock.advance((caster.maxMana - caster.mana) * 1000 / caster.manaPerSecond - 1))
            expect(mana).toHaveLength(i)
            expect(caster.health).toBe(hp)
            expect(fx).not.toHaveBeenCalled()
            caster.regenMana(clock.advance(2))
            expect(mana[i]).toBe(caster.maxMana)
            expect(caster.mana).toBe(0)
            expect(local).toHaveBeenCalledTimes(i + 1)
            expect(hp - caster.health).toBe(100)
            expect(numbers.slice(before).map(layers => layers.map(layer => layer.text))).toEqual([["100", "100"]])
            expect(fx).toHaveBeenCalledTimes(1)
            const hit = fx.mock.results[0].value
            expect(hit).toBeInstanceOf(LightningHit)
            expect(hit).toMatchObject({ x: caster.x, y: caster.y })
            hits.add(hit)
            expect(hits.size).toBe(i + 1)
            hit.emit("animationcomplete")
            expect(plotDamage).toHaveBeenLastCalledWith(holder, 100, "lightning", "Ionic Spark")
            const arrows = overlaps.slice(firstArrow).filter(o => o.group?.contains(holder))
            expect(arrows.length).toBeGreaterThan(1)
            const hpBefore = [holder.health, other.health]
            arrows.forEach((o, index) => o.callback(o.projectile, index % 2 ? holder : other))
            expect(holder.health).toBeLessThan(hpBefore[0])
            expect(other.health).toBeLessThan(hpBefore[1])
            expect(caster.health).toBe(hp - 100)
            expect(bus.listenerCount("gamestate")).toBe(baseline)
        }
    })

    it("uses current max health, with normal armor and shield resolution", () => {
        const { caster, cast } = setup()
        caster.health = 500
        cast()
        expect(caster.health).toBe(400)
        caster.maxHealth = 2000
        caster.armor = 50
        caster.shield = 25
        cast()
        expect(caster.shield).toBe(0)
        expect(caster.health).toBe(325)
    })

    it("triggers Bloodthirster on the crossing hit without offensive procs", () => {
        const { scene, cast, addEnemy, addPlayer } = setup()
        scene.state = "idle"
        const holder = addEnemy(new Skeleton(scene, "skeleton"), 300, 300)
        const caster = addPlayer(new Archer(scene, "shielded"), holder.x + cellW, holder.y)
        expect(holder.equipItem(new Ionicspark(scene))).toBeDefined()
        expect(caster.requestEquip(new Bloodthirster(scene))).toBeDefined()
        caster.target = holder
        caster.health = caster.maxHealth * (BLOODTHIRSTER_THRESHOLD + 0.05)
        const dealt = vi.fn()
        holder.on("dealt-damage", dealt)
        scene.state = "fighting"
        expect(caster.shield).toBe(0)
        cast(caster)
        expect(caster.health).toBeLessThan(caster.maxHealth * BLOODTHIRSTER_THRESHOLD)
        expect(caster.shield).toBe(caster.maxHealth * BLOODTHIRSTER_SHIELD_RATIO)
        expect(dealt).not.toHaveBeenCalled()
    })

    it("ignores the holder, allies, aborted casts, basic attacks and preparation", () => {
        const { caster, holder, cast, scene, addPlayer, addEnemy, resolveProjectiles, plotDamage } = setup()
        const ally = addPlayer(new Archer(scene, "ally"), holder.x, holder.y)
        const abort = addEnemy(new Lizwan(scene, "abort"), caster.x, caster.y)
        holder.target = ally.target = caster
        abort.target = holder
        const published = vi.fn()
        scene.events.on("creature-cast", published)
        caster.landAttack()
        resolveProjectiles()
        cast(abort)
        expect(published).not.toHaveBeenCalled()
        cast(holder)
        cast(ally)
        expect(published).toHaveBeenCalledTimes(2)
        scene.state = "idle"
        cast()
        expect(plotDamage).not.toHaveBeenCalled()
        expect(caster.health).toBe(1000)
    })

    it("punishes an enemy summon added after equipping", () => {
        const { scene, enemyTeam, holder, caster, cast } = setup()
        const summon = new Archer(scene, "summon")
        summon.master = caster
        enemyTeam.minions.add(summon)
        summon.refreshStats()
        summon.setPosition(caster.x, caster.y)
        summon.target = holder
        const hp = summon.health
        cast(summon)
        expect(summon.health).toBeLessThan(hp)
        expect(caster.health).toBe(1000)
    })

    it("lets a monster punish a player and each copy hit once", () => {
        const { holder, scene, addEnemy, cast } = setup()
        const monster = addEnemy(new Skeleton(scene, "skeleton"), holder.x + cellW, holder.y)
        scene.state = "idle"
        for (let i = 0; i < 2; i++) expect(monster.equipItem(new Ionicspark(scene))).toBeDefined()
        scene.state = "fighting"
        holder.target = monster
        const damage = vi.spyOn(holder, "takeDamage")
        cast(holder)
        expect(damage).toHaveBeenCalledTimes(2)
        expect(damage).toHaveBeenCalledWith(holder.maxHealth * 0.1, monster, "lightning", false, "received-only", "Ionic Spark")
    })

    it("publishes Ragnaros's retaliation once without chaining another retaliation", () => {
        const { scene, holder, addEnemy } = setup()
        const rag = addEnemy(new Ragnaros(scene, "rag"), holder.x + cellW, holder.y)
        const local = vi.fn()
        rag.on("cast", local)
        const damage = vi.spyOn(rag, "takeDamage")
        rag.takeDamage(1, holder, "true")
        expect(local).toHaveBeenCalledTimes(1)
        expect(damage).toHaveBeenCalledTimes(2)
        expect(damage).toHaveBeenLastCalledWith(rag.maxHealth * 0.1, holder, "lightning", false, "received-only", "Ionic Spark")
    })

    it("skips remaining copies when the first hit kills the caster", () => {
        const { scene, holder, caster, cast } = setup()
        scene.state = "idle"
        expect(holder.requestEquip(new Ionicspark(scene))).toBeDefined()
        scene.state = "fighting"
        caster.health = 50
        const damage = vi.spyOn(caster, "takeDamage")
        cast()
        expect(caster.active).toBe(false)
        expect(damage).toHaveBeenCalledTimes(1)
    })

    it("replaces subscriptions on refresh, re-equip and transfer and releases them on destruction", () => {
        const { scene, holder, caster, cast, item, addPlayer, plotDamage } = setup()
        const next = addPlayer(new Archer(scene, "next"), holder.x, holder.y)
        holder.refreshStats()
        holder.refreshStats()
        cast()
        expect(caster.health).toBe(900)
        scene.state = "idle"
        holder.unequipItem(item)
        scene.state = "fighting"
        cast()
        expect(caster.health).toBe(900)
        for (const owner of [holder, next]) {
            scene.state = "idle"
            if (item.user) holder.unequipItem(item)
            expect(owner.requestEquip(item)).toBe(item)
            scene.state = "fighting"
            const hp = caster.health
            cast()
            expect(hp - caster.health).toBe(100)
            expect(plotDamage).toHaveBeenLastCalledWith(owner, 100, "lightning", item.name)
        }
        next.destroy()
        expect(scene.events.listenerCount("creature-cast")).toBe(0)
        expect(scene.events.listenerCount("capture-cast-positions")).toBe(0)
    })

    it("stops on death and returns exactly once next round", () => {
        const { scene, holder, caster, cast, addPlayer } = setup()
        caster.target = addPlayer(new Archer(scene, "survivor"), holder.x, holder.y)
        holder.die()
        cast()
        expect(caster.health).toBe(1000)
        scene.state = "idle"
        holder.reset()
        holder.refreshStats()
        scene.state = "fighting"
        cast()
        expect(caster.health).toBe(900)
    })
})
