// src/game/creature/character/Character.ts

import { Game } from "../../scenes/Game"
import { Item } from "../../systems/Items/Item"
import type { ItemDeposit } from "../../systems/Items/ItemDeposit"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { itemKey, saveItem, type SavedItem } from "../../systems/Items/SavedItem"
import { runBatch } from "../../systems/Run/RunPersistence"
import { maxOfRolls } from "../../tools/Destiny"
import { EventBus } from "../../tools/EventBus"
import { LevelBadge } from "../../ui/LevelBadge"
import { OnDemandGlow } from "../../fx/OnDemandGlow"
import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"
import { graphicsProfileOf } from "../../systems/Graphics/SceneGraphics"
import { Creature } from "../Creature"
import { resolveCreatureProfile, applyCharacterLevelUp, type CreatureProfileOverrides } from "../CreatureProfile"
import { characterSheetFrom, DEFAULT_DESTINY_ROLLS, type CharacterSheet } from "./CharacterSheet"
import { isCancelledDragEvent } from "./DragEnd"
import { DragSession } from "./DragSession"
import { confirmedCell, sameCell } from "./BoardPlacement"
import { PlayerTeam } from "./PlayerTeam"
import { isPreparing } from "../../systems/Run/Preparation"
import { duringTrade } from "../../systems/Audio/CommerceAudio"

export interface CharacterDto {
    guard?: import("../classes/serginho/RoyalGuard").RoyalShadow[]
    formation?: import("./BeastPlacement").Formation
    level: number
    name: string
    id: string
    boardX: number
    boardY: number
    abilityDescription: string
    baseCritDamageMultiplier: number
    items: SavedItem[]
}

export class Character extends Creature {
    bond?: import("../classes/silvano/WildBond").WildBond
    declare team: PlayerTeam
    private levelBadge!: LevelBadge
    private readonly badgeDepth: number
    private levelBadgeDestroyed = false

    /** Hover glow, attached only while visible (no permanent post FX pass per character). */
    private hoverGlow?: OnDemandGlow
    private preDrag?: { x: number; y: number }
    private destroyCleanupRegistered = false
    /** Board drag state: only drags started in `idle` exist; cancelled/ended drags commit nothing. */
    private tradeGesture = {}
    private readonly dragSession = new DragSession({
        isIdle: () => isPreparing(this.scene),
        suspendPhysics: () => {
            if (this.body) this.body.enable = false
        },
        clearFeedback: () => this.finishDragVisuals(),
        restorePresence: () => {
            this.setVisible(true)
            if (this.body) this.body.enable = true
        },
        returnToBoard: () => this.returnToBoardPosition(),
        notifyCancelled: () => undefined,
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
    /** Stable across Adventure reconnections, unlike the physical encounter id. */
    adventureSeat?:string

    abilityDescription: string = ""

    public dropToBench = false
    private globalDragCtrl?: AbortController

    constructor(scene: Game, name: string, id: string, boardX?: number, boardY?: number) {
        super(scene, name, id)

        this.levelBadge = new LevelBadge(this, { offsetX: 22, offsetY: -30 })
        this.badgeDepth = this.depth + 101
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
    previewDestiny?:number
    rollDestiny(max = 100, dice = 1): number {
        const fixed=this.control&&max===100?this.previewDestiny:undefined
        return maxOfRolls(this.destinyRolls, () => {
            let sum = fixed ?? Phaser.Math.Between(1, max)
            for (let i = 1; i < dice; i++) sum += Phaser.Math.Between(1, max)
            return sum
        })
    }

    /** Traits are released together with items and auras when the unit goes away. */
    protected override releaseModifiers() {
        super.releaseModifiers()
        for (const trait of this.team?.activeTraits ?? []) {
            if (trait.wasMember(this)) trait.removeFrom(this)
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
        if(dto.guard)this.army?.load(dto.guard)
        this.boardX = dto.boardX
        this.boardY = dto.boardY
        this.baseCritDamageMultiplier = dto.baseCritDamageMultiplier || this.baseCritDamageMultiplier
        const items = dto.items ?? []
        const savedItems = items.includes("thiefsgloves") ? ["thiefsgloves"] : items

        for (const entry of savedItems) {
            // An item that no longer exists is dropped; the unit and its other items stay.
            if (!ItemRegistry.has(itemKey(entry))) continue
            const item = ItemRegistry.create(entry, this.scene)
            item.snapToCreature(this)
            this.equipItem(item)
        }
        this.onPlacementChange()
    }

    handleMouseEvents(): void {
        if (this.scene.usesBoard === false) return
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
            this.tradeGesture = {}
            this.scene.audioDirector?.play("liftHero", { x: this.x, y: this.y })

            this.items.forEach((item) => item.sprite?.setVisible(false))

            // remember original pos in case drop is invalid
            this.preDrag = { x: this.x, y: this.y }
            // Phaser measures the grab offset when the drag threshold is crossed. Anchor it
            // to the original press instead, including the first move on a fast swipe.
            const press = this.scene.camera.getWorldPoint(pointer.downX, pointer.downY)
            const input = this.input!
            input.dragX = press.x - this.x
            input.dragY = press.y - this.y
            this.setPosition(pointer.worldX - input.dragX, pointer.worldY - input.dragY)
            this.updateCharUi()
            // show allowed tiles overlay immediately
            this.scene.grid.showDropOverlay()
            this.scene.shopkeeper.onCharacterDragGlow(true)
            this.scene.preparation?.indicate("board")
            this.scene.shopkeeper.renderCharacterCost(this)
            this.scene.tavern.onCharacterDragGlow(true)
            this.scene.tavern.renderStoreLabel()
            this.scene.grid.showHighlightAtWorld(pointer.worldX, pointer.worldY)
            const depth = (this.scene.preparation?.root.depth ?? this.depth) + 1
            this.setDepth(depth)
            this.hud?.setDragDepth(depth + 1)
            this.levelBadge.setDepth(depth + 4)

            this.dropToBench = false
            this.globalDragCtrl?.abort()
            const ctrl = new AbortController()
            this.globalDragCtrl = ctrl

            // Phaser receives mousemove on the canvas only. DOM overlays block drops,
            // but the sprite must keep following the original grab point underneath.
            if (!pointer.wasTouch) {
                const { game, scale, camera } = this.scene
                window.addEventListener("mousemove", (event) => {
                    if (event.target === game.canvas || !this.dragSession.canMove()) return
                    const x = scale.transformX(event.pageX)
                    const y = scale.transformY(event.pageY)
                    const world = camera.getWorldPoint(x, y)
                    this.setPosition(world.x - input.dragX, world.y - input.dragY)
                    this.updateCharUi()
                    this.scene.preparation?.indicate("board", "block")
                    this.scene.grid.hideHighlight()
                }, { capture: true, signal: ctrl.signal })
            }

            const finish = (ev?: Event) => {
                const cancelled = isCancelledDragEvent(ev)
                ctrl.abort()
                if (cancelled && this.dragSession.isActive) this.scene.audioDirector?.commerce?.report("cancelled")
                if (cancelled) this.dragSession.cancel({ notify: false })
            }
            window.addEventListener("pointerup", finish, { signal: ctrl.signal })
            window.addEventListener("pointercancel", finish, { signal: ctrl.signal })
            window.addEventListener("touchcancel", finish, { signal: ctrl.signal })
            window.addEventListener("blur", finish, { signal: ctrl.signal })
            document.addEventListener(
                "visibilitychange",
                () => {
                    if (document.hidden) finish()
                },
                { signal: ctrl.signal },
            )
        })

        this.inputListeners.on(this, "drag", (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
            if (!this.dragSession.canMove()) return
            this.setPosition(dragX, dragY)
            this.updateCharUi()
            const target = this.scene.preparation?.targetAt(pointer.x, pointer.y)
            this.scene.preparation?.indicate("board", target)
            if (target) this.scene.grid.hideHighlight()
            else this.scene.grid.showHighlightAtWorld(pointer.worldX, pointer.worldY)
        })

        this.inputListeners.on(this, "dragend", (pointer: Phaser.Input.Pointer) => duringTrade(this.scene?.audioDirector?.commerce, this.tradeGesture, () => {
            // Destroyed meanwhile (sold or benched by the bench bridge) or never really dragged.
            if (!this.scene) return
            const outcome = this.dragSession.end({ cancelled: pointer.wasCanceled || isCancelledDragEvent(pointer.event) })
            // "ignore": no active drag (already cancelled/ended); "abort": combat started, the
            // round owns the position; "revert": cancelled gesture, already back on its cell.
            if (outcome !== "drop" && outcome !== "ignore") this.scene.audioDirector?.commerce?.report("cancelled")
            if (outcome !== "drop") return

            const panel = this.scene.preparation?.targetAt(pointer.x, pointer.y)
            if (panel) {
                if(this.master) return this.returnToBoardPosition()
                const audio = this.scene.audioDirector
                if (panel === "bench") EventBus.emit("bench-character-tavern", this)
                if (panel === "store") EventBus.emit("sell-character-shopkeeper", this)
                // Still alive means the sale was refused: go back to the confirmed cell.
                if (this.scene) {
                    audio?.commerce?.report(panel === "block" ? "cancelled" : "refused")
                    this.returnToBoardPosition()
                } else audio?.play("landHero")
                return
            }

            const grid = this.scene.grid
            if (sameCell(confirmedCell(grid.geometry(), this.boardX, this.boardY), grid.worldToCell(pointer.worldX, pointer.worldY))) {
                this.scene.audioDirector?.commerce?.report("cancelled")
                this.returnToBoardPosition()
                return
            }
            const team = this.scene.playerTeam
            const snapped = grid.snapCharacter(this, pointer.worldX, pointer.worldY)
            if (snapped) {
                // Swapping a beast with its own master can replace the dragged sprite.
                if (!this.scene) return team.saveCurrentCharacters()
                this.scene.audioDirector?.play("landHero", { x: this.boardX, y: this.boardY })
                this.onPlacementChange()
                this.refreshStats()
                team.saveCurrentCharacters()
            } else {
                this.scene.audioDirector?.commerce?.report("refused")
                this.returnToBoardPosition()
            }

            this.updateDepth()
            this.updateCharUi()
            this.emit("move", this)
        }))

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
            if (pressedHere) EventBus.emit("select-char", { source: "board", character: this })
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
        this.cancelPendingDrag()
        super.clearMouseEvents()
        this.globalDragCtrl?.abort()
        this.globalDragCtrl = undefined
    }

    /**
     * Ends a pending drag from outside (phase change to combat): the overlay is told it was
     * cancelled, feedback is cleared and nothing is committed by later pointer events.
     */
    cancelPendingDrag() {
        if (this.dragSession.isActive) this.scene.audioDirector?.commerce?.report("cancelled")
        this.dragSession.cancel({ notify: true })
    }

    /** Restores everything a drag changed on screen, whatever the drop outcome. */
    private finishDragVisuals() {
        if (!this.scene) return
        this.items.forEach((item) => item.sprite?.setVisible(true))
        this.globalDragCtrl?.abort()
        this.globalDragCtrl = undefined

        this.scene.shopkeeper.onCharacterDragGlow(false)
        this.scene.preparation?.indicate()
        this.scene.shopkeeper.hideCharacterCost()
        this.scene.tavern.onCharacterDragGlow(false)
        this.scene.tavern.hideStoreLabel()
        this.scene.grid.hideHighlight()
        this.scene.grid.hideDropOverlay()
        this.hud?.setDragDepth(undefined)
        this.levelBadge.setDepth(this.badgeDepth)
        this.updateDepth()
    }

    /** Puts the sprite back on its confirmed cell (or where the drag started when it has none). */
    private returnToBoardPosition() {
        const target = this.boardX > 0 && this.boardY > 0 ? { x: this.boardX, y: this.boardY } : this.preDrag
        if (!target) return
        this.setPosition(target.x, target.y)
        this.body?.reset(target.x, target.y)
        this.updateDepth()
        this.updateCharUi()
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

    /** Advance the original growth curve without resetting live combat or reviving fallen units. */
    advanceProfile() {
        this.level += 1
        this.levelBadge.setValue(this.level)

        applyCharacterLevelUp(this)
    }

    levelUp() {
        this.advanceProfile()
        this.reset()
        this.emitSelf()
        // The board limit follows the highest level on the board.
        this.scene?.invalidateCharacterCount()
    }

    setAdventureLevel(level:number, factor:number) {
        this.level=level
        this.levelBadge.setValue(level)
        const base=resolveCreatureProfile(this.constructor as typeof Character)
        this.baseMaxHealth=base.baseMaxHealth*factor
        this.baseAttackDamage=base.baseAttackDamage*factor
        this.baseAbilityPower=base.baseAbilityPower*factor
    }

    levelUpTo(quantity: number) {
        for (let level = 1; level < quantity; level++) {
            this.levelUp()
        }
    }

    setPurchaseVisible(visible: boolean) {
        this.setVisible(visible)
        this.hud?.setVisible(visible)
        this.levelBadge.setVisible(visible)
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
            ...(this.army?.guard.length?{guard:this.army.remember()}:{}),
            abilityDescription: this.getAbilityDescription(),
            baseCritDamageMultiplier: this.baseCritDamageMultiplier,
            items: Array.from(this.items.values())
                .filter((item) => !item.temporarySource)
                .map(saveItem),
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

    override equipItem(item: Item, fromThiefsGloves = false): Item | undefined {
        const previous = item.user
        const equipped = super.equipItem(item, fromThiefsGloves)

        // A refused item stays with its owner (another character or the backpack).
        // Only an item that belonged to nobody, like a saved item that no longer
        // fits, falls back to the backpack.
        const unowned = !item.user && !this.scene.availableItems.has(item) && !item.temporarySource
        if (!equipped && !fromThiefsGloves && unowned) {
            this.scene.availableItems.add(item, this.characterDeposit())
        }
        if (!this.scene.isHydratingSavedRun && !fromThiefsGloves && this.isTeamMember()) {
            if (equipped?.grantedTrait && previous !== this) this.team.resetTraits()
            this.saveEquipment()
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
        const granted = item.grantedTrait && this.items.has(item)
        super.unequipItem(item, fromThiefsGloves, deposit)
        // Temporary items (Thief's Gloves) are round scoped and never stored.
        if (!fromThiefsGloves && !item.temporarySource) this.scene.availableItems.add(item, deposit)
        if (!this.scene.isHydratingSavedRun && !fromThiefsGloves && this.isTeamMember()) {
            if (granted) this.team.resetTraits()
            this.saveEquipment()
        }
    }

    private saveEquipment() {
        runBatch(this.scene, () => {
            this.team.saveCurrentCharacters()
            this.scene.saveProgress()
        })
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
            item.sprite?.destroy(true)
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
        if (this.dragSession.isActive && !fromScene) this.cancelPendingDrag()
        super.destroy(fromScene)
        this.destroyUi()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
    }
}
