import { solarArena } from "../support/solarArena"
import { it, expect, vi } from "vitest"
import { EventEmitter } from "node:events"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { heroCue, needsRecipient, heroContacts } from "../../src/game/systems/Audio/HeroAbilityAudioCatalog"
import { slamMs, sealPeriod, sealTicks } from "../../src/game/creature/classes/UrielRules"

it("plays the last seal pulse once on host and guest at the visible edge when the center is hidden", () => {
    const { scene, hero, victim, enemy, fill, tick } = solarArena()
    const edge = enemy(hero.x + hero.radius * 2 * scene.grid.cellW, hero.y)
    const actors = [hero, victim, edge]
    actors.forEach(u => u.visible = true)
    Object.assign(scene, { floor: 4, game: { events: new EventEmitter() }, sound: undefined, children: { list: [] } })
    const send = vi.fn()
    const host = new AdventureCombatEvents(scene, { host: true, send } as unknown as AdventureSession, actors, new Map(), vi.fn())
    const guest = new AdventureCombatEvents(scene, { host: false } as AdventureSession, actors, new Map(), vi.fn())
    const director = new AudioDirector(scene, { hero, focus: () => hero, sees: p => p.x >= hero.x - 2 * scene.grid.cellW })
    const play = vi.spyOn(director, "play")
    try {
        scene.audioDirector = director
        fill()
        tick(slamMs)
        tick(sealPeriod * (sealTicks - 1))
        const seal = hero.solar.seals[0]
        hero.teleportTo(edge.x + 2 * scene.grid.cellW, edge.y)
        victim.visible = false
        expect(director.canHear(hero, seal)).toBe(false)
        expect(director.canHear(hero, edge)).toBe(true)
        const hp = edge.health
        send.mockClear()
        play.mockClear()
        tick(sealPeriod)
        expect(edge.health).toBeLessThan(hp)
        expect(hero.solar.seals).toHaveLength(0)
        const packets = send.mock.calls.filter(([, p]) => p.event === "solarSeal")
        expect(packets).toHaveLength(1)
        const packet = packets[0][1]
        const point = { x: edge.x, y: edge.y }
        expect(packet).toMatchObject({ point, victim: 2, recipients: [2] })
        const checkPlayback = () => {
            const calls = play.mock.calls.filter(([key]) => key === "solarSeal")
            expect(calls).toHaveLength(1)
            expect(calls[0][1]).toEqual(point)
            expect(calls[0][4]?.victim).toBe(edge)
        }
        checkPlayback()
        play.mockClear()
        guest.revealAudio(packet.world, new Set([hero, edge]))
        guest.receive(packet)
        guest.receive(packet)
        checkPlayback()
    } finally {
        director.dispose()
        guest.dispose()
        host.dispose()
    }
})

it("sends grouped area sounds when the first victim is hidden", () => {
    const { scene, hero, victim, enemy, fill, tick } = solarArena()
    const visible = enemy()
    hero.visible = visible.visible = true
    victim.visible = false
    Object.assign(scene, { floor: 4, game: { events: new EventEmitter() }, sound: undefined, children: { list: [] } })
    const send = vi.fn()
    const host = new AdventureCombatEvents(scene, { host: true, send } as unknown as AdventureSession, [hero,victim,visible], new Map(), vi.fn())
    const director = new AudioDirector(scene, { hero, focus: () => hero, sees: p => p !== victim })
    try {
        scene.audioDirector = director
        fill()
        tick(slamMs)
        tick(sealPeriod)
        for (const key of ["solarWings", "solarStrike", "solarWave", "solarSeal"]) {
            const packets = send.mock.calls.filter(([, p]) => p.event === key)
            expect(packets, key).toHaveLength(1)
            expect(packets[0][1].victim).toBe(needsRecipient(key) ? 2 : undefined)
        }
        expect(visible.health).toBeLessThan(visible.maxHealth)
    } finally {
        director.dispose()
        host.dispose()
    }
})
it("binds the multiplayer cues to Uriel and requires victims on contact", () => {
    for (const k of ["solarContact", "solarSwing", "solarWings", "solarHeat", "solarSeal"]) {
        expect(heroCue(k)?.hero).toBe("uriel")
        expect(needsRecipient(k)).toBe(true)
    }
    expect(heroContacts.has("solarContact")).toBe(true)
})
it("transports the threatened group and rejects an unrelated floor or missing victim", () => {
    const { scene, hero, victim, enemy, fill } = solarArena()
    const actors = [hero, victim, enemy()]
    actors.forEach((u) => (u.visible = true))
    Object.assign(scene, { floor: 4, game: { events: new EventEmitter() }, sound: undefined, children: { list: [] } })
    const send = vi.fn(),
        play = vi.fn()
    const host = new AdventureCombatEvents(scene, { host: true, send } as unknown as AdventureSession, actors, new Map(), vi.fn())
    const guest = new AdventureCombatEvents(scene, { host: false } as AdventureSession, actors, new Map(), vi.fn())
    const director = new AudioDirector(scene, { hero, focus: () => hero, sees: () => true })
    try {
        scene.audioDirector = director
        fill()
        const e = send.mock.calls.find(([, p]) => p.event === "solarWings")?.[1]
        expect(e).toMatchObject({ floor: 4, index: 0, victim: 1, recipients: [1, 2] })
        Object.assign(scene, { audioDirector: { hero, play, canHear: () => true } })
        guest.revealAudio(1, new Set(actors))
        guest.receive(e)
        guest.receive({ ...e, seq: e.seq + 1, floor: 5 })
        guest.receive({ ...e, seq: e.seq + 2, victim: undefined })
        expect(play).toHaveBeenCalledOnce()
        expect(play.mock.calls[0][4].victim).toBe(victim)
    } finally {
        director.dispose()
        guest.dispose()
        host.dispose()
    }
})
