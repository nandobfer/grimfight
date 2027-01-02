import {GelatinOrb} from "../../../objects/Projectile/GelatinOrb"
import {Kirido} from "../../../creature/classes/Kirido"
import { Knight } from '../../../creature/classes/Maximus'
import { Stun } from '../../../objects/StatusEffect/Stun'
import {WoodlandBind} from '../../../objects/StatusEffect/WoodlandBind'
import { rangedActions, restoreRanged } from "./AdventureA09Snapshot"
import { Reno } from "../../../creature/classes/Reno"
import { Statikk } from "../../../creature/classes/Statikk"
import { Banguela } from "../../../creature/classes/Banguela"
import { Freud } from "../../../creature/classes/Freud"
import { Blizzard } from "../../../fx/Blizzard"
import { iceVisuals } from "../../../fx/visual/EffectVisualRegistry"
import { PoisonBubble } from "../../../objects/Projectile/PoisonBubble"
import { SoulKnife } from "../../../objects/Projectile/SoulKnife"
import type { Creature } from "../../../creature/Creature"
import {Remulo} from "../../../creature/classes/Remulo"
import {replayActors,replayIds} from "../../../creature/components/AbilityCaster"
import { Archer } from "../../../creature/classes/Archer"
import { Vania } from "../../../creature/classes/Vania"
import { Yue } from "../../../creature/classes/Yue"
import { Arthas } from "../../../creature/classes/Arthas"
import { FrostStrike } from "../../../fx/FrostStrike"
import { SkeletonArcher } from "../../../creature/monsters/SkeletonArcher"
import { CassioBolt } from "../../../objects/Projectile/CassioBolt"
import {FilomenaProjectile} from "../../../objects/Projectile/FilomenaProjectile"
import {FilomenaPoison} from "../../../objects/StatusEffect/FilomenaPoison"
import {SilkRoot} from "../../../objects/StatusEffect/SilkRoot"
import {Filomena} from "../../../creature/classes/Filomena"
import {FilomenaWeb} from "../../../creature/classes/filomena/FilomenaWeb"
import {groupOf} from "../../../creature/classes/LastRites"
import { Arrow } from "../../../objects/Projectile/Arrow"
import {NatureBolt} from "../../../objects/Projectile/NatureBolt"
import { Deathbolt } from "../../../objects/Projectile/Deathbolt"
import { IceShard } from "../../../objects/Projectile/IceShard"
import { SkeletonCryomancer } from "../../../creature/monsters/SkeletonCryomancer"
import { DungeonMonster } from "../../../creature/monsters/DungeonMonster"
import { SkeletonKing } from "../../../creature/monsters/SkeletonKing"
import { SkeletonDrainer } from "../../../creature/monsters/SkeletonDrainer"
import { SkeletonPyromancer } from "../../../creature/monsters/SkeletonPyromancer"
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
import { Uriel } from "../../../creature/classes/Uriel"
import { Ymir } from "../../../creature/classes/Ymir"
import { Fandral } from "../../../creature/classes/Fandral"
import { IagoWhirlwindFx } from "../../../fx/IagoWhirlwindFx"
import { DarkCleave } from "../../../objects/Projectile/DarkCleave"
import { HolyShield } from "../../../objects/Projectile/HolyShield"
import { Luna } from "../../../creature/classes/Luna"
import { LunaProtection } from "../../../creature/classes/luna/LunaProtection"
import { Holybolt } from "../../../objects/Projectile/Holybolt"
import { Snowball } from "../../../objects/Projectile/Snowball"
import { WaterOrb } from "../../../objects/Projectile/WaterOrb"
import { EarthDrill } from "../../../objects/Projectile/EarthDrill"
import { Hot } from "../../../objects/StatusEffect/Hot"
import { Saulo } from "../../../creature/classes/Saulo"
import { Antonio } from "../../../creature/classes/Antonio"
import { Abel } from "../../../creature/classes/Abel"
import { Bolor } from "../../../creature/classes/Bolor"
import { Chichi } from "../../../creature/classes/Chichi"
import { WindRazor } from "../../../objects/Projectile/WindRazor"
import { Silvia } from "../../../creature/classes/Silvia"
import { Dranho } from "../../../creature/classes/Dranho"
import { FireEmpowerment } from "../../../objects/StatusEffect/FireEmpowerment"
import { DivineFervor } from "../../../objects/StatusEffect/DivineFervor"
import { RodolfoNukeFx } from "../../../fx/RodolfoNukeFx"
import { Jacrost } from "../../../creature/classes/Jacrost"
import { Helyna } from "../../../creature/classes/Helyna"
import { Neryssa } from "../../../creature/classes/Neryssa"
import { LifeTide } from "../../LifeTide/LifeTide"

export type Flight = {
    owner: string
    memoryId?:string
    x: number
    y: number
    angle: number
    velocity?: { x: number; y: number }
    kind:
        | Arrow["shot"]
        | "fireball"
        | "cleave"
        | "shield"
        | "orb"
        | "bubble"
        | "nova"
        | "knife"
        | "ice"
        | "lance"
        | "holy"
        | "cassio"
        | "gel"
        | "silk"
        | "snow"
        | "water"
        | "drill"
        | "deathbolt"
    consumed?: boolean
    intended?: string
    orb?: WaterOrb["config"]
    remaining?: number
    damage?: number
    hit?: string[]
    multiplier?: number
    bounces?: number
    smite?: boolean
}
export function flights(ids: Map<Creature, string>, game: Creature["scene"]) {
    const shots: Flight[] = []
    for (const shot of game.projectiles.getChildren()) {
        if (!shot.active || !shot.body) continue
        const velocity = { x: shot.body.velocity.x, y: shot.body.velocity.y }
        if (shot instanceof Deathbolt || (shot instanceof IceShard && shot.owner instanceof SkeletonCryomancer)) {
            const owner = ids.get(shot.owner)
            if (owner)
                shots.push({
                    owner,
                    x: shot.x,
                    y: shot.y,
                    angle: shot.rotation,
                    kind: shot instanceof Deathbolt ? "deathbolt" : "ice",
                })
            continue
        }
        if (shot instanceof WindRazor && shot.owner.master && (shot.owner.master instanceof Chichi||replayIds.has(shot.owner.master))) {
            const owner = ids.get(shot.owner.master),
                { x, y } = shot.body.velocity
            if (owner && (x || y)) shots.push({ owner,memoryId:replayIds.get(shot.owner.master), x: shot.x, y: shot.y, angle: Math.atan2(y, x), kind: "orb" })
            continue
        }
        if(shot instanceof FilomenaProjectile){
            const owner=ids.get(shot.owner),intended=ids.get(shot.intendedTarget)
            if(owner&&intended&&shot.intendedTarget.active&&(velocity.x||velocity.y))
                shots.push({owner,intended,x:shot.x,y:shot.y,angle:Math.atan2(velocity.y,velocity.x),
                    kind:"silk",damage:shot.power,remaining:shot.flightRemaining})
            continue
        }
        if (shot instanceof GelatinOrb || shot instanceof CassioBolt || shot instanceof Holybolt || shot instanceof Snowball || shot instanceof WaterOrb || shot instanceof EarthDrill) {
            const owner = ids.get(shot.owner)
            if (!owner) continue
            const point = { owner, x: shot.x, y: shot.y, angle: Math.atan2(shot.body.velocity.y, shot.body.velocity.x) }
            if (shot instanceof GelatinOrb || shot instanceof CassioBolt) {
                const intended = ids.get(shot.intendedTarget)
                if (intended) shots.push({...point, kind:shot instanceof GelatinOrb?"gel":"cassio", intended, remaining:shot.flightRemaining})
            } else if (shot instanceof Holybolt)
                shots.push({ ...point, kind: "holy", intended: shot.intendedTarget && ids.get(shot.intendedTarget) })
            else if (shot instanceof Snowball) shots.push({ ...point, kind: "snow" })
            else if (shot instanceof WaterOrb) shots.push({ ...point, kind: "water", orb: shot.config, remaining:shot.flightRemaining })
            else
                shots.push({
                    ...point,
                    kind: "drill",
                    damage: shot.baseDamage,
                    remaining: shot.remaining,
                    hit: [...shot.alreadyOverlaped].flatMap((t) => ids.get(t) ?? []),
                })
            continue
        }
        if (shot instanceof DarkCleave || shot instanceof HolyShield) {
            const owner = ids.get(shot.owner),
                hit = [...shot.alreadyOverlaped].flatMap((t) => ids.get(t) ?? [])
            if (owner)
                shots.push({
                    owner,
                    x: shot.x,
                    y: shot.y,
                    angle: shot.rotation,
                    velocity,
                    hit,
                    ...(shot instanceof DarkCleave
                        ? { kind: "cleave", multiplier: shot.multiplier }
                        : { kind: "shield", bounces: shot.bounces, smite: shot.applyBurn }),
                })
            continue
        }
        if (
            shot instanceof IceShard ||
            shot instanceof PoisonBubble ||
            shot instanceof SoulKnife ||
            (shot instanceof Fireball && (shot.owner instanceof Banguela||replayIds.has(shot.owner)))
        ) {
            const owner = ids.get(shot.owner)
            if (!owner) continue
            const base = { owner, x: shot.x, y: shot.y, angle: shot.rotation, velocity, remaining: shot.flightRemaining }
            if (shot instanceof IceShard)
                shots.push({
                    ...base,
                    kind: shot.lance ? "lance" : "ice",
                    consumed: shot.consumed,
                    hit: [...shot.alreadyOverlaped].flatMap((t) => ids.get(t) ?? []),
                })
            else if (shot instanceof PoisonBubble)
                shots.push({ ...base, kind: shot.triggerOnHit ? "bubble" : "nova", multiplier: shot.multiplier })
            else if (shot instanceof SoulKnife) shots.push({ ...base, kind: "knife" })
            else shots.push({ ...base,memoryId:replayIds.get(shot.owner), kind: shot.damageType === "normal" ? "fireball" : "orb" })
            continue
        }
        if (!(shot instanceof Arrow || shot instanceof Fireball)) continue
        const owner = ids.get(shot.owner)
        if (owner)
            shots.push({
                owner,
                x: shot.x,
                y: shot.y,
                angle: shot.rotation,
                velocity,
                remaining: shot.flightRemaining,
                kind: shot instanceof Arrow ? shot.shot : "fireball",
            })
    }
    return shots
}
export function launch(shots: Flight[], units: Map<string, Creature>) {
    const novas=new Map<string,object>()
    for (const { owner,memoryId, x, y, angle, velocity, kind, hit, multiplier, bounces, smite, consumed, remaining, intended, orb, damage } of shots) {
        const caster=units.get(owner)
        const u = memoryId&&caster instanceof Remulo?caster.restoreReplay(memoryId):caster
        if (!u) continue
        let projectile: import('../../../objects/Projectile/Projectile').Projectile
        if (kind === "deathbolt") {
            new Deathbolt(u.scene, x, y, u).resumeFlight(angle)
            continue
        } else if (kind === "orb" && u instanceof Chichi) {
            const shot = new WindRazor(u.scene, x, y, u)
            u.armOrb(shot)
            shot.resumeFlight(angle, x, y)
            continue
        } else if(kind === "gel") {
            const t=intended && units.get(intended)
            if(t && t.active && t.team!==u.team && u.name==="remulo")new GelatinOrb(u,t).resumeFlight(angle,x,y,remaining)
            continue
        } else if(kind==="silk"){
            const t=intended&&units.get(intended)
            if(t&&t.active&&u instanceof Filomena&&t.team!==u.team)
                new FilomenaProjectile(u,t,damage).resumeFlight(angle,x,y,remaining)
            continue
        } else if (kind === "cassio") {
            const t = intended && units.get(intended)
            if (t && t.active && t.team !== u.team && u.name === "cassio") new CassioBolt(u,t).resumeFlight(angle,x,y,remaining)
            continue
        } else if (kind === "holy") {
            const bolt = new Holybolt(u.scene, x, y, u).resumeFlight(angle, x, y)
            if (intended) {
                bolt.intendedTarget = units.get(intended)
                if (!bolt.intendedTarget) bolt.destroy()
            }
            continue
        } else if (kind === "snow") {
            new Snowball(u.scene, x, y, u).resumeFlight(angle, x, y)
            continue
        } else if (kind === "water") {
            new WaterOrb(u.scene, x, y, u, orb).resumeFlight(angle, x, y, remaining)
            continue
        } else if (kind === "drill") {
            const drill = new EarthDrill(u.scene, x, y, u, damage!, u.abilityName, remaining)
            for (const k of hit ?? []) {
                const t = units.get(k)
                if (t) drill.alreadyOverlaped.add(t)
            }
            drill.resumeFlight(angle, x, y)
            continue
        } else if (kind === "ice" && u instanceof SkeletonCryomancer) {
            new IceShard(u.scene, x, y, u).resumeFlight(angle, x, y)
            continue
        }
        if (kind === "ice" || kind === "lance") {
            const shard = new IceShard(u.scene, x, y, u, u instanceof Reno ? 500 : 300, kind === "lance" ? iceVisuals.renoLance : undefined)
            if (u instanceof Reno) {
                shard.damageType = "normal"
                if (kind === "lance") u.makeBigShot(shard, !consumed)
            }
            for (const k of hit ?? []) {
                const t = units.get(k)
                if (t) shard.alreadyOverlaped.add(t)
            }
            projectile = shard
        } else if (kind === "knife" && u instanceof Freud) projectile = u.knife(x, y)
        else if (kind === "bubble" || kind === "nova") {
            // Siblings have the same saved flight clock. Keep older casts separate.
            const group=`${owner}:${remaining}`
            if(kind==="nova" && !novas.has(group)) novas.set(group,{})
            projectile = new PoisonBubble(u.scene, x, y, u, kind === "bubble" ? "Poison Bubble" : u.abilityName, {
                triggerOnHit: kind === "bubble",
                nova:kind==="nova"?novas.get(group):undefined,
                multiplier,
            })
        } else if ((kind === "orb" || kind === "fireball") && u instanceof Banguela) {
            const shot = kind === "orb" ? u.orbShot() : u.createFireball()
            if (kind === "fireball") shot.damageType = "normal"
            projectile = shot
        } else if (kind === "cleave")
            projectile = new DarkCleave(
                u.scene,
                u,
                { x, y },
                angle,
                multiplier ?? 1,
                hit?.flatMap((k) => units.get(k) ?? [])??[],
            )
        else if (kind === "shield") {
            const shield = new HolyShield(u.scene, x, y, u)
            for (const k of hit ?? []) {
                const t = units.get(k)
                if (t) shield.alreadyOverlaped.add(t)
            }
            shield.bounces = bounces ?? shield.bounces
            shield.applyBurn = shield.critGuaranteed = !!smite
            projectile = shield
        } else if (kind === "fireball") projectile = new Fireball(u.scene, x, y, u)
        else {
            const arrow = u.name==="silvano"?new NatureBolt(u,x,y):new Arrow(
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
            projectile = arrow
        }
        // Cleave launches in its constructor. Gravity can bend any flight independently of its sprite.
        if (kind !== "cleave") projectile.resumeFlight(angle, x, y, remaining)
        if (velocity && projectile.active) projectile.body.velocity.set(velocity.x, velocity.y)
    }
}
type Burn = Pick<
    Dot,
    "duration" | "tickDamage" | "tickRate" | "abilityName" | "damageType" | "emitDamageEvents" | "timeSinceLastTick" | "totalTimePassed"
> & { user: string; item?: string; silk?:boolean; derived?:boolean }
function pendingActor(u: Creature, ids: Map<Creature, string>, now: number) {
    const source=replayActors.get(u)??u
    const eclipseShields = u instanceof Luna ? u.eclipseShield.snapshot(now) : undefined
    const lunarShield = Math.min(u.shield, Math.max(
        LunaProtection.live.get(u)?.amount ?? 0,
        eclipseShields?.reduce((total, layer) => total + layer.amount, 0) ?? 0,
    ))
    const control = u.control,
        attack = u.animator.attackSnapshot()
    const ray = u instanceof Yue && u.rayState,
        follow = u instanceof Arthas && u.followUp
    const stuns:{user:string;remaining:number}[]=[]
    const roots:{user:string;remaining:number}[]=[]
    const binds:{user:string;kind:"web"|"root";remaining:number}[]=[]
    const burns: Burn[] = [],
        heals: (Pick<Hot, "value" | "tickRate" | "valueType" | "duration" | "abilityName" | "timeSinceLastTick" | "totalTimePassed"> & {
            user: string
        })[] = [],
        freezes: { user: string; remaining: number }[] = []
    for (const effect of u.statusEffects) {
        const user = ids.get(effect.user)
        if (!user || !effect.isActive) continue
        if(effect instanceof WoodlandBind) binds.push({user,kind:effect.kind,remaining:effect.duration-effect.totalTimePassed})
        if (effect instanceof Hot) {
            const { value, tickRate, valueType, duration, abilityName, timeSinceLastTick, totalTimePassed } = effect
            heals.push({ user, value, tickRate, valueType, duration, abilityName, timeSinceLastTick, totalTimePassed })
        }
        if(effect instanceof Stun)stuns.push({user,remaining:effect.duration-effect.totalTimePassed})
        if(effect instanceof SilkRoot)roots.push({user,remaining:effect.duration-effect.totalTimePassed})
        if (effect instanceof Freeze) freezes.push({ user, remaining: effect.duration - effect.totalTimePassed })
        if (effect instanceof Dot) {
            const { duration, tickDamage, tickRate, abilityName, damageType, emitDamageEvents, timeSinceLastTick, totalTimePassed } = effect
            const item = [...effect.user.items].find((i) => "burns" in i && i.burns instanceof WeakMap && i.burns.get(u) === effect)?.id
            burns.push({
                derived:effect.derived||undefined,
                silk:effect instanceof FilomenaPoison||undefined,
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
    const channel = u instanceof Dranho ? u.channel.snapshot() : undefined
    // afterAttack listeners run in application order. Only count fire effects saved here.
    const fire = []
    let fervorIndex: number | undefined
    for (const e of u.statusEffects) {
        if (e instanceof DivineFervor) fervorIndex = fire.length
        if (e instanceof FireEmpowerment && e.isActive && ids.has(e.user)) {
            fire.push({
                user: ids.get(e.user)!,
                duration: e.duration,
                elapsed: e.totalTimePassed,
                speed: e.attackSpeedPercent,
                ratio: e.damageApRatio,
            })
        }
    }
    return {
        ...(u instanceof Luna && {lunarShots:u.quiver?.snapshot(ids)}),
        ...(lunarShield > 0 && { lunarShield, eclipseShields }),
        ranged: rangedActions(u, ids),
        ...(roots.length?{roots}:{}),
        ...(u instanceof Filomena?{silk:{
            points:u.evolution.points,
            web:u.web?.remaining&&u.web.members.size?{
                remaining:u.web.remaining,radial:u.web.radial,
                ...(u.web.radial?{origin:u.web.origin}:{}),
                group:groupOf([...u.web.members][0]),
                members:[...u.web.members].flatMap(t=>ids.get(t)??[]),
            }:undefined,
        }}:{}),
        fire,
        dual: u instanceof Kirido && u.active && u.remaining ? {
            remaining:u.remaining, second:attack && u.secondTarget ? ids.get(u.secondTarget) : undefined,
        } : undefined,
        fervorIndex,
        fervor: DivineFervor.current(u)?.snapshot(),
        chains: u instanceof Silvia ? u.chains(ids) : undefined,
        nukes: u.name === "rodolfo" ? RodolfoNukeFx.snapshot(source) : undefined,
        channel: channel && ids.has(channel.target) ? { target: ids.get(channel.target)!, elapsed: channel.elapsed } : undefined,
        heals,
        gas: u instanceof Saulo ? u.gasState() : undefined,
        ...(u instanceof Neryssa && { tides: Array.from(u.currents, tide=>tide.snapshot(ids)) }),
        storm: u instanceof Jacrost && u.storm ? { ...u.storm } : undefined,
        solar: u instanceof Uriel ? structuredClone(u.solar) : undefined,
        cleaves: u instanceof Helyna || u instanceof Uriel ? u.pendingCleaves(ids) : undefined,
        brood: u instanceof Antonio ? u.brood(ids) : undefined,
        spores: u instanceof Bolor ? u.spores(ids) : undefined,
        penance: u instanceof Abel ? u.penancePose() : undefined,
        harvestPose: u instanceof Bolor ? u.harvestPose() : undefined,
        pumpkins: u instanceof SkeletonPyromancer ? u.pendingPumpkins() : undefined,
        orbs:
            u instanceof Chichi && !u.master
                ? u.orbState()
                : u instanceof Banguela
                  ? [...u.preparing].map(({ x, y, until }) => ({ x, y, remaining: Math.max(1, until - now) }))
                  : undefined,
        step: step && { ...step, target: ids.get(step.target), original: ids.get(step.original) },
        empowered: u instanceof Abel || u instanceof Dracula ? u.empowered : undefined,
        lava: u instanceof Ragnaros && Number.isFinite(u.lastLavaRetaliationAt) ? now - u.lastLavaRetaliationAt : undefined,
        aegis: u instanceof Edno ? u.protection() : undefined,
        novaCast: u instanceof Ymir ? u.novaCastSnapshot() : undefined,
        // Summoned and boss Cryomancers keep their Nevasca here; the enemy AI (the only controller with a `behavior`) saves it with its own state.
        shadowCast: u instanceof DungeonMonster || u instanceof SkeletonKing ?
            u.royalShadow?.pendingCast?.saved ?? u.dungeon.runner.shadowCheckpoint() : undefined,
        blizzard:
            u instanceof SkeletonCryomancer && u.blizzard.warning && !(control && "behavior" in control && "warning" in control)
                ? structuredClone(u.blizzard.warning)
                : undefined,
        slash: u instanceof Fandral && u.slash ? { ...u.slash } : undefined,
        waves: u instanceof Ymir ? [...u.waves].map((w) => ({ ...w, hit: [...w.hit].flatMap((t) => ids.get(t) ?? []) })) : undefined,
        winds: u.name === "iago" ? [...(IagoWhirlwindFx.active.get(u) ?? [])].map((w) => w.snapshot(ids)) : undefined,
        attack,
        aurora:attack&&u instanceof Remulo&&u.auroraTarget&&u.followUpFrame()?ids.get(u.auroraTarget):undefined,
        pending: attack && control instanceof AdventureCombat && control.pendingTarget ? ids.get(control.pendingTarget) : undefined,
        burns,
        freezes, binds, recovery: Math.max(0, (u.recoverUntil ?? 0) - now),
        memory:u instanceof Remulo?u.captureMemory():undefined,
        stuns, legion:u instanceof Knight?u.legion.snapshot(ids):undefined,
        shieldLock: !(u instanceof Knight&&u.legion.active)&&u.manaLocked && u.shield > 0 && (u.name === "maximus" || u.name === "armored_skeleton"),
        hidden: !u.canBeTargeted ? Math.max(0, u.targeting.untargetableUntil - now) : 0,
        companion:
            control instanceof AdventureCompanion
                ? { state: control.state, leader: control.leader && ids.get(control.leader), crossing: control.crossing && { ...control.crossing, end: { ...control.crossing.end } } }
                : undefined,
        storms: [...(Blizzard.storms.get(source) ?? [])].map((b) => ({
            x: b.x,
            y: b.y,
            elapsed: b.elapsed,
            damage: b.tickDamage,
            duration: b.damageDuration,
            freeze: b.freezeDuration,
            hit: [...b.damagedEnemies].flatMap((t) => ids.get(t) ?? []),
        })),
        attacks: u instanceof Vania || u instanceof Frank || u instanceof Reno || u instanceof Statikk ? u.attacksCount : undefined,
        casts: u instanceof Arthas ? u.castsCount : undefined,
        ...(u instanceof Arthas && { frost: FrostStrike.snapshot(source, ids) }),
        follow: follow ? { remaining: Math.max(1, follow.until - now), damage: follow.damage } : undefined,
        ray: ray ? { remaining: Math.max(1, ray.until - now), target: ids.get(ray.target), multiplier: ray.multiplier } : undefined,
    }
}
// Only the action belongs to the replay. The body, status effects, attack,
// control, and regeneration are serialized once with the physical actor.
function replayAction(actor:Creature,ids:Map<Creature,string>,now:number,current:boolean){
    const a=pendingActor(actor,ids,now)
    return {
        ranged:a.ranged, chains:a.chains, tides:a.tides, storm:a.storm, solar:a.solar,
        brood:a.brood, orbs:a.orbs, aegis:a.aegis, waves:a.waves, ray:a.ray, gas:a.gas,
        legion:a.legion, slash:a.slash, novaCast:current?a.novaCast:undefined,
        step:current&&["fandral","rukia","dracula"].includes(actor.name)?a.step:undefined,
        empowered:actor.name==="dracula"?a.empowered:undefined, frost:a.frost,
        follow:a.follow, casts:a.casts,
        storms:a.storms.length?a.storms:undefined,nukes:a.nukes,
        lunarShield:a.lunarShield,eclipseShields:a.eclipseShields,
    }
}
export function pendingCombat(u:Creature,ids:Map<Creature,string>,now:number){
    const replays=u instanceof Remulo?Array.from(u.pendingReplays(),({id,actor})=>{
        const action=replayAction(actor,ids,now,id===u.memory.current?.id)
        for(const key of Object.keys(action) as (keyof typeof action)[])if(action[key]===undefined)Reflect.deleteProperty(action,key)
        return {id,action}
    }).filter(row=>Object.keys(row.action).length):undefined
    return {...pendingActor(u,ids,now),replays}
}
export function resumeCombat(u:Creature,s:ReturnType<typeof pendingCombat>,units:Map<string,Creature>){
    resumeActor(u,s,units)
    if(u instanceof Remulo&&u.active)for(const {id,action} of s.replays??[]){
        const actor=u.restoreReplay(id)
        if(actor)resumeActor(actor,{...s,...action,storms:action.storms??[]},units,true)
    }
}
function resumeActor(u: Creature, s: ReturnType<typeof pendingActor>, units: Map<string, Creature>, replay=false) {
    const source=replayActors.get(u)??u
    if(!replay)LunaProtection.live.get(u)?.destroy()
    if (u instanceof Luna) u.eclipseShield.restore(s.eclipseShields, s.lunarShield)
    if (u.active && s.lunarShield) LunaProtection.show(u, s.lunarShield)
    if (u instanceof Luna && s.lunarShots?.length) {
        const shots = u.active ? s.lunarShots : s.lunarShots.filter(shot => shot.kind !== "arcane" && shot.wait === 0)
        if (shots.length) u.ensureQuiver().restore(shots, units)
    }
    if(u instanceof Neryssa) for(const {target,...state} of s.tides??[])
        new LifeTide(u,state,target ? units.get(target) : undefined)
    if (u instanceof Vania || u instanceof Frank || u instanceof Reno || u instanceof Statikk) u.attacksCount = s.attacks ?? 0
    if (u instanceof Reno) {
        if (s.attack) u.resumeBow(s.attack.key)
        u.showCharge()
    }
    if (u instanceof Banguela && u.active) for (const orb of s.orbs ?? []) u.prepareFlamingOrb(orb, orb.remaining)
    for (const storm of s.storms ?? []) {
        u.startChanneling()
        const b = new Blizzard(source, source, storm.damage, 2, storm.duration, storm.freeze)
        b.setPosition(storm.x, storm.y)
        b.elapsed = storm.elapsed
        for (const id of storm.hit) {
            const t = units.get(id)
            if (t) b.damagedEnemies.add(t)
        }
    }
    if (s.ranged) restoreRanged(u, s.ranged, units)
    for (const n of s.nukes ?? []) new RodolfoNukeFx(source, n.x, n.y, n.baseDamage, n.radius, n.source, n)
    if (s.chains && u instanceof Silvia) u.resumeChains(s.chains, units)
    if (s.channel && u instanceof Dranho) {
        const t = units.get(s.channel.target)
        if (t?.active) u.channel.resume(t, s.channel.elapsed)
    }
    const fire = replay?[]:s.fire ?? []
    // Older snapshots restored every fire effect first.
    const fervorIndex = s.fervorIndex ?? fire.length
    for (let i = 0; i <= fire.length; i++) {
        if (i === fervorIndex && (u.name === "godric"||u.name==="remulo") && u.active && s.fervor) DivineFervor.apply(u, s.fervor)
        if (i === fire.length) break
        const f = fire[i]
        const user = units.get(f.user)
        if (!user || !u.active) continue
        const e = new FireEmpowerment(u, user, f.duration, f.speed, f.ratio)
        e.start()
        e.totalTimePassed = f.elapsed
    }
    if (u instanceof Saulo && s.gas) u.restoreGas(s.gas)
    if (u instanceof Antonio && s.brood) u.resumeBroodState(s.brood, units)
    if (!replay && u instanceof Bolor) u.resumeSpores(s.spores ?? [],units)
    if (u instanceof SkeletonPyromancer) for (const p of s.pumpkins ?? []) u.plant(p.x, p.y, p.elapsed)
    if (u instanceof Chichi) for (const orb of s.orbs ?? []) u.prepareOrb(orb)
    if (u instanceof Jacrost && u.active && s.storm) u.resumeStorm({ ...s.storm })
    if (u instanceof Uriel && s.solar) u.restoreSolar(s.solar)
    if ((u instanceof Helyna || u instanceof Uriel) && u.active && !u.frozen)
        for (const { target, ...state } of s.cleaves ?? []) u.resumeCleave(state, target ? units.get(target) : undefined)
    for (const h of replay?[]:s.heals ?? []) {
        const user = units.get(h.user)
        if (!user || !u.active) continue
        const effect = new Hot({ ...h, user, target: u, duration: h.duration - 100 })
        effect.start()
        effect.totalTimePassed = h.totalTimePassed
        effect.timeSinceLastTick = h.timeSinceLastTick
        if (user === u && u instanceof Saulo && h.abilityName === u.abilityName) u.resumeOverdrive(effect)
        if (user instanceof Chichi && h.abilityName === "Renewing Mist") user.clone?.createHealingBeam(u, effect)
    }
    if (u instanceof Abel || u instanceof Dracula) u.empowered = !!s.empowered
    if (u instanceof Ragnaros && s.lava !== undefined) u.lastLavaRetaliationAt = u.scene.combatClock.nowMs - s.lava
    if (u instanceof Edno && s.aegis) u.resumeProtection(s.aegis)
    if (u instanceof Ymir) for (const w of s.waves ?? []) u.releaseNova({ ...w, hit: new Set(w.hit.flatMap((k) => units.get(k) ?? [])) })
    if (u.name === "iago")
        for (const w of s.winds ?? [])
            new IagoWhirlwindFx(u, w.angle, w.damage, u.abilityName, { ...w, hit: w.hit.flatMap((k) => units.get(k) ?? []) })
    if (u instanceof Arthas) {
        u.castsCount = s.casts ?? 0
        for (const area of s.frost ?? []) FrostStrike.resume(source, area, units)
        if (s.follow) Arthas.prepareFollowUp(u, s.follow.remaining, s.follow.damage)
    }
    // An absorbed shadow holds its announced attack until it returns to the field.
    if (s.shadowCast && (u instanceof DungeonMonster || u instanceof SkeletonKing)) u.dungeon.resumeShadow(s.shadowCast)
    if (!u.active) return
    if (!replay && s.companion && u.control instanceof AdventureCompanion) {
        u.control.state = s.companion.state
        u.control.crossing = s.companion.crossing
        if (s.companion.leader) u.control.leader = units.get(s.companion.leader)
    }
    for(const stun of replay?[]:s.stuns??[]){
        const actor=units.get(stun.user)
        if(actor instanceof Knight||actor instanceof Remulo)new Stun(u,actor,stun.remaining,true).start()
    }
    if(u instanceof Knight&&s.legion)u.legion.restore(s.legion,units)
    else if (s.shieldLock) {
        u.manaLocked = true
        u.once("shield-broken", () => {
            u.manaLocked = false
        })
    }
    if(!replay){
    if (s.hidden) u.removeFromEnemyTarget(s.hidden)
    u.recoverUntil=s.recovery?u.scene.combatClock.nowMs+s.recovery:0
    for(const f of s.binds??[]){const user=units.get(f.user);if(user)new WoodlandBind(u,user,f.kind,f.remaining,true).start()}
    for (const f of s.freezes) {
        const user = units.get(f.user)
        if (user) new Freeze(u, user, f.remaining, undefined, true).start()
    }
    for(const root of s.roots??[]){
        const user=units.get(root.user)
        if(user instanceof Filomena&&u.active)new SilkRoot(user,u,root.remaining).start()
    }
    if(u instanceof Filomena&&s.silk?.web&&u.active){
        const {members,group,remaining,radial}=s.silk.web
        const targets=members.flatMap(id=>{
            const t=units.get(id)
            return t&&t.active&&t.health>0&&u.getEnemyTeam().getChildren(true,true).includes(t)&&
                (!radial||groupOf(t)===group)?[t]:[]
        })
        u.web?.destroy()
        if(targets.length)u.web=new FilomenaWeb(u,targets,remaining,radial,s.silk.web.origin)
        else u.web=undefined
    }
    for (const b of s.burns) {
        const user = units.get(b.user)
        if (!user) continue
        if (user instanceof SkeletonDrainer && user.active && b.abilityName === user.abilityName) {
            user.beginDrain(u, b)
            continue
        }
        const effect = b.silk?new FilomenaPoison(user,u,b.tickDamage,b.duration):new Dot({ ...b, user, target: u })
        effect.derived=!!b.derived
        const item = [...user.items].find((i) => i.id === b.item)
        if (item && "burns" in item && item.burns instanceof WeakMap) item.burns.set(u, effect)
        effect.start()
        effect.totalTimePassed = b.totalTimePassed
        effect.timeSinceLastTick = b.timeSinceLastTick
    }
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
            u.control.motion.start(target, end, count, original,false,true)
            if(u.control.motion.step)u.control.motion.step.remaining = remaining
        }
    }
    if (u instanceof Abel && s.penance) u.playPenance(s.penance)
    if (u instanceof Bolor && s.harvestPose) u.resumeHarvest(s.harvestPose)
    if (u instanceof Kirido && s.dual && u.active) u.restoreDual(s.dual.remaining,s.dual.second ? units.get(s.dual.second):undefined)
    if (!replay && s.attack && u.control && !u.frozen && !u.casting) {
        if(u instanceof Remulo&&s.aurora)u.auroraTarget=units.get(s.aurora)
        const victim = s.pending && units.get(s.pending)
        u.animator.resumeAttack(s.attack, victim ? u.control.beginAttack(victim) : () => {})
    }
    if (!u.frozen && u instanceof Ymir && s.novaCast) u.beginNovaCast(s.novaCast)
    if (!u.frozen && u instanceof SkeletonCryomancer && s.blizzard) u.blizzard.resume(s.blizzard)
}
