import { Character } from "../../character/Character"
import type { CharacterSheet } from "../../character/CharacterSheet"
import type { Creature } from "../../Creature"
import type { Silvano } from "../Silvano"
import { bearBounds, getCreatureHitBounds } from "../../character/CleaveCharacter"
import {
    doFandralFlameSlashBoundsIntersect,
    expandFandralFlameSlashBoundsForVisualSweep,
    FANDRAL_FLAME_SLASH_DURATION_MS,
} from "../FandralFlameSlash"
import { BearCleaveFx } from "../../../fx/BearCleaveFx"
import { RakeBiteFx } from "../../../fx/RakeBiteFx"
import { SilvanoFx } from "../../../fx/SilvanoFx"
import { Dot } from "../../../objects/StatusEffect/Dot"
import { ItemRegistry } from "../../../systems/Items/ItemRegistry"
import { saveItem } from "../../../systems/Items/SavedItem"
import type { AdventureEquipment } from "../../../systems/Adventure/Economy/AdventureEquipment"
import { AdventureCombatProgress, beastItemId } from "../../../systems/Adventure/Economy/AdventureCombatProgress"
import { heroFactor } from "../../../systems/Adventure/Expedition/AdventureBalance"
import { tile } from "../../../systems/Adventure/Dungeon/DungeonGenerator"

export abstract class WildBeast extends Character {
    declare master: Silvano
    call = 0
    remaining = 0
    mourning = false
    private auraFx?: SilvanoFx
    private marks?: SilvanoFx
    private get haste() {
        return 1 + (this.call + (this.mourning ? 50 : 0)) / 100
    }
    override getAttackingSpeed() {
        return super.getAttackingSpeed() * this.haste
    }
    get travelMultiplier() {
        return this.mourning ? 1.25 : 1
    }
    override get movementSpeed() {
        return super.movementSpeed * this.travelMultiplier
    }
    override gainRage(value: number) {
        if (!this.frozen) super.gainRage(value * this.haste)
    }
    constructor(
        m: Silvano,
        readonly slot: number,
        name: string,
    ) {
        super(m.scene, name, `${m.id}:beast:${slot}`)
        this.master = m
        this.on("stats-rebuilt", this.restoreGriefDamage)
        this.once("died", () => this.calm())
        this.once("destroy", () => {
            this.off("stats-rebuilt", this.restoreGriefDamage)
            this.auraFx?.destroy()
            this.marks?.destroy()
        })
    }
    override equipItem() {
        return undefined
    }
    override requestEquip() {
        return undefined
    }
    override unequipItem() {}
    override canStartAbility() {
        return false
    }
    override refreshStats() {
        super.refreshStats()
        this.setResourceType(this instanceof OmenRaven ? "energy" : "rage")
        this.energy = this.slot ? 0 : this.maxEnergy * 0.45
        this.resetUi()
        this.fury()
    }
    inherit(gear?: AdventureEquipment, spent?: readonly string[]) {
        const m = this.master
        if (m.control) this.setAdventureLevel(m.level, heroFactor(m.level))
        else while (this.level < m.level) this.advanceProfile()
        const old = [...this.items]
        const next = [...m.items].map((source) => {
            const owner = m.bond.seat ?? m.id
            const id = m.control ? beastItemId(owner, this.slot, source.id) : `${m.id}:${this.slot}:${source.id}`
            const existing = old.find((i) => i.id === id)
            if (existing) return existing
            const item = ItemRegistry.create(saveItem(source), this.scene, true)
            item.inherited = true
            item.id = id
            item.temporarySource = source.temporarySource
            if (m.control) {
                const consumed = spent?.some(saved => this.matchesItem(saved, id)) ?? false
                item.expedition = source.expedition instanceof AdventureCombatProgress
                    ? source.expedition.replica(owner, this.slot, consumed)
                    : { hits: 0, elapsed: 0, spent: consumed, preview: false }
            }
            return item
        })
        for (const i of old) if (!next.includes(i)) this.equipment.detach(i)
        if (gear) gear.rebuild(this, next)
        else {
            for (const item of next) if (!this.items.has(item)) this.equipment.attach(item)
            this.refreshStats()
        }
        this.fury()
    }
    /** Legacy saves scoped the replica to the runtime attempt. The actor already identifies its owner. */
    matchesItem(saved: string, id: string) {
        if (saved === id) return true
        const prefix = `beast:${this.master.bond.seat ?? this.master.id}`
        return !saved.startsWith("beast:") && id.startsWith(prefix + ":") && saved.endsWith(id.slice(prefix.length))
    }
    private readonly restoreGriefDamage = () => {
        this.attributes.damage.set(this, this.mourning ? { flat: 0, percent: 50 } : undefined)
    }
    private fury() {
        this.restoreGriefDamage()
        if (!!this.call !== !!this.auraFx) {
            this.auraFx?.destroy()
            this.auraFx = this.call ? new SilvanoFx(this, "fury") : undefined
        }
        if (this.mourning !== !!this.marks) {
            this.marks?.destroy()
            this.marks = this.mourning ? new SilvanoFx(this, "grief") : undefined
        }
        if (this.mourning || this.call) this.setTint(this.mourning ? 0xff5647 : 0x82ff9c)
        else this.clearTint()
    }
    enrage(power: number) {
        this.call = power
        this.remaining = 5000
        this.fury()
    }
    mourn() {
        if (this.mourning) return
        this.mourning = true
        this.fury()
    }
    calm() {
        if (!this.mourning && !this.call) return
        this.call = this.remaining = 0
        this.mourning = false
        this.fury()
    }
    override selfUpdate(delta: number) {
        super.selfUpdate(delta)
        if (this.remaining > 0 && (this.remaining = Math.max(0, this.remaining - delta)) === 0) {
            this.call = 0
            this.fury()
        }
    }
    override landAttack() {
        const t = this.target
        if (!t || !this.active || this.health <= 0 || this.frozen || !this.combat.canLandAttack(t) || !this.isInAttackRange()) return
        if (this.spendResource(this.maxRage)) {
            this.strike(t)
            this.publishCast()
        } else {
            super.landAttack()
            if (this.active && this instanceof PredatorWolf) this.gainRage(25)
        }
    }
    protected abstract strike(t: Creature): void
    protected impact(t: Creature, ratio: number) {
        const hit = this.calculateDamage(this.attackDamage * ratio)
        t.takeDamage(hit.value, this, "normal", hit.crit, true, this.abilityName)
    }
    snapshot(ids?: ReadonlyMap<Creature, string>) {
        return {
            slot: this.slot,
            spent: [...this.items].filter((i) => i.expedition?.spent).map((i) => i.id),
            call: this.call,
            remaining: this.remaining,
            mourning: this.mourning,
            rage: this.rage,
            energy: this.energy,
            flight: this instanceof OmenRaven ? this.flightSnapshot(ids) : undefined,
        }
    }
    resume(s: ReturnType<WildBeast["snapshot"]>) {
        this.call = s.call
        this.remaining = s.remaining
        this.mourning = s.mourning
        this.rage = s.rage
        this.energy = s.energy
        if (this instanceof OmenRaven && s.flight) {
            this.time = s.flight.time
            this.angleInOrbit = s.flight.angle ?? this.angleInOrbit
            this.transition(s.flight.phase)
        }
        this.fury()
        this.resetUi()
    }
}

export class GuardianBear extends WildBeast {
    static override readonly profile = {
        baseMaxHealth: 360,
        baseArmor: 20,
        baseSpeed: 80,
        baseAttackDamage: 15,
        baseAttackSpeed: 0.8,
        baseMaxMana: 0,
        abilityName: "Patada Brutal",
    }
    constructor(m: Silvano, slot: number) {
        super(m, slot, "pastor_bear")
    }
    static override describeAbility(s: CharacterSheet) {
        return `Com raiva cheia, varre a frente e causa [error.main:${Math.round(s.attackDamage * 1.8)} (180% AD)] de dano físico.`
    }
    protected override strike(t: Creature) {
        const bounds = bearBounds(this, t)
        if (!bounds) return
        const area = expandFandralFlameSlashBoundsForVisualSweep(
            bounds,
            this.facing,
            this.scene.grid?.cellW ?? tile,
            this.scene.grid?.cellH ?? tile,
        )
        const fx = new BearCleaveFx(this.scene, bounds, this.facing, this.depth + 8)
        const tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: FANDRAL_FLAME_SLASH_DURATION_MS,
            onUpdate: (v) => fx.sample(v.progress),
            onComplete: () => fx.sprite.destroy(),
        })
        fx.sprite.once("destroy", () => tween.stop())
        this.scene.audioDirector?.emit("packClaw", t, this, false, t)
        for (const enemy of this.getEnemyTeam().getChildren(true, true)) {
            if (
                enemy.canBeTargeted &&
                this.control?.local?.(enemy) !== false &&
                doFandralFlameSlashBoundsIntersect(area, getCreatureHitBounds(enemy))
            )
                this.impact(enemy, 1.8)
        }
    }
}

export class PredatorWolf extends WildBeast {
    static override readonly profile = {
        baseMaxHealth: 220,
        baseSpeed: 145,
        baseAttackDamage: 17,
        baseAttackSpeed: 1.25,
        baseMaxMana: 0,
        abilityName: "Rake",
    }
    constructor(m: Silvano, slot: number) {
        super(m, slot, "pastor_wolf")
    }
    static override describeAbility(s: CharacterSheet) {
        return `Com raiva cheia, morde e causa [error.main:${Math.round(s.attackDamage * 2)} (200% AD)] de sangramento em 4 s.`
    }
    protected override strike(target: Creature) {
        new RakeBiteFx(target)
        this.scene.audioDirector?.emit("packBite", target, this, false, target)
        const duration = 4000,
            tickRate = 1000
        new Dot({
            user: this,
            target,
            duration,
            tickRate,
            damageType: "normal",
            abilityName: "Rake",
            tickDamage: (this.attackDamage * 2 * tickRate) / duration,
        }).start()
    }
}

type Phase = "orbit" | "approach" | "dive" | "recover" | "rise"
export class OmenRaven extends WildBeast {
    static override readonly profile = {
        baseMaxHealth: 145,
        baseSpeed: 250,
        baseAttackDamage: 30,
        baseMaxMana: 0,
        abilityName: "Rasante Dilacerante",
    }
    phase: Phase = "orbit"
    // Target removal can also mean temporary untargetability, not death.
    private pursued?: Creature
    flightSnapshot(ids?: ReadonlyMap<Creature, string>) {
        return { phase: this.phase, time: this.time, angle: this.angleInOrbit, pursued: this.pursued && ids?.get(this.pursued) }
    }
    resumePursuit(prey?: Creature) {
        if (this.phase === "approach" || this.phase === "dive") this.pursued = prey ?? this.target
    }
    angleInOrbit = 0
    time = 0
    constructor(m: Silvano, slot: number) {
        super(m, slot, "pastor_raven")
        this.angleInOrbit = slot ? 0 : Math.PI
        this.energyPerSecond = 22
        this.transition("orbit")
    }
    override gainEnergy(value: number) {
        // Effective attack speed already includes Call and Grief.
        const gain = (value * this.getAttackingSpeed()) / this.baseAttackSpeed
        if (this.baseAttackSpeed > 0 && Number.isFinite(gain) && gain > 0) super.gainEnergy(gain)
    }
    static override describeAbility(s: CharacterSheet) {
        return `Imune enquanto circula, o corvo não realiza ataques básicos. Sua velocidade de ataque acelera a regeneração de energia. Com energia cheia, mergulha sobre o inimigo com menor percentual de vida e causa [error.main:${Math.round(s.attackDamage * 3)} (300% AD)] de dano físico. Se a presa morrer antes do impacto, continua o rasante contra o próximo inimigo mais ferido. Se não houver outra presa ao alcance, recupera a energia consumida. Fica vulnerável até retornar ao voo.`
    }
    override get isInvulnerable() {
        return this.phase === "orbit" || super.isInvulnerable
    }
    override get avoidanceRadius() {
        return 0
    }
    override startAttack() {}
    override landAttack() {}
    override refreshStats() {
        super.refreshStats()
        this.transition("orbit")
    }
    transition(phase: Phase) {
        this.phase = phase
        if (phase !== "approach" && phase !== "dive") this.pursued = undefined
        this.canBeTargeted = phase !== "orbit"
        if (!this.canBeTargeted) this.removeFromEnemyTarget()
        this.setAlpha(this.canBeTargeted ? 1 : 0.72)
        this.flightPose()
    }
    private flightPose() {
        if (this.frozen) return
        const action = this.phase === "dive" || this.phase === "recover" ? "attacking1" : this.phase === "rise" ? "casting" : "walking"
        const key = this.animator.keyFor(action)
        if (this.anims.currentAnim?.key !== key) this.play({ key, repeat: -1 }, true)
    }
    private circle(delta: number) {
        this.angleInOrbit = (this.angleInOrbit + delta * 0.0025) % (Math.PI * 2)
        // Tower: keep the chosen cell as the centre. In the dungeon the fallen owner
        // remains the anchor, so the survivor never drifts away from the encounter.
        let x = (this.control ? this.master.x : this.boardX) + Math.cos(this.angleInOrbit) * (this.control ? 40 : 24)
        let y = (this.control ? this.master.y : this.boardY) + Math.sin(this.angleInOrbit) * 16
        if (this.control?.canPull?.(this, { x, y }) === false) {
            const waypoint = this.control.flightWaypoint?.(this.master)
            if (!waypoint) return
            x = waypoint.x
            y = waypoint.y
        }
        this.facing = x < this.x ? "left" : "right"
        this.flightPose()
        this.fly(x, y, delta)
    }
    protected override strike(t: Creature) {
        new SilvanoFx(t, "dive")
        this.scene.audioDirector?.emit("talons", t, this, false, t)
        this.impact(t, 3)
    }
    private valid(t: Creature) {
        return t.active && t.health > 0 && t.canBeTargeted && !t.isInvulnerable && this.control?.local?.(t) !== false
    }
    private selectPrey() {
        let prey: Creature | undefined
        for (const t of this.getEnemyTeam().getChildren(true, true)) {
            if (prey && t.health / t.maxHealth >= prey.health / prey.maxHealth) continue
            if (this.valid(t) && this.control?.canDiveTo?.(t) !== false) prey = t
        }
        return prey
    }
    private recover() {
        this.target = undefined
        this.transition("recover")
        this.time = 750
    }
    private redirectDive(previous = this.target ?? this.pursued) {
        if (!previous?.active || previous.health <= 0) {
            const next = this.selectPrey()
            if (next) {
                this.target = this.pursued = next
                this.updateFacingDirection()
                this.flightPose()
                return next
            }
            // Restore the paid charge directly, bypassing attack-speed scaling.
            super.gainEnergy(this.maxEnergy)
        }
        this.recover()
        return undefined
    }
    private canContinueDive() {
        return this.active && this.health > 0 && this.scene.state === "fighting" && !this.frozen && !this.rooted && !this.moveLocked
    }
    override update(_time: number, delta: number) {
        this.updateCharUi()
        if (this.scene.state !== "fighting" || !this.active) return
        this.selfUpdate(delta)
        if (!this.canContinueDive()) return
        this.time = Math.max(0, this.time - delta)
        if (this.phase === "rise" || this.phase === "recover") {
            if (this.phase === "rise") this.circle(delta)
            if (!this.time) {
                if (this.phase === "recover") {
                    this.transition("rise")
                    this.time = 300
                } else this.transition("orbit")
            }
            return
        }
        if (this.phase === "orbit" && this.energy >= this.maxEnergy) {
            const prey = this.selectPrey()
            if (prey && this.spendResource(this.maxEnergy)) {
                this.adventureCombat?.contact(prey)
                this.target = this.pursued = prey
                this.transition("approach")
                this.scene.audioDirector?.emit("wingDive", this, this, false, prey)
                this.time = 280
                this.publishCast()
                if (!this.canContinueDive()) return
            }
        }
        if (this.phase === "orbit") {
            this.circle(delta)
            return
        }
        const t = this.target && this.valid(this.target) ? this.target : this.redirectDive()
        if (!t) return
        this.pursued = t
        this.updateFacingDirection()
        if (this.phase === "approach") {
            if (this.time) return
            this.transition("dive")
        }
        this.flightPose()
        const destination = this.control?.canPull?.(this, t) === false ? this.control.flightWaypoint?.(t) : t
        if (!destination || (destination !== t && this.control?.canPull?.(this, destination) === false)) {
            this.recover()
            return
        }
        const reached = this.fly(destination.x, destination.y, delta) && destination === t
        if (reached && this.phase === "dive" && this.canContinueDive()) {
            // Movement emits synchronous reactions. Never spend another movement step here.
            if (!this.valid(t)) {
                this.redirectDive(t)
                return
            }
            if (this.target !== t) return
            this.recover()
            this.strike(t)
        }
    }
    private fly(x: number, y: number, delta: number) {
        const d = Math.hypot(x - this.x, y - this.y),
            step = (this.movementSpeed * delta) / 1000
        if (d > 0) this.teleportTo(this.x + (x - this.x) * Math.min(1, step / d), this.y + (y - this.y) * Math.min(1, step / d))
        return d <= step
    }
}
