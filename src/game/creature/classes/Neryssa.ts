import type { Game } from "../../scenes/Game"
import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import type { CharacterSheet } from "../character/CharacterSheet"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import { WaterOrb } from "../../objects/Projectile/WaterOrb"
import { LifeTide } from "../../systems/LifeTide/LifeTide"
import { LifeTideImpactFx, pearlPosition } from "../../fx/LifeTideFx"
import { lifeTideImpactCount, lifeTidePower, tide } from "./NeryssaAbility"

export class Neryssa extends AlternatingAttackCharacter {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 200,
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseMaxMana: 130,
        abilityName: "Maré da Vida",
    }
    serial = 0
    readonly currents = new Set<LifeTide>()
    constructor(scene: Game, id: string) {
        super(scene, "neryssa", id)
    }

    override refreshStats() {
        super.refreshStats()
        this.gainMana(this.maxMana * 0.3)
    }
    static override describeAbility({ abilityPower: ap, baseAbilityPower: base }: CharacterSheet) {
        const hits = lifeTideImpactCount(ap, base)
        return `From beyond the arena, a tide strikes the enemy with the lowest health percentage for [info.main:${Math.round(lifeTidePower(ap, true))} (${tide.damage * 100}% AP)] cold damage and pushes them back. It rebounds to the ally with the lowest health percentage, including Neryssa, granting a stacking shield of [success.main:${Math.round(lifeTidePower(ap, false))} (${tide.shield * 100}% AP)]. Alternates for [primary.main:${hits} impacts] (${(hits + 1) / 2} strikes, ${(hits - 1) / 2} shields). Every 50% bonus AP adds 2 impacts.`
    }
    override landAttack() {
        if (!this.active || !this.target) return
        const { x, y } = pearlPosition(this)
        new WaterOrb(this.scene, x, y, this).fire(this.target, x, y)
    }
    override canStartAbility() {
        return (
            this.active &&
            this.health > 0 &&
            !this.frozen &&
            this.scene.state === "fighting" &&
            !!LifeTide.pick(this, LifeTide.zone(this))
        )
    }
    override castAbility(multiplier = 1) {
        if (!this.active || this.health <= 0 || this.frozen || this.scene.state !== "fighting") return false
        if (!LifeTide.launch(this, multiplier)) return false
        if (!this.attacking && !this.moving) this.play({ key: this.animator.keyFor("casting"), repeat: 0, frameRate: 28 })
        new LifeTideImpactFx(this.scene, this, "pearl")
        return true
    }
    override onDieFx() {
        new LifeTideImpactFx(this.scene, this, "death")
    }
}
