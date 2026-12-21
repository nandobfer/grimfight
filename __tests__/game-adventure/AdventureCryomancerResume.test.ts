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
import { upgradeLegacy } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { cryomancerBlizzard } from "../../src/game/systems/MonsterAttacks/CryomancerBlizzardBalance"
import { EventBus } from "../../src/game/tools/EventBus"
import { adventureRoom, ROW } from "../support/adventureCryomancerRoom"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})


/** A Cryomancer in the middle of its Nevasca, then the state the floor checkpoint would keep. */
function midNevasca(elapsed: number) {
    const room = adventureRoom()
    const { unit, agent } = room.cryomancer(300)
    room.newFloor(unit)
    room.hero.setPosition(450, ROW)
    room.step()
    room.advance(elapsed)
    expect(agent.warning).toBeDefined()
    return { saved: agent.snapshot(room.clock.nowMs), mana: unit.mana, frozenBefore: room.hero.frozen }
}

describe("Retomada da Nevasca do Criomante", () => {
    it("volta o mesmo círculo com o tempo restante, sem gastar mana nem anunciar de novo, e acerta uma vez", () => {
        const { saved, mana } = midNevasca(400)
        const remaining = saved.warning!.remaining
        expect(remaining).toBeGreaterThan(0)
        expect(remaining).toBeLessThan(cryomancerBlizzard.warning)

        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        room.hero.setPosition(450, ROW)
        unit.mana = mana
        agent.resume(saved, room.clock.nowMs)
        // Restored before the actions phase: nothing is drawn or resolved yet.
        expect(unit.blizzard.active).toBe(false)
        agent.resumeActions()
        const casts = room.casts(unit)
        const hits = room.nevasca(room.hero)
        expect(unit.blizzard.active).toBe(true)
        expect(unit.casting).toBe(true)
        expect(agent.warning?.points).toEqual(saved.warning!.points)
        expect(agent.warning?.angle).toBe(saved.warning!.angle)
        expect(agent.warning?.remaining).toBe(remaining)
        expect(unit.mana).toBe(mana)

        room.advance(remaining - 48)
        expect(hits()).toHaveLength(0)
        room.advance(96)
        expect(hits()).toHaveLength(1)
        expect(casts).toHaveLength(0)
        expect(agent.warning).toBeUndefined()
        room.advance(500)
        expect(hits()).toHaveLength(1)
    })

    it("mantém a mana gravada, zerada ou parcial, e ignora o recarregamento legado", () => {
        for (const mana of [0, 37]) {
            const room = adventureRoom()
            const { unit, agent } = room.cryomancer(300)
            room.hero.setPosition(450, ROW)
            unit.mana = mana
            agent.resume({ ...agent.snapshot(room.clock.nowMs), cooldown: 60_000, warning: undefined }, room.clock.nowMs)
            agent.resumeActions()
            const casts = room.casts(unit)
            room.step()
            expect(unit.mana).toBeGreaterThanOrEqual(mana)
            expect(unit.mana).toBeLessThan(unit.maxMana)
            expect(casts).toHaveLength(0)
            // The legacy cooldown does not hold the bar: it fills by regeneration and the cast goes out.
            room.advance(4000)
            expect(casts.length).toBeGreaterThanOrEqual(1)
        }
    })

    it("save depois do impacto não repete dano nem congelamento", () => {
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        room.newFloor(unit)
        room.hero.setPosition(450, ROW)
        room.step()
        room.advance(cryomancerBlizzard.warning + 48)
        const saved = agent.snapshot(room.clock.nowMs)
        expect(saved.warning).toBeUndefined()

        const next = adventureRoom()
        const copy = next.cryomancer(300)
        next.hero.setPosition(450, ROW)
        copy.unit.mana = unit.mana
        const hits = next.nevasca(next.hero)
        copy.agent.resume(saved, next.clock.nowMs)
        copy.agent.resumeActions()
        next.advance(cryomancerBlizzard.warning)
        expect(hits()).toHaveLength(0)
    })

    it("um Criomante congelado no save não retoma a Nevasca", () => {
        const { saved } = midNevasca(200)
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        Object.assign(unit, { frozen: true })
        agent.resume(saved, room.clock.nowMs)
        agent.resumeActions()
        expect(unit.blizzard.active).toBe(false)
    })

    it("descarta fragmentos legados da Frost Barrage e preserva os básicos", () => {
        const save = {
            floor: {
                shots: [
                    { kind: "barrage", owner: 1, x: 1, y: 2, angle: 0, remaining: 100 },
                    { kind: "ice", owner: 1, x: 3, y: 4, angle: 0 },
                    { kind: "deathbolt", owner: 2, x: 5, y: 6, angle: 0 },
                ],
            },
        }
        expect(upgradeLegacy(save).floor.shots.map((s) => s.kind)).toEqual(["ice", "deathbolt"])
        expect(upgradeLegacy({ ended: true })).toEqual({ ended: true })
        expect(upgradeLegacy(null)).toBeNull()
    })
})
