import { it, expect, vi } from "vitest"
import { arena } from "../support/robiltonArena"
import { LichBane } from "../../src/game/systems/Items/artifact/LichBane"
import * as numbers from "../../src/game/ui/DamageNumbers"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { robiltonVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { ROBILTON_ATTACK_PROJECTILE_SPEED } from "../../src/game/creature/classes/RobiltonNeutronStar"
import { calculateRobiltonExplosionRadius, calculateRobiltonCastDuration } from "../../src/game/creature/classes/RobiltonNeutronStar"

it("resolves Lich Bane on the gravity arrow contact, once, alongside its orb", () => {
    const { r, s, target, overlaps } = arena()
    r.equipItem(new LichBane(s), true)
    r.refreshStats()
    r.target = target
    r.startCastingAbility()
    expect(r.pendingAttackBonuses.size).toBe(1)
    r.frozen = true
    r.frozen = false
    r.target = target
    r.critChance = -1
    r.minDamageMultiplier = r.maxDamageMultiplier = 1
    target.armor = 0
    const hp = target.health
    r.landAttack()
    expect(target.health).toBe(hp)
    const shot = overlaps.at(-1)!
    shot.callback(shot.projectile, target)
    expect(hp - target.health).toBeCloseTo(r.attackDamage + 2 * r.abilityPower)
    expect(r["gravityOrbs"].get(target)?.stacks).toBe(1)
    expect(r.pendingAttackBonuses.size).toBe(0)
})

it("cancels star preparation without disabling an existing hole for other enemies", () => {
    const { r, counters, overlaps, target, enemy } = arena()
    r.regenMana(1e6)
    expect(r.casting).toBe(true)
    const release = counters.at(-1)!.onComplete!
    const shots = overlaps.length
    r.frozen = true
    expect(r.casting).toBe(false)
    r.frozen = false
    Reflect.apply(release, null, [])
    expect(overlaps.length).toBe(shots)
    const other = enemy(target.x + 1)
    target.frozen = true
    const x = target.x
    r["pullEnemiesToBlackHole"](x + 10, target.y, 100, 16)
    expect(target.x).toBe(x)
    expect(other.x).toBeGreaterThan(x + 1)
})

it.each(["explosion", "orbs"])("renders one final frame when %s wins the round, without starting gravity", (lethal) => {
    const { r, s, target, sprites, overlaps, counters } = arena()
    Object.assign(s, { combatClock: new CombatClock(), particleBursts: undefined })
    vi.spyOn(r, "calculateDamage").mockReturnValue({ value: 100, crit: false })
    target.armor = 0
    target.health = lethal === "explosion" ? 150 : 250
    r.landAttack()
    overlaps[0].callback(overlaps[0].projectile, target)
    expect(r["gravityOrbs"].get(target)?.stacks).toBe(1)
    r.regenMana(1e6)
    Reflect.apply(counters.at(-1)!.onComplete!, null, [])
    const shot = overlaps.at(-1)!, damage = vi.spyOn(target, "takeDamage")
    shot.callback(shot.projectile, target)
    expect(damage).toHaveBeenCalledTimes(lethal === "explosion" ? 1 : 2)
    expect(s.roundFlow.isEnding).toBe(true)
    expect(s.state).toBe("idle")
    expect(sprites.some(p => p.texture.key === robiltonVisuals.hole.textureKey)).toBe(false)
    const flashes = sprites.filter(p => p.texture.key === robiltonVisuals.explosion.textureKey)
    expect(flashes).toHaveLength(1)
    const [flash] = flashes
    expect(s.perRoundFx.contains(flash)).toBe(false)
    s.disposeRoundResources()
    expect(flash).toMatchObject({ active: true, visible: true, frame: { name: robiltonVisuals.explosion.firstFrame } })
    s.events.emit("render")
    expect(flash.active).toBe(false)
    expect(s.events.listenerCount("render")).toBe(0)
})

it("consumes only marks within the inclusive explosion; no second damage on late entry", () => {
    const { r, target, s, enemy } = arena(),
        x = target.x + calculateRobiltonExplosionRadius(r.abilityPower)
    const edge = enemy(x),
        outside = enemy(x + 0.1),
        inside = enemy(x - 0.1),
        dead = enemy(x - 3)
    dead.active = false
    for (const u of [outside, edge, edge]) r["addGravityOrb"](u)
    const damage = vi.spyOn(edge, "takeDamage")
    r["detonateNeutronStar"](target.x, target.y, 1)
    expect(damage).toHaveBeenCalledTimes(2)
    expect(r["gravityOrbs"].size).toBe(1)
    expect(r["gravityOrbs"].get(outside)?.stacks).toBe(1)
    for (const u of [target, inside, edge]) expect(u.health).toBeLessThan(u.maxHealth)
    outside.x = x - 1
    s.events.emit("update", 16, 16)
    for (const u of [outside, dead]) expect(u.health).toBe(u.maxHealth)
    outside.emit("died")
    expect(r["gravityOrbs"].size).toBe(0)
    s.events.emit("gamestate", "idle")
})

it("regenerates to full before each cast, spends mana and releases once at both speeds", () => {
    const { r, counters, overlaps, target, sprites } = arena()
    const shown = vi.spyOn(numbers, "showDamageText")
    const flashes = new Set<Phaser.GameObjects.Sprite>()
    const start = r.startCastingAbility.bind(r),
        mana: number[] = []
    r.startCastingAbility = () => {
        mana.push(r.mana)
        start()
    }
    r.manaPerSecond = r.maxMana
    for (const speed of [1, 2]) {
        r.attackSpeed = speed
        r.regenMana(500)
        expect(r.casting).toBe(false)
        r.regenMana(500)
        expect(r.mana).toBe(0)
        expect(r.casting).toBe(true)
        const c = counters.at(-1)!
        expect(c.duration).toBe(calculateRobiltonCastDuration(speed))
        const n = overlaps.length
        for (let i = 0; i < 2; i++) Reflect.apply(c.onComplete!, null, [])
        expect(overlaps.length).toBe(n + 1)
        const shot = overlaps.at(-1)!,
            hp = target.health
        expect(shot.projectile).toMatchObject({ width: 20, height: 20, x: r.x, y: r.y - 24 })
        expect((shot.projectile as unknown as Phaser.GameObjects.Zone).body!.setCircle).toHaveBeenCalledWith(10)
        const count = sprites.length
        shown.mockClear()
        shot.callback(shot.projectile, target)
        shot.callback(shot.projectile, target)
        expect(target.health).toBeLessThan(hp)
        expect(shown).toHaveBeenCalledTimes(1)
        expect(shown.mock.calls[0][3]).toBe(Math.round(hp - target.health))
        const impact = sprites.slice(count).filter((p) => p.texture.key === robiltonVisuals.explosion.textureKey)
        expect(impact).toHaveLength(1)
        flashes.add(impact[0])
        expect(shot.destroyed).toBe(true)
    }
    expect(mana).toEqual([r.maxMana, r.maxMana])
    expect(flashes.size).toBe(2)
    shown.mockRestore()
})

it("only overlaps the chosen target on both attack clips, even after art loss, and ignores late idle impacts", () => {
    const { r, s, enemy, target, playAnimation, overlaps, sprites } = arena(),
        neighbor = enemy(140)
    const hit = vi.spyOn(r, "onHit")
    for (let i = 0; i < 2; i++) {
        r.startAttack()
        playAnimation(r)
        expect(overlaps.length).toBe(i + 1)
        const shot = overlaps[i],
            zone = shot.projectile as unknown as Phaser.GameObjects.Zone
        expect(shot.group === (target as unknown)).toBe(true)
        expect([zone.x, zone.y, zone.width, zone.height]).toEqual([r.x, r.y - 16, 12, 12])
        expect(zone.body!.setCircle).toHaveBeenCalledWith(6)
        const v = zone.body!.velocity
        expect(Math.hypot(v.x, v.y)).toBeCloseTo(ROBILTON_ATTACK_PROJECTILE_SPEED)
        sprites.at(-1)!.destroy()
        shot.callback(zone, target)
        shot.callback(zone, target)
        expect(shot.destroyed).toBe(true)
        expect(neighbor.health).toBe(neighbor.maxHealth)
        expect(hit).toHaveBeenCalledTimes(i + 1)
        expect(r["gravityOrbs"].get(target)?.stacks).toBe(i + 1)
    }
    s.state = "idle"
    s.events.emit("gamestate", "idle")
    r.landAttack()
    expect(overlaps).toHaveLength(2)
})
