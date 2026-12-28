import { during } from "../../systems/Audio/CombatAudio"
import { Game } from "../../scenes/Game"
import { RagnarosLavaFx } from "../../fx/RagnarosLavaFx"
import { RagnarosLavaConeFx } from "../../fx/RagnarosLavaConeFx"
import { combatNow } from "../../systems/CombatClock"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { attackVariantAt } from "../AttackVariant"
import {
    calculateRagnarosLavaRetaliationDamage,
    isPointInsideRagnarosLavaCone,
    isRagnarosLavaRetaliationReady,
} from "./RagnarosLavaRetaliation"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Ragnaros extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.75,
        baseAttackDamage: 25,
        baseMaxMana: 30,
        baseMaxHealth: 400,
        baseArmor: 10,
        abilityName: "Retaliação de Lava",
    }

    manaLocked = true

    lastLavaRetaliationAt = Number.NEGATIVE_INFINITY
    /** Attacks Ragnaros played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "ragnaros", id)
        new RagnarosLavaFx(this)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Magmaros é um colosso flamejante de lava viva, moldado para segurar a linha de frente e punir quem ousa atacá-lo.

Passiva: ao receber dano em combate, Magmaros cospe lava em um cone na direção do atacante, causando [error.main:${Math.round(
            calculateRagnarosLavaRetaliationDamage(sheet.abilityPower)
        )} (80% AP)] de dano de fogo aos inimigos atingidos. Esse efeito tem [primary.main:2 segundos] de recarga.

Cada erupção conta como uma conjuração contra o atacante, ativando Incendiary e outros efeitos que disparam quando Magmaros conjura.`
    }

    override takeDamage(...args: Parameters<Creature["takeDamage"]>) {
        const damageTaken = super.takeDamage(...args)

        if (damageTaken > 0) {
            this.tryLavaRetaliation(args[1])
        }

        return damageTaken
    }

    /**
     * Alternates the two strikes (`AttackVariant`) instead of drawing them, with the atlas and with
     * ragnaros.svg alike: the choice is visual, and the gameplay RNG (`Phaser.Math.RND`) also rolls the loot.
     */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override refreshStats(): void {
        super.refreshStats()

        this.mana = 0
        this.manaLocked = true
        this.lastLavaRetaliationAt = Number.NEGATIVE_INFINITY
    }

    private tryLavaRetaliation(attacker: Creature) {
        if(this.control?.local?.(attacker)===false)return
        if (this.frozen || !this.active || !attacker?.active || !attacker.canBeTargeted) return
        if (this.scene.state !== "fighting") return

        // Combat time: the cooldown follows the game speed and does not run during a pause.
        const now = combatNow(this.scene, this.scene.time.now)
        if (!isRagnarosLavaRetaliationReady(now, this.lastLavaRetaliationAt)) return

        this.lastLavaRetaliationAt = now
        this.triggerCastAgainst(attacker)
        this.releaseLavaCone(attacker)
    }

    private triggerCastAgainst(attacker: Creature) {
        const previousTarget = this.target

        this.target = attacker
        this.publishCast()
        this.target = previousTarget
    }

    private releaseLavaCone(attacker: Creature) {
        const origin = this.getLavaOrigin()
        const angle = Phaser.Math.Angle.Between(origin.x, origin.y, attacker.x, attacker.y)
        const targets = this.getEnemyTeam()
            .getChildren(true, true)
            .filter(
                (target) =>
                    target.active &&
                    target.canBeTargeted &&
                    this.control?.clearLine(origin,target)!==false && isPointInsideRagnarosLavaCone(origin, { x: target.x, y: target.y }, angle)
            )

        new RagnarosLavaConeFx(this.scene, origin, angle, this.depth + 9)
        this.scene.audioDirector?.emit("lavaRetaliation",origin,this,false,attacker)

        for (const target of targets) {
            const { value, crit } = this.calculateDamage(calculateRagnarosLavaRetaliationDamage(this.abilityPower))
            during(this,{victim:target,specific:"lavaHit",occurrence:origin},() =>
                target.takeDamage(value, this, "fire", crit, true, this.abilityName))
        }
    }

    private getLavaOrigin() {
        return { x: this.x, y: this.y - 14 }
    }
}
