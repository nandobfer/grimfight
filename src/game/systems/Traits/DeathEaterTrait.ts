import type { Character } from "../../creature/character/Character"
import { Creature } from "../../creature/Creature"
import { DeathSkullFx } from "../../fx/DeathSkullFx"
import { SoulParticles } from "../../fx/SoulParticles"
import { Trait } from "./Trait"

type TraitBoosts = "hpMultiplier" | "statsMultiplier"

export class DeathEaterTrait extends Trait {
    name = "Deatheater"
    description =
        "When dying for the first time, Death's Feast champions revive with a shield of {0} of their health and gain {1} AD and AP until they die again."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { hpMultiplier: 0.3, statsMultiplier: 0.75, descriptionParams: ["30%", "75%"] }],
        [4, { hpMultiplier: 0.45, statsMultiplier: 1.25, descriptionParams: ["45%", "125%"] }],
    ])

    private dead = new WeakSet<Creature>()

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    /** Separate key: a stat refresh during the revive delay must not cancel the revive. */
    private reviveScopeKey() {
        return `${this.scopeKey}:revive`
    }

    override applyModifier(creature: Creature): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(creature)
        const state = creature.adventureCombat
        const bonus = () => {
            creature.addStatValue("attackDamage", creature.baseAttackDamage * values.statsMultiplier)
            creature.addStatValue("abilityPower", creature.baseAbilityPower * values.statsMultiplier)
        }
        if (state?.reborn) bonus()
        if (state)
            scope.on(creature, "adventure-revive", () => {
                if (!state.revival || creature.active || creature.scene.state !== "fighting") return
                state.revival = 0
                state.reborn = true
                new SoulParticles(creature.scene, creature.x, creature.y, 0.75)
                creature.body.enable = true
                creature.casting = creature.attacking = false
                creature.revive(true)
                creature.setVisible(true)
                creature.scene.audioDirector?.traits?.signal("deathRebirth",creature)
                creature.hud?.setVisible(true)
                creature.idle()
                creature.gainShield(creature.maxHealth * values.hpMultiplier, { healer: creature, source: "Death Eater Trait" })
                creature.removeFromEnemyTarget(1000)
                bonus()
            })

        const diedHandler = () => {
            if (state) {
                state.reborn = false
                if (state.used) return
                state.used = true
                state.revival = creature.scene.combatClock.nowMs + 1000
                creature.scene.audioDirector?.traits?.signal("deathMark",creature)
                new DeathSkullFx(creature.scene, creature.x, creature.y, 0.75)
                return
            }
            if (this.dead.has(creature)) return
            this.dead.add(creature)
            const deadX = creature.x
            const deadY = creature.y
            new DeathSkullFx(creature.scene, deadX, deadY, 0.75)

            // Owned by the trait (removing it cancels the revive) and bound to the battle
            // (any battle ending cancels it, via scheduleRoundCall).
            const scene = creature.scene
            if (!scene) return
            const revive = creature.resourceScopes.renew(this.reviveScopeKey())
            revive.delayedCall({ delayedCall: (delayMs, callback) => scene.scheduleRoundCall(delayMs, callback) }, 1000, () => {
                if (creature?.scene?.state === "fighting") {
                    new SoulParticles(creature.scene, deadX, deadY, 0.75)
                    creature.gainShield(creature.maxHealth * values.hpMultiplier, { healer: creature, source: "Death Eater Trait" })
                    creature.revive(true)
                    creature.removeFromEnemyTarget(1000)
                    creature.addStatValue("attackDamage", creature.baseAttackDamage * values.statsMultiplier)
                    creature.addStatValue("abilityPower", creature.baseAbilityPower * values.statsMultiplier)
                    creature.teleportTo(deadX, deadY)
                    scene.audioDirector?.traits?.signal("deathRebirth",creature)
                }
            })
            scene.audioDirector?.traits?.signal("deathMark",creature)
        }

        scope.on(creature, "died", diedHandler)
    }

    override cleanup(creature: Creature) {
        this.dead.delete(creature)
    }

    /** Leaving the composition (or the unit going away) also cancels a pending revive. */
    override removeFrom(character: Character) {
        super.removeFrom(character)
        if (!character.isRefreshing) character.resourceScopes.release(this.reviveScopeKey())
    }
}
