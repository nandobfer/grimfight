import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { SoritaDiceFx } from "../../src/game/fx/SoritaDiceFx"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { fxTextures } from "../support/fxTextures"

class Display extends EventEmitter {
    active = true
    scale = 1
    alpha = 1
    depth = 0
    constructor(
        public x: number,
        public y: number,
        public list: Display[] = [],
    ) {
        super()
    }
    setOrigin() {
        return this
    }
    setScale(n: number) {
        this.scale = n
        return this
    }
    setAlpha(n: number) {
        this.alpha = n
        return this
    }
    setDepth(n: number) {
        this.depth = n
        return this
    }
    destroy() {
        expect(this.active).toBe(true)
        this.active = false
        for (const child of this.list) child.destroy()
        this.emit("destroy")
    }
}
type Config = { targets: { ms: number }; duration: number; onUpdate: () => void; onComplete: () => void; onStop: () => void }
function fixture() {
    const events = new EventEmitter(),
        anims = new FakeAnimationManager(),
        groups: Display[] = []
    const add = vi.fn((config: Config) => ({ config, stop: vi.fn(config.onStop) }))
    const remove = vi.fn()
    const scene = {
        game: { events: new EventEmitter() },
        roundFlow: { isEnding: false },
        events,
        anims,
        textures: fxTextures,
        grid: { worldToCell: () => ({ row: 4 }) },
        tweens: { add, remove },
        perRoundFx: { add: (group: Display) => groups.push(group) },
        add: {
            sprite: (x: number, y: number, key: string, frame: string) =>
                Object.assign(new Display(x, y), {
                    scene: { anims, textures: fxTextures },
                    key,
                    frame,
                    setFrame(name: string) {
                        this.frame = name
                    },
                }),
            text: (x: number, y: number, text: string, style: { color: string }) => Object.assign(new Display(x, y), { text, style }),
            container: (x: number, y: number, list: Display[]) => new Display(x, y, list),
        },
    }
    const caster = Object.assign(new EventEmitter(), { scene })
    function cast(face: number) {
        new SoritaDiceFx(caster as unknown as Creature, face, 123, 234)
        const group = groups.at(-1)!,
            tween = add.mock.results.at(-1)!.value
        const die = group.list[0] as ReturnType<typeof scene.add.sprite>,
            number = group.list[1] as ReturnType<typeof scene.add.text>
        expect([group.x, group.y, group.depth]).toEqual([123, 234, 6])
        expect(die.key).toBe(`fx-sorita-dice-${face}`)
        expect(die.frame).toBe(`sorita-dice-${face}-0`)
        expect(number.text).toBe(String(face))
        expect(number.style.color === "#ffe9a8").toBe(face === 6)
        expect(number.x).toBeGreaterThan(die.x)
        const sample = (ms: number) => {
            tween.config.targets.ms = ms
            tween.config.onUpdate()
        }
        return { group, die, number, tween, sample }
    }
    return { cast, events, anims, caster, remove, render: scene.game.events, roundFlow: scene.roundFlow }
}

it("immediately releases dice already shown when a later hit ends the round", () => {
    const { cast, events, render, roundFlow } = fixture()
    const { group } = cast(5)
    render.emit("postrender")
    roundFlow.isEnding = true
    events.emit("gamestate", "idle")
    expect(group.active).toBe(false)
    expect(render.listenerCount("postrender")).toBe(0)
})

it.each([1, 2, 3, 4, 5, 6])("isolates the presentation of face %i from gameplay randomness", (face) => {
    const { cast } = fixture()
    const random = vi.spyOn(Math, "random")
    try {
        const a = cast(face),
            b = cast(face)
        expect(a.die).not.toBe(b.die)
        expect(a.number).not.toBe(b.number)
        a.sample(300)
        b.sample(900)
        expect(random).not.toHaveBeenCalled()
    } finally {
        random.mockRestore()
    }
})

it("shares definitions, never instances, and samples the scaled tween once", () => {
    const { cast, anims, events } = fixture()
    const random = vi.spyOn(Math, "random")
    try {
        const a = cast(5),
            b = cast(6),
            c = cast(6)
        expect(anims.createCalls).toBe(2)
        expect(a.tween.config.duration).toBe(1060)
        b.sample(530)
        const frames = fxTextures.get(b.die.key)!.customData.animations.play
        expect(b.die.frame).toBe(frames[Math.floor(frames.length / 2)])
        expect(b.group.alpha).toBe(1)
        expect(c.die.frame).not.toBe(b.die.frame)
        b.sample(530)
        expect(b.group.y).toBe(234)
        b.sample(980)
        expect(b.group.y).toBeLessThan(234)
        expect(b.group.alpha).toBeLessThan(1)
        b.tween.config.onComplete()
        expect([a.group.active, b.group.active, c.group.active]).toEqual([true, false, true])
        events.emit("gamestate", "idle")
        expect(random).not.toHaveBeenCalled()
    } finally {
        random.mockRestore()
    }
})

it.each(["complete", "stop", "sprite", "container", "died", "destroy", "idle", "shutdown"])("releases every resource once on %s", (reason) => {
    const { cast, caster, events, remove, render } = fixture()
    for (const [index, time] of [60, 480, 910].entries()) {
        const { group, tween, die, number, sample } = cast(6)
        sample(time)
        switch (reason) {
            case "complete":
                tween.config.onComplete()
                break
            case "stop":
                tween.config.onStop()
                break
            case "sprite":
                group.list.shift()
                die.destroy()
                break
            case "container":
                group.destroy()
                break
            case "idle":
                events.emit("gamestate", "idle")
                break
            case "shutdown":
                events.emit("shutdown")
                break
            default:
                caster.emit(reason)
        }
        expect([group.active, die.active, number.active]).toEqual([false, false, false])
        expect([...caster.eventNames(), ...events.eventNames(), ...die.eventNames(), ...group.eventNames()]).toEqual([])
        tween.config.onComplete()
        expect(tween.stop).toHaveBeenCalledTimes(1)
        expect(render.listenerCount("postrender")).toBe(0)
        expect(remove).toHaveBeenCalledTimes(index + 1)
    }
})
