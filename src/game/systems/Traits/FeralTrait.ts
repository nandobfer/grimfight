import { Character } from "../../creature/character/Character"
import { calculateFeralStatBonus, isFeralThreatened } from "./formulas/FeralTraitFormulas"
import { Trait } from "./Trait"
import { FeralThreatFx } from "../../fx/FeralThreatFx"

type TraitBoosts = "attackDamageMultiplier" | "attackSpeedMultiplier" | "healthMultiplier"

type FeralStage = Record<TraitBoosts, number> & {
    descriptionParams: string[]
}

export const FERAL_THREATENED_SCALE_MULTIPLIER = 1.08

export class FeralTrait extends Trait {
    name = "Feral"
    description = "Ferals gain {0} attack damage, {1} attack speed, and {2} maximum health. Below 30% health, these bonuses are doubled."
    stages: Map<number, FeralStage> = new Map([
        [2, { attackDamageMultiplier: 0.1, attackSpeedMultiplier: 0.15, healthMultiplier: 0.1, descriptionParams: ["10%", "15%", "10%"] }],
        [4, { attackDamageMultiplier: 0.2, attackSpeedMultiplier: 0.25, healthMultiplier: 0.15, descriptionParams: ["20%", "25%", "15%"] }],
    ])

    private threatenedCharacters = new WeakSet<Character>()
    private threatenedEffects = new WeakMap<Character, Phaser.GameObjects.Sprite>()

    isThreatened(character: Character) {
        return this.threatenedEffects.has(character)
    }

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        this.cleanup(character)
        const scope = this.modifierScope(character)
        this.applyBonus(character, values, false)

        const updateThreatenedBonus = () => this.updateThreatenedBonus(character, values,true)

        scope.on(character, "damage-taken", updateThreatenedBonus)
        scope.on(character, "healed", updateThreatenedBonus)
        scope.on(character, "uncredited-heal", () => {
            // Potions end the presentation only. The next normal combat event
            // still owns the stat recalculation.
            if (this.isThreatened(character) && !isFeralThreatened(character.health, character.maxHealth)) {
                this.endThreat(character, true)
            }
        })
        scope.on(character, "died", updateThreatenedBonus)
        // The threatened visual belongs to this scope: a rebuilt trait instance (or the unit
        // going away) stops it even though only this instance knows about it.
        scope.add(() => {
            character.scene?.audioDirector?.traits?.retire(character)
            this.stopThreatenedEffect(character)
            this.threatenedCharacters.delete(character)
        })

        this.updateThreatenedBonus(character, values)
    }

    override cleanup(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (values && this.threatenedCharacters.has(character)) {
            this.removeThreatenedBonus(character, values)
        }

        this.threatenedCharacters.delete(character)
    }

    private updateThreatenedBonus(character: Character, values: FeralStage, announce=false): void {
        const threatened = character.active && isFeralThreatened(character.health, character.maxHealth)
        const applied = this.threatenedCharacters.has(character)

        if (threatened) {
            if (!applied) {
                this.applyBonus(character, values, false)
                this.threatenedCharacters.add(character)
            }
            if (this.isThreatened(character)) return
            this.startThreatenedEffect(character)
            if(character.scene.state==="fighting" && !character.scene.isAdventureReplica)
                character.scene.audioDirector?.traits?.enter(character,announce)
            return
        }

        if (applied) {
            if (this.isThreatened(character)) this.endThreat(character, announce)
            this.removeThreatenedBonus(character, values)
            this.threatenedCharacters.delete(character)
        }
    }

    private endThreat(character: Character, announce: boolean) {
        character.scene?.audioDirector?.traits?.leave(character, announce && character.active && character.health > 0)
        this.stopThreatenedEffect(character)
    }

    private applyBonus(character: Character, values: FeralStage, threatened: boolean): void {
        character.addStatValue("attackDamage", calculateFeralStatBonus(character.baseAttackDamage, values.attackDamageMultiplier, threatened))
        character.attackSpeed += calculateFeralStatBonus(character.baseAttackSpeed, values.attackSpeedMultiplier, threatened)

        const healthBonus = calculateFeralStatBonus(character.baseMaxHealth, values.healthMultiplier, threatened)
        character.maxHealth += healthBonus
        character.health += healthBonus
    }

    private removeThreatenedBonus(character: Character, values: FeralStage): void {
        character.addStatValue("attackDamage", -character.baseAttackDamage * values.attackDamageMultiplier)
        character.attackSpeed -= character.baseAttackSpeed * values.attackSpeedMultiplier

        const healthBonus = character.baseMaxHealth * values.healthMultiplier
        character.maxHealth -= healthBonus
        character.health = Math.min(character.health, character.maxHealth)
        this.stopThreatenedEffect(character)
    }

    private startThreatenedEffect(character: Character): void {
        if (this.threatenedEffects.has(character)) return

        character.traitScale = FERAL_THREATENED_SCALE_MULTIPLIER
        character.setScale(character.scaleX * character.traitScale, character.scaleY * character.traitScale)
        this.threatenedEffects.set(character, FeralThreatFx.play(character))
    }

    private stopThreatenedEffect(character: Character): void {
        const effect = this.threatenedEffects.get(character)
        if (!effect) return

        this.threatenedEffects.delete(character)
        character.setScale(character.scaleX / character.traitScale, character.scaleY / character.traitScale)
        character.traitScale = 1
        if (effect.active) effect.destroy()
    }
}
