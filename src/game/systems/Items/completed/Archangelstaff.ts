import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { consumePeriodicTicks } from "../../../tools/PeriodicTicks"
import { combatNow } from "../../CombatClock"
import { advanceProgress } from '../../Adventure/Economy/AdventureCombatProgress'
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const AP_PERCENT = 20
const MANA_REGEN_PERCENT = 20
export const STACK_PERCENT = 3
export const INTERVAL_MS = 2000

export class Archangelstaff extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "archangelstaff",
        name: "Archangel's Staff",
        descriptionLines: [
            `+${AP_PERCENT}% AP`,
            `+${MANA_REGEN_PERCENT}% base mana/s`,
            `Passive: Gains ${STACK_PERCENT}% of base AP every ${INTERVAL_MS / 1000} seconds during combat.`,
        ],
    }

    private progress?: { holder: Creature; battle: number; lastAt: number; aliveMs: number }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-archangelstaff", dataOnly)
    }

    // Saved pulses, like live ones, arrive after all fixed equipment percentages.
    override restoreEquipmentStacks(creature: Creature) {
        if (this.expedition?.hits) this.applyPulses(creature, this.expedition.hits)
    }

    private applyPulses(creature: Creature, ticks: number) {
        creature.attributes.addCombatPower((STACK_PERCENT * creature.baseAbilityPower / 100) * ticks)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("abilityPower", (AP_PERCENT * creature.baseAbilityPower) / 100)
        creature.manaPerSecond += (MANA_REGEN_PERCENT * creature.baseManaPerSecond) / 100
        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)
        const p = this.expedition
        if (p) {
            scope.on(creature, 'adventure-combat-time', (dt: number, expiring = false) => {
                const ticks = advanceProgress(p, dt, INTERVAL_MS, expiring)
                if (ticks) this.applyPulses(creature, ticks)
            })
            return
        }

        let applied = 0
        scope.bindTo(creature)
        if (this.sprite) scope.bindTo(this.sprite)
        scope.add(() => {
            // A refresh already reset AP. Only combat progress survives that rebuild.
            if (creature.isRefreshing && this.user === creature) return
            creature.addStatValue("abilityPower", -applied)
            this.progress = undefined
        })

        let running = false
        const onState = (state: Game["state"]) => {
            if (state !== "fighting") {
                if (running) scope.dispose()
                return
            }
            if (running || scope.disposed) return
            running = true
            const battle = this.scene.roundFlow.startedRounds
            if (this.progress?.holder !== creature || this.progress.battle !== battle) {
                this.progress = { holder: creature, battle, lastAt: combatNow(this.scene), aliveMs: 0 }
            }
            const progress = this.progress
            // Revive reactivates the holder without reapplying equipment.
            scope.on(creature, "died", () => {
                creature.addStatValue("abilityPower", -applied)
                applied = 0
            })
            const update = () => {
                if (scope.disposed) return
                if (this.scene.state !== "fighting" || this.scene.roundFlow.startedRounds !== battle) return scope.dispose()
                const now = combatNow(this.scene)
                const elapsed = now - progress.lastAt
                progress.lastAt = now
                if (!creature.active || creature.health <= 0) return
                progress.aliveMs += elapsed
                const { ticks } = consumePeriodicTicks(0, progress.aliveMs, INTERVAL_MS)
                const bonus = (ticks * STACK_PERCENT * creature.baseAbilityPower) / 100
                if (bonus === applied) return
                creature.addStatValue("abilityPower", bonus - applied)
                applied = bonus
            }
            // A revive timer can run before physics in the same frame. Restore earned stacks now.
            scope.on(creature, "revived", () => {
                progress.lastAt = combatNow(this.scene)
                update()
            })
            // Game advances the clock first in PRE_UPDATE; groups regenerate mana in UPDATE.
            scope.on(this.scene.events, Phaser.Scenes.Events.PRE_UPDATE, update)
            if (creature.isRefreshing) scope.once(creature, "stats-rebuilt", update)
            else update()
        }

        scope.on(this.scene.events, "gamestate", onState)
        if (this.scene.state === "fighting") onState(this.scene.state)
    }
}
