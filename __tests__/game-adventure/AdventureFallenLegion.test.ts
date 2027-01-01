import { it, expect } from "vitest"
import { arena, legion, legionImages } from "../support/legionArena"
import { tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { characterDetails } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"

it("republishes the guest's Legion preview when only external shielding changes the grant", () => {
    const { u } = arena()
    u.attributes.power.subtotal += u.maxHealth
    const guest = "guest"
    const descriptions: string[] = []
    const host = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        party: [{ unit: u, encounter: { playerId: guest }, controller: { browsing: false }, epoch: 0 }],
        authority: { players: new Map([[guest, { equipped: [] }]]), panels: new Map(), sequences: new Map() },
        sent: new Map(), interval: 0, config: { floor: 1 },
        gear: { temporary: () => [] }, world: { sync() {} },
        session: {
            lobby: { find: () => ({ online: true }) },
            send(kind: string, data: { details: { description: string } }, _fast: boolean, to: string) {
                expect([kind, to]).toEqual(["economy-state", guest])
                descriptions.push(structuredClone(data).details.description)
            },
        },
    }) as AdventureEconomyReplication
    host.sync(guest)
    expect(descriptions[0]).toContain(`${u.maxHealth} de proteção]`)
    u.gainShield(30)
    host.tick(1000)
    expect(descriptions[1]).toContain(`${u.maxHealth - 30} de proteção]`)
    u.loseShield(30)
    host.tick(1000)
    expect(descriptions[2]).toBe(descriptions[0])
    host.tick(1000)
    expect(descriptions).toHaveLength(3)
    u.attributes.power.subtotal -= u.maxHealth
    host.tick(1000)
    expect(descriptions).toHaveLength(4)
    u.gainShield(1)
    host.tick(1000)
    expect(descriptions).toHaveLength(4)
})

it("shows the first pair near the top of the dungeon without movement or a target", () => {
    const { u, scene, cast, l } = arena()
    Object.defineProperty(scene, "usesBoard", { value: false })
    const { visible } = legionImages(scene)
    let aim = { x: 0, y: -1 }
    let fog = false
    scene.legionSight = p => !fog || p.y < u.y
    const controller = new AdventureController(u, new AdventureEncounter("floor", "hero"), [])
    controller.legionAim = () => aim
    u.control = controller
    u.setPosition(200, tile)
    u.updateDepth()
    u.target = undefined
    cast()
    expect(l.state?.age).toBe(0)
    expect(visible("guard")).toHaveLength(2)
    for (const guard of visible("guard")) {
        expect(guard.depth).toBeGreaterThan(-1)
        expect(guard.depth).toBeCloseTo((guard.y + 9) / tile - 0.5)
        expect(guard.alpha).toBeGreaterThan(0)
    }
    aim = { x: 1, y: 0 }
    l.tick(16)
    const pair = visible("guard")
    expect(pair).toHaveLength(2)
    expect(pair[1].depth - pair[0].depth).toBeCloseTo((pair[1].y - pair[0].y) / tile)
    fog = true
    l.tick(16)
    expect(visible("guard")).toHaveLength(1)
    fog = false
    l.tick(16)
    expect(visible("guard")).toEqual(pair)
    expect([u.x, u.y]).toEqual([200, tile])
})
it("keeps a companion's ranks inside a narrow corridor and clips spears at a closed door", () => {
    const { u, t, scene, cast, l } = arena()
    Object.defineProperty(scene, "usesBoard", { value: false })
    const { visible } = legionImages(scene)
    const left = u.x - tile / 2, right = u.x + tile / 2
    const door = { x: left, y: u.y - tile / 2 - tile, width: tile, height: tile, id: "door" }
    const walls = [left - tile, right].map(x => ({ x, y: 0, width: tile, height: tile * 8 }))
    const nav = { geo: { nearby: () => [...walls, door] } } as unknown as DungeonNavigation
    u.control = new AdventureCompanion(u, new AdventureEncounter("floor", "npc"), nav, 0)
    t.setPosition(u.x, u.y - tile / 2)
    u.attributes.power.subtotal += u.baseAbilityPower
    cast()
    expect(l.state?.angle).toBeCloseTo(-Math.PI / 2)
    const guards = visible("guard")
    expect(guards.length).toBeGreaterThan(2)
    for (const g of guards) {
        expect(g.x).toBeGreaterThan(left)
        expect(g.x).toBeLessThan(right)
        expect(g.depth).toBeGreaterThan(-1)
    }
    const spears = visible("spear")
    expect(spears).toHaveLength(guards.length)
    const closed = spears[0].y
    door.y -= tile
    l.tick(16)
    expect(visible("spear")[0].y).toBeLessThan(closed)
})

it("uses continuous aim, falls back to the target, locks on order and survives a freeze after launch", () => {
    const { u, t, l, hit, cast } = arena()
    cast()
    let manual = true
    Object.assign(u, { control: { legionAim: () => (manual ? { x: -1, y: -1 } : undefined), clearLine: () => true } })
    l.tick(10)
    expect(l.state?.angle).toBeCloseTo((-3 * Math.PI) / 4)
    expect(characterDetails(u).active).toBe(true)
    manual = false
    l.tick(10)
    const angle = l.state!.angle
    expect(angle).toBeGreaterThan(0)
    hit()
    t.setPosition(50, 50)
    l.tick(legion.prepare)
    expect(l.state?.angle).toBe(angle)
    u.frozen = true
    l.tick(legion.advance)
    expect(characterDetails(u).active).toBe(false)
})
