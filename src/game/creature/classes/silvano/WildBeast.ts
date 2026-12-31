import { Character } from "../../character/Character"
import type { CharacterSheet } from "../../character/CharacterSheet"
import type { Creature } from "../../Creature"
import type { Silvano } from "../Silvano"
import { bearBounds, getCreatureHitBounds } from "../Helyna"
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
    override get movementSpeed() {
        return super.movementSpeed * (this.mourning ? 1.25 : 1)
    }
    override gainRage(value: number) {
        if (!this.frozen) super.gainRage(value * this.haste)
    }
    override gainEnergy(value: number) {
        super.gainEnergy(value * this.haste)
    }
    constructor(
        m: Silvano,
        readonly slot: number,
        name: string,
    ) {
        super(m.scene, name, `${m.id}:beast:${slot}`)
        this.master = m
        this.once("died", () => this.calm())
        this.once("destroy", () => {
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
    inherit(gear?: AdventureEquipment) {
        const m = this.master
        if (m.control) this.setAdventureLevel(m.level, heroFactor(m.level))
        else while (this.level < m.level) this.advanceProfile()
        const old = [...this.items]
        const next = [...m.items].map((source) => {
            const id = `${m.id}:${this.slot}:${source.id}`
            const existing = old.find((i) => i.id === id)
            if (existing) return existing
            const item = ItemRegistry.create(saveItem(source), this.scene, true)
            item.inherited = true
            item.id = id
            item.temporarySource = source.temporarySource
            if (m.control) item.expedition = { hits: 0, elapsed: 0, spent: false, preview: false }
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
    private fury() {
        this.attributes.damage.set(this, this.mourning ? { flat: 0, percent: 50 } : undefined)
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
    snapshot() {
        return {
            slot: this.slot,
            call: this.call,
            remaining: this.remaining,
            mourning: this.mourning,
            rage: this.rage,
            energy: this.energy,
            flight: this instanceof OmenRaven ? { phase: this.phase, time: this.time } : undefined,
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
    time = 0
    constructor(m: Silvano, slot: number) {
        super(m, slot, "pastor_raven")
        this.energyPerSecond = 22
        this.transition("orbit")
    }
    static override describeAbility(s: CharacterSheet) {
        return `Imune em voo, sem ataques básicos. Com energia cheia, mergulha sobre a menor porcentagem de vida e causa [error.main:${Math.round(s.attackDamage * 3)} (300% AD)]. Fica vulnerável até subir.`
    }
    override get isInvulnerable() {
        return this.phase === "orbit" || this.phase === "rise" || super.isInvulnerable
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
        this.canBeTargeted = phase !== "orbit" && phase !== "rise"
        if (!this.canBeTargeted) this.removeFromEnemyTarget()
        this.setAlpha(this.canBeTargeted ? 1 : 0.72)
    }
    protected override strike(t: Creature) {
        new SilvanoFx(t, "dive")
        this.scene.audioDirector?.emit("talons", t, this, false, t)
        this.impact(t, 3)
    }
    private valid(t: Creature) {
        return t.active && t.health > 0 && t.canBeTargeted && !t.isInvulnerable && this.control?.local?.(t) !== false
    }
    override update(_time: number, delta: number) {
        this.updateCharUi()
        if (this.scene.state !== "fighting" || !this.active) return
        this.selfUpdate(delta)
        if (!this.active || this.frozen || this.rooted) return
        this.time = Math.max(0, this.time - delta)
        if (this.phase === "rise" || this.phase === "recover") {
            if (!this.time) {
                if (this.phase === "recover") {
                    this.transition("rise")
                    this.time = 300
                } else this.transition("orbit")
            }
            return
        }
        if (this.phase === "orbit" && this.energy >= this.maxEnergy) {
            let prey: Creature | undefined
            for (const t of this.getEnemyTeam().getChildren(true, true))
                if (this.valid(t) && (!prey || t.health / t.maxHealth < prey.health / prey.maxHealth)) prey = t
            if (prey && this.spendResource(this.maxEnergy)) {
                this.target = prey
                this.transition("approach")
                this.scene.audioDirector?.emit("wingDive", this, this, false, prey)
                this.time = 280
                this.publishCast()
            }
        }
        const t = this.target
        if (this.phase === "orbit") {
            if (this.control && this.master.active) this.fly(this.master.x + (this.slot ? 36 : -36), this.master.y - 18, delta)
            return
        }
        if (!t || !this.valid(t)) {
            this.target = undefined
            this.transition("recover")
            this.time = 750
            return
        }
        if (this.phase === "approach" && !this.time) this.transition("dive")
        this.updateFacingDirection()
        const reached = this.fly(t.x, t.y, delta)
        if (reached && this.phase === "dive") {
            this.transition("recover")
            this.time = 750
            this.target = undefined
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
