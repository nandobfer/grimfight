import { afterParry } from "../components/BasicAttackDefense"
import type { Game } from "../../scenes/Game"
import { Lifetime } from "../../tools/Lifetime"
import { AbelFx } from "../../fx/AbelFx"
import { Character } from "../character/Character"
import type { CharacterSheet } from "../character/CharacterSheet"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { HealingPlot } from "../components/CreatureCombat"
import { absolution, absolutionRadius, absolutionScaling, divineProtection, martyrdom, sacrifice } from "./AbelFormulas"

export class Abel extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 550, baseAttackDamage: 35, baseAbilityPower: 50,
        baseArmor: 15, baseAttackSpeed: 0.75, baseAttackRange: 1,
        baseMaxMana: 80, abilityName: "Penitência",
    }

    empowered = false
    private readonly devotion: AbelFx

    constructor(scene: Game, id: string) {
        super(scene, "abel", id)
        this.devotion = new AbelFx(this)
    }

    static override describeAbility(sheet: CharacterSheet) {
        const adPercent = Math.round(absolutionScaling.attackDamage * 100)
        const apPercent = Math.round(absolutionScaling.abilityPower * 100)
        return `[primary.main:${sheet.displayName}] · “Minha carne é penitência. Minha dor é devoção.”
[primary.main:Martírio] · Fé pelo Sofrimento: cada 1% de vida perdida concede [error.main:1% AD] e [info.main:1% AP]. Renúncia converte toda cura em escudo na luta e durante todo o andar da Aventura. Proteção Divina aumenta cada novo escudo em [info.main:25% por AP base do nível em AP atual], sem limite.
[primary.main:Penitência] · Sacrifica até [success.main:${Math.round(sheet.maxHealth * .2)} PV (20% da vida máxima)], preservando 1 PV, e recebe esse valor em escudo.
[primary.main:Absolvição] · O próximo ataque esmaga o chão e causa ${Math.round(absolution(sheet.attackDamage, sheet.abilityPower))} de dano Holy ([error.main:${adPercent}% AD] + [info.main:${apPercent}% AP]) em 1,5 casa ao redor do alvo. Pode causar crítico.`
    }

    override getAbilityDescription() {
        return super.getAbilityDescription() + (this.empowered ? "\n[primary.main:Mangual consagrado]" : "")
    }

    // Spectators receive already effective stats; the authority owns the accumulator.
    private replicatedStats = false
    get presentingCombat() {
        return this.replicatedStats || this.scene.state === "fighting"
    }
    replica() {
        return { empowered: this.empowered, ad:this.attackDamage, ap:this.abilityPower, base:this.baseAbilityPower }
    }
    acceptReplica(data: ReturnType<Abel["replica"]>, alive: boolean) {
        if (!data || typeof data.empowered !== "boolean" || ![data.ad,data.ap,data.base].every(Number.isFinite) || data.base <= 0) return false
        this.replicatedStats = true
        this.empowered = alive && data.empowered
        this.baseAbilityPower = data.base
        this.attributes.damage.reset(data.ad)
        this.attributes.power.reset(data.ap)
        return true
    }
    private get faith() {
        return !this.replicatedStats && this.health > 0 ? martyrdom(this.health, this.maxHealth) : 1
    }
    override get attackDamage() { return super.attackDamage * this.faith }
    override get abilityPower() { return super.abilityPower * this.faith }
    override get shieldLimit() { return Infinity }
    override shieldGrant(value: number) {
        return divineProtection(value, this.abilityPower, this.baseAbilityPower)
    }
    override heal(value: number, plot?: HealingPlot) {
        if (!this.active || this.health <= 0 || this.scene.state !== "fighting" || !(value > 0)) return
        this.gainShield(value, plot ?? { healer: this, source: "Renúncia" })
        this.devotion.flash("grace")
    }
    override startAttack() {
        // Action selection precedes regenMana. Leave this frame free for Penitência after recovery.
        if (this.resourceType === "mana" && this.maxMana > 0 && this.mana >= this.maxMana &&
            this.canStartAbility() && (!this.control || this.control.canCast())) return
        super.startAttack()
    }
    override canStartAbility() {
        return !this.frozen && !this.manaLocked && !this.attacking && !this.casting && this.active && this.health > 0 && this.scene.state === "fighting"
    }
    override castAbility(_multiplier = 1) {
        if (!this.canStartAbility()) return false
        const cost = sacrifice(this.health, this.maxHealth)
        this.health -= cost
        this.updateHealthUi()
        if (cost > 0) this.gainShield(cost, { healer: this, source: this.abilityName })
        this.empowered = true
        this.devotion.flash("penance")
        this.playPenance()
        return true
    }
    penancePose() {
        const { currentFrame, currentAnim, accumulator } = this.anims
        if (this.casting && currentFrame && currentAnim?.key === this.animator.keyFor("casting"))
            return { frame: currentFrame.index - 1, accumulator }
    }
    playPenance(saved?: { frame: number; accumulator: number }) {
        const key = this.animator.keyFor("casting")
        this.stopMoving()
        this.play({ key, frameRate: 12, repeat: 0, startFrame: saved?.frame ?? 0 }, true)
        if (!this.anims.isPlaying || this.anims.currentAnim?.key !== key) return
        this.casting = true
        if (saved) this.anims.accumulator = saved.accumulator
        if (this.frozen) this.anims.pause()
        const pose = new Lifetime().bindTo(this, ["animationcomplete", "animationstop", "died", "destroy"])
        pose.bindTo(this.scene.events, ["shutdown"])
        pose.listen(this.scene.events, "gamestate", (state: string) => state === "idle")
        pose.add(this.scene.onRoundDispose(() => pose.dispose()))
        pose.add(() => { this.casting = false })
    }
    override newTarget() { if (!this.casting) super.newTarget() }
    override withTargetUpdate() { if (!this.casting) super.withTargetUpdate() }
    override getAttackingAnimation() { return this.empowered ? "attacking2" : "attacking1" }
    override landAttack() {
        if (!this.empowered) return super.landAttack()
        const main = this.target
        if (!main || !this.active || !main.canBeTargeted || !this.isInAttackRange() || (this.control && !this.control.clearLine(this, main)) || !this.combat.canLandAttack(main)) return
        // Snapshot the contact before an armed bonus can kill or move the primary victim.
        const { x, y } = main
        const others = new Set(this.getEnemyTeam().getChildren(true, true).filter(t =>
            t !== main && t.health > 0 && Math.hypot(t.x - x, t.y - y) <= absolutionRadius &&
            (!this.control || this.control.clearLine(main, t))))
        this.empowered = false
        this.devotion.flash("impact", main)
        const defense = main.defendBasicHit?.(this)
        if (defense?.kind === "dodge") return
        const survived = this.beginBasicHit(main)
        if (this.scene?.state !== "fighting") return
        const { value, crit } = this.calculateDamage(absolution(this.attackDamage, this.abilityPower))
        if (survived) main.takeDamage(afterParry(value, defense), this, "holy", crit, true, "Absolvição", "basic-attack")
        for (const t of others) if (t.active && t.health > 0)
            t.takeDamage(value, this, "holy", crit, true, "Absolvição")
        if (survived) this.onHit(main)
    }
    override die() {
        this.empowered = false
        super.die()
    }
    override reset() {
        this.empowered = false
        super.reset()
    }
}
