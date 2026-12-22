import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { WEB_SPEED_FACTOR } from "../../src/game/creature/Creature"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { WoodlandBind } from "../../src/game/objects/StatusEffect/WoodlandBind"
import { towerCommonAbilities } from "../../src/game/systems/MonsterAttacks/TowerMonsterBalance"
import { createTowerAbilityArena } from "../support/towerAbilityArena"
import { bodyExtentsOf } from "../../src/game/systems/Movement/ArenaBounds"
import { bodiesOverlap } from "../../src/game/systems/MonsterAttacks/TowerStrikePlacement"

import { Summon } from '../../src/game/systems/Summon'
import { guardsRaised, reinforcementLimits } from '../../src/game/systems/MonsterAttacks/EnemyGuards'

void Game
afterEach(() => vi.restoreAllMocks())

it.each([
    ['kobold_raider','strip'], ['drake','strip'], ['kobold_bomber','circles'],
    ['celestial_sentinel','cone'], ['solar_construct','strip'],
    ['void_watcher','circles'], ['abyssal_crawler','strip'],
] as const)('%s usa mana e acerta somente no impacto anunciado', (name,shape) => {
    const a = createTowerAbilityArena()
    const caster = a.spawn(name,'enemy',200,200)
    const victim = a.spawn('zombie','player',264,200)
    a.spawn('zombie','player',550,200)
    const cast = a.untilCast(caster)!
    expect(cast.strike?.shape).toBe(shape)
    expect(cast.manaAtCast).toBe(0)
    const before = victim.health
    const warning = cast.strike!.duration
    a.advance(warning/2)
    expect(victim.health).toBe(before)
    a.advance(warning/2+32)
    expect(victim.health).toBeLessThan(before)
})

describe("Ruptura (Elemental de Gelo) in the Tower", () => {
    it("casts by natural mana, explodes on the announced circle with cold damage and freezes", () => {
        const a = createTowerAbilityArena()
        const elemental = a.spawn("ice_elemental", "enemy", 200, 200)
        const ally = a.spawn("zombie", "enemy", 220, 200)
        const near = a.spawn("zombie", "player", 240, 200)
        const far = a.spawn("zombie", "player", 400, 200)
        const damage = vi.spyOn(near, "takeDamage")
        const cast = a.untilCast(elemental)!
        expect(cast).toBeDefined()
        expect(cast.manaAtCast).toBe(0)
        expect(cast.strike?.points[0]).toEqual({ x: 200, y: 200 })
        const before = a.health([near, far, ally])
        const { warning } = towerCommonAbilities.ice_elemental
        a.advance(warning - 32)
        expect(a.health([near, far, ally])).toEqual(before)
        a.advance(64)
        expect(near.health).toBeLessThan(before[0])
        expect(damage).toHaveBeenCalledWith(expect.any(Number), elemental, "cold", expect.any(Boolean), true, "Ruptura", undefined)
        expect(near.frozen).toBe(true)
        expect(far.health).toBe(before[1])
        expect(ally.health).toBe(before[2])
        expect(elemental.casting).toBe(false)
    })

    it("keeps the full bar until an enemy is inside the circle (validated before spending mana)", () => {
        const a = createTowerAbilityArena()
        const elemental = a.spawn("ice_elemental", "enemy", 100, 100)
        const far = a.spawn("zombie", "player", 400, 400)
        const casts = vi.fn()
        elemental.on("cast", casts)
        a.advance(15_000)
        expect(casts).not.toHaveBeenCalled()
        expect(elemental.mana).toBe(elemental.maxMana)
        far.teleportTo(150, 100)
        a.frame()
        expect(casts).toHaveBeenCalledTimes(1)
        expect(elemental.mana).toBe(0)
    })

    it("is cancelled by a freeze during the warning: no refund, no late impact", () => {
        const a = createTowerAbilityArena()
        const elemental = a.spawn("ice_elemental", "enemy", 200, 200)
        const near = a.spawn("zombie", "player", 240, 200)
        a.untilCast(elemental)
        a.advance(200)
        new Freeze(elemental, near, 300).start()
        expect(a.abilityOf(elemental).runner.active).toBe(false)
        expect(elemental.casting).toBe(false)
        const before = near.health
        a.advance(towerCommonAbilities.ice_elemental.warning * 2)
        expect(near.health).toBe(before)
        expect(elemental.mana).toBeLessThan(elemental.maxMana)
    })

    it("is cancelled by the caster's death: no impact after it", () => {
        const a = createTowerAbilityArena()
        const elemental = a.spawn("ice_elemental", "enemy", 200, 200)
        const near = a.spawn("zombie", "player", 240, 200)
        a.untilCast(elemental)
        elemental.emit("died", elemental)
        expect(a.abilityOf(elemental).runner.active).toBe(false)
        const before = near.health
        a.advance(towerCommonAbilities.ice_elemental.warning * 2)
        expect(near.health).toBe(before)
    })

    it("is cancelled by the end of the round and leaves nothing for the next one", () => {
        const a = createTowerAbilityArena()
        const elemental = a.spawn("ice_elemental", "enemy", 200, 200)
        const near = a.spawn("zombie", "player", 240, 200)
        a.untilCast(elemental)
        a.scene.state = "idle"
        a.frame()
        expect(a.abilityOf(elemental).runner.active).toBe(false)
        expect(elemental.casting).toBe(false)
        a.scene.state = "fighting"
        const before = near.health
        a.advance(towerCommonAbilities.ice_elemental.warning * 2)
        expect(near.health).toBe(before)
    })
})

describe("Bote (Lobo da Floresta) in the Tower", () => {
    it("leaps at the farthest enemy along the announced lane and hits each crossed enemy once", () => {
        const a = createTowerAbilityArena()
        const wolf = a.spawn("forest_wolf", "enemy", 50, 200)
        const ally = a.spawn("zombie", "enemy", 150, 200)
        const crossed = a.spawn("zombie", "player", 200, 200)
        const farthest = a.spawn("zombie", "player", 380, 200)
        const off = a.spawn("zombie", "player", 200, 380)
        const hits = vi.spyOn(crossed, "takeDamage")
        const cast = a.untilCast(wolf)!
        expect(cast.strike?.shape).toBe("strip")
        expect(cast.strike?.points[0]).toEqual({ x: 380, y: 200 })
        const before = a.health([crossed, farthest, off, ally])
        a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect(Math.hypot(wolf.x - farthest.x, wolf.y - farthest.y)).toBeLessThan(80)
        expect(crossed.health).toBeLessThan(before[0])
        expect(farthest.health).toBeLessThan(before[1])
        expect(off.health).toBe(before[2])
        expect(ally.health).toBe(before[3])
        expect(hits.mock.calls.filter((call) => call[5] === "Bote")).toHaveLength(1)
    })

    it("does not chase: the lane stays where it was announced", () => {
        const a = createTowerAbilityArena()
        const wolf = a.spawn("forest_wolf", "enemy", 50, 200)
        const target = a.spawn("zombie", "player", 380, 200)
        a.untilCast(wolf)
        target.teleportTo(380, 420)
        const before = target.health
        a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect(target.health).toBe(before)
    })

    it("does not move when rooted at the impact", () => {
        const a = createTowerAbilityArena()
        const wolf = a.spawn("forest_wolf", "enemy", 50, 200)
        const target = a.spawn("zombie", "player", 380, 200)
        a.untilCast(wolf)
        new WoodlandBind(wolf, target, "root", 2000).start()
        a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect(wolf.x).toBe(50)
    })

    it("lands clear of a large target's scaled body", () => {
        const a = createTowerAbilityArena()
        const wolf = a.spawn("forest_wolf", "enemy", 50, 200)
        const giant = a.spawn("zombie", "player", 300, 200)
        giant.setScale(giant.scale * 3)
        const extents = bodyExtentsOf(giant)
        expect(extents.left + extents.right).toBeGreaterThan(64)
        a.untilCast(wolf)
        a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect(wolf.x).not.toBe(50)
        expect(bodiesOverlap(wolf, bodyExtentsOf(wolf), { x: giant.x, y: giant.y, extents: bodyExtentsOf(giant) })).toBe(false)
    })

    it("with a free landing ahead, leaps toward the target and stops just clear of its body", () => {
        const a = createTowerAbilityArena()
        const wolf = a.spawn("forest_wolf", "enemy", 180, 200)
        const target = a.spawn("zombie", "player", 260, 200)
        const start = Math.abs(target.x - wolf.x)
        a.untilCast(wolf)
        a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect(wolf.y).toBeCloseTo(200, 6)
        expect(wolf.x).toBeGreaterThan(180)
        expect(wolf.x).toBeLessThan(target.x)
        expect(Math.abs(target.x - wolf.x)).toBeLessThan(start)
        const extents = { wolf: bodyExtentsOf(wolf), target: bodyExtentsOf(target) }
        expect(bodiesOverlap(wolf, extents.wolf, { x: target.x, y: target.y, extents: extents.target })).toBe(false)
        // Contact: the facing edges are only the landing gap apart.
        expect(target.x - extents.target.left - (wolf.x + extents.wolf.right)).toBeLessThan(4)
    })

    it("stays put when its landing is taken during the warning", () => {
        const scenario = () => {
            const a = createTowerAbilityArena()
            const wolf = a.spawn("forest_wolf", "enemy", 50, 200)
            const target = a.spawn("zombie", "player", 380, 200)
            const blocker = a.spawn("zombie", "player", 380, 420)
            return { a, wolf, target, blocker }
        }
        const free = scenario()
        free.a.untilCast(free.wolf)
        free.a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        const landing = { x: free.wolf.x, y: free.wolf.y }
        expect(landing.x).not.toBe(50)

        const taken = scenario()
        taken.a.untilCast(taken.wolf)
        taken.blocker.teleportTo(landing.x, landing.y)
        const before = taken.target.health
        taken.a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect({ x: taken.wolf.x, y: taken.wolf.y }).toEqual({ x: 50, y: 200 })
        expect(taken.target.health).toBe(before)
    })

    it("lands inside the walls in a corner", () => {
        const a = createTowerAbilityArena()
        const wolf = a.spawn("forest_wolf", "enemy", 400, 400)
        const corner = a.spawn("zombie", "player", 6, 6)
        a.untilCast(wolf)
        a.advance(towerCommonAbilities.forest_wolf.warning + 32)
        expect(wolf.x).toBeGreaterThanOrEqual(0)
        expect(wolf.y).toBeGreaterThanOrEqual(0)
        expect(Math.hypot(wolf.x - corner.x, wolf.y - corner.y)).toBeGreaterThan(16)
    })
})

describe("Teia (Aranha da Floresta) in the Tower", () => {
    it("webs the announced circle, slowing whoever is there at the impact", () => {
        const a = createTowerAbilityArena()
        const spider = a.spawn("forest_spider", "enemy", 100, 200)
        const target = a.spawn("zombie", "player", 260, 200)
        const cast = a.untilCast(spider)!
        expect(cast.strike?.points[0]).toEqual({ x: 260, y: 200 })
        const before = target.health
        a.advance(towerCommonAbilities.forest_spider.warning + 32)
        expect(target.health).toBeLessThan(before)
        expect(target.webbed).toBe(true)
        target.target = spider
        target.moveToTarget()
        const velocity = target.body.velocity
        expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(target.speed * WEB_SPEED_FACTOR, 6)
    })

    it("hits untargetable units inside the area but not invulnerable ones", () => {
        const a = createTowerAbilityArena()
        const spider = a.spawn("forest_spider", "enemy", 100, 200)
        const target = a.spawn("zombie", "player", 260, 200)
        const hidden = a.spawn("zombie", "player", 270, 200)
        const protectedUnit = a.spawn("zombie", "player", 250, 200)
        hidden.canBeTargeted = false
        a.untilCast(spider)
        protectedUnit.revivalProtectionUntil = a.clock.nowMs + 10_000
        const before = a.health([target, hidden, protectedUnit])
        a.advance(towerCommonAbilities.forest_spider.warning + 32)
        expect(target.health).toBeLessThan(before[0])
        expect(hidden.health).toBeLessThan(before[1])
        expect(protectedUnit.health).toBe(before[2])
    })
})

describe("root and web in the Tower movement", () => {
    it("a root holds the unit in place but lets it attack in range", () => {
        const a = createTowerAbilityArena()
        const unit = a.spawn("zombie", "player", 100, 100)
        const enemy = a.spawn("zombie", "enemy", 400, 400)
        new WoodlandBind(unit, enemy, "root", 1000).start()
        unit.target = enemy
        unit.withTargetUpdate()
        expect(Math.hypot(unit.body.velocity.x, unit.body.velocity.y)).toBe(0)
        enemy.teleportTo(110, 100)
        unit.withTargetUpdate()
        expect(unit.attacking).toBe(true)
    })

    it("the bind recovery of a round never blocks the next round", () => {
        const a = createTowerAbilityArena()
        const unit = a.spawn("zombie", "player", 100, 100)
        unit.recoverUntil = a.clock.nowMs + 10_000
        Object.assign(a.scene, { roundFlowInstance: { reset() {} }, changeState() {}, disposeRoundResources() {} })
        a.scene.resetFloor()
        expect(unit.recoverUntil).toBe(0)
    })
})

it.each(['infernal_brute', 'wraith'] as const)('%s: sinaliza, atinge o alvo, preserva aliados e aceita esquiva', name => {
    const a = createTowerAbilityArena()
    const owner = a.spawn(name, 'enemy', 200,200)
    const ally = a.spawn('skeleton', 'enemy', 244,200)
    const near = a.spawn('zombie', 'player', 246,200)
    const escaping = a.spawn('zombie', 'player', 248,200)
    const strike = a.untilCast(owner)!.strike!
    expect(strike.shape).toBe(name === 'wraith' ? 'circles' : 'cone')
    escaping.teleportTo(40,40)
    owner.health = owner.maxHealth / 2
    const healed = vi.spyOn(owner,'heal')
    const before = a.health([near,escaping,ally])
    a.advance(strike.duration - 32)
    expect(a.health([near,escaping,ally])).toEqual(before)
    a.advance(64)
    expect(near.health).toBeLessThan(before[0])
    expect(a.health([escaping,ally])).toEqual(before.slice(1))
    expect(healed).toHaveBeenCalledTimes(name === 'wraith' ? 1 : 0)
})

it.each(['lich','skeleton_necromancer'] as const)('%s: recusa espécie e mestre inválidos, respeita lotação, total e morte',name=>{
    const a = createTowerAbilityArena()
    const master = a.spawn(name,'enemy',220,220)
    const hero = a.spawn('zombie','player',310,220)
    expect(Summon.guard(hero)).toBeUndefined()
    expect(Summon.guard(master,'unknown')).toBeUndefined()
    expect(Summon.guard(master,'skeleton_necromancer')).toBeUndefined()
    expect(guardsRaised.has(master)).toBe(false)
    const limits = reinforcementLimits[name]
    const guards = Array.from({length:limits.active},()=>Summon.guard(master)!)
    expect(guards.every(u=>u?.master===master && u.getEnemyTeam()===hero.team)).toBe(true)
    expect(Summon.guard(guards[0])).toBeUndefined()
    expect(Summon.guard(master)).toBeUndefined()
    for (let i=limits.active;i<limits.total;i++) {
        guards.shift()!.destroy(true)
        guards.push(Summon.guard(master)!)
    }
    expect(guardsRaised.get(master)).toBe(limits.total)
    expect(Summon.guard(master)).toBeUndefined()
    master.health = 0
    master.die()
    // The test group retains destroyed sprites until the end of the round.
    for (const guard of guards) expect(guard.active).toBe(false)
    expect(master.team.minions.getChildren().filter(u=>u.master===master && u.active)).toHaveLength(0)
    expect(Summon.guard(master)).toBeUndefined()
})
