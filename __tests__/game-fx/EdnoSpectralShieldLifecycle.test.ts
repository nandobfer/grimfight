import { ednoArena } from "../support/ednoArena"
import Phaser from "phaser"
import { afterEach, expect, it } from "vitest"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { EventBus } from "../../src/game/tools/EventBus"
import {
    EDNO_AEGIS_DURATION_MS as duration,
    EDNO_DIE_FACES,
    EDNO_SHIELD_WIDTH,
    EDNO_SHIELD_BULGE,
    EDNO_SHIELD_STACK_OFFSET as gap,
    EDNO_SHIELD_FRONT_DISTANCE as front,
} from "../../src/game/creature/classes/EdnoAegis"

afterEach(() => EventBus.emit("gamestate", "idle"))

it.each(["right", "down", "left", "up"] as const)("fixes the %s stack and its single zone on cast", (facing) => {
    const angle = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[facing]
    const dx = Math.round(Math.cos(angle)),
        dy = Math.round(Math.sin(angle))
    Object.assign(Phaser.Math, { RND: new Phaser.Math.RandomDataGenerator(["guard"]) })
    const state = Phaser.Math.RND.state()
    for (let count = 1; count <= EDNO_DIE_FACES; count++) {
        const a = ednoArena(count, facing)
        expect(a.zones).toHaveLength(1)
        const length = (count - 1) * gap
        const [zone] = a.zones
        expect(zone).toMatchObject({
            x: 200 + dx * (front + length / 2),
            y: 200 + dy * (front + length / 2),
            width: dx ? EDNO_SHIELD_BULGE + length : EDNO_SHIELD_WIDTH,
            height: dy ? EDNO_SHIELD_BULGE + length : EDNO_SHIELD_WIDTH,
        })
        a.owner.setPosition(30, 400)
        a.events.emit("update", 0, 1)
        expect(a.pieces).toHaveLength(count)
        expect(new Set(a.pieces.map((p) => p.frame.name)).size).toBe(count)
        a.pieces.forEach((p, i) => {
            expect(p.body).toBeNull()
            expect(p.x).toBe(200 + dx * (front + i * gap))
            expect(p.y).toBe(200 + dy * (front + i * gap))
            expect(Math.cos(p.rotation)).toBeCloseTo(dx)
            expect(Math.sin(p.rotation)).toBeCloseTo(dy)
            if (i) expect(p.depth).toBeGreaterThan(a.pieces[i - 1].depth)
        })
        a.dispose()
        a.shield.cleanup()
        expect(a.ended).toHaveBeenCalledOnce()
        expect(a.live()).toEqual(a.baseline)
        expect(a.pieces.every((p) => !p.active)).toBe(true)
    }
    expect(Phaser.Math.RND.state()).toBe(state)
})

it("expires on combat time after death and visual interruption, leaving just the last impact", () => {
    const a = ednoArena(3, "right")
    const clock = new CombatClock()
    Object.assign(a.scene, { combatClock: clock })
    const tick = (dt: number) => {
        clock.advance(dt)
        a.events.emit("update", 0, dt)
    }
    a.pieces[0].destroy()
    a.pieces[1].setActive(false)
    a.pieces[2].stop()
    a.owner.emit("died")
    a.owner.destroy()
    tick(duration / 2)
    tick(0)
    clock.setSpeed(2)
    tick(duration / 4 - 1)
    expect(a.ended).not.toHaveBeenCalled()
    const shot = a.fire()
    for (let i = 0; shot.active && i < 20; i++) a.step()
    expect(shot.active).toBe(false)
    expect(a.pieces).toHaveLength(4)
    const last = a.pieces.at(-1)!
    tick(duration / 8)
    expect(a.ended).toHaveBeenCalledOnce()
    expect(a.zones[0].active).toBe(false)
    expect(last.active).toBe(true)
    last.stop()
    expect(a.live()).toEqual(a.baseline)
})

it.each(["gamestate", "dispose"])("cleans simultaneous contacts on %s", (reason) => {
    const a = ednoArena(2, "right")
    a.fire(a.enemy, 160)
    a.fire(a.enemy, 235)
    for (let i = 0; i < 12; i++) a.step()
    expect(a.onHitFx).toHaveBeenCalledTimes(2)
    if (reason === "gamestate") EventBus.emit("gamestate", "idle")
    else a.dispose()
    expect(a.pieces.every((p) => !p.active)).toBe(true)
    expect(a.live()).toEqual(a.baseline)
    a.dispose()
    expect(a.ended).toHaveBeenCalledOnce()
})
