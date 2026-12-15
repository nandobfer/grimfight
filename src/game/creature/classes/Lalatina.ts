import { HolyHeal } from "../../fx/HolyHeal"
import { MagicShieldFx } from "../../fx/MagicShieldFx"
import { HolyShield } from "../../objects/Projectile/HolyShield"
import { Game } from "../../scenes/Game"
import { GuardianAura } from "../../systems/Aura/GuardianAura"
import { PaladinAura } from "../../systems/Aura/PaladinAura"
import { confirmedPlacement, PaladinPlacement, resolvePaladinAuraSync } from "../../systems/Aura/PaladinAuraSync"
import { ProtectionAura } from "../../systems/Aura/ProtectionAura"
import { SmiteAura } from "../../systems/Aura/SmiteAura"
import { Character } from "../character/Character"

export class Lalatina extends Character {
    baseAttackSpeed = 0.75
    baseAttackDamage = 30
    baseMaxMana: number = 135
    baseMaxHealth: number = 500

    abilityName: string = "Avenging Shield"
    aura?: PaladinAura

    constructor(scene: Game, id: string) {
        super(scene, "lalatina", id)

        this.once("destroy", () => this.releaseAura(true))
    }

    override getAbilityDescription(): string {
        return `Lalatina hurls her shield at the target, dealing [info.main:${Math.round(
            this.attackDamage * 0.5 + this.abilityPower * 0.5
        )} (50% AP)] [error.main:(50% AD)] holy damage. Bounces 2 times. Also trigger her aura's vow.

Passive: Lalatina grants the team a different aura, based on her starting position.

Front - Protection Aura: Grant 15% armor to all allies. Vow: Grants a shield to nearby allies, absorbing [info.main:${Math.round(
            this.abilityPower * 0.3
        )} (30% AP)].

Middle - Smite Aura: When an ally deals critical damage, they smite, dealing [info.main:${Math.round(
            this.abilityPower * 0.5
        )} (50% AP)] additional holy damage. Vow: Avenging Shield always hits critically and enemies hit burn for [error.main:${Math.round(
            this.attackDamage * 0.5
        )} (50% AD)] over 5 seconds.

Back - Guardian Aura: When an ally is healed, they gain a shield equal to part of the amount healed [info.main: (30% AP * healing value)]. Vow: Heal the lowest health ally for [info.main:${Math.round(
            this.abilityPower * 1.75
        )} (175% AP)].`
    }

    override getAttackingAnimation(): string {
        return `attacking`
    }

    override extractAttackingAnimation() {
        this.attackAnimationImpactFrame = 4
        const attacking = this.extractAnimationsFromSpritesheet("attacking", 1, 5, 6, "lalatina_attacking")

        const onUpdate = (animation: Phaser.Animations.Animation) => {
            if (attacking.find((anim) => anim.key === animation.key)) {
                this.setOrigin(0.5, 0.6)
                this.body.setOffset(64, 64)
            } else {
                this.setOrigin(0.5, 0.75)
                this.body.setOffset(0, 0)
            }
        }

        this.on("animationstart", onUpdate)
        this.once("destroy", () => this.off("animationstart", onUpdate))
    }

    override castAbility(): void {
        if (!this.target) {
            return
        }

        this.casting = true

        try {
            const shield = new HolyShield(this.scene, this.x, this.y, this).fire(this.target)
            // the vow follows the aura confirmed for her starting row
            const placement = this.aura?.placement ?? this.getConfirmedPlacement()

            switch (placement) {
                case "front":
                    const allies = this.getAlliesInRange(100)
                    allies.push(this)
                    allies.forEach((ally) => {
                        new MagicShieldFx(this.scene, ally.x, ally.y, 0.4)
                        ally.gainShield(this.abilityPower * 0.3, { healer: this, source: this.abilityName })
                    })
                    break
                case "middle":
                    shield.applyBurn = true
                    shield.critGuaranteed = true
                    break
                case "back":
                    const ally = this.team.getLowestHealth()
                    if (ally) {
                        new HolyHeal(this.scene, ally.x, ally.y)
                        ally.heal(this.abilityPower * 1.75, { healer: this, source: this.abilityName })
                    }
                    break
            }
        } catch (error) {}

        this.casting = false
    }

    override onPlacementChange() {
        this.syncAura()
    }

    /** Row band of the confirmed board cell (where she was dropped), ignoring combat movement. */
    getConfirmedPlacement(): PaladinPlacement | null {
        const grid = this.scene?.grid
        if (!grid) return null

        return confirmedPlacement(this.boardX, this.boardY, (boardX, boardY) => {
            const cell = grid.worldToCell(boardX, boardY)
            if (!cell) return null
            const onPlayerSide = this.scene.playerTeam?.contains(this) ?? false
            return grid.getBandForRow(cell.row, onPlayerSide ? "player" : "enemy")
        })
    }

    /** Idempotent: only (re)creates the aura when the confirmed row changes or it is missing from the team. */
    syncAura() {
        if (!this.team || !this.scene) return

        const decision = resolvePaladinAuraSync({
            placement: this.getConfirmedPlacement(),
            activePlacement: this.aura?.placement ?? null,
            registeredInTeam: !!this.aura && this.team.auras.has(this.aura),
            state: this.scene.state,
        })

        if (decision.kind === "keep") return

        if (decision.kind === "remove") {
            this.releaseAura(false)
            this.team.refreshAllStats()
            return
        }

        this.applyAura(decision.placement)
    }

    applyAura(placement: PaladinPlacement) {
        if (!this.team) return

        this.releaseAura(false)

        const aura = this.createAura(placement)
        this.aura = aura
        this.team.addAura(aura)
        this.team.refreshAllStats()
        aura.announce(this.team.getChildren(false, true))
    }

    private createAura(placement: PaladinPlacement): PaladinAura {
        switch (placement) {
            case "front":
                return new ProtectionAura(this)
            case "middle":
                return new SmiteAura(this)
            case "back":
                return new GuardianAura(this)
        }
    }

    /** Removes the owned aura (FX, listeners, team registration). On destroy, allies drop its bonuses too. */
    private releaseAura(destroying: boolean) {
        const aura = this.aura
        if (!aura) return

        this.aura = undefined
        aura.dismissFx()

        const team = this.team
        if (!team?.scene || !team.auras) return

        team.removeAura(aura)

        if (!destroying) return

        const scene = this.scene
        if (!scene?.sys?.isActive() || scene.isHydratingSavedRun) return

        for (const ally of team.getChildren()) {
            if (ally !== this && ally.active) ally.refreshStats()
        }
    }

    override refreshStats(): void {
        super.refreshStats()

        this.gainMana(this.maxMana * 0.65)
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
    }
}
