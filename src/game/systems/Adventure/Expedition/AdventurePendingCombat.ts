import {WoodlandBind} from '../../../objects/StatusEffect/WoodlandBind'
import {IceShard} from '../../../objects/Projectile/IceShard'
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
import { Frank } from "../../../creature/classes/Frank"
import { Dracula } from "../../../creature/classes/Dracula"
import { Ragnaros } from "../../../creature/classes/Ragnaros"
import { Edno } from "../../../creature/classes/Edno"
import { Ymir } from "../../../creature/classes/Ymir"
import { Fandral } from "../../../creature/classes/Fandral"
import { IagoWhirlwindFx } from "../../../fx/IagoWhirlwindFx"
import { DarkCleave } from "../../../objects/Projectile/DarkCleave"
import { HolyShield } from "../../../objects/Projectile/HolyShield"

export type Flight = {
    owner: string
    x: number
    y: number
    angle: number
    kind: Arrow["shot"] | "ice" | "fireball" | "cleave" | "shield"
    hit?: string[]
    multiplier?: number
    bounces?: number
    smite?: boolean
}
export function flights(ids: Map<Creature, string>, game: Creature["scene"]) {
    const shots: Flight[] = []
    for (const shot of game.projectiles.getChildren()) {
        if (!shot.active) continue
        if (shot instanceof DarkCleave || shot instanceof HolyShield) {
            const owner = ids.get(shot.owner),
                hit = [...shot.alreadyOverlaped].flatMap((t) => ids.get(t) ?? [])
            if (owner)
                shots.push({
                    owner,
                    x: shot.x,
                    y: shot.y,
                    angle: shot.rotation,
                    hit,
                    ...(shot instanceof DarkCleave
                        ? { kind: "cleave", multiplier: shot.multiplier }
                        : { kind: "shield", bounces: shot.bounces, smite: shot.applyBurn }),
                })
            continue
        }
        if (!(shot instanceof Arrow || shot instanceof IceShard || shot instanceof Fireball)) continue
        const owner = ids.get(shot.owner)
        if (owner) shots.push({ owner, x: shot.x, y: shot.y, angle: shot.rotation, kind: shot instanceof Arrow ? shot.shot : shot instanceof IceShard?"ice":"fireball" })
    }
    return shots
}
export function launch(shots: Flight[], units: Map<string, Creature>) {
    for (const { owner, x, y, angle, kind, hit, multiplier, bounces, smite } of shots) {
        const u = units.get(owner)
        if (!u) continue
        if (kind === "cleave")
            new DarkCleave(
                u.scene,
                u,
                { x, y },
                angle,
                multiplier ?? 1,
                hit?.flatMap((k) => units.get(k) ?? []),
            )
        else if (kind === "shield") {
            const shield = new HolyShield(u.scene, x, y, u)
            for (const k of hit ?? []) {
                const t = units.get(k)
                if (t) shield.alreadyOverlaped.add(t)
            }
            shield.bounces = bounces ?? shield.bounces
            shield.applyBurn = shield.critGuaranteed = !!smite
            shield.fireAtAngle(angle, x, y)
        } else if(kind==="ice") new IceShard(u.scene,x,y,u).fireAtAngle(angle,x,y)
        else if (kind === "fireball") new Fireball(u.scene, x, y, u).fireAtAngle(angle, x, y)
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
    const binds:{user:string;kind:"web"|"root";remaining:number}[]=[]
    const burns: Burn[] = [],
        freezes: { user: string; remaining: number }[] = []
    for (const effect of u.statusEffects) {
        const user = ids.get(effect.user)
        if (!user || !effect.isActive) continue
        if(effect instanceof WoodlandBind) binds.push({user,kind:effect.kind,remaining:effect.duration-effect.totalTimePassed})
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
    const step = control?.motion?.step
    return {
        step: step && { ...step, target: ids.get(step.target), original: ids.get(step.original) },
        empowered: u instanceof Dracula ? u.empowered : undefined,
        lava: u instanceof Ragnaros && Number.isFinite(u.lastLavaRetaliationAt) ? now - u.lastLavaRetaliationAt : undefined,
        aegis: u instanceof Edno ? u.protection() : undefined,
        novaCast: u instanceof Ymir ? u.novaCastSnapshot() : undefined,
        slash: u instanceof Fandral && u.slash ? { ...u.slash } : undefined,
        waves: u instanceof Ymir ? [...u.waves].map((w) => ({ ...w, hit: [...w.hit].flatMap((t) => ids.get(t) ?? []) })) : undefined,
        winds: u.name === "iago" ? [...(IagoWhirlwindFx.active.get(u) ?? [])].map((w) => w.snapshot(ids)) : undefined,
        attack,
        pending: attack && control instanceof AdventureCombat && control.pendingTarget ? ids.get(control.pendingTarget) : undefined,
        burns,
        freezes, binds, recovery: Math.max(0, (u.recoverUntil ?? 0) - now),
        shieldLock: u.manaLocked && u.shield > 0 && (u.name === "maximus" || u.name === "armored_skeleton"),
        hidden: !u.canBeTargeted ? Math.max(0, u.targeting.untargetableUntil - now) : 0,
        companion:
            control instanceof AdventureCompanion ? { state: control.state, leader: control.leader && ids.get(control.leader) } : undefined,
        attacks: u instanceof Vania || u instanceof Frank ? u.attacksCount : undefined,
        casts: u instanceof Arthas ? u.castsCount : undefined,
        ...(u instanceof Arthas && { frost: FrostStrike.snapshot(u, ids) }),
        follow: follow ? { remaining: Math.max(1, follow.until - now), damage: follow.damage } : undefined,
        ray: ray ? { remaining: Math.max(1, ray.until - now), target: ids.get(ray.target), multiplier: ray.multiplier } : undefined,
    }
}
export function resumeCombat(u: Creature, s: ReturnType<typeof pendingCombat>, units: Map<string, Creature>) {
    if (u instanceof Vania || u instanceof Frank) u.attacksCount = s.attacks ?? 0
    if (u instanceof Dracula) u.empowered = !!s.empowered
    if (u instanceof Ragnaros && s.lava !== undefined) u.lastLavaRetaliationAt = u.scene.combatClock.nowMs - s.lava
    if (u instanceof Edno && s.aegis) u.resumeProtection(s.aegis)
    if (u instanceof Ymir) for (const w of s.waves ?? []) u.releaseNova({ ...w, hit: new Set(w.hit.flatMap((k) => units.get(k) ?? [])) })
    if (u.name === "iago")
        for (const w of s.winds ?? [])
            new IagoWhirlwindFx(u, w.angle, w.damage, u.abilityName, { ...w, hit: w.hit.flatMap((k) => units.get(k) ?? []) })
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
    u.recoverUntil=s.recovery?u.scene.combatClock.nowMs+s.recovery:0
    for(const f of s.binds??[]){const user=units.get(f.user);if(user)new WoodlandBind(u,user,f.kind,f.remaining).start()}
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
    if (!u.frozen && u instanceof Fandral && s.slash) u.resumeSlash(s.slash)
    if (!u.frozen && s.step && u.control?.motion) {
        const { count, end, remaining } = s.step,
            target = units.get(s.step.target ?? ""),
            original = units.get(s.step.original ?? "")
        if (target?.active && original) {
            u.control.motion.start(target, end, count, original)
            u.control.motion.step!.remaining = remaining
        }
    }
    if (s.attack && u.control && !u.frozen && !u.casting) {
        const victim = s.pending && units.get(s.pending)
        u.animator.resumeAttack(s.attack, victim ? u.control.beginAttack(victim) : () => {})
    }
    if (!u.frozen && u instanceof Ymir && s.novaCast) u.beginNovaCast(s.novaCast)
}
