import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true })
})
import { createCombatArena } from "../support/combatArena"
import { Silvia } from "../../src/game/creature/classes/Silvia"
import {
    getSilviaPullDestination,
    SILVIA_CHAIN_MAX_DURATION_MS,
    SILVIA_CHAIN_TRAVEL_MS,
    SILVIA_PULL_DURATION_MS,
} from "../../src/game/creature/classes/SilviaChains"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { fxTextures } from "../support/fxTextures"
import * as numbers from "../../src/game/ui/DamageNumbers"

function setup() {
    const arena = createCombatArena()
    const { scene } = arena
    const events = new EventEmitter()
    const sprites: Phaser.GameObjects.Sprite[] = []
    const zones: Phaser.GameObjects.Sprite[] = []
    const add = scene.add.sprite
    Object.assign(scene.add, {
        zone: (x: number, y: number, size: number) => {
            const zone = new Phaser.GameObjects.Sprite(scene, x, y, "")
            zone.width = zone.height = size
            Object.assign(zone.body!, { setCircle: vi.fn(), reset: vi.fn() })
            zones.push(zone)
            return zone
        },
        sprite: (x: number, y: number, key: string, frame: string) => {
            const s = add(x, y, key, frame)
            Object.assign(s, {
                texture: { key },
                setFrame(name: string) {
                    Object.assign(s, { frame: { name } })
                    return s
                },
            })
            if (key.startsWith("fx-silvia-chain-")) sprites.push(s)
            return s
        },
    })
    const clock = new CombatClock()
    Object.assign(scene, { events, combatClock: clock })
    const advance = (delta: number) => {
        clock.advance(delta)
        events.emit("update", clock.nowMs, delta)
    }
    const caster = arena.addPlayer(new Silvia(scene, "a"), 100, 100)
    const enemy = (x: number) => arena.addEnemy(MonsterRegistry.create("skeleton", scene), x, 100)
    const target = enemy(400)
    target.health = target.maxHealth = 10000
    const start = () => {
        const trigger = vi.spyOn(caster, "startCastingAbility")
        for (let i = 0; i < 1000 && !caster.casting; i++) caster.regenMana(20)
        expect(trigger).toHaveBeenCalledTimes(1)
        expect(caster.mana).toBe(0)
        expect(caster.casting).toBe(true)
    }
    return { ...arena, events, caster, target, start, enemy, sprites, zones, advance }
}

it("keeps the rendered hook cores on the moving collision zones from the first step", () => {
    const { start, zones, sprites, advance, target, scene } = setup()
    start()
    const hooks = sprites.filter((s) => s.texture.key === "fx-silvia-chain-hook")
    expect(hooks).toHaveLength(2)
    expect(zones).toHaveLength(2)
    for (let i = 0; i < 5; i++) {
        target.y += 10
        advance(SILVIA_CHAIN_TRAVEL_MS / 8)
        zones.forEach((zone, j) => {
            expect(zone.body!.setCircle).toHaveBeenCalledWith(zone.width / 2)
            expect(zone.body!.reset).toHaveBeenLastCalledWith(hooks[j].x, hooks[j].y)
        })
    }
    scene.disposeRoundResources()
    expect(zones.every((zone) => !zone.active)).toBe(true)
})

it("protects the lowest fraction, chooses the closest aggressor and excludes it on repeats", () => {
    const { caster, target, enemy, addPlayer, scene, start } = setup()
    const ally = addPlayer(new Silvia(scene, "b"), 200, 100)
    const healthy = addPlayer(new Silvia(scene, "c"), 120, 100)
    ally.health = ally.maxHealth / 3
    target.target = ally
    enemy(130).target = healthy
    const closest = enemy(220)
    closest.target = ally
    start()
    expect(caster.target).toBe(closest)
    caster.castAbility(0.5)
    expect(caster.target).toBe(target)
})

it.each(["overlap", "distance"])("hits only the farthest once via %s, releases casting and taunts after pulling", (path) => {
    const { caster, target, start, enemy, overlaps, advance, tweens, sprites } = setup()
    const other = enemy(250)
    const hp = target.health,
        untouched = other.health
    const hit = vi.spyOn(caster, "onHit")
    const shown = vi.spyOn(numbers, "showDamageText").mockClear()
    const destination = getSilviaPullDestination(caster, target, "right")
    start()
    expect(overlaps).toHaveLength(2)
    expect(overlaps.every((o) => Object.is(o.group, target))).toBe(true)
    advance(SILVIA_CHAIN_TRAVEL_MS / 2)
    expect(target.health).toBe(hp)
    if (path === "distance") advance(SILVIA_CHAIN_TRAVEL_MS / 2)
    expect(hit).toHaveBeenCalledTimes(path === "distance" ? 1 : 0)
    for (const o of overlaps) Reflect.apply(o.callback, undefined, [o.projectile, target])
    expect(hit).toHaveBeenCalledTimes(1)
    expect(hit).toHaveBeenCalledWith(target)
    expect(target.health).toBeLessThan(hp)
    expect(shown).toHaveBeenCalledTimes(1)
    expect(shown).toHaveBeenCalledWith(
        caster.scene,
        target.x,
        target.y,
        Math.round(hp - target.health),
        expect.objectContaining({ type: "dark" }),
    )
    shown.mockRestore()
    expect(other.health).toBe(untouched)
    expect(overlaps.every((o) => o.destroyed)).toBe(true)
    expect(caster.casting).toBe(false)
    expect(target.moveLocked).toBe(true)
    expect(sprites.some((s) => s.active && s.visible)).toBe(true)
    const pull = tweens.find((t) => t.config.targets === target && t.config.ease === "Cubic.easeOut")!
    expect(pull.config).toMatchObject({ ...destination, duration: SILVIA_PULL_DURATION_MS })
    Object.assign(target, destination)
    ;(pull.config.onComplete as () => void)()
    expect(target.moveLocked).toBe(false)
    expect(target.target).toBe(caster)
    expect(sprites.every((s) => !s.active)).toBe(true)
})

it.each(["target", "caster", "gamestate", "dispose", "refresh", "expiry"])("stops both flights on %s before damage", (reason) => {
    const { caster, target, start, overlaps, events, sprites, scene, frame } = setup()
    const hit = vi.spyOn(caster, "onHit")
    start()
    if (reason === "target") target.emit("died")
    if (reason === "caster") caster.emit("died")
    if (reason === "gamestate") events.emit("gamestate", "idle")
    if (reason === "dispose") scene.disposeRoundResources()
    if (reason === "refresh") caster.refreshStats()
    if (reason === "expiry") frame(SILVIA_CHAIN_MAX_DURATION_MS)
    expect(events.listenerCount("update")).toBe(0)
    expect(events.listenerCount("render")).toBe(0)
    expect(overlaps.every((o) => o.destroyed)).toBe(true)
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(caster.casting).toBe(false)
    for (const o of overlaps) Reflect.apply(o.callback, undefined, [o.projectile, target])
    expect(hit).not.toHaveBeenCalled()
})

it("moves both hooks and retracts fixed-scale links on successive pull tween updates", () => {
    const { target, start, advance, sprites, tweens } = setup()
    start()
    advance(SILVIA_CHAIN_TRAVEL_MS)
    const pull = tweens.find((t) => t.config.ease === "Cubic.easeOut" && t.config.targets === target)!
    const update = pull.config.onUpdate as (t: { progress: number }) => void
    const visible = (part: string) => sprites.filter((s) => s.active && s.visible && s.texture.key === `fx-silvia-chain-${part}`)
    const origin = { x: target.x, y: target.y }
    const anchorY = visible("hook")[0].y - origin.y
    const scale = visible("link")[0].scaleX
    let count = visible("link").length
    for (const progress of [0.1, 0.75]) {
        const eased = 1 - (1 - progress) ** 3
        target.x = origin.x + ((pull.config.x as number) - origin.x) * eased
        target.y = origin.y + ((pull.config.y as number) - origin.y) * eased
        update({ progress })
        const hooks = visible("hook")
        expect(hooks).toHaveLength(2)
        for (const hook of hooks) {
            expect(hook.x).toBeCloseTo(target.x)
            expect(hook.y).toBeCloseTo(target.y + anchorY)
        }
        const links = visible("link")
        expect(links.length).toBeGreaterThan(0)
        expect(links.length).toBeLessThan(count)
        for (const link of links) expect([link.scaleX, link.scaleY]).toEqual([scale, scale])
        count = links.length
    }
    expect(visible("contact")).toHaveLength(0)
    ;(pull.config.onComplete as () => void)()
})

it("damages a frozen target without starting a pull", () => {
    const { target, start, advance, tweens } = setup()
    target.frozen = true
    const hp = target.health
    start()
    advance(SILVIA_CHAIN_TRAVEL_MS)
    expect(target.health).toBeLessThan(hp)
    expect(tweens.some(t => t.config.targets === target && "x" in t.config)).toBe(false)
})

it.each(["target", "caster", "stop", "dispose", "freeze"])("releases an engaged pair on %s", (reason) => {
    const { caster, target, start, advance, sprites, scene, tweens } = setup()
    start()
    advance(SILVIA_CHAIN_TRAVEL_MS)
    const pull = tweens.find((t) => t.config.ease === "Cubic.easeOut" && t.config.targets === target)!
    const reset = vi.fn()
    Object.assign(target.body!, { reset })
    ;(pull.config.onUpdate as (t: { progress: number }) => void)({ progress: 0.4 })
    expect(reset).toHaveBeenCalledWith(target.x, target.y)
    if (reason === "target") target.emit("died")
    if (reason === "freeze") target.frozen = true
    if (reason === "caster") caster.emit("died")
    if (reason === "stop") (pull.config.onStop as () => void)()
    if (reason === "dispose") scene.disposeRoundResources()
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(pull.stopped).toBe(reason !== "caster")
    expect(target.moveLocked).toBe(reason === "caster")
    expect(target.target).not.toBe(caster)
    scene.disposeRoundResources()
})

it("preserves impact timing through speed changes, pause, altered art and visual destruction", () => {
    const { scene, target, start, events, sprites, tweens } = setup()
    const clock = scene.combatClock
    Object.assign(scene, {
        textures: {
            get(key: string) {
                const texture = fxTextures.get(key)!
                texture.customData.meta.resolution *= 2
                texture.customData.clips.play.fps *= 3
                return texture
            },
        },
    })
    start()
    const hp = target.health
    for (const [speed, fraction] of [
        [1, 0.25],
        [2, 0],
        [2, 0.25],
    ]) {
        clock.setSpeed(speed)
        clock.advance(SILVIA_CHAIN_TRAVEL_MS * fraction)
        events.emit("update", 0, 999)
        expect(target.health).toBe(hp)
    }
    sprites[0].destroy()
    clock.advance(SILVIA_CHAIN_TRAVEL_MS / 8)
    events.emit("update", 0, 0)
    expect(target.health).toBeLessThan(hp)
    expect(tweens.some((t) => t.config.targets === target && t.config.ease === "Cubic.easeOut")).toBe(true)
})

it("refuses an empty cast", () => {
    const { caster, target, sprites } = setup()
    target.canBeTargeted = false
    expect(caster.castAbility()).toBe(false)
    expect(sprites).toHaveLength(0)
})

it.each(["render", "shutdown"])("keeps only the lethal contact at impact until %s even on round disposal", (event) => {
    const { target, start, tweens, sprites, advance, events, scene, zones, overlaps } = setup()
    target.health = 1
    start()
    const impact = [target.x, target.y - 18]
    advance(SILVIA_CHAIN_TRAVEL_MS)
    expect(target.active).toBe(false)
    expect(tweens.some((t) => t.config.targets === target && t.config.ease === "Cubic.easeOut")).toBe(false)
    expect(zones.every((zone) => !zone.active)).toBe(true)
    expect(overlaps.every((o) => o.destroyed)).toBe(true)
    scene.disposeRoundResources()
    const remaining = sprites.filter((s) => s.active)
    expect(remaining).toHaveLength(1)
    const [flash] = remaining
    expect(flash.texture.key).toBe("fx-silvia-chain-contact")
    expect(flash.visible).toBe(true)
    expect([flash.x, flash.y]).toEqual(impact)
    events.emit(event)
    expect(events.listenerCount("render")).toBe(0)
    expect(sprites.every((s) => !s.active)).toBe(true)
})
