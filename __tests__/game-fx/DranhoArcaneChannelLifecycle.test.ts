import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { it, expect, vi } from "vitest"
import { Dranho } from "../../src/game/creature/classes/Dranho"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { DRANHO_ALLY_FLOW_REFRESH_MS } from "../../src/game/creature/classes/DranhoChannelFx"
import { DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { EventBus } from "../../src/game/tools/EventBus"

function channel() {
    const { scene, hero, addPlayer, victim, enemy } = natureArena()
    const dranho = addPlayer(new Dranho(scene, "d"))
    const events = new EventEmitter()
    const graphics: Phaser.GameObjects.Graphics[] = []
    const quality = new GraphicsQualityController({
        bus: new EventEmitter(),
        lights: { add: vi.fn(), remove: vi.fn() },
        capabilities: { webgl: false },
    })
    quality.setPreset("high")
    Object.assign(scene, { events, graphicsQuality: quality, perRoundFx: { add: vi.fn(), clear: () => graphics.at(-1)?.destroy() } })
    Object.assign(scene.add, {
        graphics: () => {
            const g = new Phaser.GameObjects.Graphics(scene)
            graphics.push(g)
            return g
        },
    })
    const sprites = vi.spyOn(scene.add, "sprite")
    const parts = (id = "") =>
        sprites.mock.calls.flatMap((args, i) =>
            args[2] === `fx-dranho-${id}` || (!id && String(args[2]).startsWith("fx-dranho-"))
                ? [sprites.mock.results[i].value as Phaser.GameObjects.Sprite]
                : []
        )
    dranho.target = victim
    dranho.setPosition(150, 200)
    hero.setPosition(0, 200)
    victim.setPosition(300, 200)
    const frame = (time: number, delta = 0) => {
        dranho.update(time, delta)
        events.emit("postupdate")
    }
    frame(30)
    return { dranho, victim, hero, enemy, events, scene, graphics, quality, frame, parts, addPlayer }
}

it.each(["idle", "shutdown", "destroy", "refresh", "dispose", "died", "caster", "target"])(
    "releases all pieces once on %s",
    (reason) => {
        const { events, scene, graphics, dranho, victim, parts } = channel()
        const created = parts()
        expect(created.length).toBeGreaterThan(2)
        const cleanup = created.map((p) => vi.spyOn(p, "destroy"))
        expect(events.listenerCount("postupdate")).toBe(1)
        if (reason === "idle") EventBus.emit("gamestate", "idle")
        else if (reason === "refresh") dranho.refreshStats()
        else if (reason === "dispose") scene.disposeRoundResources()
        else if (reason === "caster") dranho.destroy()
        else if (reason === "target") victim.destroy()
        else if (reason === "died") victim.emit("died")
        else events.emit(reason)
        expect(events.listenerCount("postupdate")).toBe(0)
        expect(graphics.every((g) => !g.active)).toBe(true)
        events.emit("postupdate")
        EventBus.emit("gamestate", "idle")
        cleanup.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1))
    }
)

it("moves both flows forward and reuses the pool through quality switches without RNG", () => {
    const { frame, quality, parts, hero, events, victim } = channel()
    const created = parts().length
    const pick = vi.spyOn(Phaser.Math.RND, "pick"),
        random = vi.spyOn(Math, "random")
    const fragment = parts("ally-flow")[0],
        pulse = parts("beam-pulse")[0]
    const start = [fragment.x, pulse.x]
    frame(110)
    expect(fragment.x).toBeGreaterThan(start[0])
    expect(pulse.x).toBeGreaterThan(start[1])
    expect(Math.cos(fragment.rotation)).toBeGreaterThan(0)
    expect(Math.cos(pulse.rotation)).toBeGreaterThan(0)
    for (const preset of ["low", "normal", "high"] as const) {
        quality.setPreset(preset)
        frame(120)
        expect(parts("ally-flow").filter((p) => p.visible)).toHaveLength(quality.profile.dranho.allyFlowParticles)
        expect(parts("arcane-mote").filter((p) => p.visible)).toHaveLength(quality.profile.dranho.orbitMotes)
    }
    expect(parts()).toHaveLength(created)
    hero.active = false
    victim.x += 8
    events.emit("postupdate")
    expect(parts("beam-receiver")[0].x).toBe(victim.x)
    expect(parts("ally-flow").every((p) => !p.visible)).toBe(true)
    expect(pick).not.toHaveBeenCalled()
    expect(random).not.toHaveBeenCalled()
    quality.dispose()
})

it("keeps the surviving ally's curve and crystal phase until the next cache refresh", () => {
    const { dranho, hero, scene, addPlayer, frame, parts, quality, events } = channel()
    addPlayer(new Helyna(scene, "second"), 150, 350)
    hero.addStatValue("abilityPower", 100)
    frame(30 + DRANHO_ALLY_FLOW_REFRESH_MS)
    const refreshes = dranho.allyFlowRefreshCount
    const count = quality.profile.dranho.allyFlowParticles
    const crystals = () => parts("ally-flow").filter((p) => p.visible).map((p) => [p.x, p.y, p.rotation])
    const before = crystals()
    expect(before).toHaveLength(2 * count)
    hero.die()
    events.emit("postupdate")
    expect(dranho.allyFlowRefreshCount).toBe(refreshes)
    expect(crystals()).toEqual(before.slice(count))
})

it("releases only the FX when physics moves the victim beyond range before postupdate", () => {
    const { dranho, victim, events, graphics, parts, frame } = channel()
    const edge = dranho.x + dranho.calculateAttackRange()
    const hit = vi.spyOn(victim, "takeDamage")
    victim.setPosition(edge, dranho.y)
    dranho.update(100, DRANHO_CHANNEL_TICK_MS / 2)
    expect(dranho.isInAttackRange()).toBe(true)
    victim.x = edge + 0.01
    events.emit("postupdate")
    expect(graphics.every((g) => !g.active)).toBe(true)
    expect(parts().every((p) => !p.active)).toBe(true)
    expect(events.listenerCount("postupdate")).toBe(0)
    expect(hit).not.toHaveBeenCalled()
    victim.x = edge
    frame(200, DRANHO_CHANNEL_TICK_MS / 2)
    expect(hit).toHaveBeenCalledTimes(1)
    expect(parts("beam-receiver").filter((p) => p.active).map((p) => p.x)).toEqual([edge])
})

it("detaches the old victim and keeps damage cadence across visual disposal", () => {
    const { frame, parts, dranho, victim, enemy, scene } = channel()
    const previous = parts()
    const next = enemy().setPosition(240, 250)
    dranho.target = next
    frame(100, DRANHO_CHANNEL_TICK_MS / 2)
    victim.emit("died")
    expect(previous.every((p) => !p.active)).toBe(true)
    expect(
        parts("beam-receiver")
            .filter((p) => p.active)
            .map((p) => [p.x, p.y])
    ).toEqual([[next.x, next.y - 18]])
    scene.disposeRoundResources()
    const hit = vi.spyOn(next, "takeDamage")
    frame(200, DRANHO_CHANNEL_TICK_MS / 2)
    expect(hit).toHaveBeenCalledTimes(1)
})

it("returns to the original listener count across repeated channels, including paused frames", () => {
    const { frame, events, parts, dranho, victim } = channel()
    const baseline = EventBus.listenerCount("gamestate")
    for (let i = 0; i < 10; i++) {
        const active = parts().filter((p) => p.active)
        const positions = active.map((p) => [p.x, p.y])
        events.emit("postupdate")
        expect(active.map((p) => [p.x, p.y])).toEqual(positions)
        dranho.refreshStats()
        expect(events.listenerCount("postupdate")).toBe(0)
        expect(active.every((p) => !p.active)).toBe(true)
        dranho.target = victim
        frame(100 + i)
        expect(events.listenerCount("postupdate")).toBe(1)
        expect(EventBus.listenerCount("gamestate")).toBe(baseline)
    }
})
