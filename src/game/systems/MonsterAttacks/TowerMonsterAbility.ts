import {CombatThreatRegistry} from "../CombatThreats/CombatThreatRegistry"
import { usesAreaStrike, underworldStrike, resolveUnderworld } from "./UnderworldStrike"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import type { Creature } from "../../creature/Creature"
import { bind } from "../../objects/StatusEffect/WoodlandBind"
import type { DamageType } from "../../ui/DamageNumbers"
import { Lifetime } from "../../tools/Lifetime"
import { StrikePreparation } from './StrikePreparation'
import { combatDelta } from "../CombatClock"
import { announce, occurrenceId, resolveWarning } from "../Audio/CombatAudio"
import { nativeStrike, templeStrike } from "../Audio/TempleAbyssAudioCatalog"
import { BossStrikeAudio } from "../Audio/BossStrikeAudio"
import { legacyAttacks } from "../Adventure/Expedition/AdventureBossCatalog"
import { BOSS_SPECIES, isBossSpecies } from "./MonsterAttackPatterns"
import { announcedAttack, preparation14 } from "../Audio/InfernoNecropolisAudio"
import { isStrike13 } from "../Audio/FrostForestAudioCatalog"
import { speciesSound } from "../Audio/FrostForestAudio"
import { bodyExtentsOf } from "../Movement/ArenaBounds"
import type { BossAttack, BossPattern } from "./MonsterAttackPatterns"
import { BossStrikeEffects, drawStrike, type BossVisualTheme } from "./StrikeEffects"
import type { Strike } from "./StrikeGeometry"
import { applyStrikeImpact, isStrikeVictim, nearestTargets } from "./StrikeResolver"
import { towerCommonAbilities, towerStrikeFactor, type CommonAbilityName } from "./TowerMonsterBalance"
import { arenaOf, buildTowerStrike, farthest, freeLanding, isFreeLanding, landingWorld, placedBody } from "./TowerStrikePlacement"

export type StrikeAnimation = BossAttack["animation"]

/** An announced Tower ability: its warning, its animation and what happens on impact. */
export interface TowerCast {
    readonly basic?:boolean
    readonly strike: Strike
    /** Damage fixed at announcement for the original common species. */
    readonly raw?: number
    readonly animation: StrikeAnimation
    /** Runs once, at the end of the warning, only if the execution is still valid. */
    readonly impact: (strike: Strike) => void | false
}

const WARNING_DEPTH = 11600

export interface TowerMonsterAbilityOptions {
    /** The mode draws the warning itself (the Adventure reads `warning`): no graphics of its own. */
    readonly externalWarning?: () => boolean
}

/**
 * Runs one announced ability of a dungeon species in the Infinite Tower, from the mana cast to
 * the impact. While the warning lasts the caster neither moves nor attacks. Freezing, death,
 * destruction, the end of the round and the scene shutdown cancel the pending impact: the spent
 * mana is not refunded, nothing already resolved repeats and no movement starts on the way out.
 */
export class TowerMonsterAbility {
    private pending?: { cast: TowerCast; remaining: number; life: Lifetime; view: Strike; graphics?: Phaser.GameObjects.Graphics }
    private effects?: BossStrikeEffects
    private preparation?: StrikePreparation
    private sequence = 0
    private sound?:BossStrikeAudio
    private soundId?:string

    constructor(
        private readonly owner: Creature,
        private readonly theme?: BossVisualTheme,
        private readonly options: TowerMonsterAbilityOptions = {},
    ) {}

    /** Whether a warning is pending. */
    get active() {
        return !!this.pending
    }

    get pendingStrike(): Strike | undefined {
        return this.pending?.cast.strike
    }

    /** The pending warning with its current remaining time (the same object while it lasts). */
    get warning(): Strike | undefined {
        return this.pending?.view
    }

    shadowCheckpoint() {
        if (!this.owner.royalShadow || !this.pending) return
        return { strike: structuredClone(this.pending.view), raw: this.pending.cast.raw }
    }

    /** CombatAudio tracks threatened targets by the original Strike throughout a live suspension. */
    suspendShadow() {
        if (!this.owner.royalShadow || !this.pending) return
        const { cast, view } = this.pending
        // Capture remaining time and preparation state before cancellation clears the warning.
        const strike = Object.assign(cast.strike, view)
        this.cancel()
        return { strike, raw: cast.raw }
    }

    /**
     * Announces a cast. `remaining` resumes a saved warning: the same strike, only the time left,
     * with the animation continued from the matching frame.
     */
    start(cast: TowerCast, remaining = cast.strike.duration, restoring = false) {
        this.cancel()
        const owner = this.owner
        const scene = owner.scene
        const life = new Lifetime()
        const left = Math.min(cast.strike.duration, Math.max(0, remaining))
        const pending: NonNullable<TowerMonsterAbility["pending"]> = { cast, remaining: left, life, view: { ...cast.strike, remaining: left } }
        this.pending = pending
        this.sequence++
        // Invalidate before releasing: a release that re-enters never reaches the impact.
        const stop = () => {
            if (this.pending === pending) this.pending = undefined
            life.dispose()
        }
        life.bindTo(owner, ["frozen", "died", "destroy"]).bindTo(scene.events, ["gamestate", "shutdown"])
        life.add(() => {
            if (this.pending === pending) this.pending = undefined
        })
        // Every cancellation path (freeze, death, round end) also drops the themed atlas of the warning.
        life.add(() => this.effects?.clear())
        owner.casting = true
        life.add(() => {
            owner.casting = false
        })
        const release = scene.onRoundDispose?.(stop)
        if (release) life.add(release)
        const graphics = this.options.externalWarning?.() ? undefined : scene.add?.graphics?.()
        if (graphics) {
            pending.graphics = graphics
            graphics.setDepth?.(WARNING_DEPTH)
            life.add(() => graphics.destroy())
        }
        const { strike } = cast
        const species=owner.name
        const id=isBossSpecies(species)?legacyAttacks(BOSS_SPECIES[species].theme)[strike.kind]:undefined
        this.soundId=announcedAttack(id) || isStrike13(id) || templeStrike(id)?id:nativeStrike(species) || strike.dragonArt?species:undefined
        if(scene.audioDirector && !restoring && left===strike.duration){
            const targets=enemiesOf(owner)
            const native=speciesSound(owner,strike,targets,"warn",occurrenceId(strike))
            if(native)life.add(()=>scene.audioDirector?.cancelCue?.(occurrenceId(strike)))
            announce(owner,strike,targets,!!this.soundId || native)
        }
        if(scene.audioDirector && this.soundId){
            this.sound??=new BossStrikeAudio()
            this.sound.update(owner,this.soundId,pending.view,this.sequence,restoring || left!==strike.duration)
            life.add(()=>{if(pending.remaining>0) this.sound?.cancel()})
        }
        if(owner.name==="skeleton_cryomancer" || preparation14(owner.name)) life.add(()=>scene.audioDirector?.cancelCue?.(occurrenceId(strike)))
        if (strike.preparation) {
            const preparation = this.preparation = new StrikePreparation(owner, pending.view)
            life.add(() => {
                if (this.preparation === preparation) this.preparation = undefined
                preparation.finish()
            })
        }
        owner.stopMoving()
        owner.facing = facingFromAngle(strike.angle)
        const key = owner.animator.keyFor(cast.animation)
        const animation = owner.getAnimation(key)
        if (animation) {
            const frames = animation.frames?.length ?? 0
            const elapsed = strike.duration > 0 ? (strike.duration - left) / strike.duration : 0
            const startFrame = frames > 1 ? Math.min(frames - 1, Math.floor(frames * elapsed)) : 0
            owner.play(startFrame ? { key, duration: strike.duration, repeat: 0, startFrame } : { key, duration: strike.duration, repeat: 0 })
        }
        this.draw(0)
        if(!cast.basic)life.add(CombatThreatRegistry.of(scene).track(owner,strike.points[0]??owner,()=>this.cancel()))
    }

    /** Advances the warning by the combat time of this frame (`Monster.update`). */
    tick(rawDelta: number) {
        const owner = this.owner
        const delta = combatDelta(owner.scene, rawDelta)
        if (owner.scene.state !== "fighting") {
            this.cancel()
            this.effects?.clear()
            return
        }
        const pending = this.pending
        if (pending) {
            if (pending.view.preparation === 'gravity') this.preparation?.tick(delta, enemiesOf(owner), (u,p) =>
                !owner.royalShadow || owner.control?.canPull?.(u,p) !== false)
            pending.remaining -= delta
            if (pending.remaining > 0) return this.draw(delta)
            this.pending = undefined
            pending.life.dispose()
            if (!owner.active || owner.health <= 0 || owner.frozen) return this.sound?.cancel()
            const strike = { ...pending.cast.strike, remaining: 0 }
            owner.idle()
            resolveWarning(owner,pending.cast.strike)
            if(owner.name==="skeleton_cryomancer") owner.scene.audioDirector?.emit("snowBlast",strike.points[0],owner)
            const native=nativeStrike(owner.name)
            if(!native) this.sound?.resolve(owner,this.soundId,strike,this.sequence)
            const executed=pending.cast.impact(strike)
            if(native){
                if(executed===false) this.sound?.cancel()
                else this.sound?.resolve(owner,this.soundId,strike,this.sequence)
            }
            this.effects?.resolve(strike, this.sequence)
            return
        }
        if (this.effects?.presenting) this.effects.tick(delta, undefined, this.sequence)
    }

    private draw(delta: number) {
        const pending = this.pending
        if (!pending) return
        pending.view.remaining = Math.max(0, pending.remaining)
        const strike = pending.view
        this.sound?.update(this.owner,this.soundId,strike,this.sequence)
        if (pending.graphics) {
            pending.graphics.clear()
            drawStrike(pending.graphics, strike)
        }
        if (this.theme) {
            this.effects ??= new BossStrikeEffects(this.owner.scene, this.theme)
            this.effects.tick(delta, strike, this.sequence)
        }
    }

    /** Only cleanup: never moves the caster and never resolves the pending impact. */
    cancel() {
        this.sound?.interruptBreath()
        const pending = this.pending
        if (!pending) return
        this.pending = undefined
        pending.life.dispose()
        this.effects?.clear()
    }

    destroy() {
        this.cancel()
        this.sound?.restore()
        this.effects?.destroy()
        this.effects = undefined
    }
}

// ---- shared helpers -------------------------------------------------------------------------

function enemiesOf(owner: Creature, selecting = false): Creature[] {
    const enemies = owner.getEnemyTeam().getChildren(true, true) as Creature[]
    const control = owner.royalShadow && owner.control
    if (!control) return enemies
    // Local targeting includes the companion leash. On impact only sight and cover constrain the area.
    return enemies.filter(t => t.visible && (selecting && control.local ? control.local(t) : control.clearLine?.(owner,t) !== false))
}

function reachableLanding(owner: Creature, point: {x:number;y:number}) {
    return !owner.royalShadow || owner.control?.canPull?.(owner,point) !== false
}

function hitAll(owner: Creature, strike: Strike, type: DamageType, raw: number, after?: (target: Creature) => void, origin?: "basic-attack") {
    const enemies=enemiesOf(owner)
    speciesSound(owner,strike,enemies,"land",occurrenceId(strike))
    applyStrikeImpact(owner, strike, enemies, {
        type,
        origin,
        requireCaster: true,
        accepts: isStrikeVictim,
        roll: () => owner.calculateDamage(raw),
        afterHit: after && ((target) => target.active && target.health > 0 && after(target)),
    })
}

// ---- common species -------------------------------------------------------------------------

/** Ruptura, Bote and Teia: the Tower version of the dungeon commons' abilities. */
export function prepareCommonCast(owner: Creature, species: CommonAbilityName): TowerCast | undefined {
    const balance = towerCommonAbilities[species]
    const enemies = enemiesOf(owner, true)
    const raw = owner.attackDamage * balance.attackDamageRatio
    const base = { kind: 0, name: owner.abilityName, duration: balance.warning, remaining: balance.warning, length: 0, radius: balance.radius }
    if (species === 'abyssal_crawler') {
        const target = nearestTargets(owner,enemies)[0]
        if (!target) return
        const strike = underworldStrike(owner,target,false)
        if (!strike) return
        const landing = freeLanding(placedBody(target), owner, bodyExtentsOf(owner), landingWorld(owner), p => reachableLanding(owner,p))
        if (!landing) return
        return commonCast(owner,species,{...strike,landing})
    }
    if (usesAreaStrike(species)) {
        const target = nearestTargets(owner, enemies)[0]
        if (!target || Math.hypot(owner.x-target.x,owner.y-target.y) > (species !== 'celestial_sentinel' && species !== 'infernal_brute' ? owner.calculateAttackRange() : balance.radius)) return
        const strike = underworldStrike(owner, target, false)
        if (strike) return commonCast(owner,species,strike)
        return
    }
    if (species === "ice_elemental") {
        const origin = { x: owner.x, y: owner.y }
        const strike: Strike = { ...base, shape: "circles", origin, points: [origin], angle: 0 }
        if (!nearestTargets(origin, enemies).some((t) => Math.hypot(t.x - origin.x, t.y - origin.y) <= balance.radius)) return undefined
        return commonCast(owner,species,strike,raw)
    }
    if (species === "forest_spider") {
        const current = owner.target && (!owner.royalShadow || !owner.control || enemies.includes(owner.target)) && nearestTargets(owner, [owner.target])[0]
        const target = current ?? nearestTargets(owner, enemies)[0]
        if (!target) return undefined
        const center = { x: target.x, y: target.y }
        const strike: Strike = { ...base, shape: "circles", origin: { x: owner.x, y: owner.y }, points: [center], angle: Math.atan2(center.y - owner.y, center.x - owner.x) }
        return commonCast(owner,species,strike,raw)
    }
    // Bote: leap at the farthest valid enemy, along a path fixed at the announcement.
    const target = farthest(owner, nearestTargets(owner, enemies))
    if (!target) return undefined
    const extents = bodyExtentsOf(owner)
    const landing = freeLanding(placedBody(target), owner, extents, landingWorld(owner), p => reachableLanding(owner,p))
    if (!landing) return undefined
    const origin = { x: owner.x, y: owner.y }
    const end = { x: target.x, y: target.y }
    const length = Math.hypot(end.x - origin.x, end.y - origin.y)
    const strike: Strike = { ...base, shape: "strip", origin, points: [end], angle: Math.atan2(end.y - origin.y, end.x - origin.x), length }
    return commonCast(owner,species,{...strike,landing},raw)
}

/** Bind the impact to the announced geometry. Resuming never queries a new target or landing. */
export function commonCast(owner: Creature, species: CommonAbilityName, strike: Strike, raw?: number): TowerCast {
    const leaps = species === 'forest_wolf' || species === 'abyssal_crawler'
    return { strike, raw, animation: leaps ? 'attacking1' : 'casting', impact: s => {
        if (leaps) {
            const p = s.landing
            if (!p || owner.rooted || !reachableLanding(owner,p) || !isFreeLanding(p,bodyExtentsOf(owner),landingWorld(owner))) return false as const
            owner.teleportTo(p.x,p.y)
        }
        if (usesAreaStrike(species)) return resolveUnderworld(owner,s,enemiesOf(owner),()=>true)
        if (raw === undefined) return false as const
        hitAll(owner,s,species === 'ice_elemental' ? 'cold' : 'normal',raw,leaps ? undefined : t => bind(owner,t))
    }}
}

// ---- bosses ---------------------------------------------------------------------------------

/** Cast only the spell named in the original species profile, without a boss cycle. */
export function prepareShadowSpell(owner: Creature, pattern: BossPattern): TowerCast | undefined {
    const kind = pattern.findIndex(attack => attack.name === owner.abilityName)
    if (kind < 0) return
    const attack = pattern[kind]
    const targets = nearestTargets(owner, enemiesOf(owner, true))
    if (!targets.length) return
    const strike = buildTowerStrike(attack, kind, placedBody(owner), targets, arenaOf(owner), 0)
    if (strike) return shadowSpell(owner,attack,strike)
}

export function shadowSpell(owner: Creature, attack: BossAttack, strike: Strike): TowerCast {
    return { strike, basic: attack.basic, animation: attack.animation, impact: s => resolveSpeciesStrike(owner, attack, s) }
}

/**
 * The dungeon pattern of a boss in the Tower: each full mana bar casts the next strike of the
 * original pattern, in order, starting again from the first strike every round.
 */
export class TowerBossPattern {
    private index = 0
    private cycles = 0
    private planned?: { cast: TowerCast; next: number }

    constructor(
        private readonly owner: Creature,
        readonly pattern: BossPattern,
    ) {}

    /** Index of the strike the next cast tries first. */
    get next() {
        return this.index % this.pattern.length
    }

    reset() {
        this.index = 0
        this.cycles = 0
        this.planned = undefined
    }

    /** Plans the next cast without spending anything; a strike that cannot be placed is skipped. */
    prepare(): TowerCast | undefined {
        const owner = this.owner
        const targets = nearestTargets(owner, enemiesOf(owner))
        this.planned = undefined
        if (!targets.length) return undefined
        for (let attempt = 0; attempt < this.pattern.length; attempt++) {
            const kind = (this.index + attempt) % this.pattern.length
            const attack = this.pattern[kind]
            const cycle = Math.floor((this.index + attempt) / this.pattern.length)
            const strike = buildTowerStrike(attack, kind, { x: owner.x, y: owner.y, extents: bodyExtentsOf(owner) }, targets, arenaOf(owner), cycle)
            if (!strike) continue
            const cast = shadowSpell(owner, attack, strike)
            this.planned = { cast, next: this.index + attempt + 1 }
            return cast
        }
        return undefined
    }

    /** Commits the planned cast (mana was spent): the pattern advances. */
    take(): TowerCast | undefined {
        const planned = this.planned
        this.planned = undefined
        if (!planned) return undefined
        this.index = planned.next
        this.cycles = Math.floor(this.index / this.pattern.length)
        return planned.cast
    }

    get completedCycles() {
        return this.cycles
    }
}

function resolveSpeciesStrike(owner: Creature, attack: BossAttack, strike: Strike) {
    owner.onBossStrike?.()
    if (attack.shape === "strip" && attack.charge && !owner.rooted) {
        const end = strike.points[0]
        if (reachableLanding(owner,end) && isFreeLanding(end, bodyExtentsOf(owner), attack.freeDestination ? landingWorld(owner) : { ...landingWorld(owner), occupied: [] })) owner.teleportTo(end.x, end.y)
    }
    const raw = owner[attack.attribute] * towerStrikeFactor(attack)
    const kind = attack.shape === "circles" ? attack.control : undefined
    const control = kind ? (t: Creature) => bind(owner, t, kind) : undefined
    hitAll(owner, strike, "normal", raw, control, attack.basic ? "basic-attack" : undefined)
}
