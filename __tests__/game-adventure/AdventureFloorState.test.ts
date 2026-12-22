import { it, expect, vi } from "vitest"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureEconomy, type Access } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventurePersistence, AdventureRoster } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { AdventureAutosave } from "../../src/game/systems/Adventure/Expedition/AdventureAutosave"
import { generate, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { DungeonGeometry, openingMs } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { AdventureExpedition } from "../../src/game/systems/Adventure/Expedition/AdventureExpedition"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"

const config = { theme: "dark-dungeon", size: "small", seed: 4, floor: 1 } as const
const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
it("retoma estado vivo, máscara, porta, compra, estoque e saque após migrar checkpoint antigo", () => {
    const map = generate(config),
        layout = economyLayout(map, config),
        geo = new DungeonGeometry(map),
        sight = new DungeonVisibility(geo)
    const position = world(map.room("entrada")),
        access: Access = { position, near: () => true, place: (p) => p }
    const loot = new AdventureLoot(config, catalog),
        chests = new Map(layout.chests.map((c) => [c.id, c.source]))
    const a = new AdventureEconomy(loot, chests, ["maximus"]),
        wallet = a.players.get("maximus")!
    let raw: string | null = null
    const store = {
        getItem: () => raw,
        setItem: (_: string, value: string) => {
            raw = value
        },
        removeItem: () => {
            raw = null
        },
    }
    const db = new AdventurePersistence(catalog, store),
        old = new AdventureRoster()
    old.seat("maximus")
    db.write(undefined, old.snapshot(config, []))
    const roster = new AdventureRoster(db.read())
    const autosave = new AdventureAutosave(
        () => {
            roster.seat("maximus").wallet = wallet
            const next = roster.snapshot(config, [])
            next.version = 2
            next.goldRemainder = 3
            next.generator = 2
            const actor = {
                ...position,
                active: true,
                health: 70,
                mana: 1,
                energy: 2,
                rage: 3,
                shield: 0,
                facing: "down" as const,
                items: [],
                protection: 0,
                actions: { burns: [], freezes: [], hidden: 0, shieldLock: false },
            }
            next.floor = {
                doors: geo.doors.map((d) => d.elapsed),
                memory: sight.snapshot(),
                encounters: [],
                layout,
                shots: [],
                actors: [
                    { ...actor, id: "king", name: "skeleton_king", active: false },
                    { ...actor, id: "maximus", name: "maximus" },
                ],
                economy: a.snapshot(),
                selection: { revision: 1, serial: 0, roll: 0 },
                expedition: { phase: "explore", channels: [], revision: 0, boss: { index: 0, enraged: false, cooldown: 100 } },
            }
            db.write(roster.saved, next)
            roster.saved = next
        },
        (message) => expect(message).toBe(""),
    )
    sight.update(position)
    geo.doors.find((d) => !d.bounds.gate)!.activate()
    geo.tick(openingMs, () => {})
    a.run("maximus", 1, { op: "use", id: layout.chests[0].id }, access)
    wallet.gold = economy.complete.price * 3
    autosave.request()
    expect(autosave.pending).toBe(true)
    expect(db.read()?.version).toBe(1)
    a.run("maximus", 2, { op: "use", id: "shop" }, access)
    a.run("maximus", 3, { op: "buy", id: "complete0" }, access)
    a.run("maximus", 4, { op: "buy", id: "potion" }, access)
    expect(autosave.flush()).toBe(true)
    const saved = new AdventurePersistence(catalog, store).read()!,
        floor = saved.floor!
    expect(saved.version).toBe(2)
    expect(saved.goldRemainder).toBe(3)
    const ground = floor.economy.market.ground.find(d=>d.kind==='gold')
    expect(ground).toMatchObject({source:'chest'})
    const invalidGold = structuredClone(saved)
    invalidGold.revision++
    Object.assign(invalidGold.floor!.economy.market.ground.find(d=>d.kind==='gold')!,{source:'king'})
    expect(()=>db.write(saved,invalidGold)).toThrow()
    expect(db.read()).toEqual(saved)
    const malformed = structuredClone(saved)
    malformed.revision++
    malformed.floor!.actors.find(a=>a.id==='king')!.actions.pending = 'maximus'
    expect(()=>db.write(saved,malformed)).toThrow()
    expect(db.read()).toEqual(saved)
    expect(saved.seats[0].wallet.inventory.map((i) => i.key)).toEqual(["armor", "healthpotion"])
    const b = new AdventureEconomy(loot, chests, ["maximus"], { version: 1, players: [saved.seats[0].wallet] })
    b.resume(floor.economy)
    expect(b.market.offers.at(-1)?.remaining).toBe(economy.potion.count - 1)
    expect(b.market.offers.find((o) => o.id === "complete0")?.sold).toBe(true)
    expect(b.reward("chest", layout.chests[0].id, access)).toBe(false)
    expect(b.market).toEqual(a.market)
    const fresh = new DungeonGeometry(generate(config, 24, floor)),
        memory = new DungeonVisibility(fresh)
    fresh.applyDoors(floor.doors, () => {})
    memory.resume(floor.memory)
    expect(fresh.walls).toEqual(geo.walls)
    expect(memory.explored.some(Boolean)).toBe(true)
    expect(memory.floorMemory).toEqual(sight.floorMemory)
    expect(memory.faceMemory).toEqual(sight.faceMemory)
    const broken = structuredClone(saved)
    broken.revision++
    broken.floor!.economy.queue.push(saved.seats[0].wallet.inventory[0])
    expect(() => db.write(saved, broken)).toThrow()
    expect(db.read()).toEqual(saved)

    const shot = { ...position, owner: 'maximus', angle: 0, kind: 'basic' as const }
    const invalid = structuredClone(saved)
    invalid.revision++
    invalid.floor!.shots.push({ ...shot, velocity: { x: 1, y: NaN } })
    expect(() => db.write(saved, invalid)).toThrow()
    expect(db.read()).toEqual(saved)

    const launch = vi.fn()
    const session = new AdventureSession(launch, () => db.read())
    session.resume(saved, true)
    expect(launch).toHaveBeenCalledOnce()
    launch.mockClear()
    const host = floor.actors[1]
    const team = new AdventureRoster(saved)
    team.seat('laherce')
    const exit = new AdventureAutosave(() => {
        const next = team.snapshot(config, [])
        next.version = next.generator = 2
        next.floor = { ...floor, actors: [...floor.actors, { ...host, id:'laherce', name:'laherce', active:true, health:70 }] }
        db.write(saved, next)
    }, message => expect(message).toBe(''))
    exit.request()
    host.active = false
    host.health = 0
    expect(exit.pending).toBe(true)
    expect(db.read()!.floor!.actors[1].active).toBe(true)
    expect(exit.flush()).toBe(true)
    const fallen = db.read()!
    const retry = new AdventureSession(launch, () => db.read())
    retry.resume(fallen, true)
    expect(launch).not.toHaveBeenCalled()
    expect(retry.status).toContain('caído')
    vi.spyOn(retry,'connect').mockImplementation(()=>{})
    retry.resume(fallen,false)
    retry.start()
    expect(launch).not.toHaveBeenCalled()
    expect(db.read()).toEqual(fallen)
})
it("grava a travessia do Saulo companheiro com e sem o contato salvo e recusa cada campo inválido", () => {
    const map = generate(config),
        layout = economyLayout(map, config),
        geo = new DungeonGeometry(map),
        sight = new DungeonVisibility(geo)
    const position = world(map.room("entrada"))
    const loot = new AdventureLoot(config, catalog)
    const a = new AdventureEconomy(loot, new Map(layout.chests.map((c) => [c.id, c.source])), ["maximus"])
    let raw: string | null = null
    const store = { getItem: () => raw, setItem: (_: string, value: string) => void (raw = value), removeItem: () => void (raw = null) }
    const db = new AdventurePersistence(catalog, store),
        roster = new AdventureRoster()
    roster.seat("maximus").wallet = a.players.get("maximus")!
    const checkpoint = (crossing: Record<string, unknown>) => {
        const next = roster.snapshot(config, [{ name: "saulo", owner: "maximus", serial: 1 }])
        next.version = next.generator = 2
        const actor = { ...position, active: true, health: 70, mana: 1, energy: 2, rage: 3, shield: 0, facing: "down" as const, items: [], protection: 0 }
        next.floor = {
            doors: geo.doors.map((d) => d.elapsed),
            memory: sight.snapshot(),
            encounters: [],
            layout,
            shots: [],
            actors: [
                { ...actor, id: "king", name: "skeleton_king", active: false, actions: { burns: [], freezes: [], hidden: 0, shieldLock: false } },
                { ...actor, id: "maximus", name: "maximus", actions: { burns: [], freezes: [], hidden: 0, shieldLock: false } },
                {
                    ...actor, id: "npc:1", name: "saulo",
                    actions: { burns: [], freezes: [], hidden: 0, shieldLock: false, companion: { state: "Combatendo", leader: "maximus", crossing } },
                } as never,
            ],
            economy: a.snapshot(),
            selection: { revision: 1, serial: 0, roll: 0 },
            expedition: { phase: "explore", channels: [], revision: 0, boss: { index: 0, enraged: false, cooldown: 100 } },
        }
        return next
    }
    const end = { x: position.x + 8, y: position.y }
    // Older checkpoints without the contact record, and the new ones with it, are both accepted.
    db.write(undefined, checkpoint({ end, fleeing: false }))
    const legacy = db.read()!
    expect(legacy.floor!.actors[2].actions.companion?.crossing).toEqual({ end, fleeing: false })
    const valid = checkpoint({ end, fleeing: false, past: 4, passed: true })
    valid.revision = legacy.revision + 1
    db.write(legacy, valid)
    const saved = db.read()!
    expect(saved.floor!.actors[2].actions.companion?.crossing).toEqual({ end, fleeing: false, past: 4, passed: true })
    // Each invalid field is refused on its own, and the stored checkpoint stays as it was.
    for (const bad of [{ past: 0 }, { past: -1 }, { past: Infinity }, { past: "4" }, { passed: "false" }, { passed: 1 }]) {
        const broken = checkpoint({ end, fleeing: false, past: 4, passed: true, ...bad })
        broken.revision = saved.revision + 1
        expect(() => db.write(saved, broken), JSON.stringify(bad)).toThrow()
        expect(db.read()).toEqual(saved)
    }
})
it("restaura vitória sem resolver novamente o prêmio", () => {
    const flow = new AdventureExpedition()
    flow.resume("won", 5)
    expect(flow.bossesDefeated(config.floor)).toBe(config.floor)
    expect(flow.resolve(true, false)).toBeUndefined()
})
