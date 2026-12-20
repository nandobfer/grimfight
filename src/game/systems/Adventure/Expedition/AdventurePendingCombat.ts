import type { Creature } from "../../../creature/Creature"
import { Archer } from "../../../creature/classes/Archer"
import { Vania } from "../../../creature/classes/Vania"
import { Yue } from "../../../creature/classes/Yue"
import { Arthas } from "../../../creature/classes/Arthas"
import { FrostStrike } from "../../../fx/FrostStrike"
import { SkeletonArcher } from "../../../creature/monsters/SkeletonArcher"
import { Arrow } from "../../../objects/Projectile/Arrow"
import { Fireball } from "../../../objects/Projectile/Fireball"
import { Dot } from "../../../objects/StatusEffect/Dot"
import { Freeze } from "../../../objects/StatusEffect/Freeze"
import { vaniaVisuals } from "../../../fx/visual/EffectVisualRegistry"
import { AdventureCombat } from "../AdventureController"
import { AdventureCompanion } from "../Party/AdventureCompanion"

export type Flight = { owner: string; x: number; y: number; angle: number; kind: Arrow["shot"] | "fireball" }
export function flights(ids: Map<Creature, string>, game: Creature["scene"]) {
    const shots: Flight[] = []
    for (const shot of game.projectiles.getChildren()) {
        if (!shot.active || !(shot instanceof Arrow || shot instanceof Fireball)) continue
        const owner = ids.get(shot.owner)
        if (owner) shots.push({ owner, x: shot.x, y: shot.y, angle: shot.rotation, kind: shot instanceof Arrow ? shot.shot : "fireball" })
    }
    return shots
}
export function launch(shots: Flight[], units: Map<string, Creature>) {
    for (const { owner, x, y, angle, kind } of shots) {
        const u = units.get(owner)
        if (!u) continue
        if (kind === "fireball") new Fireball(u.scene, x, y, u).fireAtAngle(angle, x, y)
        else {
            const arrow = new Arrow(
                u.scene,
                x,
                y,
                u,
                kind === "piercing" ? kind : "basic",
                kind === "silver" ? vaniaVisuals.bolt : undefined,
            )
            if (kind === "silver" && u instanceof Vania) u.makeSilverBolt(arrow)
            if (kind === "volley" && u instanceof Archer) u.configureVolley(arrow)
            if (kind === "piercing" && u instanceof SkeletonArcher) u.configurePiercing(arrow)
            arrow.fireAtAngle(angle, x, y)
        }
    }
}
type Burn = Pick<
    Dot,
    "duration" | "tickDamage" | "tickRate" | "abilityName" | "damageType" | "emitDamageEvents" | "timeSinceLastTick" | "totalTimePassed"
> & { user: string; item?: string }
export function pendingCombat(u: Creature, ids: Map<Creature, string>, now: number) {
    const control = u.control,
        attack = u.animator.attackSnapshot()
    const ray = u instanceof Yue && u.rayState,
        follow = u instanceof Arthas && u.followUp
    const burns: Burn[] = [],
        freezes: { user: string; remaining: number }[] = []
    for (const effect of u.statusEffects) {
        const user = ids.get(effect.user)
        if (!user || !effect.isActive) continue
        if (effect instanceof Freeze) freezes.push({ user, remaining: effect.duration - effect.totalTimePassed })
        if (effect instanceof Dot) {
            const { duration, tickDamage, tickRate, abilityName, damageType, emitDamageEvents, timeSinceLastTick, totalTimePassed } = effect
            const item = [...effect.user.items].find((i) => "burns" in i && i.burns instanceof WeakMap && i.burns.get(u) === effect)?.id
            burns.push({
                user,
                item,
                duration,
                tickDamage,
                tickRate,
                abilityName,
                damageType,
                emitDamageEvents,
                timeSinceLastTick,
                totalTimePassed,
            })
        }
    }
    return {
        attack,
        pending: attack && control instanceof AdventureCombat && control.pendingTarget ? ids.get(control.pendingTarget) : undefined,
        burns,
        freezes,
        shieldLock: u.manaLocked && u.shield > 0 && (u.name === "maximus" || u.name === "armored_skeleton"),
        hidden: !u.canBeTargeted ? Math.max(0, u.targeting.untargetableUntil - now) : 0,
        companion:
            control instanceof AdventureCompanion ? { state: control.state, leader: control.leader && ids.get(control.leader) } : undefined,
        attacks: u instanceof Vania ? u.attacksCount : undefined,
        casts: u instanceof Arthas ? u.castsCount : undefined,
        ...(u instanceof Arthas && { frost: FrostStrike.snapshot(u, ids) }),
        follow: follow ? { remaining: Math.max(1, follow.until - now), damage: follow.damage } : undefined,
        ray: ray ? { remaining: Math.max(1, ray.until - now), target: ids.get(ray.target), multiplier: ray.multiplier } : undefined,
    }
}
export function resumeCombat(u: Creature, s: ReturnType<typeof pendingCombat>, units: Map<string, Creature>) {
    if (u instanceof Vania) u.attacksCount = s.attacks ?? 0
    if (u instanceof Arthas) {
        u.castsCount = s.casts ?? 0
        for (const area of s.frost ?? []) FrostStrike.resume(u, area, units)
        if (s.follow) Arthas.prepareFollowUp(u, s.follow.remaining, s.follow.damage)
    }
    if (!u.active) return
    if (s.companion && u.control instanceof AdventureCompanion) {
        u.control.state = s.companion.state
        if (s.companion.leader) u.control.leader = units.get(s.companion.leader)
    }
    if (s.shieldLock) {
        u.manaLocked = true
        u.once("shield-broken", () => {
            u.manaLocked = false
        })
    }
    if (s.hidden) u.removeFromEnemyTarget(s.hidden)
    for (const f of s.freezes) {
        const user = units.get(f.user)
        if (user) new Freeze(u, user, f.remaining, undefined, true).start()
    }
    for (const b of s.burns) {
        const user = units.get(b.user)
        if (!user) continue
        const effect = new Dot({ ...b, user, target: u })
        const item = [...user.items].find((i) => i.id === b.item)
        if (item && "burns" in item && item.burns instanceof WeakMap) item.burns.set(u, effect)
        effect.start()
        effect.totalTimePassed = b.totalTimePassed
        effect.timeSinceLastTick = b.timeSinceLastTick
    }
    if (s.ray?.target && u instanceof Yue) {
        const target = units.get(s.ray.target)
        if (target?.active) u.continueRay(target, s.ray.multiplier, s.ray.remaining)
    }
    if (s.attack && u.control && !u.frozen) {
        const victim = s.pending && units.get(s.pending)
        u.animator.resumeAttack(s.attack, victim ? u.control.beginAttack(victim) : () => {})
    }
}
