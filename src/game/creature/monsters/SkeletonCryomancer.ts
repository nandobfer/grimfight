import { IceShard } from "../../objects/Projectile/IceShard"
import { Game } from "../../scenes/Game"
import { CryomancerBlizzard } from "../../systems/MonsterAttacks/CryomancerBlizzard"
import { blizzardCoefficient } from "../../systems/MonsterAttacks/CryomancerBlizzardBalance"
import { attackVariantAt } from "../AttackVariant"
import { resolveCreatureProfile, type CreatureProfileOverrides } from "../CreatureProfile"
import { Skeleton } from "./Skeleton"

/**
 * Ice caster of the skeleton family. Its basic attack throws an `IceShard`; its only ability is
 * the Nevasca (`CryomancerBlizzard`), cast by mana in the Tower and in the Adventure alike.
 */
export class SkeletonCryomancer extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 375,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.8,
        baseAttackRange: 3,
        abilityName: "Nevasca",
    }

    /** Ice circle on the target's position; cold damage from the ability power and a short freeze. */
    static describeAbility(sheet: { abilityPower: number }): string {
        const ratio = blizzardCoefficient(resolveCreatureProfile(SkeletonCryomancer))
        const damage = Math.round(sheet.abilityPower * ratio)
        return `Conjura a [primary.main:Nevasca] onde o alvo está: depois de um breve aviso, o gelo explode em um círculo ao redor desse ponto, causando [info.main:${damage} (${Math.round(ratio * 100)}% AP)] de dano de frio e [primary.main:congelando] quem estiver dentro.`
    }

    readonly blizzard: CryomancerBlizzard

    constructor(scene: Game) {
        super(scene, "skeleton_cryomancer")
        this.preferredPosition = "middle"
        this.blizzard = new CryomancerBlizzard(this, resolveCreatureProfile(SkeletonCryomancer))
    }

    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new IceShard(this.scene, this.x, this.y, this).fire(target)
    }

    /**
     * A swing is never cut before its impact. In the Adventure (the only mode whose controller gates
     * the mana gain) the Cryomancer does not start one that its own regeneration would outlast, so
     * the Nevasca keeps its cadence; in the Tower the swing starts as before and the full bar waits.
     */
    override startAttack(): void {
        if (this.blizzardImminent()) return
        super.startAttack()
    }

    private blizzardImminent(): boolean {
        const missing = this.maxMana - this.mana
        const control = this.control
        if (!control?.canGainMana || missing <= 0 || this.manaPerSecond <= 0 || this.manaLocked || !control.canGainMana()) return false
        const swing = 1000 / Math.max(0.01, this.getAttackingSpeed())
        return (missing / this.manaPerSecond) * 1000 < swing
    }

    override canStartAbility(): boolean {
        return this.blizzard.canStart()
    }

    override castAbility(): boolean {
        return this.blizzard.cast()
    }

    /** A full bar casts before a new basic attack starts; the caster holds still during the warning. */
    override withTargetUpdate(): void {
        if (this.blizzard.active) return this.stopMoving()
        if (this.maxMana > 0 && this.mana >= this.maxMana && !this.attacking && !this.casting) {
            this.startCastingAbility()
            if (this.blizzard.active) return this.stopMoving()
        }
        super.withTargetUpdate()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        this.blizzard.tick(delta)
    }

    override reset(): void {
        this.blizzard.cancel()
        super.reset()
    }

    override destroy(fromScene?: boolean): void {
        this.blizzard?.destroy()
        super.destroy(fromScene)
    }
}
