import { readdirSync, readFileSync, statSync } from "node:fs"
import { EventEmitter } from "node:events"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { FakeLight, FakeLights, FakeScene, FakeSprite } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)

const { GRAPHICS_PRESETS, GRAPHICS_PROFILES, GRAPHICS_PRESET_STORAGE_KEY, resolveGraphicsProfile } = await import("../../src/game/systems/Graphics/GraphicsQuality")
const { LightBudget } = await import("../../src/game/systems/Graphics/LightBudget")
const { GraphicsQualityController, GRAPHICS_PRESET_EVENT, GET_GRAPHICS_PRESET_EVENT, UI_GRAPHICS_PRESET_EVENT } = await import(
    "../../src/game/systems/Graphics/GraphicsQualityController"
)
const { acquireDynamicLight, releaseDynamicLight, graphicsProfileOf } = await import("../../src/game/systems/Graphics/SceneGraphics")
const { FireEffect } = await import("../../src/game/fx/FireEffect")
const { TorchLighting } = await import("../../src/game/fx/TorchLighting")
const { NpcGlow } = await import("../../src/game/fx/NpcGlow")
const { ParticleBurstPool } = await import("../../src/game/fx/ParticleBurstPool")
const { FollowingLight } = await import("../../src/game/fx/FollowingLight")

type Preset = (typeof GRAPHICS_PRESETS)[number]

class MemoryStorage {
    readonly map = new Map<string, string>()
    getItem(key: string) {
        return this.map.get(key) ?? null
    }
    setItem(key: string, value: string) {
        this.map.set(key, value)
    }
    removeItem(key: string) {
        this.map.delete(key)
    }
}

class FakeGlow {
    outerStrength = 0
    innerStrength = 0
    color = 0
    destroyed = false
    destroy() {
        this.destroyed = true
    }
}

/** Post FX list of a sprite: counts what is really attached. */
class FakePostFx {
    readonly list: FakeGlow[] = []
    addGlow(color?: number, outer = 0, inner = 0) {
        const glow = new FakeGlow()
        glow.color = color ?? 0
        glow.outerStrength = outer
        glow.innerStrength = inner
        this.list.push(glow)
        return glow
    }
    remove(glow: FakeGlow) {
        const index = this.list.indexOf(glow)
        if (index >= 0) this.list.splice(index, 1)
    }
}

function createController(scene: FakeScene, options: { webgl?: boolean; storage?: MemoryStorage; preset?: Preset } = {}) {
    const bus = new EventEmitter()
    const storage = options.storage ?? new MemoryStorage()
    if (options.preset) storage.setItem(GRAPHICS_PRESET_STORAGE_KEY, options.preset)
    const controller = new GraphicsQualityController<FakeLight>({
        capabilities: { webgl: options.webgl ?? true },
        bus,
        storage,
        lights: { add: () => scene.lights.addLight(), remove: (light) => scene.lights.removeLight(light) },
    })
    ;(scene as unknown as { graphicsQuality: unknown }).graphicsQuality = controller
    return { controller, bus, storage }
}

function finishTweens(scene: FakeScene) {
    for (const tween of [...scene.tweens.active]) {
        scene.tweens.remove(tween)
        tween.config.onComplete?.()
    }
}

describe("LightBudget", () => {
    function budget(limit: number) {
        const lights = new FakeLights()
        return { lights, budget: new LightBudget<FakeLight>({ add: () => lights.addLight(), remove: (light) => lights.removeLight(light) }, limit) }
    }

    it("never hands out more lights than its cap and frees a slot on release", () => {
        const { lights, budget: lightBudget } = budget(2)
        const first = lightBudget.acquire(0, 0, 1, 0, 1)
        const second = lightBudget.acquire(0, 0, 1, 0, 1)
        expect(first).toBeDefined()
        expect(second).toBeDefined()
        expect(lightBudget.acquire(0, 0, 1, 0, 1)).toBeUndefined()
        expect(lights.active.size).toBe(2)

        lightBudget.release(first)
        lightBudget.release(first)
        expect(lights.active.size).toBe(1)
        expect(lightBudget.inUse).toBe(1)
        expect(lightBudget.acquire(0, 0, 1, 0, 1)).toBeDefined()
    })

    it("trims the excess, oldest first, when the cap is lowered", () => {
        const { lights, budget: lightBudget } = budget(4)
        const handed = [0, 1, 2, 3].map(() => lightBudget.acquire(0, 0, 1, 0, 1)!)
        lightBudget.setLimit(1)
        expect(lights.active.size).toBe(1)
        expect(lights.active.has(handed[3])).toBe(true)
        // the owners may still release the trimmed lights: nothing breaks, nothing is removed twice
        for (const light of handed) lightBudget.release(light)
        expect(lights.active.size).toBe(0)
    })

    it("tells the owner when a lowered cap takes its light back, never on its own release", () => {
        const { budget: lightBudget } = budget(3)
        const revoked: number[] = []
        const handed = [0, 1, 2].map((index) => lightBudget.acquire(0, 0, 1, 0, 1, () => revoked.push(index))!)
        lightBudget.release(handed[2])
        lightBudget.setLimit(1)
        expect(revoked).toEqual([0])
        lightBudget.setLimit(0)
        expect(revoked).toEqual([0, 1])
        lightBudget.release(handed[1])
        expect(revoked).toEqual([0, 1])
    })

    it("hands out nothing with a zero cap (Econômico or Canvas)", () => {
        const { lights, budget: lightBudget } = budget(0)
        expect(lightBudget.acquire(0, 0, 1, 0, 1)).toBeUndefined()
        expect(lights.active.size).toBe(0)
    })
})

describe("GraphicsQualityController", () => {
    it("loads the saved preset, persists switches and echoes the state to the UI", () => {
        const scene = new FakeScene()
        const { controller, bus, storage } = createController(scene, { preset: "low" })
        expect(controller.preset).toBe("low")

        const states: unknown[] = []
        bus.on(GRAPHICS_PRESET_EVENT, (state) => states.push(state))
        bus.emit(UI_GRAPHICS_PRESET_EVENT, "high")
        expect(controller.preset).toBe("high")
        expect(storage.getItem(GRAPHICS_PRESET_STORAGE_KEY)).toBe("high")
        expect(states.at(-1)).toEqual({ preset: "high", canvasLimited: false })

        bus.emit(UI_GRAPHICS_PRESET_EVENT, "ultra")
        expect(controller.preset).toBe("high")

        bus.emit(GET_GRAPHICS_PRESET_EVENT)
        expect(states.at(-1)).toEqual({ preset: "high", canvasLimited: false })
    })

    it("a reload (new controller on the same storage) keeps the chosen preset", () => {
        const storage = new MemoryStorage()
        const first = createController(new FakeScene(), { storage })
        first.controller.setPreset("low")
        first.controller.dispose()

        const second = createController(new FakeScene(), { storage })
        expect(second.controller.preset).toBe("low")
    })

    it("Canvas reports the limitation and resolves the Canvas profile", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { webgl: false, preset: "high" })
        expect(controller.state).toEqual({ preset: "high", canvasLimited: true })
        expect(controller.profile).toEqual(resolveGraphicsProfile("high", { webgl: false }))
        expect(acquireDynamicLight(scene, 0, 0, 1, 0, 1)).toBeUndefined()
        expect(scene.lights.active.size).toBe(0)
    })

    it("re-applies the profile to registered and dynamic consumers in place", () => {
        const scene = new FakeScene()
        const bus = new EventEmitter()
        const applied: string[] = []
        const registered = { applyGraphicsProfile: () => applied.push("registered") }
        const creature = { applyGraphicsProfile: () => applied.push("creature") }
        const controller = new GraphicsQualityController<FakeLight>({
            capabilities: { webgl: true },
            bus,
            storage: new MemoryStorage(),
            lights: { add: () => scene.lights.addLight(), remove: (light) => scene.lights.removeLight(light) },
            collectDynamicConsumers: () => [creature],
        })

        const unregister = controller.register(registered)
        expect(applied).toEqual(["registered"])

        controller.setPreset(controller.preset === "low" ? "high" : "low")
        expect(applied).toEqual(["registered", "registered", "creature"])

        unregister()
        controller.setPreset("normal")
        expect(applied.filter((entry) => entry === "registered")).toHaveLength(2)
    })

    it("dispose removes its EventBus listeners and every budget light", () => {
        const scene = new FakeScene()
        const { controller, bus } = createController(scene, { preset: "high" })
        acquireDynamicLight(scene, 0, 0, 1, 0, 1)
        expect(bus.listenerCount(UI_GRAPHICS_PRESET_EVENT)).toBe(1)
        expect(bus.listenerCount(GET_GRAPHICS_PRESET_EVENT)).toBe(1)

        controller.dispose()
        expect(bus.listenerCount(UI_GRAPHICS_PRESET_EVENT)).toBe(0)
        expect(bus.listenerCount(GET_GRAPHICS_PRESET_EVENT)).toBe(0)
        expect(scene.lights.active.size).toBe(0)
    })

    it("switching presets in the middle of a fight never stacks dynamic lights", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { preset: "high" })
        for (let i = 0; i < 20; i++) acquireDynamicLight(scene, 0, 0, 1, 0, 1)

        for (const preset of ["normal", "low", "high", "normal", "low"] as const) {
            controller.setPreset(preset)
            expect(scene.lights.active.size).toBeLessThanOrEqual(Math.min(20, GRAPHICS_PROFILES[preset].lights.maxDynamicLights))
        }
        expect(scene.lights.active.size).toBe(0)
    })
})

describe("SceneGraphics without a controller", () => {
    it("keeps the unlimited High behaviour and releases through the scene lights", () => {
        const scene = new FakeScene()
        expect(graphicsProfileOf(scene)).toBe(GRAPHICS_PROFILES.high)
        const light = acquireDynamicLight(scene, 0, 0, 1, 0, 1)
        expect(scene.lights.active.size).toBe(1)
        releaseDynamicLight(scene, light)
        expect(scene.lights.active.size).toBe(0)
    })

    it("ignores stand-ins that are not a real controller", () => {
        const scene = new FakeScene()
        ;(scene as unknown as { graphicsQuality: unknown }).graphicsQuality = { profile: GRAPHICS_PROFILES.low }
        expect(graphicsProfileOf(scene)).toBe(GRAPHICS_PROFILES.high)
    })
})

describe("arena torches", () => {
    function createTorches(scene: FakeScene) {
        const torches = [0, 1, 2, 3].map((index) => new FireEffect(scene as never, index * 10, 0))
        return { torches, lighting: new TorchLighting(scene.time, torches, () => 0.5) }
    }

    it("switching presets repeatedly keeps one light per torch and no accumulated tweens, timers or update listeners", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { preset: "high" })
        const updateListeners = scene.events.listenerCount("update")
        const { torches, lighting } = createTorches(scene)
        controller.register(lighting)

        for (let cycle = 0; cycle < 10; cycle++) {
            for (const preset of GRAPHICS_PRESETS) {
                controller.setPreset(preset)
                const profile = controller.profile
                expect(scene.lights.active.size).toBe(torches.length)
                expect(scene.events.listenerCount("update")).toBe(updateListeners)
                expect(scene.tweens.active.size).toBe(profile.lights.torchFlicker === "tween" ? torches.length : 0)
                expect(scene.time.pending).toBe(profile.lights.torchFlicker === "stepped" ? 1 : 0)
                expect(torches.every((torch) => torch.flicker === profile.lights.torchFlicker)).toBe(true)
            }
        }
    })

    it("the stepped mode drives every torch from one shared timer", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { preset: "normal" })
        const { lighting } = createTorches(scene)
        controller.register(lighting)
        expect(GRAPHICS_PROFILES.normal.lights.torchFlicker).toBe("stepped")

        const lights = [...scene.lights.active] as Array<FakeLight & { intensity?: number }>
        lights.forEach((light) => (light.intensity = -1))
        scene.time.advance(GRAPHICS_PROFILES.normal.lights.torchStepMs)
        expect(lights.every((light) => (light.intensity ?? -1) >= 0)).toBe(true)
        expect(scene.time.pending).toBe(1)

        lighting.dispose()
        expect(scene.time.pending).toBe(0)
    })

    it("destroying a torch removes its light and tween", () => {
        const scene = new FakeScene()
        createController(scene, { preset: "high" })
        const torch = new FireEffect(scene as never, 0, 0)
        expect(scene.lights.active.size).toBe(1)
        expect(scene.tweens.active.size).toBe(1)
        torch.destroy()
        expect(scene.lights.active.size).toBe(0)
        expect(scene.tweens.active.size).toBe(0)
    })
})

describe("on-demand glow of the tavern and shopkeeper", () => {
    function createNpc(scene: FakeScene) {
        const host = new FakeSprite(scene) as FakeSprite & { postFX: FakePostFx }
        host.postFX = new FakePostFx()
        return { host, npc: new NpcGlow(host as never, 0xffffff) }
    }

    it("no post FX is attached until the player interacts, and it is removed when it fades out", () => {
        const scene = new FakeScene()
        createController(scene, { preset: "low" })
        const { host, npc } = createNpc(scene)
        expect(host.postFX.list).toHaveLength(0)

        npc.hover(true)
        expect(host.postFX.list).toHaveLength(1)
        npc.hover(false)
        finishTweens(scene)
        // Econômico has no resting glow: the pass is gone after the hover
        expect(host.postFX.list).toHaveLength(0)
    })

    it("repeated hovers and preset switches keep at most one glow and no leftover tweens", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { preset: "high" })
        const { host, npc } = createNpc(scene)
        controller.register(npc)

        for (let i = 0; i < 10; i++) {
            npc.hover(true)
            npc.drag(true)
            npc.hover(false)
            expect(host.postFX.list.length).toBeLessThanOrEqual(1)
            expect(scene.tweens.active.size).toBeLessThanOrEqual(1)
        }
        finishTweens(scene)
        expect(host.postFX.list).toHaveLength(1) // resting glow allowed in Alto

        controller.setPreset("low")
        expect(host.postFX.list).toHaveLength(0)

        controller.dispose()
        const webglOff = createController(scene, { webgl: false, preset: "high" })
        webglOff.controller.register(npc)
        npc.hover(true)
        expect(host.postFX.list).toHaveLength(0)
    })

    it("switching to Econômico during the fade-out to the resting glow removes the filter", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { preset: "normal" })
        const { host, npc } = createNpc(scene)
        controller.register(npc)

        npc.hover(true)
        finishTweens(scene)
        host.postFX.list[0].outerStrength = 5
        npc.hover(false) // fade toward the Normal resting glow, still above it
        expect(host.postFX.list).toHaveLength(1)
        expect(scene.tweens.active.size).toBe(1)

        controller.setPreset("low")
        expect(host.postFX.list).toHaveLength(0)
        expect(scene.tweens.active.size).toBe(0)
        finishTweens(scene)
        expect(host.postFX.list).toHaveLength(0)

        // a hover in progress keeps its glow; leaving it then fades out completely
        npc.hover(true)
        controller.setPreset("normal")
        controller.setPreset("low")
        expect(host.postFX.list).toHaveLength(1)
        npc.hover(false)
        finishTweens(scene)
        expect(host.postFX.list).toHaveLength(0)
    })

    it("destroying the host releases the glow", () => {
        const scene = new FakeScene()
        createController(scene, { preset: "high" })
        const { host, npc } = createNpc(scene)
        npc.hover(true)
        const glow = host.postFX.list[0]
        host.destroy()
        expect(glow.destroyed).toBe(true)
        expect(host.postFX.list).toHaveLength(0)
        expect(scene.tweens.active.size).toBe(0)
    })
})

describe("following signature light (Fandral, Arthas)", () => {
    it("re-acquires within the budget on a preset switch and releases everything on destroy", () => {
        const scene = new FakeScene()
        const { controller } = createController(scene, { preset: "high" })
        const owner = new FakeSprite(scene)
        const light = new FollowingLight(owner as never, { color: 0, radius: 10, intensity: 1, duration: 100 })
        const updateListeners = scene.events.listenerCount("update")
        expect(light.isLit).toBe(true)

        controller.setPreset("low")
        light.refresh()
        expect(light.isLit).toBe(false)
        expect(scene.lights.active.size).toBe(0)
        expect(scene.tweens.active.size).toBe(0)

        controller.setPreset("high")
        for (let i = 0; i < 5; i++) light.refresh()
        expect(scene.lights.active.size).toBe(1)
        expect(scene.tweens.active.size).toBe(1)
        expect(scene.events.listenerCount("update")).toBe(updateListeners)

        owner.destroy()
        expect(scene.lights.active.size).toBe(0)
        expect(scene.tweens.active.size).toBe(0)
        expect(scene.events.listenerCount("update")).toBe(updateListeners - 1)
    })
})

describe("shared particle bursts", () => {
    class FakeEmitter {
        exploded: number[] = []
        alive = 0
        destroyed = false
        constructor(public maxAliveParticles: number) {}
        explode(count: number) {
            this.exploded.push(count)
            this.alive = Math.min(this.maxAliveParticles, this.alive + count)
        }
        getAliveParticleCount() {
            return this.alive
        }
        destroy() {
            this.destroyed = true
        }
    }

    function createPool(preset: Preset) {
        let profile = GRAPHICS_PROFILES[preset]
        const created: FakeEmitter[] = []
        const pool = new ParticleBurstPool(
            (_style, max) => {
                const emitter = new FakeEmitter(max)
                created.push(emitter)
                return emitter
            },
            () => profile
        )
        return { pool, created, setProfile: (next: Preset) => (profile = GRAPHICS_PROFILES[next]) }
    }

    it.each(GRAPHICS_PRESETS)("%s: many bursts across many fights reuse one emitter per style with a capped alive count", (preset) => {
        const { pool, created } = createPool(preset)
        for (let fight = 0; fight < 50; fight++) {
            for (let hit = 0; hit < 40; hit++) {
                expect(pool.burst("blood", hit, hit, 10)).toBeGreaterThanOrEqual(1)
            }
            pool.burst("bone", 0, 0, 3)
        }
        expect(created).toHaveLength(2)
        expect(pool.emitterCount).toBe(2)
        expect(created.every((emitter) => emitter.maxAliveParticles === GRAPHICS_PROFILES[preset].particles.maxAliveParticles)).toBe(true)
        expect(pool.aliveParticles).toBeLessThanOrEqual(GRAPHICS_PROFILES[preset].particles.maxAliveParticles * created.length)
    })

    it("a preset switch updates the cap in place and dispose destroys the emitters", () => {
        const { pool, created, setProfile } = createPool("high")
        pool.burst("blood", 0, 0, 10)
        setProfile("low")
        pool.applyGraphicsProfile(GRAPHICS_PROFILES.low)
        expect(created[0].maxAliveParticles).toBe(GRAPHICS_PROFILES.low.particles.maxAliveParticles)
        expect(created).toHaveLength(1)

        pool.dispose()
        expect(created[0].destroyed).toBe(true)
        expect(pool.burst("blood", 0, 0, 10)).toBe(0)
        expect(created).toHaveLength(1)
    })

    it("cheaper presets emit fewer or equal particles per burst", () => {
        const counts = GRAPHICS_PRESETS.map((preset) => createPool(preset).pool.burst("blood", 0, 0, 10))
        const [low, normal, high] = counts
        expect(low).toBeLessThanOrEqual(normal)
        expect(normal).toBeLessThanOrEqual(high)
    })
})

describe("dynamic lights go through the budget", () => {
    const root = join(process.cwd(), "src")
    const allowed = new Set(["game/systems/Graphics/SceneGraphics.ts", "game/fx/FireEffect.ts", "game/scenes/Game.ts"])

    function walk(dir: string): string[] {
        return readdirSync(dir).flatMap((entry) => {
            const path = join(dir, entry)
            return statSync(path).isDirectory() ? walk(path) : path.endsWith(".ts") || path.endsWith(".tsx") ? [path] : []
        })
    }

    it("no FX, projectile or creature adds a light directly to the scene", () => {
        const offenders = walk(root)
            .map((path) => ({ rel: path.slice(root.length + 1).replace(/\\/g, "/"), source: readFileSync(path, "utf8") }))
            .filter(({ rel }) => !allowed.has(rel))
            .filter(({ source }) => source.split("\n").some((line) => /lights\??\.addLight\(/.test(line) && !line.trim().startsWith("//")))
            .map(({ rel }) => rel)
        expect(offenders).toEqual([])
    })
})
