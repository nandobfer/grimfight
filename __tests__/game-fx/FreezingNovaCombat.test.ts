import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true })
})
import { createCombatArena } from "../support/combatArena"
import { Ymir } from "../../src/game/creature/classes/Ymir"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"
import { NOVA_FRONT_RATIO } from "../../src/game/fx/NovaGeometry"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import { ColdHit } from "../../src/game/fx/ColdHit"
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
    const remove = vi.fn()
    Object.assign(arena.scene.tweens, {
        addCounter(config: Counter) {
            wave = config
            return { stop, remove }
        },
    })
    const ymir = arena.addPlayer(new Ymir(arena.scene, "nova"), 0, 0)
    const gain = vi.spyOn(ymir, "gainShield")
    const enemy = (x: number) => arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), x, 0)
    ymir.castAbility()
    const advance = (radius: number) => wave.onUpdate({ getValue: () => radius, progress: radius / wave.to })
    return { arena, ymir, wave, advance, gain, enemy, events, stop, remove, sprites }
}

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("freezes active units once in the inclusive disk, including summons and late entrants", () => {
    const { arena, ymir, wave, advance, gain, enemy, sprites } = cast()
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
    expect(gain).toHaveBeenCalledOnce()
    gain.mockClear()
    const beforeWave = sprites.length
    const freeze = vi.spyOn(Freeze.prototype, "start")
    advance(near.x)
    expect(gain).toHaveBeenCalledTimes(2)
    // Finish the first pulses before advancing to later contacts, as the animation clock would.
    const pulses = sprites.slice(beforeWave).filter(sprite => sprite instanceof MagicShieldFx)
    expect(new Set(pulses).size).toBe(2)
    for (const sprite of sprites) {
        if (sprite instanceof ColdHit || sprite instanceof MagicShieldFx) sprite.emit("animationcomplete")
    }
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
    expect(gain).toHaveBeenCalledTimes(4)
    const total = gain.mock.calls.reduce((sum, [value]) => sum + value, 0)
    expect(total).toBeGreaterThan(0)
    expect(ymir.manaLocked).toBe(false)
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

it.each(["onComplete", "onStop"] as const)("grants nothing without targets on %s", (end) => {
    const { ymir, wave, gain, sprites } = cast()
    wave[end]()
    expect(gain).not.toHaveBeenCalled()
    expect(sprites).toHaveLength(1)
    expect(ymir.manaLocked).toBe(false)
})

it("the wave still freezes and shows contact without its author's shield passive", () => {
    const { ymir, wave, advance, enemy, gain, sprites } = cast()
    const target = enemy(wave.to)
    ymir.removeAllListeners("freeze-applied")
    advance(wave.to)
    expect(target.frozen).toBe(true)
    expect(sprites.some(s => s instanceof ColdHit)).toBe(true)
    expect(sprites.some(s => s instanceof MagicShieldFx)).toBe(false)
    expect(gain).not.toHaveBeenCalled()
    wave.onComplete()
})

it("rolls only for retaliation and shields only on success", () => {
    const { ymir, wave, advance, enemy, gain, sprites } = cast()
    const attacker = enemy(wave.to + 1)
    const roll = vi.spyOn(RNG, "chance").mockReturnValueOnce(11).mockReturnValueOnce(10)
    advance(wave.to)
    const health = ymir.health
    const shield = ymir.shield
    ymir.takeDamage(1, attacker, "true")
    expect(ymir.health).toBe(health - 1)
    expect(ymir.shield).toBe(shield)
    expect(attacker.frozen).toBeFalsy()
    expect(gain).not.toHaveBeenCalled()
    expect(sprites.some(s => s instanceof MagicShieldFx)).toBe(false)
    ymir.takeDamage(1, attacker, "true")
    expect(ymir.health).toBe(health - 2)
    expect(ymir.shield - shield).toBeCloseTo(ymir.abilityPower * 0.75)
    expect(attacker.frozen).toBe(true)
    expect(roll).toHaveBeenCalledTimes(2)
    expect([...attacker.statusEffects].find(s => s instanceof Freeze)?.duration).toBe(1000)
    expect(gain).toHaveBeenCalledExactlyOnceWith(ymir.abilityPower * 0.75, { healer: ymir, source: "Freezing Nova" })
    expect(sprites.filter(s => s instanceof MagicShieldFx)).toHaveLength(1)
    wave.onComplete()
})

it("does not regain shield when Unending Despair kills the attacker before retaliation", () => {
    const { arena, ymir, enemy, gain, sprites, wave } = cast()
    const attacker = enemy(10)
    attacker.health = 1
    enemy(wave.to + 1)
    const item = ItemRegistry.create("unendingdespair", arena.scene)
    item.applyModifier(ymir)
    ymir.gainShield(50)
    gain.mockClear()
    vi.spyOn(RNG, "chance").mockReturnValue(0)
    const order: string[] = []
    attacker.once("died", () => order.push("died"))
    ymir.once("damage-taken", () => order.push("damage-taken"))
    ymir.takeDamage(ymir.shield + 1, attacker, "true")
    expect(order).toEqual(["died", "damage-taken"])
    expect(attacker.active).toBe(false)
    expect(attacker.frozen).toBe(false)
    expect(arena.scene.enemyTeam.contains(attacker)).toBe(true)
    expect(arena.scene.state).toBe("fighting")
    expect(ymir.health).toBeGreaterThan(0)
    expect(gain).not.toHaveBeenCalled()
    expect(ymir.shield).toBe(0)
    expect(sprites.some(s => s instanceof MagicShieldFx)).toBe(false)
    wave.onComplete()
})

it("attributes Winter freezes only to the character that dealt damage", () => {
    const { arena, ymir, enemy, gain, sprites, wave } = cast()
    const ally = arena.addPlayer(CharacterRegistry.create("reno", arena.scene, "winter"))
    const target = enemy(10)
    const winter = TraitsRegistry.create("Winter")
    winter.startApplying([ymir, ally])
    winter.tryApply(ally)
    winter.tryApply(ymir)
    const roll = vi.spyOn(RNG, "chance").mockReturnValue(0)
    const health = target.health
    const shield = ymir.shield
    target.takeDamage(1, ally, "true")
    expect(target.health).toBe(health - 1)
    expect(ymir.shield).toBe(shield)
    expect(target.frozen).toBe(true)
    expect(gain).not.toHaveBeenCalled()
    target.takeDamage(1, ymir, "true")
    expect(target.health).toBe(health - 2)
    expect(ymir.shield - shield).toBeCloseTo(ymir.abilityPower * 0.75)
    expect([...target.statusEffects].filter(s => s instanceof Freeze).map(s => s.user)).toEqual([ally, ymir])
    expect(roll).toHaveBeenCalledTimes(2)
    expect(gain).toHaveBeenCalledExactlyOnceWith(ymir.abilityPower * 0.75, { healer: ymir, source: "Freezing Nova" })
    expect(sprites.filter(s => s instanceof MagicShieldFx)).toHaveLength(1)
    winter.removeFrom(ymir)
    winter.removeFrom(ally)
    wave.onComplete()
})

it("shields the author after each new application, using current AP and respecting the cap", () => {
    const { arena, ymir, enemy, gain, sprites, wave } = cast()
    const other = arena.addPlayer(new Ymir(arena.scene, "second"))
    const target = enemy(10)
    const frozenAtGain: boolean[] = []
    ymir.on("gain-shield", () => frozenAtGain.push(target.frozen))
    const first = new Freeze(target, ymir, 1000)
    first.start()
    first.start()
    expect(gain).toHaveBeenCalledOnce()
    expect(gain.mock.calls[0][0]).toBeCloseTo(ymir.abilityPower * 0.75)
    ymir.addStatValue("abilityPower", ymir.abilityPower)
    ymir.shield = ymir.maxHealth - 1
    new Freeze(target, ymir, 1000).start()
    expect(frozenAtGain).toEqual([true, true])
    expect(gain.mock.calls[1][0]).toBeCloseTo(ymir.abilityPower * 0.75)
    expect(ymir.shield).toBe(ymir.maxHealth)
    expect(other.shield).toBe(0)
    expect(sprites.filter(s => s instanceof MagicShieldFx)).toHaveLength(2)
    wave.onComplete()
})

it("ignores friendly targets, zero health and idle, and releases the passive on destruction", () => {
    const { arena, ymir, enemy, gain, sprites, wave } = cast()
    wave.onComplete()
    const ally = arena.addPlayer(new Ymir(arena.scene, "second"))
    const target = enemy(10)
    ymir.refreshStats()
    ymir.refreshStats()
    expect(ymir.listenerCount("freeze-applied")).toBe(1)
    new Freeze(ally, ymir, 1000).start()
    new Freeze(ymir, ymir, 1000).start()
    const inactive = enemy(20)
    inactive.active = false
    new Freeze(inactive, ymir, 1000).start()
    ymir.health = 0
    new Freeze(target, ymir, 1000).start()
    ymir.health = ymir.maxHealth
    arena.scene.state = "idle"
    new Freeze(target, ymir, 1000).start()
    expect(gain).not.toHaveBeenCalled()
    expect(sprites.some(s => s instanceof MagicShieldFx)).toBe(false)
    arena.scene.disposeRoundResources()
    ymir.destroy()
    expect(ymir.listenerCount("freeze-applied")).toBe(0)
})

it("resolves exactly once even when the sprite is destroyed before contact", () => {
    const { sprites, wave, advance, enemy, ymir, events, gain, stop } = cast()
    const target = enemy(wave.to)
    sprites[0].destroy()
    expect(ymir.casting && ymir.moveLocked).toBe(true)
    expect(gain).not.toHaveBeenCalled()
    advance(wave.to)
    expect(target.frozen).toBe(true)
    expect(sprites).toHaveLength(3)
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
    expect(wave).toMatchObject({ from: 0, to: 260, duration: 420, ease: "Cubic.easeOut" })
    for (const progress of [0.12, 0.37, 0.5, 0.89]) {
        const radius = wave.to * (1 - (1 - progress) ** 3)
        wave.onUpdate({ getValue: () => radius, progress })
        const frame = animations.play[Math.floor(progress * animations.play.length)]
        expect(setFrame).toHaveBeenLastCalledWith(frame)
        expect(front.scale * frames[frame].sourceSize.w * NOVA_FRONT_RATIO).toBeCloseTo(radius)
    }
    wave.onComplete()
})

it("keeps the released wave at its origin after death", () => {
    const { ymir, sprites, wave, enemy, advance, gain } = cast()
    const target = enemy(wave.to)
    ymir.active = false
    ymir.emit("died")
    ymir.x = wave.to / 2
    wave.onUpdate({ getValue: () => wave.to / 2, progress: 0.2 })
    expect(sprites[0].x).toBe(0)
    expect(target.frozen).toBeFalsy()
    advance(wave.to)
    expect(gain).not.toHaveBeenCalled()
    expect(target.frozen).toBe(true)
    expect(sprites.some(s => s instanceof MagicShieldFx)).toBe(false)
    wave.onComplete()
    expect(target.frozen).toBe(true)
})

it.each(["shutdown", "destroy", "dispose", "idle"])("ends pending work on %s", (end) => {
    const { arena, sprites, wave, advance, events, enemy, ymir, stop, remove, gain } = cast()
    const target = enemy(1)
    const front = sprites[0]
    if (end === "dispose") arena.scene.disposeRoundResources()
    if (end === "destroy") events.emit("destroy")
    if (end === "shutdown") events.emit("shutdown")
    if (end === "idle") {
        arena.scene.state = "idle"
        events.emit("gamestate", "idle")
    }
    expect(stop).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(front.active).toBe(false)
    expect(events.listenerCount("gamestate")).toBe(0)
    expect(events.listenerCount("shutdown")).toBe(0)
    expect(events.listenerCount("destroy")).toBe(0)
    expect(ymir.listenerCount("shield-broken")).toBe(0)
    expect(gain).not.toHaveBeenCalled()
    expect(ymir.casting || ymir.moveLocked).toBe(false)
    const spriteCount = sprites.length
    arena.scene.state = "fighting"
    advance(wave.to)
    wave.onComplete()
    wave.onStop()
    expect(target.frozen).toBeFalsy()
    expect(sprites).toHaveLength(spriteCount)
    expect(gain).not.toHaveBeenCalled()
    if (end === "idle") {
        arena.scene.disposeRoundResources()
        expect(ymir.listenerCount("shield-broken")).toBe(0)
        expect(events.listenerCount("shutdown")).toBe(0)
    }
    if (end === "dispose" || end === "idle") expect(sprites).toHaveLength(0)
    expect(sprites.every((sprite) => !sprite.active)).toBe(true)
})
