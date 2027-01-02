import {CombatThreatRegistry} from "../CombatThreats/CombatThreatRegistry"
import { clipIce } from "./Expedition/IceVisibility"
import { markNative, wireWarning } from "../Audio/TempleAbyssAudio"
import { nativeStrike } from "../Audio/TempleAbyssAudioCatalog"
import { BossStrikeAudio } from "../Audio/BossStrikeAudio"
import { announce, occurrenceId } from "../Audio/CombatAudio"
import { preparation14 } from "../Audio/InfernoNecropolisAudio"
import { speciesSound } from "../Audio/FrostForestAudio"
import { crawlerReach, usesAreaStrike, underworldStrike, resolveUnderworld } from "../MonsterAttacks/UnderworldStrike"
import type { Creature } from "../../creature/Creature"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import { bodyExtentsOf } from "../Movement/ArenaBounds"
import { freeLanding, isFreeLanding, landingWorld, placedBody } from '../MonsterAttacks/TowerStrikePlacement'
import type { Point } from "./AdventureTypes"
import type { DungeonNavigation } from "./Dungeon/DungeonNavigation"
import type { Strike } from "./Expedition/AdventureStrike"
import { applyStrikeImpact, isStrikeVictim } from "../MonsterAttacks/StrikeResolver"
import type { BindKind } from "../MonsterAttacks/MonsterAttackPatterns"

const species = ['kobold_raider','drake','kobold_bomber',"forest_wolf", "forest_spider", "ice_elemental", "infernal_brute", "wraith", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher"] as const
export type { BindKind }
/** The control a dungeon species applies with its own ability. */
export const speciesBind = (name: string): BindKind => (name === "forest_spider" ? "web" : name === "ancient_ent" ? "root" : "freeze")
export type Binder = (user: Creature, target: Creature, kind: BindKind) => void

/**
 * Telegraphed Adventure versions of the dungeon species' abilities (Bote, Teia, Ruptura).
 * The Cryomancer's Nevasca is not here: it is the creature's own mana ability, the same in the
 * Tower and in the Adventure (`CryomancerBlizzard`). Shared by common encounters and by a floor boss of the same species: the
 * warning, the dodge window, the damage and the control come from the same rule.
 */
export class AdventureSpeciesAbility {
    static supports(name: string) {
        return (species as readonly string[]).includes(name)
    }
    /**
     * Native casts a floor boss keeps: none of them hurts a hero directly (split and heal,
     * summons, shield). Every boss damage comes from an announced strike, so casts that
     * strike at once (Slam, poison bite, piercing shot, dash, drain, fireballs) stay off. The
     * Cryomancer's Nevasca is an announced strike, so it stays on.
     */
    static bossCast(name: string) {
        return name === "slime" || name === "skeleton_necromancer" || name === "armored_skeleton" || name === "skeleton_cryomancer"
    }
    warning?: Strike
    private readyAt = 0
    private announcedAt = 0
    private sequence = 0
    private frostOccurrence?:number
    private readonly accepts = (target:Creature) => isStrikeVictim(target) && this.clearLine(this.actor,target)
    private sound?:BossStrikeAudio
    private restored=false
    constructor(
        private readonly actor: Creature,
        private readonly nav: DungeonNavigation,
        private readonly clearLine: (from: Point, to: Point) => boolean,
        private readonly bind?: Binder,
    ) {
        const interrupt = () => this.cancel()
        actor.on("frozen", interrupt).on("died", interrupt)
        actor.once("destroy", () => {
            this.cancel()
            this.sound?.restore()
            actor.off("frozen", interrupt).off("died", interrupt)
        })
    }
    cancel() {
        this.sound?.interruptBreath()
        if(this.frostOccurrence)this.actor.scene?.audioDirector?.cancelCue?.(this.frostOccurrence)
        this.frostOccurrence=undefined
        this.sound?.cancel()
        this.release()
    }
    // A resolved cast drops its telegraph without cancelling the impact still to be confirmed.
    private release() {
        this.frostOccurrence=undefined
        if(this.warning && preparation14(this.actor.name))this.actor.scene?.audioDirector?.cancelCue?.(occurrenceId(this.warning))
        this.warning = undefined
    }
    /** Returns true while the ability owns the actor this frame. */
    step(now: number, seen: boolean, d: number, hero: Creature, targets: readonly Creature[], blocked: boolean) {
        const u = this.actor,
            nav = this.nav
        const wolf = u.name === "forest_wolf" || u.name === "abyssal_crawler",
            ice = u.name === "ice_elemental"
        if (!AdventureSpeciesAbility.supports(u.name)) return false
        if (this.warning) {
            const s = this.warning
            if(CombatThreatRegistry.of(u.scene).intercept(u,s.points[0]??u)){
                this.cancel(); this.readyAt=now+3900; u.idle();return true
            }
            u.stopMoving()
            s.remaining = s.duration - (now - this.announcedAt)
            if (s.remaining > 0) {
                this.sound?.update(u,u.name,s,this.sequence,this.restored)
                return true
            }
            this.release()
            this.readyAt = now + 3900
            const p = s.landing ?? s.points[0]
            if ((u.name === 'abyssal_crawler' && !isFreeLanding(p, bodyExtentsOf(u), landingWorld(u))) ||
                (wolf && (u.rooted || !nav.clear(u, p, bodyExtentsOf(u))))) {
                this.sound?.cancel()
                return true
            }
            if (wolf) u.teleportTo(p.x, p.y)
            speciesSound(u,s,targets,"land",occurrenceId(s),this.accepts)
            u.idle()
            if (usesAreaStrike(u.name)) {
                if (s.dragonArt) {
                    this.sound?.resolve(u,u.name,s,this.sequence)
                    u.scene?.events?.emit('common-impact', u, s)
                }
                const victims=nativeStrike(u.name)?new Set<Creature>():undefined
                if(victims) this.sound?.resolve(u,u.name,s,this.sequence)
                resolveUnderworld(u,s,targets,t=>this.clearLine(u,t),victims)
                if(victims) u.scene?.events?.emit("common-impact",u,wireWarning(s),victims)
                return true
            }
            applyStrikeImpact(u, s, targets, {
                type: ice ? "cold" : "normal",
                accepts: this.accepts,
                roll: () => ({ value: u.attackDamage * 1.3, crit: false }),
                afterHit: wolf ? undefined : (t) => this.bind?.(u, t, speciesBind(u.name)),
            })
            return true
        }
        const reach = u.name === 'kobold_raider' ? 90 : u.name === 'abyssal_crawler' ? crawlerReach : wolf ? 142 : ice || u.name === 'infernal_brute' || u.name === 'celestial_sentinel' ? 99 : 195
        if (!seen || now < this.readyAt || u.attacking || u.moveLocked || d > reach || blocked) return false
        const origin = { x: u.x, y: u.y },
            angle = Math.atan2(hero.y - u.y, hero.x - u.x),
            duration = wolf ? 650 : 1100
        // Keep the damage strip aimed at the hero, independently of the body's landing.
        let p = ice ? origin : { x: hero.x, y: hero.y }
        if (u.name === 'abyssal_crawler') {
            const extents = bodyExtentsOf(u)
            const landing = freeLanding(placedBody(hero), u, extents, landingWorld(u), point => nav.clear(u, point, extents))
            if (!landing) return false
            p = landing
        } else if (wolf && !nav.clear(u, p, bodyExtentsOf(u))) return false
        this.warning = underworldStrike(u,hero,true) ?? {
            kind: 0,
            name: wolf ? u.abilityName : ice ? "Ruptura" : "Teia",
            shape: wolf ? "strip" : "circles",
            origin,
            points: [p],
            angle,
            length: d,
            radius: wolf ? 27 : ice ? 86 : 52,
            duration,
            remaining: duration,
        }
        if (this.warning.dragonArt) this.warning.commonSequence = ++this.sequence
        if (u.name === 'abyssal_crawler') this.warning.landing = p
        if (usesAreaStrike(u.name)) clipIce(this.warning,nav.geo)
        this.announcedAt = now
        const id=occurrenceId(this.warning)
        const native=speciesSound(u,this.warning,targets,"warn",id,this.accepts)
        if(native)this.frostOccurrence=id
        announce(u,this.warning,targets,native || nativeStrike(u.name) || !!this.warning.dragonArt)
        this.startAudio(this.warning,false)
        u.stopMoving()
        u.facing = facingFromAngle(angle)
        this.animate(this.warning.duration)
        return true
    }
    private startAudio(s:Strike,restoring:boolean){
        const u=this.actor
        if(!nativeStrike(u.name) && !s.dragonArt)return
        this.restored=restoring
        if(!s.dragonArt)markNative(s,++this.sequence)
        this.sound??=new BossStrikeAudio()
        this.sound.update(u,u.name,s,this.sequence,restoring)
    }
    private animate(duration: number) {
        const u = this.actor
        const key = u.animator.keyFor(u.name === "forest_wolf" ? "attacking1" : "casting")
        const clip=u.getAnimation(key)
        if (!clip) return
        const total=this.warning?.duration ?? duration
        const startFrame=Math.floor((clip.frames?.length ?? 0)*(1-duration/total))
        u.play({ key, duration:total, repeat:0, ...(startFrame>0?{startFrame}:{}) })
    }
    /** Resume the pose at the saved phase, keeping the original impact time. */
    replay() {
        const w = this.warning
        if (!w || !this.actor.active) return
        this.actor.stopMoving()
        this.actor.facing = facingFromAngle(w.angle)
        this.animate(w.remaining)
    }
    snapshot(now: number) {
        return { warning: structuredClone(this.warning), cooldown: Math.max(0, this.readyAt - now) }
    }
    resume(s: { warning?: Strike; cooldown?: number }, now: number) {
        this.readyAt = now + (s.cooldown ?? 0)
        this.warning = structuredClone(s.warning)
        if (this.warning?.dragonArt) this.warning.commonSequence = ++this.sequence
        if(this.warning) this.startAudio(this.warning,true)
        if (this.warning) this.announcedAt = now + this.warning.remaining - this.warning.duration
    }
}
