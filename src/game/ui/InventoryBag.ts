// src/game/ui/InventoryBag.ts
//
// The player's backpack, fully rendered with Phaser objects: a bag sprite fixed
// in the top-right corner of the arena opens a panel that lists the held items
// grouped into the "Artefato", "Completo" and "Componente" dividers.
//
// The grid grows with the content (up to `MAX_COLUMNS` wide and `MAX_ROWS` tall)
// and scrolls once it overflows. The panel draws above the creature health bars
// and is masked to its scroll window, so the items it holds keep working with the
// existing drag-and-drop (equip on a creature, otherwise return to the bag)
// without any DOM/React involvement.

import Phaser from "phaser"
import { Game } from "../scenes/Game"
import { Item } from "../systems/Items/Item"
import { ItemInventory } from "../systems/Items/ItemInventory"
import { INVENTORY_CATEGORIES, InventoryCategory } from "../systems/Items/ItemInventoryLayout"
import {
    attachedPanelPosition,
    bagContentLayout,
    BagContentLayout,
    categoryIndexAt,
    cellAt,
    cellRect,
    clampScroll,
    GridMetrics,
    scrollbarGeometry,
    scrollOffsetFromThumb,
    Rect,
    ScrollbarGeometry,
} from "../systems/Items/InventoryBagLayout"
import {
    BAG_BADGE_DEPTH,
    BAG_DEPTH,
    ITEM_FLY_DEPTH,
    ITEM_SLOT_DEPTH,
    PANEL_BLOCKER_DEPTH,
    PANEL_DEPTH,
    PANEL_UI_DEPTH,
} from "../systems/Items/InventoryDepths"
import type { InventoryDeposit } from "../systems/Items/ItemDeposit"
import { ITEM_SLOT_SIZE as SLOT_SIZE } from "../systems/Items/ItemIconLayout"
import { EventBus } from "../tools/EventBus"

import { chestLayout } from '../systems/Arena/ArenaInteractiveLayout'
import { ChestAnimation } from '../systems/Arena/ChestAnimation'
import { resolveTheme } from '../systems/Arena/ArenaThemeRegistry'
import type {ArenaTheme} from '../systems/Arena/ArenaTheme'

const PANEL_PADDING = 12
const PANEL_RADIUS = 10
const PANEL_GAP = 12
const VIEWPORT_MARGIN = 8
const TITLE_ROW_HEIGHT = 22
const LEGEND_ROW_HEIGHT = 18
/** Title plus the compact category legend that replaced the old divider rows. */
const HEADER_HEIGHT = TITLE_ROW_HEIGHT + LEGEND_ROW_HEIGHT

/** The one and only spacing of the grid: columns, rows and categories share it. */
const SLOT_GAP = 6

const LEGEND_GAP = 10
const LEGEND_FONT_SIZE = 11

/** Grid caps requested for the backpack: 5 columns wide, 3 rows before scrolling. */
const MAX_COLUMNS = 5
const MAX_ROWS = 3

const SCROLLBAR_WIDTH = 8
const SCROLLBAR_GUTTER = SCROLLBAR_WIDTH + 6
const WHEEL_STEP = 48

/** Fly-to-bag duration. The copy keeps the native texture size. */
const FLY_DURATION = 380

/** Smallest panel content width, so the empty-state message is never clipped. */
const MIN_CONTENT_WIDTH = 150

const PANEL_FILL = 0x1e1712
const PANEL_BORDER = 0xb08a4a
const SLOT_FILL = 0x2b2218
const SLOT_BORDER = 0x6b5636
const DIVIDER_COLOR = 0x6b5636
const SCROLLBAR_TRACK = 0x2b2218
const SCROLLBAR_THUMB = 0x8a6f42
const SCROLLBAR_THUMB_HOVER = 0xc0a06a
const SLOT_HIGHLIGHT = 0xffd98a

const TEXT_COLOR = "#f2e2c4"
const MUTED_COLOR = "#b7a184"

/** One colour per category, shared by the header legend and its separator line. */
const CATEGORY_LINE_COLORS: Record<InventoryCategory, number> = {
    artifact: 0xd9a441,
    completed: 0x6fa8d4,
    component: 0x8fbf6f,
}

const CATEGORY_TEXT_COLORS: Record<InventoryCategory, string> = {
    artifact: "#e5b662",
    completed: "#8fc0e8",
    component: "#a6d08a",
}

/** Matches the Item drag threshold so a press needs real movement to become a drag. */
const DRAG_THRESHOLD = 32

const CATEGORY_LABELS: Record<InventoryCategory, string> = {
    artifact: "Artefato",
    completed: "Completo",
    component: "Componente",
}

/** Header legend entry for a category; the bullet doubles as its colour mark. */
function legendLabel(category: InventoryCategory): string {
    return `\u2022 ${CATEGORY_LABELS[category]}`
}

export class InventoryBag {
    private readonly lid=new ChestAnimation()
    private theme:ArenaTheme
    private anchor: ReturnType<typeof chestLayout>
    private readonly scene: Game
    private readonly inventory: ItemInventory
    private readonly metrics: GridMetrics = {
        slotSize: SLOT_SIZE,
        gap: SLOT_GAP,
        maxColumns: MAX_COLUMNS,
        maxRows: MAX_ROWS,
    }

    private readonly bag: Phaser.GameObjects.Image
    private readonly badge: Phaser.GameObjects.Text
    private readonly blocker: Phaser.GameObjects.Rectangle
    private readonly panel: Phaser.GameObjects.Container
    private readonly panelGraphics: Phaser.GameObjects.Graphics
    private readonly titleText: Phaser.GameObjects.Text
    private readonly closeText: Phaser.GameObjects.Text
    private readonly emptyText: Phaser.GameObjects.Text
    private readonly content: Phaser.GameObjects.Container
    private readonly contentGraphics: Phaser.GameObjects.Graphics
    // Outline of the slot targeted by a recipe preview. One persistent object,
    // redrawn only when the target changes and masked with the rest of the content.
    private readonly highlightGraphics: Phaser.GameObjects.Graphics
    private highlighted?: Item
    // Item drag in progress, whatever its origin (bag slot or a creature), with the
    // pointer driving it: it owns the tooltip until the gesture ends.
    private activeDrag?: { item: Item; pointer: Phaser.Input.Pointer }
    private readonly categoryLabels: Phaser.GameObjects.Text[] = []
    private readonly scrollTrack: Phaser.GameObjects.Rectangle
    private readonly scrollThumb: Phaser.GameObjects.Rectangle
    // Phaser captures the hit area when `setInteractive` runs, so both resizable
    // rectangles keep their own geoms in sync with their size.
    private readonly blockerHitArea: Phaser.Geom.Rectangle
    private readonly thumbHitArea: Phaser.Geom.Rectangle
    private readonly maskShape: Phaser.GameObjects.Graphics
    private readonly contentMask: Phaser.Display.Masks.GeometryMask

    private layout: BagContentLayout
    private scroll = 0
    private panelWidth = 0
    private panelHeight = 0
    private viewportHeight = SLOT_SIZE

    private opened = false
    private pressed = false
    private dragged = false
    private draggingSprite?: Phaser.GameObjects.GameObject
    private lastDragY = 0
    private disposed = false

    /**
     * Items on their way into the bag, drawn as transient copies. While an item is
     * here the grid skips it, so it never appears twice during the flight.
     */
    private readonly flying = new Map<Item, { image: Phaser.GameObjects.Image; x: number; y: number; elapsed: number }>()

    private readonly onInventoryChange = () => this.refresh()
    private readonly onDeposit = (deposit: InventoryDeposit) => this.flyToBag(deposit.item, deposit.from)
    private readonly onScenePointerUp = () => this.handlePointerUp()
    // Leaving the canvas mid-drag sends no further `drag`: drop the recipe now.
    private readonly onGameOut = () => this.activeDrag?.item.dropMergePreview()
    private readonly onSceneDragStart = (_pointer: Phaser.Input.Pointer, gameObject: Phaser.GameObjects.GameObject) => {
        this.dragged = true
        this.draggingSprite = gameObject

        for (const item of this.inventory) {
            if (item.sprite !== gameObject) continue

            // The dragged item must escape the scroll window to reach creatures.
            item.sprite.clearMask()
            break
        }
    }
    private readonly onSceneDragEnd = () => {
        this.draggingSprite = undefined
        this.refresh()
    }
    private readonly onWheel = (pointer: Phaser.Input.Pointer, _objects: unknown, _deltaX: number, deltaY: number) => {
        if (!this.opened) return
        if (!this.containsContentWindow(pointer.worldX, pointer.worldY)) return

        this.scrollBy(deltaY > 0 ? WHEEL_STEP : -WHEEL_STEP)
    }

    constructor(scene: Game, inventory: ItemInventory) {
        this.scene = scene
        this.inventory = inventory
        this.layout = bagContentLayout({ artifact: 0, completed: 0, component: 0 }, this.metrics)

        this.theme=resolveTheme(scene.appearance ?? scene.arenaDebug.appearance)
        const chest=this.theme.interactives.chest
        this.anchor=chestLayout(this.region(),chest)
        const anchor=this.anchor.center

        this.bag = scene.add
            .image(anchor.x, anchor.y, this.theme.id,chest.active[0])
            .setPipeline("Light2D")
            .setDisplaySize(chest.size,chest.size)
            .setDepth(BAG_DEPTH)
            .setInteractive({ useHandCursor: true })

        this.badge = scene.add
            .text(this.anchor.badge.x, this.anchor.badge.y, "", {
                fontSize: "19px",
                fontStyle:'bold',
                fontFamily: "Arial",
                color: "#2a1e10",
                backgroundColor: "#ffd98a",
                padding: { left: 5, right: 5, top: 1, bottom: 1 },
            })
            .setOrigin(0.5)
            .setDepth(BAG_BADGE_DEPTH)

        // Invisible surface that owns the pointer over the open panel: it is the
        // scroll gesture target for touch and keeps creatures behind the panel out
        // of the way while it is visible.
        this.blockerHitArea = new Phaser.Geom.Rectangle(0, 0, 1, 1)
        this.blocker = scene.add
            .rectangle(0, 0, 1, 1, 0x000000, 0)
            .setOrigin(0, 0)
            .setDepth(PANEL_BLOCKER_DEPTH)
            .setInteractive({ hitArea: this.blockerHitArea, hitAreaCallback: Phaser.Geom.Rectangle.Contains })

        this.panel = scene.add.container(0, 0).setDepth(PANEL_DEPTH).setVisible(false)
        this.panelGraphics = scene.add.graphics()
        this.content = scene.add.container(0, 0)
        this.contentGraphics = scene.add.graphics()
        this.highlightGraphics = scene.add.graphics()

        this.titleText = scene.add.text(PANEL_PADDING, PANEL_PADDING, "Bolsa", {
            fontSize: "15px",
            fontFamily: "Arial",
            color: TEXT_COLOR,
        })
        this.closeText = scene.add
            .text(0, PANEL_PADDING - 2, "X", {
                fontSize: "16px",
                fontFamily: "Arial",
                color: MUTED_COLOR,
            })
            .setOrigin(1, 0)
            .setInteractive({ useHandCursor: true })

        this.emptyText = scene.add
            .text(0, 0, "A bolsa está vazia", {
                fontSize: "13px",
                fontFamily: "Arial",
                color: MUTED_COLOR,
            })
            .setOrigin(0.5)

        for (const category of INVENTORY_CATEGORIES) {
            this.categoryLabels.push(
                scene.add
                    .text(0, 0, legendLabel(category), {
                        fontSize: `${LEGEND_FONT_SIZE}px`,
                        fontFamily: "Arial",
                        color: CATEGORY_TEXT_COLORS[category],
                    })
                    .setOrigin(0, 0)
            )
        }

        this.content.add([this.contentGraphics, this.highlightGraphics])
        this.panel.add([this.panelGraphics, this.titleText, this.closeText, this.emptyText, this.content, ...this.categoryLabels])

        this.scrollTrack = scene.add.rectangle(0, 0, SCROLLBAR_WIDTH, 1, SCROLLBAR_TRACK, 0.7).setOrigin(0, 0).setDepth(PANEL_UI_DEPTH)
        this.thumbHitArea = new Phaser.Geom.Rectangle(0, 0, SCROLLBAR_WIDTH, 1)
        this.scrollThumb = scene.add
            .rectangle(0, 0, SCROLLBAR_WIDTH, 1, SCROLLBAR_THUMB, 1)
            .setOrigin(0, 0)
            .setDepth(PANEL_UI_DEPTH + 1)
            .setInteractive({ hitArea: this.thumbHitArea, hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true })

        // Mask for the scroll window: the panel chrome stays unmasked while the
        // content container and every item placed in a slot are clipped to it.
        this.maskShape = scene.make.graphics({ x: 0, y: 0 }, false)
        this.contentMask = this.maskShape.createGeometryMask()
        this.content.setMask(this.contentMask)

        this.installInput()
        this.layoutPanel()
        this.refresh()

        EventBus.on("inventory-change", this.onInventoryChange)
        EventBus.on("inventory-deposit", this.onDeposit)
    }

    applyTheme(theme: ArenaTheme) {
        this.theme = theme
        this.bag.setTexture(theme.id, theme.interactives.chest.active[this.lid.index])
        this.reposition()
    }

    animate(delta: number) {
        // A shared visual clock keeps at least one open frame before arrival, even after a long frame.
        const step = Math.min(delta * this.scene.tweens.timeScale, FLY_DURATION / 3)
        this.lid.tick(step, this.opened, this.flying.size > 0)
        const frame = this.theme.interactives.chest.active[this.lid.index]
        if (this.bag.frame.name !== frame) this.bag.setFrame(frame)
        if (!this.flying.size) return

        const { mouth } = this.anchor
        for (const [item, flight] of this.flying) {
            flight.elapsed = Math.min(FLY_DURATION, flight.elapsed + step)
            const t = (flight.elapsed / FLY_DURATION) ** 3
            flight.image.setPosition(flight.x + (mouth.x - flight.x) * t, flight.y + (mouth.y - flight.y) * t)
            if (flight.elapsed === FLY_DURATION) this.landItem(item, flight.image)
        }
    }

    /** Playable map area: the bag is anchored to its top-right corner. */
    private region(): Rect {
        const bounds = this.scene.background.getBounds()
        return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }
    }

    private viewport(): Rect {
        const cam=this.scene.cameras.main
        const zoom=cam.zoom || 1
        const width=cam.width/zoom,height=cam.height/zoom
        return {x:(cam.scrollX || 0)+(cam.width-width)/2,y:(cam.scrollY || 0)+(cam.height-height)/2,width,height}
    }

    private contentWidth(): number {
        return Math.max(this.layout.gridWidth, MIN_CONTENT_WIDTH, this.legendWidth())
    }

    /** Width the one-line category legend needs so no label is ever clipped. */
    private legendWidth(): number {
        const text = this.categoryLabels.reduce((total, label) => total + label.width, 0)
        const gaps = Math.max(0, this.categoryLabels.length - 1) * LEGEND_GAP

        return text + gaps
    }

    /** Panel-local rect of the scroll window. */
    private contentWindow(): Rect {
        return { x: PANEL_PADDING, y: PANEL_PADDING + HEADER_HEIGHT, width: this.contentWidth(), height: this.viewportHeight }
    }

    private containsContentWindow(x: number, y: number): boolean {
        const window = this.contentWindow()
        const rect = { x: this.panel.x + window.x, y: this.panel.y + window.y, width: window.width, height: window.height }

        return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
    }

    /**
     * World position of the content's top-left corner. `content` lives inside the
     * panel container, so its own position is panel-local; sprites placed in slots
     * and pointer hit tests need the world position instead.
     */
    private contentOrigin(): { x: number; y: number } {
        return { x: this.panel.x + this.content.x, y: this.panel.y + this.content.y }
    }

    private panelRect(): Rect {
        return { x: this.panel.x, y: this.panel.y, width: this.panelWidth, height: this.panelHeight }
    }

    private installInput() {
        this.scene.input.dragDistanceThreshold = DRAG_THRESHOLD

        this.bag.on("pointerover", () => this.bag.setTint(0xffe9b0))
        this.bag.on("pointerout", () => this.bag.clearTint())
        this.bag.on("pointerdown", () => {
            if (this.scene.state !== "idle") return

            this.pressed = true
            this.dragged = false
        })

        this.closeText.on("pointerdown", () => this.close())

        // Dragging the panel surface (never an item drawn on top of it) scrolls.
        this.scene.input.setDraggable(this.blocker)
        this.blocker.on("dragstart", (pointer: Phaser.Input.Pointer) => {
            this.lastDragY = pointer.worldY
        })
        this.blocker.on("drag", (pointer: Phaser.Input.Pointer) => {
            this.scrollBy(this.lastDragY - pointer.worldY)
            this.lastDragY = pointer.worldY
        })
        this.blocker.disableInteractive()

        this.scene.input.setDraggable(this.scrollThumb)
        this.scrollThumb.on("pointerover", () => this.scrollThumb.setFillStyle(SCROLLBAR_THUMB_HOVER, 1))
        this.scrollThumb.on("pointerout", () => this.scrollThumb.setFillStyle(SCROLLBAR_THUMB, 1))
        this.scrollThumb.on("drag", (pointer: Phaser.Input.Pointer) => this.scrollToThumb(pointer.worldY))

        this.scene.input.on("pointerup", this.onScenePointerUp)
        this.scene.input.on("dragstart", this.onSceneDragStart)
        this.scene.input.on("dragend", this.onSceneDragEnd)
        this.scene.input.on("wheel", this.onWheel)
        this.scene.input.on("gameout", this.onGameOut)
    }

    private handlePointerUp() {
        if (!this.pressed) return

        this.pressed = false
        if (!this.dragged) this.toggle()
    }

    toggle() {
        if (this.opened) this.close()
        else this.open()
    }

    open() {
        if (this.opened || this.disposed) return

        this.opened = true
        this.scroll = 0
        this.panel.setVisible(true)
        this.blocker.setInteractive()
        this.refresh()
    }

    close() {
        if (!this.opened) return

        this.opened = false
        this.highlightSlot(undefined)
        // Closing (e.g. entering combat) never leaves the dragged item's recipe behind.
        this.activeDrag?.item.dropMergePreview()
        this.panel.setVisible(false)
        this.blocker.disableInteractive()
        this.scrollTrack.setVisible(false)
        this.scrollThumb.setVisible(false)
        this.refresh()
    }

    /** True while the bag icon or the open panel owns the given world point. */
    blocksPoint(x: number, y: number): boolean {
        if (this.disposed) return false

        const half = this.bag.displayWidth / 2
        if (x >= this.bag.x - half && x <= this.bag.x + half && y >= this.bag.y - half && y <= this.bag.y + half) return true
        if (!this.opened) return false

        const rect = this.panelRect()
        return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
    }

    /**
     * Called by `Item` when a drag ends. Re-applies the presentation that matches
     * where the item landed: a backpack slot while it is still held, otherwise the
     * world layer used by equipped items.
     */
    presentItem(item: Item) {
        if (this.disposed) return

        if (!this.inventory.has(item)) {
            item.moveToWorldLayer()
            return
        }

        this.refresh()
    }

    /**
     * Visible spot where items without a physical source (rewards, the anvil) show up
     * before flying into the bag.
     */
    deliveryPoint(): { x: number; y: number } {
        const region = this.region()

        return { x: region.x + region.width / 2, y: region.y + region.height / 2 }
    }

    /**
     * Flies a transient copy of the item from `from` into the bag icon. The item's own
     * sprite stays stored (and out of the grid) until the copy lands, so an item is
     * never rendered twice and a second deposit while it flies is ignored.
     */
    flyToBag(item: Item, from: { x: number; y: number }) {
        if (this.disposed || this.flying.has(item)) return

        item.store()

        const image = this.scene.add
            .image(from.x, from.y, item.sprite.texture.key)
            .setDepth(ITEM_FLY_DEPTH)

        this.flying.set(item, { image, x: from.x, y: from.y, elapsed: 0 })
    }

    private landItem(item: Item, image: Phaser.GameObjects.Image) {
        this.lid.land()
        image.destroy()
        this.flying.delete(item)

        if (this.disposed) return

        this.refresh()
    }

    /** Drops every in-flight copy, used when the run is reset and on teardown. */
    cancelFlights() {
        this.lid.cancel()
        for (const { image } of this.flying.values()) image.destroy()

        this.flying.clear()
    }

    /** True while the item is either being dragged or still flying into the bag. */
    private isPending(item: Item): boolean {
        return item.sprite === this.draggingSprite || this.flying.has(item)
    }

    /**
     * Called by `Item` when an item was dropped and not equipped. Reorders the
     * item when the drop happened on a slot of its own category.
     */
    handleSlotDrop(item: Item, pointer: Phaser.Input.Pointer) {
        const target = this.cellUnderPointer(pointer.worldX, pointer.worldY)
        if (!target) return
        if (target.category !== this.inventory.categoryOf(item)) return

        // The new order is persisted right away so a reload keeps it.
        if (this.inventory.reorder(item.id, target.index)) this.scene.saveProgress()
    }

    /**
     * Occupied cell under a world point, only inside the visible scroll window:
     * rows scrolled out of view never resolve, even behind the panel header.
     */
    private cellUnderPointer(worldX: number, worldY: number): { category: InventoryCategory; index: number } | undefined {
        if (this.disposed || !this.opened) return undefined
        if (!this.containsContentWindow(worldX, worldY)) return undefined

        const origin = this.contentOrigin()
        const cell = cellAt(worldX - origin.x, worldY - origin.y, this.layout, this.metrics)
        if (!cell) return undefined

        return categoryIndexAt(this.layout, cell.row, cell.column)
    }

    /**
     * Item shown in the visible slot under a world point. The dragged item and
     * items still flying into the bag are never a target.
     */
    slotAt(worldX: number, worldY: number): { item: Item; category: InventoryCategory; index: number } | undefined {
        const target = this.cellUnderPointer(worldX, worldY)
        if (!target) return undefined

        const item = this.inventory.snapshot()[target.category][target.index]
        if (!item || this.isPending(item)) return undefined

        return { item, ...target }
    }

    /** Outlines the slot holding `item`, or clears the outline when `undefined`. */
    highlightSlot(item: Item | undefined) {
        if (this.disposed) return

        this.highlighted = item
        this.drawHighlight()
    }

    private drawHighlight() {
        this.highlightGraphics.clear()

        const rect = this.highlighted && this.opened ? this.cellRectOf(this.highlighted) : undefined
        if (!rect) return

        this.highlightGraphics.lineStyle(2, SLOT_HIGHLIGHT, 1).strokeRoundedRect(rect.x, rect.y, rect.width, rect.height, 6)
    }

    /** Content-local rect of the cell holding `item` in the current layout. */
    private cellRectOf(item: Item): Rect | undefined {
        const groups = this.inventory.snapshot()
        const layout = this.layout

        for (const run of layout.runs) {
            const index = groups[run.category].indexOf(item)
            if (index < 0) continue

            const row = run.startRow + Math.floor(index / layout.columns)
            return cellRect(index % layout.columns, layout.rowTops[row], { x: 0, y: 0 }, this.metrics)
        }

        return undefined
    }

    /** Called by `Item` when it starts being dragged, from the bag or from a creature. */
    beginItemDrag(item: Item, pointer: Phaser.Input.Pointer) {
        if (this.disposed) return

        this.activeDrag = { item, pointer }
    }

    /** Called by `Item` when its drag ends, is canceled or its sprite is destroyed. */
    endItemDrag(item: Item) {
        if (this.activeDrag?.item === item) this.activeDrag = undefined
    }

    /** True while an item drag owns the pointer and the tooltip. */
    isDraggingItem(): boolean {
        return !this.disposed && this.activeDrag !== undefined
    }

    /** Re-resolves the recipe preview of the dragged item after the grid moved under it. */
    private refreshDraggedItem() {
        if (!this.activeDrag) return

        this.activeDrag.item.refreshDragFeedback(this.activeDrag.pointer)
    }

    /** Recomputes the grid for the current inventory and redraws the panel. */
    refresh() {
        if (this.disposed) return

        this.updateBadge()

        const groups = this.inventory.snapshot()

        if (!this.opened) {
            this.storeItems(groups)
            return
        }

        this.layout = bagContentLayout(
            {
                artifact: groups.artifact.length,
                completed: groups.completed.length,
                component: groups.component.length,
            },
            this.metrics
        )
        this.scroll = clampScroll(this.scroll, this.layout.scrollRange)

        this.layoutPanel()
        this.drawPanel()
        this.drawContent()
        this.placeItems(groups)
        this.drawHighlight()
        this.updateScrollbar()
    }

    /** Sizes the panel from the current grid, then repositions it and its mask. */
    private layoutPanel() {
        this.viewportHeight = this.layout.rows === 0 ? SLOT_SIZE : this.layout.viewportHeight
        this.panelWidth = PANEL_PADDING * 2 + this.contentWidth() + SCROLLBAR_GUTTER
        this.panelHeight = PANEL_PADDING * 2 + HEADER_HEIGHT + this.viewportHeight

        this.reposition()
        this.updateMask()
    }

    /** Places the icon, the panel, the scroll surface and the scrollbar. */
    reframe(){ if(this.opened)this.refresh();else this.layoutPanel() }

    private reposition() {
        this.anchor=chestLayout(this.region(),this.theme.interactives.chest)
        const anchor=this.anchor.center

        this.bag.setPosition(anchor.x, anchor.y)
        this.badge.setPosition(this.anchor.badge.x,this.anchor.badge.y)

        const position = attachedPanelPosition(
            anchor,
            this.anchor.size,
            this.viewport(),
            { width: this.panelWidth, height: this.panelHeight },
            PANEL_GAP,
            VIEWPORT_MARGIN
        )

        const window = this.contentWindow()

        this.panel.setPosition(position.x, position.y)
        this.blocker.setPosition(position.x, position.y)
        this.blocker.setSize(this.panelWidth, this.panelHeight)
        this.blockerHitArea.setSize(this.panelWidth, this.panelHeight)
        this.titleText.setPosition(PANEL_PADDING, PANEL_PADDING)
        this.closeText.setPosition(this.panelWidth - PANEL_PADDING, PANEL_PADDING - 2)
        this.emptyText.setPosition(PANEL_PADDING + window.width / 2, window.y + window.height / 2)

        let legendX = PANEL_PADDING
        for (const label of this.categoryLabels) {
            label.setPosition(legendX, PANEL_PADDING + TITLE_ROW_HEIGHT)
            legendX += label.width + LEGEND_GAP
        }
        // Unlike content, track and thumb live on the world display list.
        this.scrollTrack
            .setPosition(this.panel.x + this.panelWidth - PANEL_PADDING - SCROLLBAR_WIDTH + 2, this.panel.y + window.y)
            .setSize(SCROLLBAR_WIDTH, window.height)
        // `content` is a child of `panel`: its position is panel-local.
        this.content.setPosition(window.x, window.y - this.scroll)
    }

    private updateMask() {
        const window = this.contentWindow()

        this.maskShape.clear()
        this.maskShape.fillStyle(0xffffff, 1)
        this.maskShape.fillRect(this.panel.x + window.x, this.panel.y + window.y, window.width, window.height)
    }

    private drawPanel() {
        const graphics = this.panelGraphics
        const headerBottom = PANEL_PADDING + HEADER_HEIGHT - 4

        graphics.clear()
        graphics.fillStyle(PANEL_FILL, 0.94).fillRoundedRect(0, 0, this.panelWidth, this.panelHeight, PANEL_RADIUS)
        graphics.lineStyle(2, PANEL_BORDER, 0.9).strokeRoundedRect(0, 0, this.panelWidth, this.panelHeight, PANEL_RADIUS)
        graphics.lineStyle(1, DIVIDER_COLOR, 0.5).lineBetween(PANEL_PADDING, headerBottom, this.panelWidth - PANEL_PADDING, headerBottom)

        this.emptyText.setVisible(this.layout.rows === 0)
    }

    /** Draws the slots and the thin category separators in content-local coordinates. */
    private drawContent() {
        const graphics = this.contentGraphics
        const layout = this.layout

        graphics.clear()
        if (layout.rows === 0) return

        for (const run of layout.runs) {
            for (let local = 0; local < run.rows; local++) {
                const rowTop = layout.rowTops[run.startRow + local]

                for (let column = 0; column < layout.columns; column++) {
                    const index = local * layout.columns + column
                    const rect = cellRect(column, rowTop, { x: 0, y: 0 }, this.metrics)

                    graphics.fillStyle(SLOT_FILL, 0.9).fillRoundedRect(rect.x, rect.y, rect.width, rect.height, 6)
                    graphics.lineStyle(1, SLOT_BORDER, index < run.count ? 0.8 : 0.35).strokeRoundedRect(rect.x, rect.y, rect.width, rect.height, 6)
                }
            }
        }

        // A category is set apart by a thin line drawn inside the regular row gap,
        // so grouping items never widens the spacing between two rows.
        layout.dividerTops.forEach((top, index) => {
            const run = layout.runs[index + 1]

            graphics.lineStyle(1, CATEGORY_LINE_COLORS[run.category], 0.6).lineBetween(0, top, this.contentWidth(), top)
        })
    }

    /** Places every held item on its cell, storing the ones outside the window. */
    private placeItems(groups: Record<InventoryCategory, Item[]>) {
        const placed = new Set<Item>()
        const layout = this.layout
        const origin = this.contentOrigin()

        if (this.opened) {
            for (const run of layout.runs) {
                groups[run.category].forEach((item, index) => {
                    placed.add(item)
                    if (this.isPending(item)) return

                    const row = run.startRow + Math.floor(index / layout.columns)
                    const column = index % layout.columns
                    const rect = cellRect(column, layout.rowTops[row], { x: 0, y: 0 }, this.metrics)

                    // Cells scrolled out of the window stay hidden so they can never
                    // be hovered or used as a drop target.
                    if (rect.y + rect.height <= this.scroll || rect.y >= this.scroll + this.viewportHeight) {
                        item.store()
                        return
                    }

                    const top = origin.y + this.scroll
                    item.showInSlot(origin.x + rect.x + rect.width / 2, origin.y + rect.y + rect.height / 2, ITEM_SLOT_DEPTH, top, top + this.viewportHeight)
                    item.sprite.setMask(this.contentMask)
                })
            }
        }

        for (const category of INVENTORY_CATEGORIES) {
            for (const item of groups[category]) {
                if (placed.has(item)) continue

                item.store()
            }
        }
    }

    private storeItems(groups: Record<InventoryCategory, Item[]>) {
        for (const category of INVENTORY_CATEGORIES) {
            for (const item of groups[category]) {
                if (this.isPending(item)) continue

                item.store()
            }
        }
    }

    private updateScrollbar() {
        const geometry = this.opened ? this.scrollGeometry() : undefined

        if (!geometry) {
            this.scrollTrack.setVisible(false)
            this.scrollThumb.setVisible(false)
            return
        }

        this.scrollTrack.setVisible(true)
        this.scrollThumb.setVisible(true).setSize(geometry.thumb.width, geometry.thumb.height).setPosition(geometry.thumb.x, geometry.thumb.y)
        this.thumbHitArea.setSize(geometry.thumb.width, geometry.thumb.height)
    }

    private scrollGeometry(): ScrollbarGeometry | undefined {
        const track = { x: this.scrollTrack.x, y: this.scrollTrack.y, width: SCROLLBAR_WIDTH, height: this.viewportHeight }

        return scrollbarGeometry(track, this.layout.contentHeight, this.viewportHeight, this.scroll)
    }

    /** Scrolls by a pixel delta, clamped to the content. */
    scrollBy(delta: number) {
        if (this.layout.scrollRange <= 0) return

        const next = clampScroll(this.scroll + delta, this.layout.scrollRange)
        if (next === this.scroll) return

        this.scroll = next
        this.applyScroll()
    }

    private scrollToThumb(pointerY: number) {
        const geometry = this.scrollGeometry()
        if (!geometry) return

        const next = clampScroll(scrollOffsetFromThumb(pointerY - geometry.thumb.height / 2, geometry, this.layout.scrollRange), this.layout.scrollRange)
        if (next === this.scroll) return

        this.scroll = next
        this.applyScroll()
    }

    /** Moves the content container and the slotted items to the current offset. */
    private applyScroll() {
        const window = this.contentWindow()
        this.content.setPosition(window.x, window.y - this.scroll)

        this.placeItems(this.inventory.snapshot())
        this.updateScrollbar()
        this.refreshDraggedItem()
    }

    private updateBadge() {
        const total = this.inventory.size
        this.badge.setText(String(total)).setPosition(this.anchor.badge.x,this.anchor.badge.y)
        this.badge.setVisible(total > 0)
    }

    dispose() {
        if (this.disposed) return

        this.disposed = true
        EventBus.off("inventory-change", this.onInventoryChange)
        EventBus.off("inventory-deposit", this.onDeposit)
        this.scene.input.off("pointerup", this.onScenePointerUp)
        this.scene.input.off("dragstart", this.onSceneDragStart)
        this.scene.input.off("dragend", this.onSceneDragEnd)
        this.scene.input.off("wheel", this.onWheel)
        this.scene.input.off("gameout", this.onGameOut)
        this.activeDrag = undefined

        this.cancelFlights()
        this.highlighted = undefined

        for (const item of this.inventory) {
            item.sprite.clearMask()
        }

        this.content.clearMask()
        this.contentMask.destroy()
        this.maskShape.destroy()

        this.bag.destroy()
        this.badge.destroy()
        this.blocker.destroy()
        this.scrollTrack.destroy()
        this.scrollThumb.destroy()
        this.panel.destroy(true)
    }
}
