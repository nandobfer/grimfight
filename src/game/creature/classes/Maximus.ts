import { FallenLegion } from "../../systems/FallenLegion/FallenLegion"
import { charge, initialRanks, legion, shieldGrant, thrust } from "../../systems/FallenLegion/FallenLegionRules"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Knight extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 425,
        baseArmor: 10,
        baseAttackDamage: 15,
        baseMaxMana: 120,
        abilityName: "Legião dos Caídos",
    }

    constructor(scene: Game, id: string) {
        super(scene, "maximus", id)
    }

    readonly legion = new FallenLegion(this)
    private resolvingHit = false

    override getAbilityDescription() {
        const s = this.legion?.state
        return Knight.describeAbility(this.abilitySheet(), s?.phase === "fade" ? undefined : s)
    }
    static override describeAbility(
        sheet: CharacterSheet,
        cast?: import("../../systems/FallenLegion/FallenLegionRules").LegionSave,
    ): string {
        const n = cast?.base ?? initialRanks(sheet),
            d = cast && (cast.phase === "order" || cast.phase === "march") ? cast.damage : charge(sheet),
            fmt = (v: number) => Number(v.toFixed(2))
        return `[primary.main:Maximus, o Último Centurião], golpeia o escudo e recebe [success.main:${fmt(cast?.initial ?? shieldGrant(sheet))} de proteção] ([info.main:100% AP] + [success.main:${100 * legion.health}% da vida máxima]). Convoca [primary.main:${n} legionários], que passam a ${n + 2}, ${n + 4} e ${n + 6} quando restam 75%, 50% e 25% do escudo. Cada [info.main:${legion.step * 100}% de AP adicional] sobre a base do nível traz mais um par. A cada ataque, as lanças causam [error.main:${fmt(thrust(sheet.attackDamage))} de dano físico (${legion.ad * 100}% AD)] e mais ${legion.overlap * 100}% por lança adicional no mesmo inimigo. Na quebra, a legião avança e empurra os inimigos, causando [error.main:${fmt(d)} de dano físico (100% AD + 100% da armadura)]. Contra uma parede, sofrem mais [error.main:${fmt(d * legion.crush)} de dano] e ficam [primary.main:atordoados por ${legion.stun / 1000} s]. A mana volta a carregar após o avanço.${cast ? ` [primary.main:Em formação: ${cast.count} legionários.]` : ""}`
    }
    override canStartAbility() {
        return this.legion.available()
    }
    override castAbility() {
        return this.legion.cast(this.resolvingHit)
    }
    override onHit(target = this.target) {
        this.resolvingHit = true
        try {
            super.onHit(target)
        } finally {
            this.resolvingHit = false
        }
    }
    override landAttack() {
        if (this.legion.commands || this.attackLocked || this.frozen) return
        const strike = this.legion.prepareStrike()
        super.landAttack()
        strike?.()
    }
    override selfUpdate(delta: number) {
        super.selfUpdate(delta)
        this.legion.tick(delta)
    }
    override update(time: number, delta: number) {
        if (this.legion.commands) {
            this.updateCharUi()
            this.selfUpdate(delta)
            return
        }
        super.update(time, delta)
    }
    override reset() {
        this.legion?.clear()
        super.reset()
    }
    override loseShield(value: number) {
        // Direct withdrawals belong to other sources. Only absorption consumes the Legion.
        super.loseShield(Math.min(value, this.shield - (this.legion.state?.left ?? 0)))
    }
}
