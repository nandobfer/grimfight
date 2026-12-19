import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { expect, it } from "vitest"
import { FeralThreatFx } from "../../src/game/fx/FeralThreatFx"
import { EventBus } from "../../src/game/tools/EventBus"

it.each(["shutdown", "idle", "animationstop", "destroy"])("tracks a teleported owner and detaches on %s", (end) => {
    const { hero, scene } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    hero.setPosition(45, 10).setDepth(4)
    const sprite = FeralThreatFx.play(hero)
    expect(sprite).toMatchObject({ x: 45, y: 10 - 18 * hero.scaleX, depth: 7 })
    hero.setPosition(110, 200).setDepth(8).setScale(2)
    events.emit("postupdate")
    expect(sprite).toMatchObject({ x: 110, y: 164, depth: 11, scaleX: 2 })
    if (end === "shutdown") events.emit(end)
    else if (end === "idle") EventBus.emit("gamestate", "idle")
    else if (end === "destroy") sprite.destroy()
    else sprite.emit(end)
    expect(sprite.active).toBe(false)
    expect(hero.scaleX).toBe(2)
    expect(events.eventNames()).toEqual([])
})
