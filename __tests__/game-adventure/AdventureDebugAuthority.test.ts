import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureEquipment } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("a autoridade cancela a preparação, isola destinatários e confirma reenvio após perda da resposta", () => {
    const { scene } = createCreatureScene({ state: "fighting", combatClock: { nowMs: 0 } })
    const unit = CharacterRegistry.create("laherce", scene, "guest")
    const enemy = CharacterRegistry.create("maximus", scene, "target")
    unit.refreshStats()
    Object.assign(scene, { enemyTeam: { getChildren: () => [enemy] } })
    Object.assign(enemy, { team: scene.enemyTeam, active: true, visible: true, health: 100, x: 120, y: 100 })
    unit.setPosition(100, 100)
    const config = { floor: 2, seed: 42, size: "medium", theme: "dark-dungeon" } as const
    const loot = new AdventureLoot(config, ItemRegistry),
        gear = new AdventureEquipment(loot)
    gear.rebuild(unit)
    const encounter = new AdventureEncounter("attempt", "guest"),
        controller = new AdventureController(unit, encounter, [])
    const member = { unit, controller, encounter, epoch: 0 }
    const authority = new AdventureEconomy(loot, new Map(), ["host", "guest"])
    const connection = { online: true },
        send = vi.fn(),
        allowsDebug = vi.fn(() => true)
    const receiver = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        authority,
        party: [member],
        config,
        sent: new Map(),
        world: { sync: vi.fn(), objects: new Map() },
        gear,
        session: { lobby: { find: () => connection }, send },
        expedition: { locked: () => false, allowsDebug },
    }) as AdventureEconomyReplication
    const run = (seq: number, op = "spawn", floor = 2) =>
        receiver.receive("guest", "economy", { seq, floor, action: { op, id: op === "spawn" ? "bow" : "" } })
    const aim = (sequence: number) => {
        encounter.submit({ encounterId: "attempt", playerId: "guest", sequence, moveX: 0, moveY: 0, aimX: 1, aimY: 0 })
        controller.prepare({ x: 0, y: 0, width: 600, height: 600 }, "laherce")
        unit.attacking = true
    }
    const attack = vi.spyOn(unit, "landAttack").mockImplementation(() => {})
    aim(1)
    const release = controller.beginAttack(enemy)
    run(1, "debug")
    expect(controller.browsing).toBe(true)
    connection.online = false
    run(2)
    connection.online = true
    unit.active = false
    run(3)
    unit.active = true
    run(4, "spawn", 1)
    allowsDebug.mockReturnValueOnce(false)
    run(5)
    expect(authority.players.get("guest")!.inventory).toHaveLength(0)
    run(6)
    receiver.disconnect(member as never)
    receiver.sync("guest")
    run(6)
    expect(authority.players.get("guest")!.inventory).toHaveLength(1)
    expect(authority.players.get("host")!.inventory).toHaveLength(0)
    expect(send).toHaveBeenLastCalledWith("economy-state", expect.objectContaining({ seq: 6, panel: "" }), false, "guest")
    aim(2)
    release()
    expect(attack).not.toHaveBeenCalled()
    expect(unit.adventureCombat!.fighting).toBe(false)
    controller.beginAttack(enemy)()
    expect(attack).toHaveBeenCalledOnce()
    expect(unit.adventureCombat!.fighting).toBe(true)
})
