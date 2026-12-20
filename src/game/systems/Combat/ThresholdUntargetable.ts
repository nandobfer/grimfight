import type { Creature } from "../../creature/Creature"
import { effectiveArmor } from "../../creature/components/CreatureDamage"
import type { DamageType } from "../../ui/DamageNumbers"
import { calculateThresholdProtectedDamage } from "./ThresholdSurvivalFormulas"
import { burstParticles, SMOKE_BURST_PARTICLES } from "../../fx/Blood"

type UntargetableEntry = {
    key: string
    threshold: number
    duration: number
    source: string
    triggered: boolean
    onSpend?:()=>void
}

type ThresholdCreatureState = {
    originalTakeDamage: Creature["takeDamage"]
    wrappedTakeDamage: Creature["takeDamage"]
    entries: UntargetableEntry[]
}

const thresholdUntargetableStates = new WeakMap<Creature, ThresholdCreatureState>()

export function applyThresholdUntargetable(creature: Creature, entry: Omit<UntargetableEntry, "triggered">): void {
    const state = getOrCreateThresholdState(creature)
    const previousEntry = state.entries.find((item) => item.key === entry.key)

    if (previousEntry) {
        previousEntry.threshold = entry.threshold
        previousEntry.duration = entry.duration
        previousEntry.source = entry.source
        return
    }

    state.entries.push({ ...entry, triggered: false })
}

export function cleanupThresholdUntargetable(creature: Creature, key: string): void {
    const state = thresholdUntargetableStates.get(creature)
    if (!state) return

    state.entries = state.entries.filter((entry) => entry.key !== key)

    if (state.entries.length > 0) return

    if (creature.takeDamage === state.wrappedTakeDamage) {
        creature.takeDamage = state.originalTakeDamage
    }
    thresholdUntargetableStates.delete(creature)
}

function getOrCreateThresholdState(creature: Creature): ThresholdCreatureState {
    const existingState = thresholdUntargetableStates.get(creature)
    if (existingState) return existingState

    const originalTakeDamage = creature.takeDamage
    const state: ThresholdCreatureState = {
        originalTakeDamage,
        wrappedTakeDamage: originalTakeDamage,
        entries: [],
    }

    const wrappedTakeDamage: Creature["takeDamage"] = (damage, attacker, type, crit = false, emit = true, source = "Attack") => {
        let protectedDamage = damage
        const armor = effectiveArmor(creature.armor, attacker.armorPenetration)

        for (const entry of state.entries) {
            protectedDamage = calculateThresholdProtectedDamage({
                currentHealth: creature.health,
                maxHealth: creature.maxHealth,
                shield: creature.shield,
                armor,
                damage: protectedDamage,
                damageType: type,
                threshold: entry.threshold,
                alreadyTriggered: entry.triggered,
            })
        }

        const damageTaken = state.originalTakeDamage.call(creature, protectedDamage, attacker, type as DamageType, crit, emit, source)

        for (const entry of state.entries) {
            if (entry.triggered || !creature.active || creature.maxHealth <= 0) continue
            // Converting the cap to raw damage and back can leave the health ratio a few ulps high.
            if (creature.health / creature.maxHealth <= entry.threshold + 4 * Number.EPSILON) {
                triggerThresholdUntargetable(creature, entry)
            }
        }

        return damageTaken
    }

    state.wrappedTakeDamage = wrappedTakeDamage
    thresholdUntargetableStates.set(creature, state)
    creature.takeDamage = wrappedTakeDamage
    return state
}

function triggerThresholdUntargetable(creature: Creature, entry: UntargetableEntry): void {
    entry.triggered = true
    entry.onSpend?.()
    creature.removeFromEnemyTarget(entry.duration)
    creature.glowTemporarily(0xffffff, 2, Math.min(entry.duration, 600))

    burstParticles(creature.scene, "smoke", creature.x, creature.y, SMOKE_BURST_PARTICLES)
}
