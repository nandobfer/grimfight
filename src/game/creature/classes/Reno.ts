import { afterParry } from "../components/BasicAttackDefense"
import { IceShard } from "../../objects/Projectile/IceShard"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { iceVisuals } from "../../fx/visual/EffectVisualRegistry"
import { RenoFrostChargeFx } from "../../fx/RenoFrostChargeFx"
import { RenoFrostReleaseFx } from "../../fx/RenoFrostReleaseFx"
import { RenoFrostImpactFx } from "../../fx/RenoFrostImpactFx"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { renoShotOffset, type RenoShot } from "../visual/RenoBowShot"

/** Converted AD is live state: a fresh unit (store offer) has converted nothing yet. */
type RenoSheet = CharacterSheet & { convertedAttackDamage?: number }

/** Bonus attack speed over the locked base, converted into attack damage. */
function renoAttackSpeedMultiplier(attackSpeed: number, baseAttackSpeed: number): number {
    return attackSpeed / baseAttackSpeed - 1
}

export class Reno extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.75,
        baseAttackDamage: 50,
        baseAttackRange: 5,
        baseManaPerSecond: 0,
        baseMaxHealth: 300,
        baseMaxMana: 0,
        abilityName: "Frozen Fingers",
    }

    manaLocked = true

    attacksCount = 0
    lastAttackSpeed = 0
    convertedAttackDamage = 0

    constructor(scene: Game, id: string) {
        super(scene, "reno", id)
    }

    static override describeAbility(sheet: RenoSheet): string {
        return `Passive: Every [primary.main:5th attack] deals [info.main:${Math.round(sheet.abilityPower)} (100% AP)] additional damage.

Passive: Your attack speed is locked at [warning.main:${
            sheet.baseAttackSpeed
        }/s], but converts all bonus speed into AD. Current bonus: [error.main:+${Math.round(
            sheet.convertedAttackDamage ?? 0
        )} AD] [warning.main:(${Math.round(renoAttackSpeedMultiplier(sheet.attackSpeed, sheet.baseAttackSpeed) * 100)}% bonus AS)]`
    }

    override abilitySheet(): RenoSheet {
        return { ...super.abilitySheet(), convertedAttackDamage: this.convertedAttackDamage }
    }

    /** Bow shot of the attack in progress (atlas only). */
    private shot?: RenoShot
    private charge?: RenoFrostChargeFx

    resumeBow(key: string) {
        this.shot = key.includes("-attacking2-") ? "attacking2" : "attacking1"
    }

    showCharge() {
        if (this.attacksCount !== 4 || this.charge || this.frozen || !this.active || this.health <= 0 || this.scene?.state !== "fighting") return
        this.charge = new RenoFrostChargeFx(this)
        this.charge.once("destroy",sustain(this,"renoHold"))
        this.charge.once("destroy", () => { this.charge = undefined })
    }

    protected override onThawed() {
        this.showCharge()
    }

    override getAttackingAnimation(): string {
        this.shot = this.shot === "attacking1" ? "attacking2" : "attacking1"
        return this.shot
    }

    shotOrigin(): { x: number; y: number } {
        if (!this.shot) return { x: this.x, y: this.y }
        const offset = renoShotOffset(this.shot, this.facing, this.scaleX, this.scaleY)
        return { x: this.x + offset.x, y: this.y + offset.y }
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        this.attacksCount += 1

        const origin = this.shotOrigin()
        const strong = this.attacksCount === 5
        const iceshard = new IceShard(this.scene, origin.x, origin.y, this, 500, strong ? iceVisuals.renoLance : undefined)
        iceshard.damageType = "normal"

        if (strong) {
            this.charge?.destroy()
            this.attacksCount = 0
            this.makeBigShot(iceshard)
        }

        iceshard.fire(this.target, origin.x, origin.y)
        if (!iceshard.active) return
        if (strong) new RenoFrostReleaseFx(this.scene, origin.x, origin.y, iceshard.rotation, iceshard.depth + 1)
        else if (this.attacksCount === 4) {
            this.showCharge()
            if(this.charge) this.scene.audioDirector?.emit("renoDraw",this,this)
        }
    }

    makeBigShot(projectile: IceShard, firstContact=true) {
        projectile.lance=true
        projectile.consumed=!firstContact
        projectile.enlarge()
        projectile.destroyOnWallHit = true
        projectile.speed += 300

        projectile.onHit = (target) => {
            if (!this.combat.canLandAttack(target)) return
            const defense = target.defendBasicHit?.(this)
            if (defense?.kind === "dodge") return
            if (firstContact) {
                firstContact = false
                projectile.consumed=true
                if (!this.beginBasicHit(target) || !projectile.active) return
            }
            const { value: damage, crit: isCrit } = this.calculateDamage(this.attackDamage + this.abilityPower)

            // Check before damage: this hit may itself trigger a split or end the round.
            new RenoFrostImpactFx(projectile.scene, target.x, target.y, projectile.depth + 1)
            target.takeDamage(afterParry(damage, defense), this, "cold", isCrit, true, "Attack", "basic-attack")
            this.onHit(target)
        }
    }

    scaleAdFromAs() {
        const multiplier = this.getAsMultiplier()
        const attackDamageBeforeConversion = this.unamplifiedAttackDamage - this.convertedAttackDamage
        this.convertedAttackDamage = attackDamageBeforeConversion * multiplier
        this.unamplifiedAttackDamage = attackDamageBeforeConversion + this.convertedAttackDamage
        this.lastAttackSpeed = this.attackSpeed
    }

    getAsMultiplier() {
        return renoAttackSpeedMultiplier(this.attackSpeed, this.baseAttackSpeed)
    }

    override getAttackingSpeed(): number {
        return this.baseAttackSpeed
    }

    private clearCharge() {
        this.attacksCount = 0
        this.charge?.destroy()
    }

    override reset() {
        this.clearCharge()
        super.reset()
    }

    override refreshStats(): void {
        this.clearCharge()
        super.refreshStats()
        this.convertedAttackDamage = 0
        this.scaleAdFromAs()
        this.manaLocked = true
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)

        if (this.attackSpeed !== this.lastAttackSpeed) {
            this.scaleAdFromAs()
        }
    }
}
