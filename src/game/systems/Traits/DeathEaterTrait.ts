import type { Character } from "../../creature/character/Character"
import { Creature } from "../../creature/Creature"
import { DeathSkullFx } from "../../fx/DeathSkullFx"
import { SoulParticles } from "../../fx/SoulParticles"
import { Trait } from "./Trait"

function stage(hpMultiplier: number, statsMultiplier: number) {
    return { hpMultiplier, statsMultiplier, descriptionParams: [hpMultiplier, statsMultiplier].map(n => `${Math.round(n * 100)}%`) }
}

export class DeathEaterTrait extends Trait {
    name = "Deatheater"
    description = "Na primeira morte, retorna com 1 PV, recebe {0} da vida máxima em escudo e ganha {1} de AD e AP base até morrer novamente."
    stages = new Map([[2, stage(.3, .75)], [4, stage(.45, 1.25)], [6, stage(.6, 1.75)], [8, stage(.75, 2.25)]])

    private static readonly used = new WeakSet<Creature>()
    private static readonly risen = new WeakSet<Creature>()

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
        const returnToLife = () => {
            creature.revive(true)
            bonus()
            creature.gainShield(creature.maxHealth * values.hpMultiplier, { healer: creature, source: "Death Eater Trait" })
            creature.removeFromEnemyTarget(1000)
        }
        if (state ? state.reborn : DeathEaterTrait.risen.has(creature)) bonus()
        if (state)
            scope.on(creature, "adventure-revive", () => {
                if (!state.revival || creature.active || creature.scene.state !== "fighting") return
                state.revival = 0
                state.reborn = true
                new SoulParticles(creature.scene, creature.x, creature.y, 0.75)
                creature.body.enable = true
                creature.casting = creature.attacking = false
                creature.setVisible(true)
                returnToLife()
                creature.scene.audioDirector?.traits?.signal("deathRebirth",creature)
                creature.hud?.setVisible(true)
                creature.idle()
            })

        const diedHandler = () => {
            if (state ? state.reborn : DeathEaterTrait.risen.has(creature)) {
                creature.addStatValue("attackDamage", -creature.baseAttackDamage * values.statsMultiplier)
                creature.addStatValue("abilityPower", -creature.baseAbilityPower * values.statsMultiplier)
                DeathEaterTrait.risen.delete(creature)
            }
            if (state) {
                state.reborn = false
                if (state.used) return
                state.used = true
                state.revival = creature.scene.combatClock.nowMs + 1000
                creature.scene.audioDirector?.traits?.signal("deathMark",creature)
                new DeathSkullFx(creature.scene, creature.x, creature.y, 0.75)
                return
            }
            if (DeathEaterTrait.used.has(creature)) return
            DeathEaterTrait.used.add(creature)
            creature.scene.onRoundDispose?.(() => {
                DeathEaterTrait.used.delete(creature)
                DeathEaterTrait.risen.delete(creature)
            })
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
                    DeathEaterTrait.risen.add(creature)
                    returnToLife()
                    creature.teleportTo(deadX, deadY)
                    scene.audioDirector?.traits?.signal("deathRebirth",creature)
                }
            })
            scene.audioDirector?.traits?.signal("deathMark",creature)
        }

        scope.on(creature, "died", diedHandler)
    }

    override cleanup(creature: Creature) {
        if (!creature.isRefreshing && creature.scene?.state !== "fighting") {
            DeathEaterTrait.used.delete(creature)
            DeathEaterTrait.risen.delete(creature)
        }
    }

    /** Leaving the composition (or the unit going away) also cancels a pending revive. */
    override removeFrom(character: Character) {
        super.removeFrom(character)
        if (!character.isRefreshing) character.resourceScopes.release(this.reviveScopeKey())
    }
}
