import { it, expect, vi } from "vitest"
import { eclipseArena, setup } from "../support/lunaArena"
import { LunaProtection } from "../../src/game/creature/classes/luna/LunaProtection"
import { ECLIPSE_SHIELD_DURATION_MS as duration } from "../../src/game/creature/classes/luna/LunaAspects"
import { AdventureReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AdventureProtocol } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { version } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { writeFileSync } from "node:fs"

it("sends the remaining external shield and drops the expired sphere in the next frame", () => {
    const { scene, u, cast, advance } = eclipseArena()
    u.gainShield(12)
    const granted = cast()
    const fx = LunaProtection.live.get(u)!
    Object.assign(fx, { texture: { key: fx.sprite }, frame: { name: "luna-shield-0" } })
    Object.assign(u, { frame: { name: "idle" } })
    Object.assign(scene, { audioDirector: undefined, visualEmitter: undefined, camera: { id: 1 }, perRoundFx: { getChildren: () => [fx] } })
    const combat = new AdventureCombatEvents(scene, { host: false } as never, [u], new Map(), vi.fn())
    const send = vi.fn()
    const host = Object.assign(Object.create(AdventureReplication.prototype), {
        game: scene,
        actors: [u],
        party: [{}],
        extras: new Map(),
        combat,
        tick: 0,
        sight: { geo: { doors: [] } },
        session: { send },
        economy: {},
        special: { capture: vi.fn() },
        forest: { capture: vi.fn() },
        fire: { capture: vi.fn() },
    })
    host.snapshot(false)
    advance(duration)
    host.snapshot(false)
    const [before, after] = send.mock.calls.map(([, frame]) => frame)
    expect(before.actors[0][4]).toBe(12 + granted)
    expect(before.shots[0][1]).toBe("luna-shield")
    expect(after.actors[0][4]).toBe(12)
    expect(after.shots).toEqual([])
})

it("serializes two overlapping volleys; repeated frames only reposition existing sprites", () => {
    const { scene, u, overlaps } = setup("middle")
    u.addStatValue("abilityPower", 500 - u.abilityPower)
    u.landAttack()
    scene.events.emit("update", 0, 250)
    u.landAttack()
    const projectiles = [...new Set(overlaps.map((o) => o.projectile))]
    expect(projectiles).toHaveLength(24)
    for (const s of projectiles)
        Object.assign(s, { flipX: false, flipY: false, texture: { key: s.sprite }, frame: { name: `${s.sprite}-0` } })
    Object.assign(scene, { textures: { exists: () => true, get: () => ({ has: () => true }) } })
    Object.assign(scene, { visualEmitter: undefined, camera: { id: 1 }, perRoundFx: { getChildren: () => projectiles } })
    const targets = new Map()
    const events = new AdventureCombatEvents(scene, { host: false } as never, [u], targets, vi.fn())
    const shots = events.capture(true)
    expect(shots).toHaveLength(projectiles.length)
    const protocol = new AdventureProtocol()
    const parts: string[] = []
    protocol.encode({ v: version, attempt: "1", room: "test", kind: "frame", data: shots }, false, (s) => parts.push(s))
    expect(parts.length).toBeGreaterThan(0)
    expect(parts.join("").length).toBeLessThan(AdventureProtocol.limit)
    const restored = parts.map((s) => protocol.decode(s, false)).at(-1)
    expect(restored?.data).toEqual(shots)
    const create = vi.spyOn(scene.add, "sprite")
    events.apply(restored!.data as typeof shots)
    events.apply(shots)
    expect(create).toHaveBeenCalledTimes(shots.length)
    expect(targets.size).toBe(shots.length)
    events.apply([])
    expect(targets.size).toBe(0)
    if (process.env.LUNA_EVIDENCE)
        writeFileSync(
            "docs/evidence/gri-265/replica.json",
            JSON.stringify(
                {
                    run: process.env.LUNA_EVIDENCE,
                    shots: shots.length,
                    bytes: new TextEncoder().encode(parts.join("")).length,
                    parts: parts.length,
                },
                null,
                2,
            ) + "\n",
        )
})
