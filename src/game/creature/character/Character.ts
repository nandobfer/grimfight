// src/game/creature/character/Character.ts

import { Game } from "../../scenes/Game"
import { Item } from "../../systems/Items/Item"
import type { ItemDeposit } from "../../systems/Items/ItemDeposit"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { maxOfRolls } from "../../tools/Destiny"
import { EventBus } from "../../tools/EventBus"
import { LevelBadge } from "../../ui/LevelBadge"
import { OnDemandGlow } from "../../fx/OnDemandGlow"
import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"
import { graphicsProfileOf } from "../../systems/Graphics/SceneGraphics"
import { Creature } from "../Creature"
import { LEGACY_ATTACK_ACTIONS, legacyAttackRow, type LegacyAttackAction, type LegacyAttackSheet } from "../visual/LegacyAttackSheets"
import { LPC_SPELLCASTER_ANIMATIONS } from "../visual/LpcSpellcasterLayout"
import { applyCharacterLevelUp, type CreatureProfileOverrides } from "../CreatureProfile"
import { characterSheetFrom, DEFAULT_DESTINY_ROLLS, type CharacterSheet } from "./CharacterSheet"
import { DragEndPayload, isCancelEventType, isCancelledDragEvent } from "./DragEnd"
import { DragSession } from "./DragSession"
import { PlayerTeam } from "./PlayerTeam"
import { isPreparing } from "../../systems/Run/Preparation"

export interface CharacterDto {
    level: number
    name: string
    id: string
    boardX: number
    boardY: number
    abilityDescription: string
    baseCritDamageMultiplier: number
    items: string[]
}

export class Character extends Creature {
    declare team: PlayerTeam
    private levelBadge!: LevelBadge
    private levelBadgeDestroyed = false

    /** Hover glow, attached only while visible (no permanent post FX pass per character). */
    private hoverGlow?: OnDemandGlow
    private preDrag?: { x: number; y: number }
    private destroyCleanupRegistered = false
    /** Board drag state: only drags started in `idle` exist; cancelled/ended drags commit nothing. */
    private readonly dragSession = new DragSession({
        isIdle: () => isPreparing(this.scene),
        clearFeedback: () => this.finishDragVisuals(),
        restorePresence: () => {
            this.setVisible(true)
            if (this.body) this.body.enable = true
        },
        returnToBoard: () => this.returnToBoardPosition(),
        notifyCancelled: () => {
            const payload: DragEndPayload = { id: this.id, clientX: 0, clientY: 0, cancelled: true }
            EventBus.emit("ph-drag-end", payload)
        },
    })

    /** Set while the unit takes part in a merge animation (as keeper or donor). */
    merging = false

    static override readonly profile: CreatureProfileOverrides = {
        baseSpeed: 100,
        baseMaxHealth: 300,
        baseAbilityPower: 50,
        abilityName: "",
    }

    /** How many fate rolls an effect makes, keeping the highest. Raised by the Destiny trait. */
    destinyRolls = 1

    abilityDescription: string = ""

    public dropToBench = false
    private globalDragCtrl?: AbortController

    constructor(scene: Game, name: string, id: string, boardX?: number, boardY?: number) {
        super(scene, name, id)

        this.levelBadge = new LevelBadge(this, { offsetX: 22, offsetY: -30 })
        this.levelBadge.setValue(this.level)
        this.boardX = boardX || 0
        this.boardY = boardY || 0
        this.handleMouseEvents()
    }

    override refreshStats() {
        this.attributes.refresh(() => {
            // 1) restore *base* stats (no traits/augments here)
            super.reset()

            // 2) apply layers in desired order
            this.applyItems()
            this.reapplyTraits()
            this.applyAugments()
            this.applyAuras()
        })
    }

    override reset() {
        super.reset()

        this.levelBadge.reset()
        if (this.boardX && this.boardY) {
            this.x = this.boardX
            this.y = this.boardY
        }
    }

    override calculateStats() {
        super.calculateStats()

        this.destinyRolls = DEFAULT_DESTINY_ROLLS
    }

    /** Rolls fate `destinyRolls` times, keeping the highest value. */
    rollDestiny(max = 100): number {
        return maxOfRolls(this.destinyRolls, () => Phaser.Math.Between(1, max))
    }

    /** Traits are released together with items and auras when the unit goes away. */
    protected override releaseModifiers() {
        super.releaseModifiers()
        for (const trait of this.team?.activeTraits ?? []) {
            if (trait.comp.includes(this.name)) trait.removeFrom(this)
        }
    }

    reapplyTraits() {
        if (this.team) {
            for (const trait of this.team.activeTraits) {
                trait.tryApply(this)
            }
        }
    }

    loadFromDto(dto: CharacterDto) {
        this.levelUpTo(dto.level)
        this.boardX = dto.boardX
        this.boardY = dto.boardY
        this.baseCritDamageMultiplier = dto.baseCritDamageMultiplier || this.baseCritDamageMultiplier
        const items = dto.items ?? []
        const savedItems = items.includes("thiefsgloves") ? ["thiefsgloves"] : items

        for (const entry of savedItems) {
            // An item that no longer exists is dropped; the unit and its other items stay.
            if (!ItemRegistry.has(entry)) continue
            const item = ItemRegistry.create(entry, this.scene)
            item.snapToCreature(this)
            this.equipItem(item)
        }
        this.onPlacementChange()
    }

    handleMouseEvents(): void {
        super.handleMouseEvents()

        // Created once: resetMouseEvents re-runs this method and must not stack glows.
        if (!this.hoverGlow) {
            this.hoverGlow = new OnDemandGlow(this, { color: 0xffffff, enabled: () => graphicsProfileOf(this.scene).glow.hoverGlow })
        }

        this.scene.input.setDraggable(this)

        this.scene.input.dragDistanceThreshold = 32 // pixels before drag starts (default ~16)
        this.scene.input.dragTimeThreshold = 40

        const os = this.scene.sys.game.device.os
        if (os.android || os.iOS) {
            this.scene.input.dragDistanceThreshold *= 2
            this.scene.input.dragTimeThreshold *= 2
        }

        this.inputListeners.on(this, "pointerover", () => {
            // if (this.scene.state === "idle") {
            this.animateGlow(5)
            // }
        })

        this.inputListeners.on(this, "pointerout", () => {
            this.animateGlow(0)
        })

        this.inputListeners.on(this, "dragstart", (pointer: Phaser.Input.Pointer) => {
            if (this.merging) return
            if (!this.dragSession.start()) return

            this.items.forEach((item) => item.sprite.setVisible(false))

            // remember original pos in case drop is invalid
            this.preDrag = { x: this.x, y: this.y }
            // show allowed tiles overlay immediately
            this.scene.grid.showDropOverlay()
            this.scene.shopkeeper.onCharacterDragGlow(true)
            this.scene.shopkeeper.renderCharacterCost(this)
            this.scene.tavern.onCharacterDragGlow(true)
            this.scene.tavern.renderStoreLabel()
            this.scene.grid.showHighlightAtWorld(pointer.worldX, pointer.worldY)
            this.setDepth(this.depth + 1000)

            this.dropToBench = false
            // ---- NEW: forward to window so we still track when pointer leaves canvas
            this.globalDragCtrl?.abort()
            const ctrl = new AbortController()
            this.globalDragCtrl = ctrl

            let rafId: number | null = null
            const onMove = (ev: PointerEvent) => {
                if (rafId != null) return
                rafId = requestAnimationFrame(() => {
                    rafId = null
                    EventBus.emit("ph-drag-move", { clientX: ev.clientX, clientY: ev.clientY })
                })
            }

            const finish = (ev?: PointerEvent | Event) => {
                // tell React we ended; it will decide bench-drop vs bench-cancel
                const pe = ev as PointerEvent | undefined
                const cancelled = isCancelledDragEvent(ev)
                const payload: DragEndPayload = {
                    id: this.id,
                    clientX: pe?.clientX ?? 0,
                    clientY: pe?.clientY ?? 0,
                    cancelled,
                }
                EventBus.emit("ph-drag-end", payload)
                ctrl.abort()
                // Blur or a release outside the game may never produce a dragend: finish here.
                // The session also makes any late drag/dragend a no-op.
                if (cancelled) this.dragSession.cancel({ notify: false })
            }

            window.addEventListener("pointermove", onMove, { signal: ctrl.signal, passive: true })
            window.addEventListener("pointerup", finish, { signal: ctrl.signal })
            window.addEventListener("pointercancel", finish, { signal: ctrl.signal })
            window.addEventListener("blur", finish, { signal: ctrl.signal })
            document.addEventListener(
                "visibilitychange",
                () => {
                    if (document.hidden) finish()
                },
                { signal: ctrl.signal }
            )

            // also emit start so React can show preview immediately
            const ev = pointer.event as PointerEvent | undefined
            EventBus.emit("ph-drag-start", {
                id: this.id,
                dto: this.getDto(),
                clientX: ev?.clientX ?? 0,
                clientY: ev?.clientY ?? 0,
            })
        })

        this.inputListeners.on(this, "drag", (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
            if (!this.dragSession.canMove()) return
            this.setPosition(dragX, dragY)
            this.scene.grid.showHighlightAtWorld(pointer.worldX, pointer.worldY)
            // Debug: log when emitting the move event
        })

        this.inputListeners.on(this, "dragend", (pointer: Phaser.Input.Pointer) => {
            // Destroyed meanwhile (sold or benched by the bench bridge) or never really dragged.
            if (!this.scene) return
            const outcome = this.dragSession.end({ cancelled: isCancelEventType((pointer.event as Event | undefined)?.type) })
            // "ignore": no active drag (already cancelled/ended); "abort": combat started, the
            // round owns the position; "revert": cancelled gesture, already back on its cell.
            if (outcome !== "drop") return

            const shopkeeperBounds = this.scene.shopkeeper.getBounds()
            if (shopkeeperBounds.contains(pointer.worldX, pointer.worldY)) {
                EventBus.emit("sell-character-shopkeeper", this)
                // Still alive means the sale was refused: go back to the confirmed cell.
                if (this.scene) this.returnToBoardPosition()
                return
            }

            const tavernBounds = this.scene.tavern.getBounds()
            if (tavernBounds.contains(pointer.worldX, pointer.worldY)) {
                EventBus.emit("bench-character-tavern", this)
                if (this.scene) this.returnToBoardPosition()
                return
            }

            // Benched through the bench drawer (`dropToBench`), or hidden while the pointer is
            // over the drawer: the bench bridge decides, so never snap under the drawer.
            if (this.dropToBench || !this.visible) {
                this.preDrag = undefined
                this.returnToBoardPosition()
                return
            }

            const snapped = this.scene.grid.snapCharacter(this, pointer.worldX, pointer.worldY)
            if (snapped) {
                this.onPlacementChange()
                this.refreshStats()
                this.team.saveCurrentCharacters()
            } else {
                this.returnToBoardPosition()
            }

            this.updateDepth()
            this.emit("move", this)
        })

        // A release over the character can also be the end of an item drag.
        let selectionPress: Phaser.Input.Pointer | undefined
        let pressTime = 0
        this.inputListeners.on(this, "pointerdown", (pointer: Phaser.Input.Pointer) => {
            selectionPress = pointer
            pressTime = pointer.downTime
        })
        this.inputListeners.on(this, "pointerup", (pointer: Phaser.Input.Pointer) => {
            const pressedHere = selectionPress === pointer && pressTime === pointer.downTime && !pointer.wasCanceled
            selectionPress = undefined
            if (this.preDrag) {
                this.preDrag = undefined
                return
            }
            if (pressedHere) EventBus.emit("select-char", this)
        })

        if (!this.destroyCleanupRegistered) {
            this.destroyCleanupRegistered = true
            this.once("destroy", () => {
                this.inputListeners.dispose()
                this.globalDragCtrl?.abort()
                this.globalDragCtrl = undefined
                this.dragSession.dispose()
            })
        }
    }

    /** Drag handlers live in `inputListeners` too, so `resetMouseEvents` never stacks duplicate drags. */
    override clearMouseEvents(): void {
        super.clearMouseEvents()
        this.globalDragCtrl?.abort()
        this.globalDragCtrl = undefined
    }

    /**
     * Ends a pending drag from outside (phase change to combat): the overlay is told it was
     * cancelled, feedback is cleared and nothing is committed by later pointer events.
     */
    cancelPendingDrag() {
        this.dragSession.cancel({ notify: true })
    }

    /** Restores everything a drag changed on screen, whatever the drop outcome. */
    private finishDragVisuals() {
        if (!this.scene) return
        this.items.forEach((item) => item.sprite.setVisible(true))
        this.globalDragCtrl?.abort()
        this.globalDragCtrl = undefined

        this.scene.shopkeeper.onCharacterDragGlow(false)
        this.scene.shopkeeper.hideCharacterCost()
        this.scene.tavern.onCharacterDragGlow(false)
        this.scene.tavern.hideStoreLabel()
        this.scene.grid.hideHighlight()
        this.scene.grid.hideDropOverlay()
        this.updateDepth()
    }

    /** Puts the sprite back on its confirmed cell (or where the drag started when it has none). */
    private returnToBoardPosition() {
        const target = this.boardX > 0 && this.boardY > 0 ? { x: this.boardX, y: this.boardY } : this.preDrag
        if (!target) return
        this.setPosition(target.x, target.y)
        this.body?.reset(target.x, target.y)
        this.updateDepth()
    }

    private animateGlow(targetStrength: number) {
        this.hoverGlow?.animateTo(targetStrength, 250)
    }

    override applyGraphicsProfile(profile: GraphicsProfile): void {
        super.applyGraphicsProfile(profile)
        if (!profile.glow.hoverGlow) this.hoverGlow?.detach()
    }

    override die() {
        super.die()
        this.levelBadge.fadeOut()
        this.emitSelf()
    }

    /** Bars and level badge; idempotent like the base bars. */
    override destroyUi(): void {
        super.destroyUi()
        if (this.levelBadgeDestroyed) return
        this.levelBadgeDestroyed = true
        this.levelBadge.destroy()
    }

    emitSelf() {
        EventBus.emit(`character-${this.id}-update`, this)
    }

    levelUp() {
        this.level += 1
        this.levelBadge.setValue(this.level)

        applyCharacterLevelUp(this)
        this.reset()
        this.emitSelf()
        // The board limit follows the highest level on the board.
        this.scene?.invalidateCharacterCount()
    }

    levelUpTo(quantity: number) {
        for (let level = 1; level < quantity; level++) {
            this.levelUp()
        }
    }

    override resetUi(): void {
        super.resetUi()
        this.levelBadge?.invalidatePosition()
    }

    updateCharUi(): void {
        super.updateCharUi()
        this.levelBadge.updatePosition()
    }

    getDto() {
        // Confirmed board coordinates, never the live sprite position (pointer while
        // dragging, anywhere while fighting).
        const placed = this.boardX > 0 && this.boardY > 0
        const data: CharacterDto = {
            level: this.level,
            boardX: placed ? this.boardX : 0,
            boardY: placed ? this.boardY : 0,
            id: this.id,
            name: this.name,
            abilityDescription: this.getAbilityDescription(),
            baseCritDamageMultiplier: this.baseCritDamageMultiplier,
            items: Array.from(this.items.values())
                .filter((item) => !item.temporarySource)
                .map((item) => item.key),
        }
        return data
    }

    /**
     * Ability text for a sheet. Subclasses override this static method so the same text is
     * produced for a live character and for a lightweight definition (store offers).
     */
    static describeAbility(_sheet: CharacterSheet): string {
        return ""
    }

    /** Current stats read by the description; subclasses add their own live context. */
    abilitySheet(): CharacterSheet {
        return characterSheetFrom(this)
    }

    getAbilityDescription(): string {
        return (this.constructor as typeof Character).describeAbility(this.abilitySheet())
    }

    override calculateAttackRange() {
        return super.calculateAttackRange() * Math.max(1, this.scale * 0.75)
    }

    /**
     * Separate attack sheet, larger than the 64x64 frame, that the legacy visual of this character
     * plays instead of the LPC attack rows (`LegacyAttackSheets`, GRI-57/GRI-66/GRI-68). Classes
     * migrated to a rig atlas with such a sheet (Arthas, Lalatina, Freud) return it; every other
     * character has none.
     */
    protected get legacyAttackSheet(): LegacyAttackSheet | undefined {
        return undefined
    }

    /**
     * Set while the legacy visual plays the legacy attack sheet. With the rig atlas the character
     * plays `attacking1` and `attacking2`, and the atlas sets their impact frames. Declared without
     * an initializer: it is set inside the base constructor (`createAnimations`), before field
     * initializers would run.
     */
    private declare usesLegacyAttackSheet?: boolean
    /** Attack variant played last (atlas, or a legacy sheet with a row per attack). */
    private declare lastRigAttackVariant?: LegacyAttackAction

    /**
     * A character with a legacy attack sheet picks its attack without the gameplay generator
     * (`Phaser.Math.RND`): a single-row legacy sheet needs no draw, and the atlas (or a legacy sheet
     * with a row per attack, like Freud's) alternates its two variants per unit instead of drawing
     * one. Switching visuals then never shifts loot or any other roll.
     */
    override getAttackingAnimation(): string {
        const sheet = this.legacyAttackSheet
        if (!sheet) return super.getAttackingAnimation()
        if (this.usesLegacyAttackSheet === true && !sheet.rows) return sheet.action
        this.lastRigAttackVariant = this.lastRigAttackVariant === "attacking1" ? "attacking2" : "attacking1"
        return this.lastRigAttackVariant
    }

    /**
     * Legacy visual only (`JsonAtlasCreatureVisualDefinition` never calls it): a character with a
     * legacy attack sheet plays it with the sheet's impact frame, origin and body offset, and goes
     * back to the creature origin and body for every other animation. A sheet with a row per attack
     * extracts `attacking1` and `attacking2` from their own rows, each with its own impact frame.
     */
    override extractAttackingAnimation() {
        const sheet = this.legacyAttackSheet
        if (!sheet) {
            super.extractAttackingAnimation()
            return
        }

        this.usesLegacyAttackSheet = true
        this.attackAnimationImpactFrame = sheet.impactFrame
        const attacking = sheet.rows
            ? LEGACY_ATTACK_ACTIONS.flatMap((action) => {
                  const row = legacyAttackRow(sheet, action)
                  this.setAttackAnimationImpactFrame(action, row.impactFrame)
                  return this.extractAnimationsFromSpritesheet(action, row.startingFrame, row.usedFramesPerRow, sheet.totalFramesPerRow, sheet.textureKey)
              })
            : this.extractAnimationsFromSpritesheet(sheet.action, sheet.startingFrame, sheet.usedFramesPerRow, sheet.totalFramesPerRow, sheet.textureKey)

        const onAnimationStart = (animation: Phaser.Animations.Animation) => {
            if (attacking.some((anim) => anim.key === animation.key)) {
                this.setOrigin(sheet.origin.x, sheet.origin.y)
                this.body.setOffset(sheet.bodyOffset.x, sheet.bodyOffset.y)
            } else {
                this.setOrigin(0.5, 0.75)
                this.body.setOffset(0, 0)
            }
        }

        this.on("animationstart", onAnimationStart)
        this.once("destroy", () => this.off("animationstart", onAnimationStart))
    }

    /**
     * Legacy LPC visual of the spellcasters that play one spellcast `attacking` and the shoot row as
     * `casting` (Megumin and Banguela, `LPC_SPELLCASTER_ANIMATIONS`): the one place that applies those
     * rows and their impact frame, so every class plays the legacy sheet the way the exporter and the
     * preview read it.
     */
    protected extractLpcSpellcasterAnimations(): void {
        const { attacking, casting } = LPC_SPELLCASTER_ANIMATIONS
        this.attackAnimationImpactFrame = attacking.impactFrame
        this.extractAnimationsFromSpritesheet("attacking", attacking.startingFrame, attacking.usedFramesPerRow)
        this.extractAnimationsFromSpritesheet("casting", casting.startingFrame, casting.usedFramesPerRow)
    }

    override equipItem(item: Item, fromThiefsGloves = false): Item | undefined {
        const equipped = super.equipItem(item, fromThiefsGloves)

        // A refused item stays with its owner (another character or the backpack).
        // Only an item that belonged to nobody, like a saved item that no longer
        // fits, falls back to the backpack.
        const unowned = !item.user && !this.scene.availableItems.has(item) && !item.temporarySource
        if (!equipped && !fromThiefsGloves && unowned) {
            this.scene.availableItems.add(item, this.characterDeposit())
        }
        if (!this.scene.isHydratingSavedRun && !fromThiefsGloves && this.isTeamMember()) {
            this.team.saveCurrentCharacters()
            this.scene.saveProgress()
        }
        return equipped
    }

    /**
     * Visual context for every transfer that starts on this character: the item flies
     * into the backpack from the character's own position.
     */
    private characterDeposit(): ItemDeposit {
        return { from: { x: this.x, y: this.y } }
    }

    override unequipItem(item: Item, fromThiefsGloves = false, deposit: ItemDeposit = { from: { x: this.x, y: this.y } }): void {
        super.unequipItem(item, fromThiefsGloves, deposit)
        // Temporary items (Thief's Gloves) are round scoped and never stored.
        if (!fromThiefsGloves && !item.temporarySource) this.scene.availableItems.add(item, deposit)
        if (!this.scene.isHydratingSavedRun && !fromThiefsGloves && this.isTeamMember()) {
            this.team.saveCurrentCharacters()
            this.scene.saveProgress()
        }
    }

    /**
     * Units under construction (summon, bench ghost) have no team yet: they must not
     * persist the board, which is what turned a failed summon into a stray sprite.
     */
    isTeamMember(): boolean {
        return Boolean(this.team?.contains(this))
    }

    /**
     * Destroys a unit that never finished loading or joining the board: sprite, body, UI and
     * the item sprites it created. Idempotent, so every failure path may call it safely.
     */
    discard() {
        if (!this.scene) return
        for (const item of Array.from(this.items)) {
            this.items.delete(item)
            item.user = undefined
            item.sprite.destroy(true)
        }
        this.destroy(true)
    }

    /** Bench drawer drop: delegates to the single benching path. */
    onBenchDrop(): boolean {
        if (!this.team?.benchCharacter(this)) return false
        this.dropToBench = true // tells a late dragend to skip snapping logic
        return true
    }

    override destroy(fromScene?: boolean): void {
        super.destroy(fromScene)
        this.destroyUi()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
    }
}
