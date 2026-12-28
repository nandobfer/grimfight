import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Lifetime } from "../../../tools/Lifetime"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const AS_PERCENT = 10
const ARMOR = 5
const STACK_PERCENT = 1
const STACK_ARMOR = 0.5
const MAX_STACKS = 25
const GROWTH = 0.5

export class Titanresolve extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "titanresolve",
        name: "Titan's Resolve",
        descriptionLines: [
            `+${AS_PERCENT}% AS`,
            `+${ARMOR} Armor`,
            `Passive: Whenever the holder takes damage, gain ${STACK_PERCENT}% base AD, ${STACK_PERCENT}% base AP and ${STACK_ARMOR} Armor, stacking up to ${MAX_STACKS} times per combat. At maximum stacks, grow in size.`,
        ],
    }
    stacks = 0
    private holder?: Creature
    private battle?: number

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-titanresolve", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        if (this.expedition?.preview) {
            creature.attackSpeed += (creature.baseAttackSpeed * AS_PERCENT) / 100
            creature.armor += ARMOR + STACK_ARMOR * this.expedition.hits
            creature.addStatValue("attackDamage", ((creature.baseAttackDamage * STACK_PERCENT) / 100) * this.expedition.hits)
            creature.addStatValue("abilityPower", ((creature.baseAbilityPower * STACK_PERCENT) / 100) * this.expedition.hits)
            return
        }
        const scope = this.modifierScope(creature)
        const battle = this.scene.roundFlow?.startedRounds
        if (this.holder !== creature || this.battle !== battle || this.scene.state !== "fighting") {
            this.stacks = 0
            this.holder = creature
            this.battle = battle
        }

        if (this.expedition) this.stacks = this.expedition.hits
        const speed = (creature.baseAttackSpeed * AS_PERCENT) / 100
        const ad = (creature.baseAttackDamage * STACK_PERCENT) / 100
        const ap = (creature.baseAbilityPower * STACK_PERCENT) / 100
        creature.attackSpeed += speed
        creature.armor += ARMOR

        // This application owns only its contribution, not the progress of the battle.
        let applied = 0
        let appliedGrowth = 0
        const restore = () => {
            const delta = this.stacks - applied
            if (!delta) return
            creature.addStatValue("attackDamage", ad * delta)
            creature.addStatValue("abilityPower", ap * delta)
            creature.armor += STACK_ARMOR * delta
            if (this.stacks === MAX_STACKS) {
                const restoreGrowth = () => {
                    appliedGrowth = creature.baseScale * GROWTH
                    creature.scale += appliedGrowth
                }
                restoreGrowth()
                // A split can reset the visible scale after this very hit.
                scope.on(creature, "scale-rebuilt", restoreGrowth)
            }
            applied = this.stacks
            if (this.expedition) this.expedition.hits = applied
        }
        scope.add(() => {
            // During refresh the creature has already reset its stats and scale.
            if (creature.isRefreshing && this.expedition && appliedGrowth) creature.scale -= appliedGrowth
            if (!creature.isRefreshing) {
                creature.attackSpeed -= speed
                creature.armor -= ARMOR + STACK_ARMOR * applied
                creature.addStatValue("attackDamage", -ad * applied)
                creature.addStatValue("abilityPower", -ap * applied)
                if (appliedGrowth) creature.scale -= appliedGrowth
            }
            if (this.user !== creature) this.holder = undefined
        })
        // Adventure composes armor before Quicksilver and other conversions.
        if (creature.isRefreshing && !this.expedition) scope.once(creature, "stats-rebuilt", restore)
        else restore()

        if (this.stacks === MAX_STACKS) return
        // Stop listening at the cap without undoing the equipped bonuses.
        const hits = new Lifetime()
        scope.add(() => hits.dispose())
        hits.on(creature, "damage-taken", (amount: number) => {
            if (hits.disposed || this.stacks >= MAX_STACKS) return
            if (this.expedition && (amount <= 0 || !creature.adventureCombat?.fighting || !creature.active || creature.health <= 0)) return
            this.stacks++
            if (!creature.isRefreshing) restore()
            if (this.expedition && !creature.isRefreshing) creature.emit('adventure-armor-gain', STACK_ARMOR)
            if (this.stacks === MAX_STACKS) {
                hits.dispose()
                activate(creature,"titanresolve")
            }
        })
    }
}
