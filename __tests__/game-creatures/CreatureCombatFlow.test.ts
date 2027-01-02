import { describe, expect, it, vi } from "vitest"

// Real Creature/Character/Monster, Skeleton, Archer (with real arrows), Summon and the Game
// round-resolution methods run here; only the Phaser engine is the permissive runtime stub.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

// The scene goes first so modules load in the same order as in the app (avoids import cycles).
import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Summon } from "../../src/game/systems/Summon"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { SniperTrait } from "../../src/game/systems/Traits/SniperTrait"
import { Rogue } from "../../src/game/creature/classes/Mordred"
import { ParticleBurstPool } from "../../src/game/fx/ParticleBurstPool"
import { GRAPHICS_PROFILES, scaleParticleQuantity } from "../../src/game/systems/Graphics/GraphicsQuality"
import { SMOKE_BURST_PARTICLES } from "../../src/game/fx/Blood"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { createCombatArena, type CombatArena } from "../support/combatArena"

void Game

it("detaches the consumed batch before callbacks and stops when a callback ends combat", () => {
    const arena = createCombatArena()
    const owner = ranged(arena)
    const target = melee(arena)
    const next = vi.fn(() => 0)
    const extra = vi.fn(() => 0)
    owner.pendingAttackBonuses.set("first", () => {
        expect(owner.pendingAttackBonuses.size).toBe(0)
        owner.pendingAttackBonuses.set("first", next)
        arena.scene.state = "idle"
        return 0
    })
    owner.pendingAttackBonuses.set("second", extra)
    const hp = target.health
    owner.onAttackLand("normal", target)
    expect(target.health).toBe(hp)
    expect(extra).not.toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
    expect(owner.pendingAttackBonuses.get("first")).toBe(next)
})

/** Abilities stay out of the cases that are not about them. */
function noCasts<T extends Creature>(creature: T): T {
    creature.manaLocked = true
    return creature
}

function melee(arena: CombatArena, x = 0, y = 0) {
    return noCasts(arena.addEnemy(new Skeleton(arena.scene), x, y))
}

function ranged(arena: CombatArena, x = 0, y = 0, id = `archer-${Math.random()}`) {
    return noCasts(arena.addPlayer(new Archer(arena.scene, id), x, y))
}

it("keeps default basic feedback and respects resolved blocks", () => {
    const arena = createCombatArena()
    const attacker = ranged(arena)
    const victim = melee(arena, 42, 0)
    const fx = vi.spyOn(arena.scene, "onHitFx")
    victim.takeDamage(1, attacker, "normal", false, true, "Attack", "basic-attack")
    expect(fx).toHaveBeenLastCalledWith("normal", victim.x, victim.y, victim)
    victim.takeDamage(0, attacker, "normal", false, true, "Attack", "basic-attack")
    expect(fx).toHaveBeenLastCalledWith("block", victim.x, victim.y, victim)
})

function summonFor(arena: CombatArena, master: Creature) {
    const summon = noCasts(arena.record(Summon.summon("skeleton", master)))
    summon.refreshStats()
    noCasts(summon)
    return summon
}

const velocityOf = (creature: Creature) => Math.hypot(creature.body.velocity.x, creature.body.velocity.y)

/** A distance inside the ranged unit's reach and outside the melee unit's. */
function betweenRanges(meleeUnit: Creature, rangedUnit: Creature) {
    return (meleeUnit.calculateAttackRange() + rangedUnit.calculateAttackRange()) / 2
}

describe("Giantslayer damage", () => {
    it("triggers Night Edge when a capped Giantslayer hit breaks a shield and rounds just above the threshold", () => {
        const arena = createCombatArena({ state: "idle" })
        Object.assign(arena.scene, { saveProgress: vi.fn() })
        const holder = melee(arena)
        const victim = ranged(arena)
        holder.equipItem(ItemRegistry.create("giantslayer", arena.scene))
        victim.equipItem(ItemRegistry.create("nightedge", arena.scene))
        arena.scene.state = "fighting"
        victim.maxHealth = 200
        victim.health = 180
        victim.armor = 35
        victim.shield = 40

        victim.takeDamage(2000, holder, "normal")

        expect(victim.shield).toBe(0)
        expect(victim.health).toBeCloseTo(120, 12)
        expect(victim.canBeTargeted).toBe(false)
    })

    it("keeps both clouds at the cast positions after Mordred dies during combat", () => {
        const arena = createCombatArena({ state: "idle" })
        const { scene } = arena
        const pool = new ParticleBurstPool(
            () => ({ explode: vi.fn(), destroy: vi.fn(), getAliveParticleCount: () => 0, maxAliveParticles: 0 }),
            () => GRAPHICS_PROFILES.normal
        )
        Object.assign(scene, { particleBursts: pool, events: new Phaser.Events.EventEmitter() })
        const caster = arena.addPlayer(new Rogue(scene, "rogue"), 400, 300)
        const ally = ranged(arena, 240, 260)
        const victim = melee(arena, 120, 100)
        victim.health = victim.maxHealth = 50000
        const sprite = vi.spyOn(scene.add, "sprite")
        scene.state = "fighting"
        const origin = { x: caster.x, y: caster.y }
        caster.castAbility()
        const destination = { x: caster.x, y: caster.y }
        const clouds = sprite.mock.calls.flatMap((args, i) =>
            String(args[2]).startsWith("fx-shadow-step") ? [sprite.mock.results[i].value as Phaser.GameObjects.Sprite] : []
        )
        const reserved = pool.reservedSmoke
        expect(reserved).toBeGreaterThan(0)
        caster.teleportTo(300, 400)
        caster.takeDamage(caster.health * 2, victim, "true")
        expect(caster.active).toBe(false)
        expect(ally.active && victim.active).toBe(true)
        expect(scene.state).toBe("fighting")
        expect(clouds).toMatchObject([{ ...origin, active: true }, { ...destination, active: true }])
        expect(pool.reservedSmoke).toBe(reserved)
        clouds[1].emit("animationcomplete")
        expect(pool.reservedSmoke).toBe(reserved / 2)
        clouds[0].emit("animationcomplete")
        expect(pool.reservedSmoke).toBe(0)
        pool.dispose()
    })

    it.each([
        ["Night Edge", "normal"],
        ["Sniper", "normal"],
        ["Night Edge", "low"],
        ["Sniper", "low"],
    ] as const)("preserves one effective %s puff on %s (low starts two bursts below cap)", (protection, preset) => {
        const arena = createCombatArena({ state: "idle" })
        const { scene } = arena
        const profile = GRAPHICS_PROFILES[preset]
        const cap = profile.particles.maxAliveParticles
        const cost = scaleParticleQuantity(SMOKE_BURST_PARTICLES, profile)
        let alive = 0
        const smoke = vi.fn((count: number) => {
            alive += count
        })
        const pool = new ParticleBurstPool(
            (style) => ({
                explode: style === "smoke" ? smoke : vi.fn(),
                destroy: vi.fn(),
                getAliveParticleCount: () => (style === "smoke" ? alive : 0),
                maxAliveParticles: cap,
            }),
            () => profile
        )
        Object.assign(scene, { particleBursts: pool, events: new Phaser.Events.EventEmitter() })
        const victim = ranged(arena, 120, 100)
        Object.assign(arena.enemyTeam, { activeTraits: [] })
        const caster = arena.addEnemy(new Rogue(scene, "rogue"), 400, 300)
        const sniper = new SniperTrait([victim.name])
        sniper.activeStage = sniper.maxStage
        const modifier = protection === "Sniper" ? sniper : ItemRegistry.create("nightedge", scene)
        modifier.applyModifier(victim)
        modifier.cleanup(victim)
        modifier.applyModifier(victim)
        if (preset === "low") {
            pool.burst("smoke", 0, 0, Math.round((cap - 2 * cost) / profile.particles.quantityScale))
            expect(alive).toBe(cap - 2 * cost)
            smoke.mockClear()
        }
        const sprite = vi.spyOn(scene.add, "sprite")
        const burst = vi.spyOn(pool, "burst")
        vi.spyOn(caster, "calculateDamage").mockReturnValue({ value: victim.maxHealth * 10, crit: false })
        scene.state = "fighting"
        caster.castAbility()
        expect(victim.canBeTargeted).toBe(false)
        expect(smoke.mock.calls).toEqual([[cost, victim.x, victim.y]])
        expect(burst.mock.calls.filter(([style]) => style === "smoke")).toEqual([["smoke", victim.x, victim.y, SMOKE_BURST_PARTICLES]])
        const active = sprite.mock.calls.flatMap((args, i) =>
            String(args[2]).startsWith("fx-shadow-step") && sprite.mock.results[i].value.active ? [args[2]] : []
        )
        expect(active).toEqual(preset === "low" ? [] : ["fx-shadow-step-departure", "fx-shadow-step-arrival"])
        expect(pool.reservedSmoke).toBe(active.length * cost)
        expect(alive + pool.reservedSmoke).toBeLessThanOrEqual(cap)
        modifier.cleanup(victim)
        pool.dispose()
    })

    it.each(["Night Edge", "Sniper"])("stops at the %s threshold and triggers untargetability", (protection) => {
        const arena = createCombatArena({ state: "idle" })
        Object.assign(arena.scene, { saveProgress: vi.fn() })
        const holder = melee(arena)
        const victim = ranged(arena)
        holder.equipItem(ItemRegistry.create("giantslayer", arena.scene))
        let thresholdHealth = 600
        if (protection === "Night Edge") {
            victim.equipItem(ItemRegistry.create("nightedge", arena.scene))
        } else {
            const sniper = new SniperTrait([victim.name])
            sniper.activeStage = sniper.maxStage
            sniper.applyModifier(victim)
            thresholdHealth = 1000 * sniper.stages.get(sniper.activeStage)!.untargetableThreshold
        }
        arena.scene.state = "fighting"
        victim.maxHealth = 1000
        victim.health = 700
        victim.armor = 50
        victim.shield = 0
        expect(victim.canBeTargeted).toBe(true)
        victim.takeDamage(2000, holder, "normal")
        expect(victim.health).toBeCloseTo(thresholdHealth)
        expect(victim.canBeTargeted).toBe(false)
    })

    it("lands successive attack impacts on the current target using its own armor", () => {
        const arena = createCombatArena({ state: "idle" })
        const holder = melee(arena)
        holder.equipItem(ItemRegistry.create("giantslayer", arena.scene))
        vi.spyOn(holder, "calculateDamage").mockReturnValue({ value: 100, crit: false })
        const first = ranged(arena, 10)
        const second = ranged(arena, 20)
        first.attackLocked = second.attackLocked = true
        first.armor = 50
        second.armor = 20
        const firstHealth = first.health
        const secondHealth = second.health
        arena.scene.state = "fighting"

        arena.frame()
        arena.frame()
        expect(holder.target).toBe(first)
        arena.playAnimation(holder)
        expect(firstHealth - first.health).toBeCloseTo(65)
        expect(second.health).toBe(secondHealth)

        first.removeFromEnemyTarget(1000)
        arena.frame()
        arena.frame()
        expect(holder.target).toBe(second)
        arena.playAnimation(holder)
        expect(secondHealth - second.health).toBeCloseTo(86)
        expect(firstHealth - first.health).toBeCloseTo(65)
    })

    it("uses the current victim's armor only for the holder and never debuffs the victim", () => {
        const arena = createCombatArena({ state: "idle" })
        Object.assign(arena.scene, { saveProgress: vi.fn() })
        const holder = ranged(arena)
        const ally = ranged(arena)
        const first = melee(arena)
        const second = melee(arena)
        const item = ItemRegistry.create("giantslayer", arena.scene)
        holder.equipItem(item)
        second.equipItem(ItemRegistry.create("giantslayer", arena.scene))
        arena.scene.state = "fighting"
        // Keep both victims alive through the full sequence of hits.
        first.health = second.health = 1000
        first.armor = 50
        second.armor = 20
        ally.armor = 50
        expect(first.takeDamage(100, holder, "normal", true)).toBeCloseTo(65)
        expect(first.armor).toBe(50)
        expect(first.takeDamage(100, ally, "normal")).toBeCloseTo(50)
        expect(first.takeDamage(100, summonFor(arena, holder), "normal")).toBeCloseTo(50)
        expect(second.takeDamage(100, holder, "fire")).toBeCloseTo(86)
        second.armor = 0
        expect(second.takeDamage(100, holder, "normal")).toBe(100)
        expect(ally.takeDamage(100, second, "normal")).toBeCloseTo(65)

        arena.scene.state = "idle"
        holder.requestUnequip(item)
        arena.scene.state = "fighting"
        expect(first.takeDamage(100, holder, "normal")).toBeCloseTo(50)
    })
})

describe("target acquisition and loss", () => {
    it("melee and ranged units pick the closest active, targetable enemy", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        const near = ranged(arena, 200, 0)
        ranged(arena, 400, 0)
        const untargetable = ranged(arena, 50, 0)
        untargetable.canBeTargeted = false
        const dead = ranged(arena, 30, 0)
        dead.die()

        arena.frame()

        expect(skeleton.target).toBe(near)
        expect(near.target).toBe(skeleton)
    })

    it("a dead target is replaced in the same frame, without hitting the old one again", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        const first = ranged(arena, 10, 0)
        const second = ranged(arena, 20, 0)

        arena.frame()
        expect(skeleton.target).toBe(first)
        first.die()
        const takeDamage = vi.spyOn(first, "takeDamage")

        arena.frame()
        arena.playAnimation(skeleton)

        expect(skeleton.target).toBe(second)
        expect(takeDamage).not.toHaveBeenCalled()
    })

    it("an enemy that becomes untargetable is dropped by everyone aiming at it", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        const first = ranged(arena, 10, 0)
        const second = ranged(arena, 20, 0)

        arena.frame()
        expect(skeleton.target).toBe(first)
        first.removeFromEnemyTarget(10_000)
        expect(skeleton.target).toBeUndefined()

        arena.frame()
        expect(skeleton.target).toBe(second)
    })

    it("a summon joins the master's minions and inherits the master's target", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena, 300, 0)
        const master = ranged(arena)
        arena.frame()
        expect(master.target).toBe(skeleton)

        const summon = summonFor(arena, master)

        expect(summon.master).toBe(master)
        expect(arena.playerTeam.minions.contains(summon)).toBe(true)
        expect(summon.getEnemyTeam()).toBe(arena.enemyTeam)
        arena.frame()
        expect(summon.target).toBe(skeleton)
    })
})

describe("attack range", () => {
    it("out of range the unit walks toward the target; in range it stops and attacks", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        const archer = ranged(arena, skeleton.calculateAttackRange() * 4, 0)
        archer.attackLocked = true

        arena.frame()
        arena.frame()
        expect(skeleton.attacking).toBe(false)
        expect(velocityOf(skeleton)).toBeGreaterThan(0)
        expect(arena.lastPlay(skeleton)).toContain("-walking-")

        archer.teleportTo(skeleton.calculateAttackRange() / 2, 0)
        arena.frame()
        expect(velocityOf(skeleton)).toBe(0)
        expect(skeleton.attacking).toBe(true)
        expect(arena.lastPlay(skeleton)).toContain("-attacking")
    })

    it("the ranged unit reaches farther than the melee one", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        const archer = ranged(arena)
        expect(archer.calculateAttackRange()).toBeGreaterThan(skeleton.calculateAttackRange())

        archer.teleportTo(betweenRanges(skeleton, archer), 0)
        arena.frame()
        arena.frame()

        expect(archer.attacking).toBe(true)
        expect(skeleton.attacking).toBe(false)
    })

    it("a summon walks to its target and attacks it once in range", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena, 1000, 0)
        skeleton.attackLocked = true
        const master = ranged(arena)
        master.attackLocked = true
        arena.frame()
        const summon = summonFor(arena, master)

        arena.frame()
        arena.frame()
        expect(summon.attacking).toBe(false)
        expect(velocityOf(summon)).toBeGreaterThan(0)

        summon.teleportTo(skeleton.x - summon.calculateAttackRange() / 2, skeleton.y)
        const takeDamage = vi.spyOn(skeleton, "takeDamage")
        arena.frame()
        arena.playAnimation(summon)

        expect(takeDamage).toHaveBeenCalledTimes(1)
        expect(takeDamage.mock.calls[0][1]).toBe(summon)
    })
})

describe("single impact per attack", () => {
    it("distinguishes the primary elemental hit from bonuses, chart labels and silent hits", () => {
        const arena = createCombatArena()
        const attacker = melee(arena)
        const target = ranged(arena)
        const hits = vi.fn()
        const damage = vi.fn()
        target.on("basic-attack-taken", hits)
        target.on("damage-taken", damage)
        attacker.pendingAttackBonuses.set("bonus", (victim) => victim.takeDamage(1, attacker, "normal"))
        target.takeDamage(1, attacker, "fire", false, false, "Attack", "basic-attack")
        attacker.onAttackLand("cold", target, 5)
        expect(damage).toHaveBeenCalledTimes(2)
        expect(hits).toHaveBeenCalledTimes(1)
        expect(hits.mock.calls[0]).toEqual(damage.mock.calls[1])
        expect(hits.mock.calls[0][1]).toBe(attacker)
    })

    it("melee: one animation cycle lands exactly one hit, replayed frames after it land none", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        const archer = ranged(arena, 10, 0)
        archer.attackLocked = true
        arena.frame()
        arena.frame()
        const takeDamage = vi.spyOn(archer, "takeDamage")

        arena.playAnimation(skeleton)
        expect(takeDamage).toHaveBeenCalledTimes(1)
        expect(skeleton.attacking).toBe(false)

        // late frame events of the finished animation are ignored
        const key = arena.lastPlay(skeleton) as string
        for (let index = 1; index <= 20; index++) skeleton.emit("animationupdate", { key }, { index })
        expect(takeDamage).toHaveBeenCalledTimes(1)
    })

    it("ranged: the arrow fired by the attack hits its enemy once, however many overlaps follow", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        skeleton.attackLocked = true
        const archer = ranged(arena, 10, 0)
        arena.frame()
        arena.frame()
        const takeDamage = vi.spyOn(skeleton, "takeDamage")

        arena.playAnimation(archer)
        expect(takeDamage).not.toHaveBeenCalled()
        const arrows = arena.overlaps.filter((overlap) => overlap.projectile.owner === archer && overlap.group === arena.enemyTeam)
        expect(arrows).toHaveLength(1)

        arrows[0].callback(arrows[0].projectile, skeleton)
        arrows[0].callback(arrows[0].projectile, skeleton)
        arena.resolveProjectiles()

        expect(takeDamage).toHaveBeenCalledTimes(1)
        expect(takeDamage.mock.calls[0][1]).toBe(archer)
    })
})

describe("damage, shield and healing", () => {
    it("damage lowers health, armor reduces it, true damage ignores armor and both sides are notified", () => {
        const arena = createCombatArena()
        const attacker = ranged(arena, 500, 0)
        const bare = melee(arena)
        const armored = melee(arena, 0, 100)
        armored.armor = bare.armor + 50
        const dealt = vi.fn()
        const taken = vi.fn()
        attacker.on("dealt-damage", dealt)
        bare.on("damage-taken", taken)

        const bareDamage = bare.takeDamage(100, attacker, "normal")
        const armoredDamage = armored.takeDamage(100, attacker, "normal")
        const trueDamage = armored.takeDamage(100, attacker, "true")

        expect(bareDamage).toBeGreaterThan(0)
        expect(bare.health).toBe(bare.maxHealth - bareDamage)
        expect(armoredDamage).toBeLessThan(bareDamage)
        expect(trueDamage).toBe(100)
        expect(dealt).toHaveBeenCalledWith(
            bare,
            bareDamage,
            "normal",
            "Attack",
            expect.objectContaining({
                healthBefore: bare.maxHealth,
                damage: 100,
                armor: bare.armor,
                shield: 0,
            })
        )
        expect(taken).toHaveBeenCalledWith(bareDamage, attacker)
    })

    it("between battles damage, healing and shields are ignored", () => {
        const arena = createCombatArena()
        const attacker = ranged(arena, 500, 0)
        const skeleton = melee(arena)
        skeleton.takeDamage(10, attacker, "true")
        const health = skeleton.health
        arena.scene.state = "idle"

        expect(skeleton.takeDamage(10, attacker, "true")).toBe(0)
        skeleton.heal(10)
        skeleton.gainShield(10)

        expect(skeleton.health).toBe(health)
        expect(skeleton.shield).toBe(0)
    })

    it("the shield absorbs damage before health and breaks once when depleted", () => {
        const arena = createCombatArena()
        const attacker = ranged(arena, 500, 0)
        const skeleton = melee(arena)
        const broken = vi.fn()
        skeleton.on("shield-broken", broken)
        skeleton.gainShield(30)

        skeleton.takeDamage(20, attacker, "true")
        expect(skeleton.health).toBe(skeleton.maxHealth)
        expect(skeleton.shield).toBe(10)
        expect(broken).not.toHaveBeenCalled()

        skeleton.takeDamage(25, attacker, "true")
        expect(skeleton.shield).toBe(0)
        expect(skeleton.health).toBe(skeleton.maxHealth - 15)
        expect(broken).toHaveBeenCalledTimes(1)

        skeleton.takeDamage(5, attacker, "true")
        expect(broken).toHaveBeenCalledTimes(1)
    })

    it("a shield never exceeds max health", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena)
        skeleton.gainShield(skeleton.maxHealth * 3)
        expect(skeleton.shield).toBe(skeleton.maxHealth)
    })

    it("healing is capped at max health, ignored on a dead unit, and lifesteal heals the attacker", () => {
        const arena = createCombatArena()
        const attacker = ranged(arena, 500, 0)
        const skeleton = melee(arena)
        const other = melee(arena, 0, 300)

        skeleton.takeDamage(40, attacker, "true")
        skeleton.heal(1_000)
        expect(skeleton.health).toBe(skeleton.maxHealth)

        other.takeDamage(other.maxHealth * 10, attacker, "true")
        other.heal(1_000)
        expect(other.health).toBeLessThanOrEqual(0)

        attacker.takeDamage(50, skeleton, "true")
        const wounded = attacker.health
        attacker.lifesteal = 50
        skeleton.takeDamage(20, attacker, "true")
        expect(attacker.health).toBeGreaterThan(wounded)
    })
})

describe("death and round end", () => {
    it("the last enemy's death deactivates it, notifies team and listeners and ends the round once", () => {
        const arena = createCombatArena()
        const attacker = ranged(arena, 500, 0)
        const skeleton = melee(arena)
        const teamDied = vi.fn()
        const died = vi.fn()
        arena.enemyTeam.on("died", teamDied)
        skeleton.on("died", died)
        const killed = vi.fn()
        attacker.on("kill", killed)

        skeleton.takeDamage(skeleton.maxHealth * 10, attacker, "true")
        arena.flushTimers()

        expect(skeleton.active).toBe(false)
        expect(teamDied.mock.calls).toEqual([[skeleton]])
        expect(died).toHaveBeenCalledTimes(1)
        expect(killed).toHaveBeenCalledWith(skeleton)
        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toEqual(["victory"])
    })

    it("a summon dying with its master alive, or the master dying with the summon alive, does not end the round", () => {
        const arena = createCombatArena()
        const skeleton = melee(arena, 500, 0)
        const master = ranged(arena)
        const summon = summonFor(arena, master)

        summon.takeDamage(summon.maxHealth * 10, skeleton, "true")
        arena.flushTimers()
        expect(summon.active).toBe(false)
        expect(arena.scene.state).toBe("fighting")

        const second = summonFor(arena, master)
        master.takeDamage(master.maxHealth * 10, skeleton, "true")
        arena.flushTimers()
        expect(master.active).toBe(false)
        expect(second.active).toBe(true)
        expect(arena.scene.state).toBe("fighting")
        expect(arena.outcomes).toEqual([])

        second.takeDamage(second.maxHealth * 10, skeleton, "true")
        arena.flushTimers()
        expect(arena.outcomes).toEqual(["defeat"])
    })
})

describe("reset", () => {
    it("refreshing restores health, clears shield, target, locks and ends status effects", () => {
        const arena = createCombatArena()
        const archer = ranged(arena, 500, 0)
        const skeleton = melee(arena)
        arena.frame()
        skeleton.takeDamage(30, archer, "true")
        skeleton.gainShield(20)
        skeleton.startChanneling()
        skeleton.frozen = true
        const dot = new Dot({
            abilityName: "test",
            damageType: "poison",
            duration: 100_000,
            target: skeleton,
            tickDamage: 1,
            tickRate: 1_000,
            user: archer,
        })
        dot.start()
        expect(skeleton.statusEffects.size).toBe(1)
        expect(skeleton.target).toBe(archer)

        skeleton.refreshStats()

        expect(skeleton.health).toBe(skeleton.maxHealth)
        expect(skeleton.shield).toBe(0)
        expect(skeleton.target).toBeUndefined()
        expect([skeleton.attackLocked, skeleton.moveLocked, skeleton.manaLocked, skeleton.frozen]).toEqual([false, false, false, false])
        expect(skeleton.statusEffects.size).toBe(0)
        expect(dot.active).toBe(false)
    })

    it("the team reset clears the summons", () => {
        const arena = createCombatArena()
        melee(arena, 500, 0)
        const master = ranged(arena)
        const summon = summonFor(arena, master)
        expect(arena.playerTeam.minions.getChildren()).toContain(summon)

        arena.playerTeam.reset()

        expect(arena.playerTeam.minions.getChildren()).toHaveLength(0)
    })
})
