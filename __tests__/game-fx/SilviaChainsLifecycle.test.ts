import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true })
})
import { createCombatArena } from "../support/combatArena"
import { SilviaChainsFx } from "../../src/game/fx/SilviaChainsFx"
import { silviaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { getSilviaChainPoint } from "../../src/game/creature/classes/SilviaChains"
import { fxTextures } from "../support/fxTextures"

afterEach(() => vi.restoreAllMocks())

function setup() {
    const { scene } = createCombatArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene.add, {
        sprite: (x: number, y: number, key: string) => {
            const sprite = new Phaser.GameObjects.Sprite(scene, x, y, key)
            Object.assign(sprite, {
                texture: { key },
                setFrame(name: string) {
                    Object.assign(sprite, { frame: { name } })
                    return sprite
                },
            })
            sprites.push(sprite)
            return sprite
        },
    })
    const visible = (key: keyof typeof silviaVisuals) =>
        sprites.filter((s) => s.active && s.visible && s.texture.key === silviaVisuals[key].textureKey)
    const chains = [-1, 1].map((side) => ({ start: { x: side * 15, y: 0 }, lateralOffset: side * 60, progress: 0 }))
    const end = { x: 50, y: 270 }
    const fx = new SilviaChainsFx(scene, 5, chains, end)
    return { events, visible, fx, chains, end, sprites }
}

it("renders both heads at launch and tracks moving targets without stretching or random draws", () => {
    const rnd = Phaser.Math.RND as unknown as Record<string, () => unknown>
    const draws = Object.keys(rnd)
        .filter((k) => typeof rnd[k] === "function")
        .map((k) => vi.spyOn(rnd, k))
    const { fx, visible, chains, end, sprites } = setup()
    expect(visible("hook")).toHaveLength(2)
    const frames = fxTextures.get(silviaVisuals.source.textureKey)!.customData.animations.play
    const scale = 1 / fxTextures.get(silviaVisuals.link.textureKey)!.customData.meta.resolution
    for (const p of [0, 0.37, 0.9]) {
        end.x += 30
        chains.forEach((chain) => (chain.progress = p))
        fx.flight(end)
        chains.forEach(({ start, lateralOffset }, i) => {
            const head = getSilviaChainPoint(start, end, p, lateralOffset)
            const hook = visible("hook")[i]
            expect(hook.x).toBeCloseTo(head.x)
            expect(hook.y).toBeCloseTo(head.y)
            expect(visible("source")[i].frame.name).toBe(frames[Math.floor(p * frames.length)])
        })
        if (p) expect(visible("link").length).toBeGreaterThan(2)
        for (const s of visible("link")) expect([s.scaleX, s.scaleY]).toEqual([scale, scale])
    }
    const pull = (p: number) => fx.pull(chains[0].start, chains[1].start, end, p)
    pull(0)
    expect(visible("contact")).toHaveLength(1)
    expect(visible("contact")[0].frame.name).toBe(silviaVisuals.contact.firstFrame)
    const peak = visible("link").length,
        allocated = sprites.length
    for (const p of [0.33, 0.76, 0.95]) {
        end.y = 270 * (1 - p)
        pull(p)
        expect(visible("link").length).toBeLessThan(peak)
        for (const s of visible("link")) expect([s.scaleX, s.scaleY]).toEqual([scale, scale])
        for (const s of visible("hook")) expect([s.x, s.y]).toEqual([end.x, end.y])
        expect(visible("pulse").length).toBeGreaterThan(0)
        expect(sprites).toHaveLength(allocated)
    }
    fx.destroy()
    for (const draw of draws) expect(draw).not.toHaveBeenCalled()
})

it("points both pulses along their travel back to the hands on successive pull frames", () => {
    const { fx, visible, chains, end } = setup()
    const pull = (p: number) => fx.pull(chains[0].start, chains[1].start, end, p)
    pull(0.2)
    const previous = visible("pulse").map(({ x, y, rotation }) => ({ x, y, rotation }))
    expect(previous).toHaveLength(2)
    pull(0.22)
    const pulses = visible("pulse")
    expect(pulses).toHaveLength(2)
    pulses.forEach(({ x, y, rotation }, i) => {
        const from = previous[i]
        const travel = Math.atan2(y - from.y, x - from.x)
        expect(Math.cos(from.rotation - travel)).toBeGreaterThan(0.95)
        expect(Math.cos(rotation - travel)).toBeGreaterThan(0.95)
    })
    fx.destroy()
})

it.each(["shutdown", "destroy", "piece"])("disposes the entire composition on %s", (reason) => {
    const { events, fx, chains, end, sprites } = setup()
    chains.forEach((c) => (c.progress = 0.8))
    fx.flight(end)
    const destroyed = sprites.map((s) => vi.spyOn(s, "destroy"))
    if (reason === "piece") sprites.at(-1)!.destroy()
    else events.emit(reason)
    fx.flight(end)
    fx.destroy()
    expect(events.eventNames()).toEqual([])
    expect(sprites.every((s) => !s.active)).toBe(true)
    for (const destroy of destroyed) expect(destroy).toHaveBeenCalledTimes(1)
})
