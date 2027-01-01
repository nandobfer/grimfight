import type { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import type { CharacterSheet } from "../character/CharacterSheet"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import { DivineFervor } from "../../objects/StatusEffect/DivineFervor"
import { fervor } from "../../objects/StatusEffect/FervorState"

export class Godric extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth:400, baseAttackDamage:28, baseAbilityPower:40,
        baseAttackSpeed:.85, baseMaxMana:110, abilityName:"Divine Fervor",
    }
    private swings = 0

    constructor(scene:Game,id:string) {
        super(scene, "godric", id)
    }

    static override describeAbility(sheet:CharacterSheet) {
        return `Godric, the War Bishop, raises his sword in prayer, consecrating it for [primary.main:${fervor.duration/1000} seconds]. He gains [warning.main:${fervor.speed*100}% attack speed] and his basic attacks deal [info.main:${Math.round(sheet.abilityPower*fervor.ratio)} (${fervor.ratio*100}% AP)] additional holy damage.`
    }

    override getAttackingAnimation() {
        return attackVariantAt(this.swings++)
    }

    override canStartAbility() {
        return !this.attacking && !this.casting && !!this.target?.active && this.target.health>0 &&
            (!!this.control || this.isInAttackRange())
    }

    override startAttack() {
        // The next attack would otherwise take the slot before regenMana retries a full bar.
        if (this.mana===this.maxMana && !this.manaLocked && this.scene.state==="fighting" && this.canStartAbility())
            this.startCastingAbility()
        if (!this.casting) super.startAttack()
    }

    override withTargetUpdate() {
        if (!this.casting) super.withTargetUpdate()
    }

    override castAbility() {
        DivineFervor.apply(this)
        this.scene.audioDirector?.emit("divineFervor",this,this,false,this)
    }
}
