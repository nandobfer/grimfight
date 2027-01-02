import { it, expect, vi } from "vitest"
import { eclipseArena, setup } from "../support/lunaArena"
import { LunaProtection } from "../../src/game/creature/classes/luna/LunaProtection"
import { ECLIPSE_SHIELD_DURATION_MS as duration } from "../../src/game/creature/classes/luna/LunaAspects"
import { AdventureReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AdventureFallenLegion } from "../../src/game/systems/Adventure/Multiplayer/AdventureFallenLegion"
import { AdventureUrielEffects } from "../../src/game/systems/Adventure/Multiplayer/AdventureUrielEffects"
import { AdventureSilk } from "../../src/game/systems/Adventure/Multiplayer/AdventureSilk"
import { AdventureProtocol } from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import { version } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { writeFileSync } from "node:fs"
import { CreatureHud } from "../../src/game/creature/components/CreatureHud"
import { LunarArrow } from "../../src/game/objects/Projectile/LunarArrow"
import { Game } from "../../src/game/scenes/Game"
import { HolyHit } from "../../src/game/fx/HolyHit"
import { FxSprite } from "../../src/game/fx/FxSprite"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { EventBus } from "../../src/game/tools/EventBus"
import { getMaxListeners, setMaxListeners } from "node:events"
import { Luna } from "../../src/game/creature/classes/Luna"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { gear } from "../../src/game/systems/Audio/ArtifactAudioCatalog"

it.each(["front", "back"] as const)("keeps the %s resource hidden on consecutive dead frames", (stance) => {
    const { scene, u } = setup(stance)
    u.hud = new CreatureHud(u)
    const visible = vi.spyOn(u.hud["resourceBar"], "setVisible")
    Object.assign(u, { texture: { has: () => true }, visible: true })
    const guest = Object.assign(Object.create(AdventureReplication.prototype), {
        game: scene,
        actors: [u],
        legions: new AdventureFallenLegion(),
        silk: new AdventureSilk(),
        solar: new AdventureUrielEffects([u]),
        party: [{ encounter: { playerId: "guest" } }],
        session: { host: false, id: "guest" },
        economy: {},
        observed: new Set(),
        targets: new Map(),
        sight: { geo: { applyDoors: vi.fn() } },
        reconcile: vi.fn(),
        combat: { apply: vi.fn(), reconcile: vi.fn() },
    })
    for (const alive of [true, false, false]) {
        visible.mockClear()
        guest.applyWorld({
            actors: [[0, 100, 100, alive ? 10 : 0, 0, 0, "idle", 0, alive, -1, false, 0, u.facing, u.maxHealth, u.maxMana, 1]],
        })
        expect(visible).toHaveBeenLastCalledWith(alive)
    }
})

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
        legions: new AdventureFallenLegion(),
        silk: new AdventureSilk(),
        solar: new AdventureUrielEffects([u]),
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

it("sends overlapping volleys through the fast frame and reconstructs trails locally", () => {
    const { scene, u, overlaps, t, resolveProjectiles, addPlayer } = setup("middle")
    const ally = addPlayer(new Luna(scene, "ally"), 120, 100)
    Object.assign(ally, { frame: { name: "idle" }, visible: true, maxHealth: 1000000, health: 1 })
    u.equipItem(ItemRegistry.create("hextechgunblade", scene), true)
    u.refreshStats()
    u.target = t
    const fx = new Set<Phaser.GameObjects.Sprite>()
    Object.assign(scene, {
        audioDirector: undefined,
        visualEmitter: undefined,
        camera: { id: 1 },
        perRoundFx: { add: (o: Phaser.GameObjects.Sprite) => fx.add(o), getChildren: () => [...fx] },
    })
    Object.assign(u, { frame: { name: "idle" } })
    u.addStatValue("abilityPower", 10000 - u.abilityPower)
    t.health = 100000
    t.x = 350
    u.landAttack()
    scene.events.emit("update", 0, 50)
    u.landAttack()
    scene.events.emit("update", 500, 450)
    const projectiles = [...new Set(overlaps.map((o) => o.projectile))].filter((s): s is LunarArrow => s instanceof LunarArrow)
    expect(projectiles).toHaveLength(404)
    const sprites = vi.spyOn(scene.add, "sprite")
    for (let i = 0; i < 4; i++) {
        for (const s of projectiles) s.setPosition(s.x + 12, s.y)
        scene.events.emit("postupdate")
    }
    expect(sprites).toHaveBeenCalledTimes(402 * 3)
    for (const call of sprites.mock.results) Object.assign(call.value, { texture: { key: "luna-trail" }, frame: { name: "luna-trail-0" } })
    for (const s of projectiles)
        Object.assign(s, { flipX: false, flipY: false, texture: { key: s.sprite }, frame: { name: `${s.sprite}-0` } })
    const textures = scene.textures
    Object.assign(scene, { textures: { exists: () => true, get: () => ({ has: () => true }) } })
    const targets = new Map()
    const actors = [u, t, ally]
    const events = new AdventureCombatEvents(scene, { host: false } as never, actors, targets, vi.fn())
    // Count both channels, including every control fragment, inside the same one-second window.
    const wire = new AdventureProtocol()
    const received: { kind: string; data?: unknown }[] = []
    const sizes: number[] = []
    const send = vi.fn((kind: string, data: unknown, fast = false) => {
        wire.encode({ kind, data, v: version, attempt: "1", room: "test" }, fast, (text) => {
            sizes.push(text.length)
            if (text.length > 60000 || sizes.length > 400) throw Error("WebRTC channel limit")
            const packet = wire.decode(text, fast)
            if (packet) received.push(packet)
        })
    })
    Object.assign(scene, { children: { list: projectiles } })
    Object.assign(t, { frame: { name: "idle" }, control: {}, visible: true })
    const publisher = new AdventureCombatEvents(scene, { host: true, send } as never, actors, new Map(), vi.fn())
    const host = Object.assign(Object.create(AdventureReplication.prototype), {
        game: scene,
        actors,
        legions: new AdventureFallenLegion(),
        silk: new AdventureSilk(),
        solar: new AdventureUrielEffects(actors),
        party: [{}],
        extras: new Map(),
        combat: publisher,
        tick: 0,
        sight: { geo: { doors: [] } },
        session: { send },
        economy: {},
        special: { capture: vi.fn() },
        forest: { capture: vi.fn() },
        fire: { capture: vi.fn() },
    })
    host.snapshot(false)
    const [kind, data, fast] = send.mock.calls[0] as [string, { actors: unknown[]; shots: ReturnType<typeof events.capture> }, boolean]
    expect(fast).toBe(true)
    const shots = data.shots as ReturnType<typeof events.capture>
    expect(shots).toHaveLength(projectiles.length)
    const protocol = new AdventureProtocol()
    const parts: string[] = []
    protocol.encode({ v: version, attempt: "1", room: "test", kind, data }, fast, (s) => parts.push(s))
    expect(parts).toHaveLength(1)
    expect(parts[0].length).toBeLessThanOrEqual(60000)
    const restored = protocol.decode(parts[0], fast)!.data as typeof data
    expect(restored.shots).toHaveLength(shots.length)
    expect(restored.actors).toHaveLength(actors.length)
    const reliable: string[] = []
    protocol.encode({ v: version, attempt: "1", room: "test", kind, data }, false, (s) => reliable.push(s))
    expect(reliable.length).toBeGreaterThan(1)
    expect(reliable.map((s) => protocol.decode(s, false)).at(-1)?.data).toEqual(restored)
    const enlarged = {
        ...data,
        shots: Array.from({ length: 6 }, (_, i) => shots.map(([id, ...rest]) => [id + i * shots.length, ...rest])).flat(),
    }
    const overflow: string[] = []
    protocol.encode({ v: version, attempt: "1", room: "test", kind, data: enlarged }, fast, (s) => overflow.push(s))
    expect(overflow).toHaveLength(1)
    expect(overflow[0].length).toBeLessThanOrEqual(60000)
    const sampled = protocol.decode(overflow[0], fast)!.data as typeof enlarged
    expect(sampled.actors).toEqual(restored.actors)
    expect(sampled.shots.length).toBeGreaterThan(0)
    expect(sampled.shots.length).toBeLessThan(enlarged.shots.length)
    sprites.mockClear()
    const before = scene.events.listenerCount("postupdate")
    events.apply(restored.shots)
    events.apply(restored.shots)
    expect(sprites).toHaveBeenCalledTimes(shots.length)
    expect(targets.size).toBe(shots.length)
    scene.events.emit("postupdate")
    expect(sprites).toHaveBeenCalledTimes(shots.length + 402 * 3)
    const links = sprites.mock.results.slice(shots.length).map((r) => r.value)
    for (const sprite of targets.keys()) {
        sprite.x += 12
        sprite.setDepth(33)
    }
    scene.events.emit("postupdate")
    expect(links.filter((s) => s.visible)).toHaveLength(402)
    const first = [...targets.keys()][restored.shots.findIndex((row: unknown[]) => row[1] === "luna-arcane")]
    expect([links[0].x, links[0].y, links[0].depth]).toEqual([first.x - 6, first.y, first.depth - 1])
    expect(links[0].scaleX * links[0].width * 0.9).toBeCloseTo(12)
    expect(sprites).toHaveBeenCalledTimes(shots.length + links.length)
    events.apply([])
    expect(targets.size).toBe(0)
    expect(links.every((s) => !s.active)).toBe(true)
    expect(scene.events.listenerCount("postupdate")).toBe(before)
    const hits = vi.spyOn(t, "takeDamage")
    const lights = new Map()
    Object.assign(scene, {
        textures,
        onHitFx: Game.prototype.onHitFx,
        visualEmitter: {
            emitLight: (sprite: unknown, params: unknown) => lights.set(sprite, { params, elapsed: 12 }),
            emissionOf: (sprite: unknown) => lights.get(sprite),
        },
        audioDirector: {
            emit: (cue: string, point: { x: number; y: number }, actor: unknown, volley: boolean, victim: unknown, occurrence?: number) =>
                scene.events.emit("adventure-action", actor, cue, { x: point.x, y: point.y }, volley, victim, occurrence),
        },
    })
    vi.spyOn(t, "onNormalHit").mockImplementation(() => {})
    const contacts: FxSprite[] = []
    Object.assign(scene.add, {
        existing: (sprite: FxSprite) => {
            if (sprite instanceof FxSprite) contacts.push(sprite)
            return sprite
        },
    })
    const hp = t.health
    u.health = u.maxHealth / 2
    u.lifesteal = 1
    const allyBefore = ally.health
    const heals = vi.spyOn(ally, "heal")
    const extras: number[] = []
    ally.on("healed", (amount: number) => {
        if (LunarArrow.resolving(t, u)) extras.push(amount)
    })
    // The Node stub gets one round listener per simultaneous impact FX.
    const limit = getMaxListeners(EventBus)
    const listeners = EventBus.listenerCount("gamestate")
    try {
        setMaxListeners(limit + 2 * projectiles.length, EventBus)
        resolveProjectiles()
        expect(contacts.filter((s) => s instanceof HolyHit)).toHaveLength(402)
        for (const s of contacts) {
            Object.assign(s, {
                flipX: false,
                flipY: false,
                texture: { key: s.sprite },
                frame: { name: s instanceof HolyHit ? "holy-hit-0" : "luna-impact-0" },
            })
            publisher["add"](s)
        }
        host.snapshot(false)
        const impactFrame = received.filter((p) => p.kind === "frame").at(-1)!.data as typeof data
        expect(impactFrame.shots.filter((s) => s[1] === "fx-holyhit" && s[14]?.elapsed === 12)).toHaveLength(402)
        expect(impactFrame.shots.filter((s) => s[1] === "luna-impact")).toHaveLength(404)
        // Place another hero's Holy hit between sampled positions in an oversized frame.
        const foreign = new HolyHit(scene, 411.11, 222.22)
        Object.assign(foreign, {
            flipX: false, flipY: false, texture: { key: foreign.sprite }, frame: { name: "holy-hit-0" },
        })
        publisher["add"](foreign)
        const captured = publisher.capture()
        const external = captured.find(s => s[3] === foreign.x)!
        const mixed = captured.filter(s => s !== external)
        mixed.splice(1, 0, external)
        const frames: string[] = []
        const busy = { shots: mixed, padding: "x".repeat(40000) }
        wire.encode({ v: version, attempt: "1", room: "test", kind, data: busy }, true, text => frames.push(text))
        expect(frames).toHaveLength(1)
        const decoded = wire.decode(frames[0], true)!.data as typeof data
        expect(decoded.shots.length).toBeLessThan(mixed.length)
        expect(decoded.shots.find(s => s[0] === external[0])).toEqual(external)
        Object.assign(scene, { textures: { exists: () => true, get: () => ({ has: () => true }) } })
        events.apply(decoded.shots)
        expect([...targets.values()]).toContainEqual({ x: foreign.x, y: foreign.y })
        events.apply([])
        Object.assign(scene, { textures })
        const controls = received.filter((p) => p.kind === "combat")
        expect(controls.length).toBeGreaterThan(0)
        expect(controls.length).toBeLessThan(16)
        const batch = controls.find((p) => Array.isArray(p.data))!
        expect(batch.data).toEqual(expect.arrayContaining([expect.objectContaining({ event: "holyTouch" })]))
        expect(batch.data).toEqual(expect.arrayContaining([expect.objectContaining({ event: "drain" })]))
        const sound = Object.keys(gear).indexOf("hextechgunblade")
        const notices = (batch.data as { sound?: number }[]).filter((row) => row.sound === sound)
        expect(notices).toEqual([expect.objectContaining({ index: 0, victim: actors.indexOf(ally), occurrence: expect.any(Number) })])
        expect(controls.filter((p) => !Array.isArray(p.data) && (p.data as { sound?: number }).sound === sound)).toHaveLength(2)
        expect(extras).toHaveLength(402)
        expect(extras.every((amount) => amount > 0)).toBe(true)
        expect(heals).toHaveBeenCalledTimes(projectiles.length)
        expect(ally.health - allyBefore).toBeCloseTo(heals.mock.calls.reduce((sum, [amount]) => sum + amount, 0))
        expect(impactFrame.actors[actors.indexOf(ally)]).toMatchObject({ 3: ally.health })
        const holy = hits.mock.results.reduce((total, r, i) => total + (hits.mock.calls[i][5] === "Aljava Celestial" ? r.value : 0), 0)
        expect(holy).toBeGreaterThan(0)
        expect(hp - t.health).toBeCloseTo(hits.mock.results.reduce((total, r) => total + r.value, 0))
        vi.mocked(showDamageText).mockClear()
        events.receive(batch.data)
        events.receive(batch.data)
        expect(vi.mocked(showDamageText).mock.calls.map((c) => c[3])).toEqual([Math.round(holy)])
        publisher.dispose()
        EventBus.emit("gamestate", "idle")
        expect(EventBus.listenerCount("gamestate")).toBeLessThanOrEqual(listeners)
    } finally {
        setMaxListeners(limit, EventBus)
    }
    expect(hits.mock.calls.filter((c) => c[5] === "Aljava Celestial")).toHaveLength(402)
    if (process.env.LUNA_EVIDENCE)
        writeFileSync(
            "docs/evidence/gri-265/replica.json",
            JSON.stringify(
                {
                    run: process.env.LUNA_EVIDENCE,
                    shots: shots.length,
                    fast,
                    trails: links.length,
                    holyHits: hits.mock.calls.filter((c) => c[5] === "Aljava Celestial").length,
                    bytes: new TextEncoder().encode(parts.join("")).length,
                    parts: parts.length,
                    messages: sizes.length,
                    impactFrameChars: sizes.at(-1),
                    holyFx: impactFrame.shots.filter(s => s[1] === "fx-holyhit").length,
                    quiverHeals: extras.length,
                    quiverHealthRestored: extras.reduce((sum, amount) => sum + amount, 0),
                },
                null,
                2,
            ) + "\n",
        )
})
