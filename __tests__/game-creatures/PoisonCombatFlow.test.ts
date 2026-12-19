import { afterEach, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))
import { Game } from "../../src/game/scenes/Game"
import { Lizwan } from "../../src/game/creature/classes/Lizwan"
import { Frank } from "../../src/game/creature/classes/Frank"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { PoisonerTrait } from "../../src/game/systems/Traits/PoisonerTrait"
import { createCombatArena } from "../support/combatArena"
import { EventBus } from "../../src/game/tools/EventBus"
import { PoisonAttack } from "../../src/game/fx/PoisonAttack"
import { PoisonHit } from "../../src/game/fx/PoisonHit"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { Edno } from "../../src/game/creature/classes/Edno"
import { PoisonBubble } from "../../src/game/objects/Projectile/PoisonBubble"
import { permissive } from "../support/phaserRuntimeStub"

afterEach(() => { EventBus.emit("gamestate", "idle") })

function combat() {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const liz = addPlayer(new Lizwan(scene, "liz"))
    const frank = addPlayer(new Frank(scene, "frank"))
    const target = addEnemy(new Skeleton(scene, "skeleton"), 30, 40)
    // The runtime stub ignores Phaser's optional listener context.
    const once = target.once.bind(target)
    vi.spyOn(target, "once").mockImplementation((event, fn, context) => once(event, context ? fn.bind(context) : fn))
    target.health = target.maxHealth = 50000
    liz.target = frank.target = target
    scene.onHitFx = Game.prototype.onHitFx.bind(scene)
    const created: unknown[] = []
    Object.assign(scene, { add: permissive({ sprite: scene.add.sprite, existing: (object: unknown) => created.push(object) }) })
    const damage = vi.spyOn(target, "takeDamage")
    const contacts = () => created.filter(o => o instanceof PoisonHit)
    const applications = () => created.filter(o => o instanceof PoisonAttack)
    const stacks = () => [...target.statusEffects].filter((e): e is Dot => e instanceof Dot)
    return { scene, overlaps, addPlayer, liz, frank, target, contacts, applications, stacks, damage }
}

it("intercepts poison at the projectile coordinates with one targetless contact and no damage", () => {
    const { scene, overlaps, addPlayer, liz, frank, target, contacts, damage } = combat()
    const edno = addPlayer(new Edno(scene, "guard"))
    Object.assign(scene, { projectiles: permissive({}) })
    const allyDamage = [edno, liz, frank].map(unit => vi.spyOn(unit, "takeDamage"))
    const barrier = new EdnoSpectralShield(edno, 1, () => {})
    try {
        const shield = overlaps.find(o => o.group === scene.projectiles)!
        const shot = new PoisonBubble(scene, target.x, target.y, target, "Poison Bubble").fireAtAngle(Math.PI)
        shot.setPosition(19, 27)
        expect(shot.active).toBe(true)
        const hit = vi.spyOn(scene, "onHitFx")
        shield.callback(shield.projectile, shot)
        expect(shot.active).toBe(false)
        expect(hit).toHaveBeenCalledExactlyOnceWith("poison", 19, 27)
        expect(contacts()).toHaveLength(1)
        expect(contacts()[0]).toMatchObject({ x: 19, y: 27, target: undefined })
        expect(edno.statusEffects.size).toBe(0)
        for (const takeDamage of [damage, ...allyDamage]) expect(takeDamage).not.toHaveBeenCalled()
    } finally {
        barrier.cleanup()
    }
})

it("keeps independent immediate and catch-up pulses until target death", () => {
    const { liz, target, contacts, applications, stacks, damage } = combat()
    liz.landAttack()
    liz.landAttack()
    expect(stacks()).toHaveLength(2)
    expect(applications()).toHaveLength(2)
    expect(contacts()).toHaveLength(0)
    const period = stacks()[0].tickRate
    liz.emit("died")
    for (const dot of stacks()) dot.update(period / 2)
    expect(contacts()).toHaveLength(2)
    expect(damage.mock.calls.at(-1)?.[5]).toBe(liz.abilityName)
    for (const dot of stacks()) dot.update(period * 1.5)
    expect(contacts()).toHaveLength(6)
    const active = stacks()
    target.emit("died")
    for (const dot of active) dot.update(period)
    expect(stacks()).toHaveLength(0)
    expect(contacts()).toHaveLength(6)
})

it("catalyzes all sources once per cast without spending their remaining ticks", () => {
    const { liz, target, frank, contacts, stacks, damage } = combat()
    expect(liz.castAbility()).toBe(false)
    liz.landAttack()
    const first = stacks()[0]
    liz.castAbility()
    const single = damage.mock.calls.at(-1)![0]
    new Dot({ ...first, user: frank }).start()
    const remaining = stacks().map(d => d.getRemainingRawDamage())
    liz.castAbility(2)
    const cast = damage.mock.calls.at(-1)!
    expect(cast[0]).toBeCloseTo(single * 4)
    expect(cast[1]).toBe(liz)
    expect(cast.slice(2)).toEqual(["poison", false, true, "Veneno Catalisador"])
    expect(stacks().map(d => d.getRemainingRawDamage())).toEqual(remaining)
    target.active = false
    expect(liz.castAbility()).toBe(false)
    expect(contacts()).toHaveLength(2)
})

it("routes only Frank's third drain to poison, excluding shock and fully blocked hits", () => {
    const { liz, frank, target, contacts, damage } = combat()
    const trait = new PoisonerTrait(["lizwan", "frank"])
    trait.startApplying([liz, frank])
    trait.tryApply(frank)
    frank.health = 1
    frank.landAttack()
    frank.landAttack()
    expect(contacts()).toHaveLength(0)
    frank.landAttack()
    expect(frank.health).toBeGreaterThan(1)
    expect(damage.mock.calls.slice(-2).map(c => c[5])).toEqual([frank.abilityName, "Nervous System Shock"])
    target.armor = 100
    target.takeDamage(1, frank, "poison")
    expect(contacts()).toHaveLength(1)
})
