import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { Ymir } from "../../src/game/creature/classes/Ymir"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { EventBus } from "../../src/game/tools/EventBus"

interface Wave {
    duration: number
    onUpdate(t: { getValue(): number; progress: number }): void
    onComplete(): void
    onStop(): void
}

function setup() {
    const arena = createCombatArena()
    const { scene } = arena
    const events = new EventEmitter()
    const waves: Wave[] = []
    const sprites: Phaser.GameObjects.Sprite[] = []
    const shields = () => sprites.filter(s => s instanceof MagicShieldFx)
    Object.assign(scene, { events, perRoundFx: { add: (sprite: Phaser.GameObjects.Sprite) => sprites.push(sprite) } })
    Object.assign(scene.tweens, { addCounter(config: Wave) {
        // Damage numbers also use counters during a lethal hit.
        if ("to" in config && config.to === 260) waves.push(config)
        return { stop: config.onStop, remove: vi.fn() }
    } })
    const ymir = arena.addPlayer(new Ymir(scene, "ymir"), 100, 100)
    const enemy = (x: number) => arena.addEnemy(MonsterRegistry.create("zombie", scene), x, 100)
    const target = enemy(130)
    ymir.target = target
    const starts: number[] = []
    const start = ymir.startCastingAbility.bind(ymir)
    vi.spyOn(ymir, "startCastingAbility").mockImplementation(() => {
        starts.push(ymir.mana)
        start()
    })
    const charge = () => {
        const count = starts.length
        const ms = (ymir.maxMana - ymir.mana) * 1000 / ymir.manaPerSecond
        ymir.regenMana(ms - 16)
        expect(starts).toHaveLength(count)
        ymir.regenMana(17)
        expect(starts).toHaveLength(count + 1)
        expect(starts[count]).toBe(ymir.maxMana)
        expect(ymir.mana).toBe(0)
        expect(waves).toHaveLength(count + 1)
        return waves[count]
    }
    const advance = (wave: Wave, radius: number) => wave.onUpdate({ getValue: () => radius, progress: 2 * Math.asin(radius / 260) / Math.PI })
    return { arena, events, ymir, enemy, target, charge, advance, shields, sprites, waves }
}

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("grants one immediate shield and pulse per contact at Ymir's current position", () => {
    const { arena, ymir, enemy, target, charge, advance, shields } = setup()
    const far = enemy(300)
    const gain = vi.spyOn(ymir, "gainShield")
    const wave = charge()
    advance(wave, 29)
    expect(gain).not.toHaveBeenCalled()
    advance(wave, 30)
    expect(target.frozen).toBe(true)
    expect(gain).toHaveBeenCalledExactlyOnceWith(ymir.abilityPower * 0.75, { healer: ymir, source: ymir.abilityName })
    expect(shields()).toHaveLength(1)
    const freeze = [...target.statusEffects].find(s => s instanceof Freeze)!
    expect(freeze.duration).toBe(1000)
    freeze.update(freeze.duration)
    arena.playAnimation(ymir)
    ymir.teleportTo(290, 110)
    advance(wave, 190)
    expect(target.frozen || far.frozen).toBeFalsy()
    advance(wave, 200)
    expect(far.frozen).toBe(true)
    expect(shields()[1]).toMatchObject({ x: ymir.x, y: ymir.y })
    expect(shields()[1]).not.toBe(shields()[0])
    expect(ymir.shield).toBeCloseTo(2 * ymir.abilityPower * 0.75)
    wave.onComplete()
    expect(shields()).toHaveLength(2)
    expect(gain).toHaveBeenCalledTimes(2)
})

it("regenerates through shields and launches independent overlapping waves", () => {
    const { arena, ymir, target, charge, advance, shields, sprites, events } = setup()
    ymir.manaPerSecond = ymir.maxMana
    const first = charge()
    const firstSprite = sprites[0]
    advance(first, 40)
    expect(ymir.shield).toBeGreaterThan(0)
    arena.playAnimation(ymir)
    ymir.regenMana(100)
    expect(ymir.mana).toBeGreaterThan(0)
    const mana = ymir.mana
    ymir.gainMana(ymir.manaPerAttack)
    expect(ymir.mana).toBeGreaterThan(mana)
    expect(ymir.listenerCount("shield-broken")).toBe(0)
    ymir.teleportTo(200, 100)
    const second = charge()
    const secondSprite = sprites.at(-1)!
    expect(secondSprite).not.toBe(firstSprite)
    advance(second, 70)
    advance(first, 240)
    expect([firstSprite.x, secondSprite.x]).toEqual([100, 200])
    expect([...target.statusEffects].filter(s => s instanceof Freeze)).toHaveLength(2)
    expect(shields()).toHaveLength(2)
    first.onComplete()
    expect(firstSprite.active).toBe(false)
    expect(secondSprite.active).toBe(true)
    expect(ymir.casting && ymir.moveLocked).toBe(true)
    arena.playAnimation(ymir)
    second.onComplete()
    expect(events.listenerCount("gamestate")).toBe(0)
    expect(ymir.manaLocked).toBe(false)
    ymir.regenMana(100)
    expect(ymir.mana).toBeGreaterThan(0)
})

it.each(["animationcomplete", "animationstop"])("resumes movement and attacks on casting %s", end => {
    const { arena, target, ymir, charge } = setup()
    const wave = charge()
    ymir.emit(end, { key: "other" })
    expect(ymir.casting && ymir.moveLocked).toBe(true)
    ymir.emit(end, { key: arena.lastPlay(ymir) })
    expect(ymir.casting || ymir.moveLocked).toBe(false)
    target.x = 500
    ymir.update(0, 16)
    expect(arena.lastPlay(ymir)).toContain("walking")
    target.x = 130
    ymir.update(16, 16)
    expect(ymir.attacking).toBe(true)
    wave.onComplete()
})

it("rejects a second nova when a lethal basic attack fills mana after death", () => {
    const { arena, ymir, charge, advance, target, waves, shields } = setup()
    arena.addPlayer(new Ymir(arena.scene, "ally"), 250, 100)
    const cast = vi.fn()
    ymir.on("cast", cast)
    ymir.manaPerSecond = ymir.maxMana
    const first = charge()
    arena.playAnimation(ymir)
    ymir.regenMana(1000 * (ymir.maxMana - ymir.manaOnHit / 2) / ymir.manaPerSecond)
    expect(ymir.mana).toBeLessThan(ymir.maxMana)
    expect(ymir.mana + ymir.manaOnHit).toBeGreaterThanOrEqual(ymir.maxMana)

    target.onAttackLand("normal", ymir, ymir.maxHealth * 10)
    expect(ymir.active).toBe(false)
    expect(arena.scene.state).toBe("fighting")
    expect(waves).toHaveLength(1)
    expect(cast).toHaveBeenCalledOnce()
    expect(ymir.casting || ymir.moveLocked).toBe(false)
    advance(first, 260)
    expect(target.frozen).toBe(true)
    expect(shields()).toHaveLength(0)
    first.onComplete()
})

it("keeps a released wave when freeze interrupts the casting pose", () => {
    const { ymir, charge, advance, target } = setup()
    const wave = charge()
    new Freeze(ymir, target, wave.duration).start()
    expect(ymir.casting || ymir.moveLocked).toBe(false)
    advance(wave, Math.abs(target.x - ymir.x))
    expect(target.frozen).toBe(true)
    expect(ymir.shield).toBeGreaterThan(0)
    wave.onComplete()
})

it("continues freezing after death while another ally fights", () => {
    const { arena, ymir, charge, advance, shields, target, sprites } = setup()
    arena.addPlayer(new Ymir(arena.scene, "ally"), 250, 100)
    const wave = charge()
    ymir.die()
    expect(arena.scene.state).toBe("fighting")
    expect(ymir.casting || ymir.moveLocked).toBe(false)
    advance(wave, 260)
    expect(target.frozen).toBe(true)
    expect(ymir.shield).toBe(0)
    expect(shields()).toHaveLength(0)
    wave.onComplete()
    expect(sprites[0].active).toBe(false)
})
