import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { afterEach, expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup(name = "maximus") {
    const { scene, addEnemy, addPlayer } = createCombatArena()
    const hero = addPlayer(CharacterRegistry.create(name, scene, name), 200, 200)
    const enemy = addEnemy(MonsterRegistry.create("armored_skeleton", scene), 240, 200)
    hero.target = enemy
    const effects: MagicShieldFx[] = []
    Object.assign(scene, { add: permissive({ sprite: (x:number,y:number,key:string) => new Phaser.Physics.Arcade.Sprite(scene,x,y,key), existing: (object: unknown) => {
        if (object instanceof MagicShieldFx) effects.push(object)
        return object
    } }) })
    return { scene, addPlayer, hero, enemy, effects }
}

it.each(["animationcomplete", "animationstop"])("keeps protection through %s and unlocks only on depletion", end => {
    const { hero, enemy, effects } = setup()
    enemy.setScale(1.7)
    for (const [owner, attacker, scale] of [[hero, enemy, .4], [enemy, hero, enemy.scale * .4]] as const) {
        const gain = vi.fn(), broken = vi.fn()
        owner.on("gain-shield", gain)
        owner.on("shield-broken", broken)
        const hit = vi.spyOn(owner, "takeDamage")
        owner.castAbility()
        expect(hit.mock.calls.length).toBe(0)
        const fx = effects.at(-1)!
        expect(fx).toMatchObject({ x: owner.x, y: owner.y, scale })
        const amount = owner.shield
        expect(amount).toBeGreaterThan(0)
        fx.emit(end)
        expect(owner.shield).toBe(amount)
        const before = owner.health
        owner.takeDamage(amount / 2, attacker, "physical")
        expect(owner.health).toBe(before)
        expect(owner.shield).toBeLessThan(amount)
        expect(owner.manaLocked).toBe(true)
        owner.loseShield(owner.shield)
        expect(owner.manaLocked).toBe(false)
        expect(broken).toHaveBeenCalledOnce()
        expect(gain).toHaveBeenCalledOnce()
    }
})

it("does not restore a broken shield or consume a later grant when the first pulse ends", () => {
    const { hero, enemy, effects } = setup()
    hero.castAbility()
    hero.takeDamage(hero.shield * 2, enemy, "physical")
    expect(hero.shield).toBe(0)
    expect(hero.manaLocked).toBe(false)
    expect(effects[0].active).toBe(true)
    hero.castAbility()
    const next = hero.shield
    effects[0].emit("animationcomplete")
    expect(effects[1].active).toBe(true)
    expect(hero.shield).toBe(next)
    expect(hero.manaLocked).toBe(true)
    EventBus.emit("gamestate", "idle")
    expect(effects.every(fx => fx.lifecycle.isReleased)).toBe(true)
})

it.each(["ymir", "jacrost"])("separates %s's freezing targets from protected allies", name => {
    const { hero, enemy, scene, addPlayer, effects } = setup(name)
    const ally = addPlayer(CharacterRegistry.create("maximus", scene, "other"), 220, 240)
    type Counter = { to: number; onUpdate(t: {getValue(): number}): void; onComplete(): void }
    let counter!: Counter
    Object.assign(scene.tweens, { addCounter: (config: Counter) => { counter = config; return {stop() {}, remove() {}} } })
    hero.castAbility()
    expect(effects).toHaveLength(0)
    counter.onUpdate({ getValue: () => counter.to })
    expect(enemy.frozen).toBe(true)
    expect(effects).toHaveLength(name === "ymir" ? 0 : 2)
    counter.onComplete()
    const recipients = name === "ymir" ? [hero] : [hero, ally]
    expect(effects).toHaveLength(recipients.length)
    for (const unit of recipients) {
        expect(unit.shield).toBeGreaterThan(0)
        expect(effects).toContainEqual(expect.objectContaining({ x: unit.x, y: unit.y, scale: name === "ymir" ? .4 : .3 }))
    }
})

it("preserves Lalatina's projectile and grants a pulse only to nearby allies and herself", () => {
    const { hero, enemy, scene, addPlayer, effects } = setup("lalatina")
    const near = addPlayer(CharacterRegistry.create("maximus", scene, "near"), 230, 200)
    const far = addPlayer(CharacterRegistry.create("maximus", scene, "far"), 600, 600)
    Object.defineProperty(hero, "aura", { value: { placement: "front" } })
    const fire = vi.spyOn(HolyShield.prototype, "fire").mockReturnThis()
    hero.castAbility()
    expect(fire).toHaveBeenCalledWith(enemy)
    expect(effects).toHaveLength(2)
    for (const unit of [hero, near]) {
        expect(unit.shield).toBeGreaterThan(0)
        expect(effects).toContainEqual(expect.objectContaining({ x: unit.x, y: unit.y, scale: .4 }))
    }
    expect(far.shield).toBe(0)
})
