import { afterEach, describe, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
import { adventureCryomancerMana, cryomancerBlizzard } from "../../src/game/systems/MonsterAttacks/CryomancerBlizzardBalance"
import { EventBus } from "../../src/game/tools/EventBus"
import { adventureRoom, ROW } from "../support/adventureCryomancerRoom"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

describe("Nevasca do Criomante na Aventura", () => {
    it("usa a mana da Aventura e abre o andar novo com a primeira Nevasca assim que vê o herói, antes de atacar", () => {
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        expect(unit.maxMana).toBe(adventureCryomancerMana.baseMaxMana)
        expect(unit.manaPerSecond).toBe(adventureCryomancerMana.baseManaPerSecond)
        expect(unit.manaPerAttack).toBe(0)
        room.newFloor(unit)
        const casts = room.casts(unit)
        room.advance(500)
        expect(casts).toHaveLength(0)
        expect(unit.mana).toBe(unit.maxMana)
        room.hero.setPosition(450, ROW)
        room.step()
        expect(casts).toHaveLength(1)
        expect(unit.mana).toBe(0)
        expect(unit.attacking).toBe(false)
        expect(unit.casting).toBe(true)
        expect(agent.warning).toBe(unit.blizzard.warning)
        expect(agent.warning?.points[0]).toEqual({ x: 450, y: ROW })
        expect(agent.warning?.name).toBe("Nevasca")
    })

    it("regenera só em combate e repete a Nevasca a intervalos de cerca de quatro segundos", () => {
        const room = adventureRoom()
        const { unit } = room.cryomancer(300)
        room.newFloor(unit)
        room.hero.setPosition(420, ROW)
        const casts = room.casts(unit)
        const hits = room.nevasca(room.hero)
        room.advance(14_000)
        expect(casts.length).toBeGreaterThanOrEqual(3)
        const intervals = casts.slice(1).map((c, i) => c.time - casts[i].time)
        for (const interval of intervals) {
            expect(interval).toBeGreaterThanOrEqual(3500)
            expect(interval).toBeLessThanOrEqual(4500)
        }
        for (const c of casts) expect(c.mana).toBe(0)
        expect(hits().length).toBeGreaterThanOrEqual(casts.length - 1)
        for (const call of hits()) expect(call[0]).toBeCloseTo(unit.blizzard.damage(), 9)
    })

    it("não começa um golpe que a regeneração terminaria antes do impacto, para manter a cadência", () => {
        const room = adventureRoom()
        const { unit } = room.cryomancer(300)
        room.hero.setPosition(420, ROW)
        const swing = 1000 / unit.getAttackingSpeed()
        for (let i = 0; i < 2000 && (((unit.maxMana - unit.mana) / unit.manaPerSecond) * 1000 >= swing / 2 || unit.attacking); i++) room.step()
        expect(unit.mana).toBeLessThan(unit.maxMana)
        unit.startAttack()
        expect(unit.attacking).toBe(false)
    })

    it("espera o fim de um puxão para conjurar com a barra cheia", () => {
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        room.hero.setPosition(5000, ROW)
        room.newFloor(unit)
        const casts = room.casts(unit)
        // What Silvia's pull does to its target while the tween drags it: stop and lock the movement.
        unit.stopMoving()
        unit.moveLocked = true
        room.hero.setPosition(450, ROW)
        room.advance(500)
        expect(casts).toHaveLength(0)
        expect(unit.mana).toBe(unit.maxMana)
        expect(agent.warning).toBeUndefined()
        unit.moveLocked = false
        // A basic swing started during the pull still reaches its impact; the Nevasca follows it.
        for (let i = 0; i < 150 && !casts.length; i++) room.step()
        expect(casts).toHaveLength(1)
        expect(casts[0].mana).toBe(0)
        expect(agent.warning?.points[0]).toEqual({ x: 450, y: ROW })
    })

    it("não ganha mana em patrulha, busca ou retorno e guarda a mana ao perder o herói", () => {
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        room.advance(3000)
        expect(agent.behavior.state).toBe("patrol")
        expect(unit.mana).toBe(0)
        room.hero.setPosition(420, ROW)
        room.advance(1000)
        expect(agent.behavior.state).toBe("combat")
        const mana = unit.mana
        expect(mana).toBeGreaterThan(0)
        expect(mana).toBeLessThan(unit.maxMana)
        room.hero.setPosition(300 + training.detection + 200, ROW)
        for (const state of ["search", "return"] as const) {
            for (let i = 0; i < 2000 && agent.behavior.state !== state; i++) room.step()
            expect(agent.behavior.state).toBe(state)
            room.advance(500)
            expect(unit.mana).toBe(mana)
        }
        // Being hit outside combat gives nothing either.
        unit.takeDamage(1, room.hero, "true", false, false, "test")
        expect(unit.mana).toBe(mana)
    })

    it("conjura a um herói além do ataque básico, até o alcance da Nevasca, e não além dele", () => {
        const reach = (distance: number) => {
            const room = adventureRoom()
            const { unit } = room.cryomancer(300)
            room.newFloor(unit)
            room.hero.setPosition(300 + distance, ROW)
            const casts = room.casts(unit)
            room.advance(300)
            return { unit, casts }
        }
        const inside = reach(cryomancerBlizzard.reach - 1)
        expect(cryomancerBlizzard.reach - 1).toBeGreaterThan(inside.unit.calculateAttackRange())
        expect(inside.casts).toHaveLength(1)
        const beyond = reach(cryomancerBlizzard.reach + 5)
        expect(beyond.casts).toHaveLength(0)
        expect(beyond.unit.mana).toBe(beyond.unit.maxMana)
        expect(beyond.unit.blizzard.active).toBe(false)
    })

    it("uma porta fechada impede a conjuração; aberta, a Nevasca sai", () => {
        const room = adventureRoom({ door: true })
        const { unit } = room.cryomancer(400)
        room.newFloor(unit)
        room.hero.setPosition(560, ROW)
        const casts = room.casts(unit)
        room.advance(1000)
        expect(casts).toHaveLength(0)
        expect(unit.mana).toBe(unit.maxMana)
        room.geo.doors[0].activate()
        room.geo.tick(Infinity, () => {})
        room.advance(100)
        expect(casts).toHaveLength(1)
    })

    it("dois Criomantes do grupo nunca anunciam ao mesmo tempo, e a Teia do grupo segura a Nevasca", () => {
        const room = adventureRoom()
        const spider = room.add("forest_spider", 300, ROW + 40)
        const a = room.cryomancer(300)
        const b = room.cryomancer(300, ROW - 40)
        room.newFloor(a.unit)
        room.newFloor(b.unit)
        room.hero.setPosition(450, ROW)
        const announced = () => [spider.agent, a.agent, b.agent].filter((g) => g.warning).length
        const [first, second] = [a, b].map((c) => room.casts(c.unit))
        room.step()
        expect(spider.agent.warning?.name).toBe("Teia")
        expect(a.unit.blizzard.active || b.unit.blizzard.active).toBe(false)
        expect([a.unit.mana, b.unit.mana]).toEqual([a.unit.maxMana, b.unit.maxMana])
        for (let i = 0; i < 500; i++) {
            room.step()
            expect(announced()).toBeLessThanOrEqual(1)
        }
        // Both full bars were spent, one after the other, once the web had resolved.
        expect(first.length).toBeGreaterThanOrEqual(1)
        expect(second.length).toBeGreaterThanOrEqual(1)
        expect(Math.abs(first[0].time - second[0].time)).toBeGreaterThanOrEqual(cryomancerBlizzard.warning)
    })

    it("congelar o Criomante ou afastar o grupo cancela o aviso sem impacto atrasado", () => {
        for (const cause of ["freeze", "far"] as const) {
            const room = adventureRoom()
            const { unit, agent } = room.cryomancer(300)
            room.newFloor(unit)
            room.hero.setPosition(450, ROW)
            const hits = room.nevasca(room.hero)
            room.step()
            expect(agent.warning).toBeDefined()
            room.advance(200)
            if (cause === "freeze") new Freeze(unit, room.hero, 300).start()
            else room.hero.setPosition(5000, ROW)
            room.step()
            expect(unit.blizzard.active).toBe(false)
            expect(agent.warning).toBeUndefined()
            expect(unit.casting).toBe(false)
            room.advance(cryomancerBlizzard.warning * 2)
            expect(hits()).toHaveLength(0)
        }
    })
})
