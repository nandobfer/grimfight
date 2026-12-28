import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Lifetime } from "../../../tools/Lifetime"
import { activate, gearHit } from "../../Audio/ArtifactAudio"
import { occurrenceId } from "../../Audio/CombatAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class ProwlersClaw extends Item {
    private static readonly queues = new WeakMap<Creature, Array<() => void>>()
    // Use the actual radius for projection; reserve rounding tolerance for the hit check.
    private static readonly contactRange = 90

    static override readonly metadata: ItemMetadata = {
        key: "prowlersclaw",
        name: "Prowler's Claw",
        descriptionLines: [
            "+30% AD",
            "+35% crit damage multiplier",
            "Passive: After killing an enemy, dash to the enemy with the lowest remaining health percentage and strike them once for 100% AD physical damage, applying on-hit effects.",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-prowlersclaw", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackDamage", 30)
        creature.addStatValue("critDamageMultiplier", 0.35)
        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)

        const canStrike = () => !creature.frozen && creature.active && creature.health > 0 && creature.scene.state === "fighting"
        const validEnemy = (enemy: Creature) =>
            enemy.active && enemy.canBeTargeted && enemy.health > 0 && enemy.maxHealth > 0 && Number.isFinite(enemy.maxHealth)

        scope.on(creature, "kill", (victim: Creature) => {
            if (!canStrike()) return
            const enemies = creature.getEnemyTeam()
            const candidates = enemies.getChildren(true, true).filter(enemy => enemy !== victim && validEnemy(enemy)&&creature.control?.local?.(enemy)!==false&&creature.control?.canPull?.(creature,enemy)!==false)
            const target = enemies.getLowestHealth(candidates)
            if (!target) return

            // Death cancels this strike even if the unit revives before landing.
            const strike = new Lifetime()
            const cancel = () => strike.dispose()
            scope.add(cancel)
            strike.add(() => scope.release(cancel))
            strike.bindTo(target, ["died", "destroy"])
            strike.bindTo(creature, ["died", "destroy", "frozen"])
            strike.bindTo(creature.scene.events, ["gamestate"])

            const stillValid = () => {
                if (scope.disposed || !canStrike() || !validEnemy(target)) return false
                const team = creature.getEnemyTeam()
                return team.contains(target) || team.minions?.contains(target)
            }

            const advance = () => {
                if (!stillValid()) return cancel()
                activate(creature,"prowlersclaw",target,creature,strike)
                strike.add(()=>creature.scene.audioDirector?.cancelCue?.(occurrenceId(strike)))
                const stop = creature.pounceToTarget(target, () => {
                    if (strike.disposed) return
                    if (!stillValid()) return cancel()
                    if (Math.hypot(target.x - creature.x, target.y - creature.y) > ProwlersClaw.contactRange + 1e-6) return cancel()
                    strike.dispose()
                    const damage = creature.calculateDamage(creature.attackDamage)
                    gearHit(creature,"clawArrival",target,()=>target.takeDamage(damage.value, creature, "normal", damage.crit, true, this.name),strike)
                    creature.onHit(target)
                }, ProwlersClaw.contactRange)
                strike.add(stop)
            }

            // All copies on this holder share one movement lane. Lifetime disposes
            // in reverse order, stopping the active tween before starting the next.
            const queue = ProwlersClaw.queues.get(creature) ?? []
            ProwlersClaw.queues.set(creature, queue)
            queue.push(advance)
            strike.add(() => {
                const index = queue.indexOf(advance)
                queue.splice(index, 1)
                if (index === 0) queue[0]?.()
            })
            if (queue.length === 1) advance()
        })
    }
}
