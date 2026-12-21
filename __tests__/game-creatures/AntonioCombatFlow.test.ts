import { afterEach, expect, it, vi } from "vitest"
import Phaser from "phaser"
import { createCombatArena } from "../support/combatArena"
import { Antonio } from "../../src/game/creature/classes/Antonio"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import {
    ANTONIO_EXTRA_EGG_ON_CAST as extra,
    ANTONIO_ANT_TICK_RATE_MS as period,
    ANTONIO_ANT_DURATION_MS as duration,
    calculateAntonioEggsPerHit,
    calculateAntonioHealPerEgg,
} from "../../src/game/creature/classes/AntonioAnts"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { CombatClock } from "../../src/game/systems/CombatClock"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => Reflect.get(o, k) ?? runtime[k], has: () => true })
})
vi.mock("../../src/game/ui/DamageNumbers", () => ({ showDamageText: vi.fn() }))
afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
})

function setup() {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    scene.events = new Phaser.Events.EventEmitter()
    const a = addPlayer(new Antonio(scene, "a"), 30, 40),
        b = addPlayer(new Antonio(scene, "b"))
    const z = addEnemy(MonsterRegistry.create("zombie", scene), 150, 40),
        k = addEnemy(MonsterRegistry.create("skeleton", scene), 50, 80)
    z.health = k.health = 100000
    a.target = b.target = z
    const create = vi.spyOn(scene.add, "sprite")
    const parts = (id: string) =>
        create.mock.results.flatMap(({ value }, i) =>
            create.mock.calls[i][2] === `fx-antonio-${id}` ? [value as Phaser.GameObjects.Sprite] : []
        )
    return { a, b, z, k, scene, parts }
}

it("keeps counts per host and owner, including critical overflow, and samples only spawn offsets", () => {
    const { a, b, z, k, parts } = setup()
    a.manaLocked = b.manaLocked = true
    a.critDamageMultiplier = 5
    a.critChance = 100
    b.critChance = 0
    a.landAttack()
    a.landAttack()
    b.landAttack()
    a.target = k
    a.landAttack()
    a.target = z
    const total = 2 * calculateAntonioEggsPerHit(true, a.critDamageMultiplier) + extra
    const heal = vi.spyOn(a, "heal"),
        rng = vi.spyOn(Phaser.Math, "FloatBetween").mockReturnValue(1)
    a.castAbility()
    expect(heal.mock.calls[0][0]).toBe(calculateAntonioHealPerEgg(a.maxHealth, total))
    expect(parts("hatch")).toHaveLength(8)
    expect(parts("antling")).toHaveLength(total)
    expect(rng).toHaveBeenCalledTimes(total * 2)
    for (const ant of parts("antling")) expect([ant.x, ant.y]).toEqual([a.x + 1, a.y + 1])
    expect(parts("egg").filter((o) => o.active)).toHaveLength(
        calculateAntonioEggsPerHit(false, b.critDamageMultiplier) + calculateAntonioEggsPerHit(true, a.critDamageMultiplier)
    )
    z.emit("died")
    k.emit("destroy")
    expect(parts("egg").some((o) => o.active)).toBe(false)
    expect(parts("hatch")).toHaveLength(8)
    z.active = false
    expect(a.castAbility()).toBe(false)
    expect(heal).toHaveBeenCalledTimes(1)
})

it("restores eggs and an already hatched swarm without a second bite or heal", () => {
    const { a, z, k } = setup()
    a.manaLocked = true
    a.landAttack()
    a.castAbility()
    a.target = k
    a.landAttack()
    const saved = a.brood(new Map([[z, "z"], [k, "k"]]))
    expect(saved.ants.length).toBeGreaterThan(0)
    expect(saved.eggs.map(e => e.target)).toEqual(["k"])
    const next = setup()
    const heal = vi.spyOn(next.a, "heal")
    const bite = vi.spyOn(next.z, "takeDamage")
    next.a.resumeBroodState(JSON.parse(JSON.stringify(saved)), new Map([["z", next.z], ["k", next.k]]))
    expect(next.a.brood(new Map([[next.z, "z"], [next.k, "k"]]))).toEqual(saved)
    expect(heal).not.toHaveBeenCalled()
    expect(bite).not.toHaveBeenCalled()
    expect(next.parts("hatch")).toHaveLength(0)
})

it("casts twice on regeneration, spending mana before each independent rupture", () => {
    const { a, parts } = setup()
    const trigger = a.startCastingAbility.bind(a),
        mana: number[] = []
    a.startCastingAbility = () => {
        mana.push(a.mana)
        trigger()
    }
    for (let cast = 0; cast < 2; cast++) {
        const ms = ((a.maxMana - a.mana) * 1000) / a.manaPerSecond
        a.regenMana(ms - 1)
        expect(mana).toHaveLength(cast)
        a.regenMana(2)
        expect(mana[cast]).toBe(a.maxMana)
        expect(a.mana).toBe(0)
        expect(new Set(parts("hatch")).size).toBe((cast + 1) * extra)
        expect(new Set(parts("antling")).size).toBe((cast + 1) * extra)
    }
})

it("finishes the mana-triggering attack after consumption and retains the new clutch", () => {
    const { a, parts } = setup()
    a.critChance = 0
    a.regenMana(((a.maxMana - a.mana - a.manaPerAttack / 2) * 1000) / a.manaPerSecond)
    a.landAttack()
    expect(parts("antling")).toHaveLength(extra)
    expect(parts("egg").filter((o) => o.active)).toHaveLength(calculateAntonioEggsPerHit(false, a.critDamageMultiplier))
})

it.each(["destroy", "disable", "hidden", "active"])("preserves poison pulses, target, text and attribution with sprite %s", (mode) => {
    const { a, z, k, parts, scene } = setup()
    Object.assign(Phaser.Math.Angle, { RotateTo: (_: number, angle: number) => angle })
    const damage = vi.spyOn(z, "takeDamage"),
        contact = vi.spyOn(scene, "onHitFx")
    a.castAbility()
    a.target = k
    for (const ant of parts("antling")) {
        if (mode === "destroy") ant.destroy()
        if (mode === "disable") ant.setActive(false)
        if (mode === "hidden") ant.setVisible(false)
    }
    a.emit("animationstop")
    parts("hatch")[0].emit("animationstop")
    const hp = z.health
    const clock = new CombatClock()
    Object.assign(scene, { combatClock: clock })
    clock.setSpeed(2)
    const advance = (ms: number) => {
        const raw = ms / clock.speed
        clock.advance(raw)
        scene.playerTeam.preUpdate(clock.nowMs / clock.speed, raw)
    }
    advance(period * 0.75)
    expect(damage).not.toHaveBeenCalled()
    advance(period * 1.25)
    expect(damage).toHaveBeenCalledTimes(2 * extra)
    expect(hp - z.health).toBeCloseTo(damage.mock.results.reduce((sum, r) => sum + r.value, 0))
    for (const [i, call] of damage.mock.calls.entries()) {
        expect(call[1]).toBe(a)
        expect(call[2]).toBe("poison")
        expect(call[5]).toBe(a.abilityName)
        expect(vi.mocked(showDamageText).mock.calls[i][3]).toBe(Math.round(damage.mock.results[i].value))
        expect(contact.mock.calls[i][0]).toBe("poison")
    }
    advance(duration - 2 * period)
    expect(damage).toHaveBeenCalledTimes(2 * extra)
    expect(a["antlings"]).toHaveLength(0)
})

it.each(["idle", "dispose", "shutdown", "reset", "destroy"])("clears suspended and revived swarms on %s", (end) => {
    const { a, z, parts, scene } = setup()
    const initial = z.listenerCount("died")
    a.castAbility()
    a.landAttack()
    a.active = false
    a.emit("died")
    expect(parts("antling")[0].visible).toBe(false)
    a.revive()
    expect(parts("antling")[0].visible).toBe(true)
    if (end === "dispose") scene.disposeRoundResources()
    if (end === "shutdown") scene.events.emit("shutdown")
    if (end === "idle") scene.events.emit("gamestate", "idle")
    if (end === "reset") a.refreshStats()
    if (end === "destroy") a.destroy()
    expect(z.listenerCount("died")).toBe(initial)
    expect(a["antlings"]).toHaveLength(0)
    expect([...parts("egg"), ...parts("hatch"), ...parts("antling")].some((p) => p.active)).toBe(false)
    scene.disposeRoundResources()
})
