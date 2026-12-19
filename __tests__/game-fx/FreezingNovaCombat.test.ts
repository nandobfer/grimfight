import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true })
})
import { createCombatArena } from "../support/combatArena"
import { Ymir } from "../../src/game/creature/classes/Ymir"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"
import { NOVA_FRONT_RATIO } from "../../src/game/fx/NovaGeometry"
import { fxTextures } from "../support/fxTextures"

interface Counter {
    to: number
    onUpdate(t: { getValue(): number; progress: number }): void
    onComplete(): void
    onStop(): void
}

function cast() {
    const arena = createCombatArena()
    const events = new EventEmitter()
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(arena.scene, {
        events,
        perRoundFx: {
            add: (sprite: Phaser.GameObjects.Sprite) => sprites.push(sprite),
            clear: () => sprites.splice(0).forEach((s) => s.destroy()),
        },
    })
    let wave!: Counter
    const stop = vi.fn(() => wave.onStop())
    Object.assign(arena.scene.tweens, {
        addCounter(config: Counter) {
            wave = config
            return { stop }
        },
    })
    const ymir = arena.addPlayer(new Ymir(arena.scene, "nova"), 0, 0)
    const gain = vi.spyOn(ymir, "gainShield")
    const enemy = (x: number) => arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), x, 0)
    ymir.castAbility()
    const advance = (radius: number) => wave.onUpdate({ getValue: () => radius, progress: radius / wave.to })
    return { arena, ymir, wave, advance, gain, enemy, events, stop, sprites }
}

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("freezes active units once in the inclusive disk, including summons and late entrants", () => {
    const { arena, ymir, wave, advance, gain, enemy } = cast()
    const near = enemy(wave.to / 4),
        edge = enemy(wave.to),
        outside = enemy(wave.to + 0.01)
    const moving = enemy(wave.to * 2),
        inactive = enemy(0)
    inactive.active = false
    const summon = MonsterRegistry.create("zombie", arena.scene)
    arena.scene.enemyTeam.minions.add(summon)
    summon.setPosition(1, 0)
    const damage = vi.spyOn(near, "takeDamage")
    const previous = new Freeze(near, ymir, wave.to)
    previous.start()
    const freeze = vi.spyOn(Freeze.prototype, "start")
    advance(near.x)
    expect(summon.frozen).toBe(true)
    expect(edge.frozen).toBeFalsy()
    expect([...near.statusEffects].filter((x) => x instanceof Freeze).map((x) => x.fxSprite)).toEqual([
        previous.fxSprite,
        previous.fxSprite,
    ])
    near.x = outside.x
    moving.x = 0
    advance(wave.to / 2)
    near.x = 1
    advance(wave.to)
    advance(wave.to)
    expect(freeze).toHaveBeenCalledTimes(4)
    expect([near, moving, edge].every((x) => x.frozen)).toBe(true)
    expect(outside.frozen || inactive.frozen).toBeFalsy()
    expect(damage).not.toHaveBeenCalled()
    wave.onComplete()
    expect(gain).toHaveBeenCalledTimes(1)
    const total = gain.mock.calls[0][0]
    expect(total).toBeGreaterThan(0)
    expect(ymir.manaLocked).toBe(true)
    ymir.loseShield(ymir.shield)
    expect(ymir.manaLocked).toBe(false)
    arena.scene.disposeRoundResources()
    EventBus.emit("gamestate", "idle")
    const single = cast()
    single.enemy(1)
    single.advance(single.wave.to)
    single.stop()
    expect(single.gain.mock.calls[0][0] * 4).toBeCloseTo(total)
})

it.each(["onComplete", "onStop"] as const)("keeps zero gain and mana lock without targets on %s", (end) => {
    const { ymir, wave, gain } = cast()
    wave[end]()
    expect(gain).toHaveBeenCalledTimes(1)
    expect(gain.mock.calls[0][0]).toBe(0)
    expect([ymir.casting, ymir.moveLocked, ymir.manaLocked]).toEqual([false, false, true])
})

it("only the passive rolls for a freeze", () => {
    const { ymir, wave, advance, enemy } = cast()
    const attacker = enemy(wave.to + 1)
    const roll = vi.spyOn(RNG, "chance").mockReturnValueOnce(100).mockReturnValueOnce(0)
    advance(wave.to)
    ymir.emit("damage-taken", 1, attacker)
    expect(attacker.frozen).toBeFalsy()
    ymir.emit("damage-taken", 1, attacker)
    expect(attacker.frozen).toBe(true)
    expect(roll).toHaveBeenCalledTimes(2)
    wave.onComplete()
})

it("resolves exactly once even when the sprite is destroyed before contact", () => {
    const { sprites, wave, advance, enemy, ymir, events, gain, stop } = cast()
    const target = enemy(wave.to)
    sprites[0].destroy()
    expect(ymir.casting && ymir.moveLocked).toBe(true)
    expect(gain).not.toHaveBeenCalled()
    advance(wave.to)
    expect(target.frozen).toBe(true)
    expect(sprites).toHaveLength(2)
    wave.onComplete()
    events.emit("gamestate", "idle")
    expect(stop).not.toHaveBeenCalled()
    wave.onStop()
    expect(gain).toHaveBeenCalledTimes(1)
    expect(ymir.casting || ymir.moveLocked).toBe(false)
})

it("renders the counter radius and selects the frame by elapsed progress during the cast", () => {
    const { sprites, wave } = cast()
    const front = sprites[0]
    const setFrame = vi.fn()
    Object.assign(front, { setFrame })
    const { frames, animations } = fxTextures.get("fx-freezing-nova")!.customData
    for (const [radius, progress] of [[wave.to / 2, 0.2], [wave.to * 0.9, 0.55]]) {
        wave.onUpdate({ getValue: () => radius, progress })
        const frame = animations.play[Math.floor(progress * animations.play.length)]
        expect(setFrame).toHaveBeenLastCalledWith(frame)
        expect(front.scale * frames[frame].sourceSize.w * NOVA_FRONT_RATIO).toBeCloseTo(radius)
    }
    wave.onComplete()
})

it("keeps the released wave alive on death and uses the counter value at the current position", () => {
    const { ymir, sprites, wave, enemy } = cast()
    const target = enemy(wave.to)
    ymir.active = false
    ymir.emit("died")
    ymir.x = wave.to / 2
    wave.onUpdate({ getValue: () => wave.to / 2, progress: 0.2 })
    expect(sprites[0].x).toBe(ymir.x)
    expect(target.frozen).toBe(true)
    wave.onComplete()
    expect(target.frozen).toBe(true)
})

it.each(["shutdown", "destroy", "dispose", "idle"])("ends pending work on %s", (end) => {
    const { arena, sprites, wave, advance, events, enemy, ymir, stop, gain } = cast()
    const target = enemy(1)
    const front = sprites[0]
    if (end === "dispose") arena.scene.disposeRoundResources()
    if (end === "destroy") ymir.destroy()
    if (end === "shutdown") events.emit("shutdown")
    if (end === "idle") {
        arena.scene.state = "idle"
        events.emit("gamestate", "idle")
    }
    expect(stop).toHaveBeenCalledTimes(1)
    expect(front.active).toBe(false)
    expect(events.listenerCount("gamestate")).toBe(0)
    // Idle resolves the cast, leaving the mana lock until shield break or round disposal.
    const resolved = end === "idle" ? 1 : 0
    expect(events.listenerCount("shutdown")).toBe(resolved)
    expect(ymir.listenerCount("shield-broken")).toBe(resolved)
    expect(gain).toHaveBeenCalledTimes(resolved)
    expect(ymir.casting || ymir.moveLocked).toBe(false)
    const spriteCount = sprites.length
    arena.scene.state = "fighting"
    advance(wave.to)
    wave.onComplete()
    wave.onStop()
    expect(target.frozen).toBeFalsy()
    expect(sprites).toHaveLength(spriteCount)
    expect(gain).toHaveBeenCalledTimes(resolved)
    if (end === "idle") {
        arena.scene.disposeRoundResources()
        expect(ymir.listenerCount("shield-broken")).toBe(0)
        expect(events.listenerCount("shutdown")).toBe(0)
    }
    if (end === "dispose" || end === "idle") expect(sprites).toHaveLength(0)
    expect(sprites.every((sprite) => !sprite.active)).toBe(true)
})
