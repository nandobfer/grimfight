import { Item } from "../../systems/Items/Item"
import type { ItemDeposit } from "../../systems/Items/ItemDeposit"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { applyItemTransfer, planItemTransfer, type ItemTransferRules } from "../../systems/Items/ItemTransfer"
import type { Creature } from "../Creature"

/**
 * Items equipped on a creature. Every transfer is planned (`planItemTransfer`) before
 * anything is consumed, then applied once (`applyItemTransfer`) through the creature's own
 * `attachItem`/`detachItem`/`refreshStats`, so subclass overrides keep their say. Each item
 * keeps a single `move` listener on its holder. The equipped set is the creature's `items`.
 */
export class CreatureEquipment {
    constructor(private readonly owner: Creature) {}

    private get items(): Set<Item> {
        return this.owner.items
    }

    /** Item rules shared by the combination preview and the actual transfer. */
    private transferRules(fromThiefsGloves = false): ItemTransferRules<Item> {
        return {
            isComponent: (candidate) => ItemRegistry.isComponent(candidate),
            isThiefsGloves: (candidate) => Item.isThiefsGloves(candidate),
            isThiefsGlovesKey: (key) => Item.isThiefsGlovesKey(key),
            combine: (first, second) => ItemRegistry.getCombinationResult([first, second]),
            ignoreThiefsGlovesRestriction: fromThiefsGloves,
        }
    }

    previewTransfer(item: Item) {
        return planItemTransfer<Item>(item, item.user, this.owner, this.transferRules())
    }

    /** Combination preview: uses the same plan as the drop, so it only announces what will happen. */
    mergePreview(item: Item, plan = this.previewTransfer(item)) {
        if (plan.kind !== "merge") return

        const mergeResult = Item.getMergeResult([item, plan.component])
        if (mergeResult) return { component: plan.component, result: mergeResult }
    }

    hasThiefsGloves() {
        for (const item of this.items) {
            if (Item.isThiefsGloves(item)) return true
        }
        return false
    }

    /**
     * Equips `item` wherever it currently is (backpack, another creature or nowhere). A
     * refused item stays exactly where it was; a combination removes each component once
     * and creates a single result here.
     */
    equip(item: Item, fromThiefsGloves = false): Item | undefined {
        const owner = this.owner
        const source = item.user
        if(source?.royalShadow || (owner.royalShadow&&!fromThiefsGloves))return
        const plan = planItemTransfer<Item>(item, source, owner, this.transferRules(fromThiefsGloves))

        const owned = applyItemTransfer<Item>(item, source, owner, plan, {
            bag: owner.scene.availableItems,
            createItem: (key) => ItemRegistry.create(key, owner.scene),
            destroyItem: (consumed) => consumed.sprite.destroy(true),
            // Character rebuilds the whole team after a trait grant changes hands.
            refresh: !fromThiefsGloves && !item.grantedTrait,
        })

        if (plan.kind === "merge") Item.resetTooltip()

        return owned
    }

    /** Player intent: equip or combine. Ignored outside the preparation phase. */
    requestEquip(item: Item): Item | undefined {
        if (!this.owner.scene.canRearrangeItems()) return undefined

        const unchanged = item.user === this.owner || this.items.has(item)
        const owned = this.owner.equipItem(item)
        const audio = this.owner.scene.audioDirector?.commerce
        if (unchanged) audio?.report("cancelled")
        else if (!owned) audio?.report("refused")
        else {
            const point = { x: this.owner.x, y: this.owner.y }
            audio?.touch("land", item.key, point)
            audio?.report(owned === item ? "equip" : "combine", point)
        }
        return owned
    }

    /** Player intent: send an equipped item back. Ignored during combat. */
    requestUnequip(item: Item, deposit?: ItemDeposit): boolean {
        if (item.inherited || !this.owner.scene.canRearrangeItems() || !this.items.has(item)) return false

        this.owner.unequipItem(item, false, deposit)
        const audio = this.owner.scene.audioDirector?.commerce
        audio?.touch("land", item.key)
        audio?.report("remove", { x: this.owner.x, y: this.owner.y })
        return true
    }

    /** Takes ownership of the item, keeping a single movement listener for it. */
    attach(item: Item) {
        const owner = this.owner
        this.items.add(item)
        item.user = owner
        if (item.expedition || item.inherited) return

        owner.off("move", item.syncPosition, item)
        owner.on("move", item.syncPosition, item)
        item.snapToCreature(owner)
    }

    /** Removes the item and undoes its effects without sending it anywhere. */
    detach(item: Item) {
        const owner = this.owner
        this.items.delete(item)
        item.user = undefined
        item.removeFrom(owner)
        if (item.expedition || item.inherited) return

        owner.off("move", item.syncPosition, item)
        this.syncPositions()
    }

    /** Base removal: detach, then recalculate unless told otherwise or already recalculating. */
    unequip(item: Item, silent = false) {
        this.detach(item)

        if (!silent && !item.grantedTrait && !this.owner.isRefreshing) this.owner.refreshStats()
    }

    /** Re-applies every equipped item; each one removes its previous application first. */
    reapplyAll() {
        const { attributes } = this.owner
        let amplifiesAttackDamage = false
        let amplifiesAbilityPower = false
        for (const item of this.items) {
            amplifiesAttackDamage ||= item.amplifiesAttackDamage
            amplifiesAbilityPower ||= item.amplifiesAbilityPower
        }
        const apply = amplifiesAttackDamage
            ? () => attributes.withFlatDamageFirst(() => this.applyLayers())
            : () => this.applyLayers()
        if (amplifiesAbilityPower) attributes.withFlatPowerFirst(apply)
        else apply()
    }

    private applyLayers() {
        for (const item of this.items) {
            if (!item.applyAfterOtherItems) item.reapply(this.owner)
        }
        for (const item of this.items) {
            if (item.applyAfterOtherItems) item.reapply(this.owner)
        }
    }

    /** Undoes every item still applied when the creature goes away. */
    releaseAll() {
        this.items?.forEach((item) => item.removeFrom(this.owner))
    }

    syncPositions() {
        this.items.forEach((item) => { if (!item.expedition && !item.inherited) item.syncPosition(this.owner) })
    }
}
