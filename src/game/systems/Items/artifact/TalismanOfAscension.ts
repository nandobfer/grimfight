import { Creature } from "../../../creature/Creature"
import { MagicCircleFx } from "../../../fx/MagicCircleFx"
import { Game } from "../../../scenes/Game"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"
import { combatNow } from "../../CombatClock"
import { ASCENSION_DELAY_MS, ASCENSION_MULTIPLIER, ASCENSION_SCALE, TALISMAN_PERCENT, ascensionBonus, initialBonus, proportionalHealth } from "../TalismanOfAscensionRules"

const stats = ["attackDamage", "abilityPower", "maxHealth", "attackSpeed", "critChance"] as const

export class TalismanOfAscension extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "talismanofascension",
        name: "Talisman Of Ascension",
        descriptionLines: [
            `+${TALISMAN_PERCENT}% max health`,
            `+${TALISMAN_PERCENT}% AD`,
            `+${TALISMAN_PERCENT}% AP`,
            `+${TALISMAN_PERCENT}% attack speed`,
            `+${TALISMAN_PERCENT}% relative crit chance`,
            `Passive: After ${ASCENSION_DELAY_MS / 1000} seconds in combat, these bonuses triple to ${TALISMAN_PERCENT * ASCENSION_MULTIPLIER}% and the holder grows in size.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-talismanofascension", dataOnly)
    }

    private readonly deadlines = new WeakMap<Creature, { battle: number; at: number }>()

    override applyModifier(creature: Creature): void {
        const contributions = stats.map((stat) => {
            if (stat === "attackDamage" || stat === "abilityPower") {
                const contribution = { stat, extra: 0 }
                const remember = (bonus: number) => {
                    contribution.extra = ascensionBonus(bonus)
                }
                if (stat === "attackDamage") creature.attributes.addDamagePercent(TALISMAN_PERCENT, remember)
                else creature.attributes.addPowerPercent(TALISMAN_PERCENT, remember)
                return contribution
            }
            const bonus = initialBonus(creature[stat])
            creature.addStatValue(stat, bonus)
            return { stat, extra: ascensionBonus(bonus) }
        })
        creature.addStatValue("health", initialBonus(creature.health))
        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)
        const charge = this.battleCharge(creature)

        const grow = () => {
            const previousMax = creature.maxHealth
            creature.applyCombatGrowth(contributions, ASCENSION_SCALE)
            creature.health = proportionalHealth(creature.health, previousMax, creature.maxHealth)
        }

        if (this.scene.state === "fighting" && !charge.available()) {
            // A second item must see the same inputs on refresh as it did before ascension.
            if (creature.isRefreshing) scope.once(creature, "stats-rebuilt", grow)
            else grow()
            return
        }

        const progress=this.expedition
        if(progress){
            scope.on(creature,'adventure-combat-time',(delta:number)=>{
                if(!charge.available())return
                progress.elapsed+=delta
                if(progress.elapsed<ASCENSION_DELAY_MS)return
                charge.consume()
                grow()
                activate(creature,"talismanofascension")
                new MagicCircleFx(this.scene,creature.x,creature.y)
            })
            return
        }
        const start = () => {
            const battle = this.scene.roundFlow.startedRounds
            const prior = this.deadlines.get(creature)
            const at = prior?.battle === battle ? prior.at : combatNow(this.scene) + ASCENSION_DELAY_MS
            this.deadlines.set(creature, { battle, at })
            scope.on(this.scene.events, "update", () => {
                if (this.scene.state !== "fighting" || battle !== this.scene.roundFlow.startedRounds) return scope.dispose()
                if (combatNow(this.scene) < at) return
                scope.dispose()
                if (!creature.active || creature.health <= 0 || !charge.available()) return
                charge.consume()
                grow()
                activate(creature,"talismanofascension")
                new MagicCircleFx(this.scene, creature.x, creature.y)
            })
        }
        // A revive does not reapply items. Check survival at the deadline, not at first death.
        scope.on(this.scene.events, "gamestate", (state: Game["state"]) => {
            if (state === "fighting") start()
            else scope.dispose()
        })
        if (this.scene.state === "fighting") start()
    }
}
