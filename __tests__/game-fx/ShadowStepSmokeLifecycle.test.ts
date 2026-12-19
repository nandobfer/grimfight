import { expect, it, vi } from "vitest"
import { FakeScene, FakeSprite } from "../support/fakePhaser"
import type { Game } from "../../src/game/scenes/Game"
import { ParticleBurstPool } from "../../src/game/fx/ParticleBurstPool"
import { GRAPHICS_PROFILES } from "../../src/game/systems/Graphics/GraphicsQuality"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { ShadowStepSmokeFx } = await import("../../src/game/fx/ShadowStepSmokeFx")

function setup() {
    const scene = new FakeScene()
    const sprites: FakeSprite[] = []
    const pool = new ParticleBurstPool(
        () => {
            throw Error("unexpected emitter")
        },
        () => GRAPHICS_PROFILES.high
    )
    Object.assign(scene, { particleBursts: pool })
    Object.assign(scene.add, {
        sprite: (x: number, y: number, key: string) => {
            const sprite = new FakeSprite(scene, x, y, key)
            sprites.push(sprite)
            return sprite
        },
    })
    const from = { x: 20, y: 240, depth: 3 },
        to = { x: 500, y: 30, depth: 0 }
    const cast = () => new ShadowStepSmokeFx(scene as unknown as Game, from)
    return { scene, sprites, pool, cast, from, to }
}

it.each(["animationcomplete", "animationstop", "destroy", "idle", "clear", "shutdown", "lethal", "dispose"])(
    "cleans both phases on %s",
    (reason) => {
        const { scene, sprites, pool, cast, from, to } = setup()
        const before = scene.snapshot()
        const fx = cast()
        if (reason === "lethal") {
            Object.assign(scene, { roundFlow: { isEnding: true } })
            scene.events.emit("gamestate", "idle")
        }
        fx.arrive(to)
        from.x = to.y = 90
        expect(sprites).toHaveLength(2)
        expect(sprites[0]).toMatchObject({ x: 20, y: 240, active: true, depth: 2.75 })
        expect(sprites[1]).toMatchObject({ x: 500, y: 30, active: true, depth: -0.25 })
        const held = pool.reservedSmoke
        expect(held).toBeGreaterThan(0)
        if (reason === "idle") scene.events.emit("gamestate", "idle")
        else if (reason === "lethal") scene.events.emit("render")
        else if (reason === "shutdown") scene.events.emit("shutdown")
        else if (reason === "clear") scene.perRoundFx.clear(true, true)
        else if (reason === "dispose") pool.dispose()
        else
            for (const [index, s] of sprites.entries()) {
                if (reason === "destroy") s.destroy()
                else s.emit(reason)
                expect(pool.reservedSmoke).toBe(index ? 0 : held / 2)
            }
        expect(pool.reservedSmoke).toBe(0)
        expect(sprites.every((s) => s.destroyed)).toBe(true)
        expect(scene.snapshot()).toEqual(before)
        for (const event of ["render", "shutdown", "gamestate"]) expect(scene.events.listenerCount(event)).toBe(0)
    }
)

it("cancels a pending arrival when the scene shuts down inside the hit", () => {
    const { scene, pool, cast, to, sprites } = setup()
    const fx = cast()
    scene.events.emit("shutdown")
    fx.arrive(to)
    expect(sprites).toHaveLength(1)
    expect(pool.reservedSmoke).toBe(0)
})

it("trims whole pairs during a preset downgrade", () => {
    const { pool, cast, to, sprites } = setup()
    for (let i = 0; i < 100; i++) cast().arrive(to)
    expect(sprites.length).toBeLessThan(200)
    expect(pool.reservedSmoke).toBeGreaterThan(GRAPHICS_PROFILES.low.particles.maxAliveParticles)
    pool.applyGraphicsProfile(GRAPHICS_PROFILES.low)
    expect(pool.reservedSmoke).toBeLessThanOrEqual(GRAPHICS_PROFILES.low.particles.maxAliveParticles)
    sprites.forEach((s, i) => expect(s.active).toBe(sprites[i ^ 1].active))
    pool.dispose()
    expect(pool.reservedSmoke).toBe(0)
})
