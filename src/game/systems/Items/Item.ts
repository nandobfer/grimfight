import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { duringTrade } from "../Audio/CommerceAudio"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { Lifetime } from "../../tools/Lifetime"
import { consumePeriodicTicks } from '../../tools/PeriodicTicks'
import { ItemRegistry } from "./ItemRegistry"
import { ITEM_DRAG_BORDER_DEPTH, ITEM_DRAG_DEPTH, ITEM_EQUIPPED_BORDER_DEPTH, ITEM_EQUIPPED_DEPTH } from "./InventoryDepths"
import type { ItemDeposit } from "./ItemDeposit"
import { BattleChargeLedger, type TriggerCharge } from "./HealthThresholdTrigger"
import { ItemDragSession } from "./ItemDragSession"
import { ItemMergePreview } from "./ItemMergePreview"
import type { ItemMetadata } from "./ItemMetadata"
import { bindItemSpriteLifecycle } from "./ItemSpriteLifecycle"
import { ITEM_SIZE, EQUIPPED_SIZE, ITEM_SLOT_SIZE, equippedX, equippedY, previewPosition } from "./ItemIconLayout"

export interface PointerPosition {
    x: number
    y: number
}

/** Visual state of a dragged item: free (full size) or snapped onto a creature. */
export type DragFeedback = "loose" | "snapped"

export class Item {
    /**
     * Display definition of the item class (key, name, description). It is plain
     * static data, so tooltips and merge previews read it without constructing an
     * item, and every instance copies it in the constructor.
     */
    static readonly metadata?: ItemMetadata
    readonly grantedTrait?: string

    key: string
    name: string
    descriptionLines: string[]
    sprite: Phaser.GameObjects.Image
    inherited = false
    scene: Game
    user?: Creature
    temporarySource?: "thiefsgloves"

    private identity?: string
    get id(){return this.identity ??= RNG.uuid()}
    set id(value:string){this.identity=value}
    /** Present only for a dungeon copy. Survives a change of owner within the floor. */
    expedition?: {spent:boolean; hits:number; preview:boolean; elapsed:number}

    private border: Phaser.GameObjects.Rectangle
    private preDrag?: { x: number; y: number }
    private emittingMerge = false
    private dragFeedback?: DragFeedback
    private readonly dragSession = new ItemDragSession()
    /** Hover listeners on the sprite; only these are removed, never third-party ones. */
    private readonly hoverListeners = new Lifetime()
    /** Drag listeners on the sprite, removable on their own (`removeDragHandlers`). */
    private readonly dragListeners = new Lifetime()
    /** Once-per-battle charges of this copy, created on first use. */
    private battleCharges?: BattleChargeLedger
    private readonly mergePreview = new ItemMergePreview((draggedKey, targetKey) => ItemRegistry.combinationResultFor(draggedKey, targetKey))


    static resetTooltip() {
        EventBus.emit("item-tooltip", null)
    }

    /** Recipe result of two items, as plain metadata: hovering never creates an item. */
    static getMergeResult(items: [Item, Item]): ItemMetadata | undefined {
        const result = ItemRegistry.getCombinationResult([items[0], items[1]])
        return result ? ItemRegistry.describe(result) : undefined
    }

    static isThiefsGloves(item: Item) {
        return Item.isThiefsGlovesKey(item.key)
    }

    static isThiefsGlovesKey(key: string) {
        return key === "thiefsgloves"
    }

    /** Key of this item's resources on its holder: two copies of an item never share it. */
    get scopeKey() {
        return `item:${this.id}`
    }

    /**
     * Fresh resource scope for the holder. Call it once at the start of `applyModifier`
     * and register listeners and timers through it: reapplying replaces the previous
     * registrations, and unequipping or destroying the holder releases them.
     */
    protected modifierScope(creature: Creature): Lifetime {
        return creature.resourceScopes.renew(this.scopeKey)
    }

    protected periodicRegen(creature: Creature, scope: Lifetime, period: number, heal: () => void) {
        const floor = this.expedition!
        scope.on(this.scene.events, 'preupdate', () => {
            if (this.scene.state !== 'fighting' || !creature.active || creature.health <= 0) return
            const { ticks, remainderMs } = consumePeriodicTicks(floor.elapsed, this.scene.combatClock.frameDeltaMs, period)
            floor.elapsed = remainderMs
            for (let i = 0; i < ticks; i++) heal()
        })
    }

    /**
     * Once-per-battle charge of this copy on `creature`, keyed by the battle being fought
     * (`RoundFlow.startedRounds`): a stat refresh in the middle of a battle re-arms listeners
     * but never refills a charge already spent in that battle.
     */
    protected battleCharge(creature: Creature): TriggerCharge {
        const floor=this.expedition
        if(floor)return {available:()=>!floor.spent, consume:()=>{floor.spent=true}}
        this.battleCharges ??= new BattleChargeLedger(() => this.scene?.roundFlow?.startedRounds)
        return this.battleCharges.charge(creature)
    }

    /** Stat refresh: undoes the previous application and applies the item again. */
    reapply(creature: Creature) {
        this.removeFrom(creature)
        this.applyModifier(creature)
    }

    /** The item stops acting on `creature`: state is reverted and its resources released. */
    removeFrom(creature: Creature) {
        this.cleanup(creature)
        creature.resourceScopes.release(this.scopeKey)
    }

    constructor(scene: Game, texture: string, dataOnly = false) {
        const definition = (new.target as typeof Item).metadata
        if (definition) {
            this.key = definition.key
            this.name = definition.name
            this.descriptionLines = [...definition.descriptionLines]
        }

        // Data-only items (anvil choices, metadata reads) keep the scene they were
        // given for tooltips, but never create sprites, borders or listeners.
        this.scene = scene

        if (!dataOnly) {
            this.id = RNG.uuid()
            this.sprite = scene.add.image(10000, 10000, texture) // spawning outside game canvas
            this.sprite.setDepth(ITEM_EQUIPPED_DEPTH)

            this.border = scene.add
                .rectangle(this.sprite.x, this.sprite.y, this.sprite.displayWidth + 6, this.sprite.displayHeight + 6)
                .setOrigin(this.sprite.originX, this.sprite.originY)
                .setStrokeStyle(3, 0xffffff, 1)
                .setDepth(this.sprite.depth + 1)
                .setVisible(false)
                .setAlpha(0.9)

            this.handleMouseEvents()

            // Destroys the sprite on game over, and the border plus that subscription when the sprite goes.
            bindItemSpriteLifecycle(this.sprite, scene.events, () => this.border?.destroy(true))
        }
    }

    private present(size: number, top = 0, bottom = ITEM_SIZE, inset = 0) {
        this.sprite.setScale(size / ITEM_SIZE)
        // Phaser hit areas are in texture coordinates, before display scaling.
        const area: Phaser.Geom.Rectangle | undefined = this.sprite.input?.hitArea
        area?.setTo(-inset, top, ITEM_SIZE + 2 * inset, bottom - top)
    }

    private updateBorder() {
        this.border
            .setPosition(this.sprite.x, this.sprite.y)
            .setRotation(this.sprite.rotation)
            .setDisplaySize(this.sprite.displayWidth + 6, this.sprite.displayHeight + 6)
    }

    private tweenBorder(alpha: number) {
        // A single border tween at a time: repeated hovers never stack tweens.
        this.scene.tweens.killTweensOf(this.border)
        this.scene.tweens.add({
            targets: this.border,
            alpha,
            duration: 160,
            ease: "Sine.easeOut",
        })
    }

    private showHoverBorder() {
        if (this.sprite.mask) this.border.setMask(this.sprite.mask)
        else this.border.clearMask()
        this.updateBorder()
        this.border.setVisible(true)
        // tween to 1 and STAY there
        this.tweenBorder(1)
    }

    private showLooseBorder() {
        this.updateBorder()
        this.border.setVisible(true)
        // tween to 0.6 for idle state
        this.tweenBorder(0.6)
    }

    private hideBorder() {
        this.border.setVisible(false)
    }

    /** A stationary pointer won't emit pointerout when its equipped icon disappears. */
    hideEquippedIcon() {
        this.sprite.setVisible(false)
        if (!this.border.visible) return
        this.scene.tweens.killTweensOf(this.border)
        this.hideBorder()
        if (!this.hoverSuspended()) this.resetTooltip()
    }

    readonly amplifiesAttackDamage: boolean = false
    readonly amplifiesAbilityPower: boolean = false

    /** Modifiers with a floor need the stats resulting from the other items first. */
    readonly applyAfterOtherItems: boolean = false

    // each augment must override
    applyModifier(_creature: Creature) {}

    /** Replay saved stacks only after all expedition equipment has supplied its stats. */
    restoreEquipmentStacks?(creature: Creature): void

    // each augment must override
    afterApplying(_characters: Creature[]) {}

    /** Reverts item state kept outside the resource scope (stacks, stored values...). */
    cleanup(_creature: Creature) {}

    /**
     * Resolves the backpack slot under the pointer and previews the recipe it
     * makes with this item. The slot is highlighted only while a recipe exists.
     */
    private handleItemOnPoint(pointer: Phaser.Input.Pointer): ItemMetadata | undefined {
        const bag = this.scene.inventoryBag
        const slot = bag?.slotAt(pointer.worldX, pointer.worldY)
        const update = this.mergePreview.update(this, slot?.item)

        if (update.changed) bag?.highlightSlot(update.targetId && slot ? slot.item : undefined)

        return update.resultKey ? ItemRegistry.describe(update.resultKey) : undefined
    }

    /** Drops the bag preview and its slot highlight. */
    private clearMergePreview() {
        if (this.mergePreview.clear()) this.scene.inventoryBag?.highlightSlot(undefined)
    }

    /**
     * Invalidates every recipe shown for this drag (slot highlight and tooltip)
     * without waiting for another pointer move: used when the bag closes or the
     * pointer leaves the game canvas mid-drag.
     */
    dropMergePreview() {
        this.clearMergePreview()
        this.resetTooltip()
    }

    /** True while some item drag owns the tooltip: regular hover stays quiet. */
    private hoverSuspended(): boolean {
        return this.scene.inventoryBag?.isDraggingItem() ?? false
    }

    /**
     * Single entry point for everything shown while the item is dragged. The open
     * backpack is resolved first and owns the pointer: creatures behind it are
     * never snapped to. Elsewhere, the creature under the pointer is used.
     */
    refreshDragFeedback(pointer: Phaser.Input.Pointer) {
        if (this.scene.inventoryBag?.blocksPoint(pointer.worldX, pointer.worldY)) {
            if (this.dragFeedback === "snapped") this.setDragFeedback("loose")

            this.showDragTooltip(pointer, this.handleItemOnPoint(pointer))
            return
        }

        this.clearMergePreview()
        const character = this.handleCreatureOnPoint(pointer)
        const plan = character?.equipment.previewTransfer(this)
        const position = character && plan && plan.kind !== "reject" ? this.previewSpot(character) : undefined
        if (position) this.sprite.setPosition(position.x, position.y)
        this.setDragFeedback(position ? "snapped" : "loose")
        this.showDragTooltip(pointer, character?.equipment.mergePreview(this, plan)?.result)
    }

    private previewSpot(target: Creature) {
        const { grid, playerTeam, enemyTeam, inventoryBag, scale } = this.scene
        const occupied = []
        const counter = grid.visibleCounterBounds()
        if (counter) occupied.push(counter)
        for (const team of [playerTeam, enemyTeam]) {
            for (const unit of team.getChildren()) {
                if (!unit.visible) continue
                const bounds = unit.getBounds()
                occupied.push({
                    left: Math.min(bounds.left, unit.x - ITEM_SIZE), right: Math.max(bounds.right, unit.x + ITEM_SIZE),
                    top: Math.min(bounds.top, equippedY(unit.y) - EQUIPPED_SIZE / 2), bottom: bounds.bottom,
                })
            }
        }
        return previewPosition(target.boardX, target.boardY, scale, occupied, (x, y) => inventoryBag?.blocksPoint(x, y) ?? false)
    }

    /** Shows the recipe result when there is one, otherwise the dragged item itself. */
    private showDragTooltip(pointer: Phaser.Input.Pointer, mergeResult: ItemMetadata | undefined) {
        const pointerPosition: PointerPosition = this.scene.grid.pointerToClient(pointer)
        EventBus.emit("item-tooltip", mergeResult ?? this, pointerPosition)
        this.emittingMerge = !!mergeResult
    }

    /**
     * Applies the dragged look. Idempotent: calling it again with the same state
     * does not touch the sprite or start another border tween.
     */
    setDragFeedback(mode: DragFeedback) {
        if (this.dragFeedback === mode) return
        this.dragFeedback = mode

        if (mode === "loose") {
            this.present(ITEM_SIZE)
            this.showLooseBorder()
            return
        }

        this.scene.tweens.killTweensOf(this.border)
        this.hideBorder()
    }

    /** Moves the item back to the layer used by equipped items, outside the bag mask. */
    moveToWorldLayer() {
        this.sprite.clearMask()
        this.sprite.setDepth(ITEM_EQUIPPED_DEPTH)
        this.border.setDepth(ITEM_EQUIPPED_BORDER_DEPTH)
    }

    handleMouseEvents(): void {
        this.sprite.setInteractive({ useHandCursor: true })

        this.scene.input.setDraggable(this.sprite)

        this.scene.input.dragDistanceThreshold = 32 // pixels before drag starts (default ~16)
        this.scene.input.dragTimeThreshold = 40

        this.hoverListeners.on(this.sprite, "pointerover", (pointer: Phaser.Input.Pointer) => {
            // During a drag the dragged item owns the tooltip; hovering the item
            // under it (or itself) must not replace or clear the recipe.
            if (this.hoverSuspended()) return

            this.showHoverBorder()

            this.emitTooltip(pointer)
        })

        this.hoverListeners.on(this.sprite, "pointerout", () => {
            // Items only ever live in the backpack or equipped to a creature, so
            // leaving hover always hides the highlight border, even mid-drag of
            // another item. Only the dragged item keeps its own drag border.
            if (!this.dragSession.isActive) this.hideBorder()

            // The tooltip belongs to the drag in progress: leave its recipe alone.
            if (this.hoverSuspended()) return

            this.resetTooltip()
        })

        let gesture = {}
        this.dragListeners.on(this.sprite, "dragstart", (pointer: Phaser.Input.Pointer) => {
            // Items cannot be rearranged during combat: the whole gesture is ignored.
            if (!this.dragSession.begin(this.scene.state)) return
            gesture = {}
            this.scene.audioDirector?.commerce?.touch("lift", this.key)

            this.scene.inventoryBag?.beginItemDrag(this, pointer)
            this.sprite.clearMask()
            this.present(ITEM_SIZE)
            this.showHoverBorder()
            this.dragFeedback = undefined

            this.preDrag = { x: this.sprite.x, y: this.sprite.y }

            // Set a very high depth to ensure the item is always on top
            this.sprite.setDepth(ITEM_DRAG_DEPTH)
            this.border.setDepth(ITEM_DRAG_BORDER_DEPTH)
        })

        this.dragListeners.on(this.sprite, "drag", (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
            if (!this.dragSession.isActive) return

            this.sprite.setPosition(dragX, dragY)
            this.updateBorder()
            this.refreshDragFeedback(pointer)
        })

        this.dragListeners.on(this.sprite, "dragend", (pointer: Phaser.Input.Pointer) => duringTrade(this.scene.audioDirector?.commerce, gesture, () => {
            this.scene.inventoryBag?.endItemDrag(this)

            // A cancelled touch (TOUCH_CANCEL) also ends the drag: it restores, never drops.
            const outcome = this.dragSession.finish(this.scene.state, pointer.wasCanceled)
            if (outcome === "ignore") return
            if (outcome === "cancel") {
                this.scene.audioDirector?.commerce?.report("cancelled")
                this.restoreAfterDrag()
                return
            }

            // Nothing previewed during the drag survives its end.
            this.clearMergePreview()
            this.dragFeedback = undefined

            const character = this.handleCreatureOnPoint(pointer)
            if (character) {
                const owned = character.requestEquip(this)
                this.hideBorder()

                // A refused item stays with its owner: back on its character, or
                // flying back into the backpack it never left.
                if (!owned) {
                    if (this.user) this.restoreAfterDrag()
                    else this.scene.availableItems.add(this, { from: { x: this.sprite.x, y: this.sprite.y } })
                }
            } else {
                // Items are never left loose on the board: return them to the
                // backpack. Dropping straight onto the bag stores the item right away
                // (a slot of its own category only reorders it, nothing is merged);
                // anywhere else makes it fly in from the point where it was released.
                const droppedOnBag = this.scene.inventoryBag?.blocksPoint(pointer.worldX, pointer.worldY) ?? false
                const deposit: ItemDeposit = droppedOnBag ? { animate: false } : { from: { x: this.sprite.x, y: this.sprite.y } }

                const fromOwner = !!this.user
                this.user?.requestUnequip(this, deposit)
                this.scene.availableItems.add(this, deposit)
                const audio = !fromOwner ? this.scene.audioDirector?.commerce : undefined
                const before = audio && this.scene.availableItems.slotOf(this)
                const moved = this.scene.inventoryBag?.handleSlotDrop(this, pointer)
                if (audio && before !== undefined) {
                    const after = this.scene.availableItems.slotOf(this)
                    audio.record(before >= 0 && after >= 0 && before !== after ? "move" : "cancelled", this.key)
                    audio.settle(moved ? "move" : "cancelled", undefined, this.key)
                }
            }

            this.resetTooltip()

            // The item kept its drag depth on purpose: `presentItem` below moves it
            // back to the layer that matches where it landed.
            this.scene.inventoryBag?.presentItem(this)
        }))

        this.dragListeners.on(this.sprite, "pointerup", () => {
            if (this.preDrag) {
                this.preDrag = undefined
                return
            }
        })

        this.sprite.once("destroy", () => {
            this.scene.inventoryBag?.endItemDrag(this)
            this.clearMergePreview()
            this.hoverListeners.dispose()
            this.dragListeners.dispose()
        })
    }

    emitTooltip(pointer: Phaser.Input.Pointer) {
        if (!this.emittingMerge) {
            const pointerPosition: PointerPosition = this.scene.grid.pointerToClient(pointer)
            EventBus.emit("item-tooltip", this, pointerPosition)
        }
    }

    resetTooltip() {
        this.emittingMerge = false
        Item.resetTooltip()
    }

    /**
     * Aborts the drag in progress (the combat started mid-gesture): the item goes
     * back to where it was and the release of the pointer is ignored.
     */
    cancelDrag() {
        if (!this.dragSession.cancel()) return
        this.scene.audioDirector?.commerce?.report("cancelled")

        this.restoreAfterDrag()
    }

    /** Puts the item back on its owner, or hidden in the backpack, after a drag. */
    private restoreAfterDrag() {
        // Nothing previewed during the drag survives it, and the bag stops tracking it.
        this.scene.inventoryBag?.endItemDrag(this)
        this.dropMergePreview()
        this.dragFeedback = undefined
        this.hideBorder()

        if (this.user) {
            this.snapToCreature(this.user)
        } else if (this.scene.availableItems.has(this)) {
            this.store()
        }

        this.scene.inventoryBag?.presentItem(this)
    }

    removeDragHandlers() {
        this.dragListeners.dispose()
    }

    snapToCreature(creature: Creature) {
        if (creature.items.size === 3 && this.user !== creature) return

        this.sprite.setVisible(true)
        this.present(EQUIPPED_SIZE)
        this.syncPosition(creature, creature.boardX, creature.boardY)
        this.setDragFeedback("snapped")
        this.hideBorder()
        this.updateBorder()
        this.sprite.setRotation(0)
    }

    private handleCreatureOnPoint(pointer: Phaser.Input.Pointer): Creature | undefined {
        // The backpack panel owns the pointer while it is over the panel area,
        // so creatures behind the panel are never highlighted or equipped.
        if (this.scene.inventoryBag?.blocksPoint(pointer.worldX, pointer.worldY)) return

        const cell = this.scene.grid.worldToCell(pointer.worldX, pointer.worldY)
        const character = cell ? this.scene.playerTeam.getCreatureInCell(cell.col, cell.row) : undefined
        if (!this.dragSession.isActive && character && this.user === character) this.snapToCreature(character)
        return character
    }

    /** Puts the item back into the backpack, hiding its in-world sprite. */
    store() {
        this.user = undefined
        this.border.clearMask()
        this.sprite.clearMask()
        this.sprite.setVisible(false)
        this.sprite.setPosition(10000, 10000)
        this.hideBorder()
    }

    /** Clip the interactive slot too: Phaser's display mask only clips drawing. */
    showInSlot(x: number, y: number, depth: number, windowTop: number, windowBottom: number) {
        const inset = (ITEM_SLOT_SIZE - ITEM_SIZE) / 2
        const origin = y - ITEM_SIZE / 2
        this.user = undefined
        this.sprite.setPosition(x, y)
        this.present(ITEM_SIZE, Math.max(-inset, windowTop - origin), Math.min(ITEM_SIZE + inset, windowBottom - origin), inset)
        this.sprite.setRotation(0)
        this.sprite.setDepth(depth)
        this.sprite.setVisible(true)
        this.hideBorder()
    }

    syncPosition(creature: Creature, x = creature.x, y = creature.y) {
        let offsetX = creature.items.size

        if (this.user === creature) {
            offsetX = Array.from(creature.items.values()).indexOf(this)
        }

        this.sprite.setPosition(equippedX(x, offsetX), equippedY(y))
        this.updateBorder()
    }
}
