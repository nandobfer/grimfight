// src/game/grid/Grid.ts
import Phaser from "phaser"
import { Game } from "../scenes/Game"
import { Character } from "../creature/character/Character"
import {
    allowedCellAt,
    BoardGeometry,
    cellToCenter as boardCellToCenter,
    confirmedCell,
    DropPlan,
    planDrop,
    worldToCell as boardWorldToCell,
} from "../creature/character/BoardPlacement"
import { convertColorToString, RarityColors } from "./RarityColors"
import { CharacterCountColors, CharacterCountLabel, characterCountView } from "../ui/characterCountView"

type Insets = { left: number; right: number; top: number; bottom: number }
export type PreferredPosition = "front" | "middle" | "back" // one of the 3 available rows. For enemies are the top 3, for player characters are the bottom 3

export class Grid {
    private scene: Game
    private arena: Phaser.GameObjects.Image
    private left!: number
    private top!: number
    private width!: number
    private height!: number
    cellW!: number
    cellH!: number
    cols!: number
    rows!: number
    private hi!: Phaser.GameObjects.Rectangle
    private insets: Insets
    private depthOverArena: number

    private overlay!: Phaser.GameObjects.Graphics
    private allowedRowStart!: number
    private characterCountText!: Phaser.GameObjects.Text
    private characterCountLabel!: CharacterCountLabel
    private readonly characterCountColors: CharacterCountColors = {
        available: convertColorToString(RarityColors.uncommon),
        full: "#ffffff",
    }
    private boardGeometry?: BoardGeometry

    constructor(scene: Game, arena: Phaser.GameObjects.Image) {
        this.scene = scene
        this.arena = arena

        this.insets = { left: 130, right: 132, top: 160, bottom: 122 }
        this.depthOverArena = 1

        // set geometry
        const b = arena.getBounds() // world-space rect accounting for scale/pos
        const innerW = arena.displayWidth - this.insets.left - this.insets.right
        const innerH = arena.displayHeight - this.insets.top - this.insets.bottom
        this.width = innerW
        this.height = innerH
        this.left = b.left + this.insets.left
        this.top = b.top + this.insets.top

        // derive cols/rows from desired cell
        const cell = Math.max(1, 64)
        this.cols = Math.max(1, Math.floor(innerW / cell))
        this.rows = Math.max(1, Math.floor(innerH / cell))

        // make cells fill the inner rect exactly
        this.cellW = innerW / this.cols
        this.cellH = innerH / this.rows

        // highlight rectangle
        this.hi = scene.add
            .rectangle(0, 0, this.cellW, this.cellH)
            .setStrokeStyle(2, 0xffffff, 0.95)
            .setFillStyle(0xfff6a0, 0.15)
            .setVisible(false)
            .setDepth(arena.depth + this.depthOverArena)

        // overlay (all valid droppable cells)
        this.overlay = scene.add
            .graphics()
            .setDepth(arena.depth + this.depthOverArena)
            .setVisible(false)

        // bottom 3 rows are valid
        this.allowedRowStart = Math.max(0, this.rows - 3)
        this.redrawOverlay()

        // Character count text - positioned at arena center
        const centerX = this.left + this.width / 2
        const centerY = this.top + this.height / 2
        this.characterCountText = scene.add
            .text(centerX, centerY, "", {
                fontSize: "64px",
                fontFamily: "Arial",
                color: "#00ff00",
                stroke: "#000000",
                strokeThickness: 4,
            })
            .setOrigin(0.5)
            .setDepth(arena.depth + this.depthOverArena + 1)
            .setVisible(false)
        this.characterCountLabel = new CharacterCountLabel(this.characterCountText)
    }

    private redrawOverlay() {
        this.overlay.clear()
        this.overlay.fillStyle(0xfff2a6, 0.12)
        this.overlay.lineStyle(1, 0xffffff, 0.2)

        const inset = 10
        const w = this.cellW - inset
        const h = this.cellH - inset

        for (let row = this.allowedRowStart; row < this.rows; row++) {
            for (let col = 0; col < this.cols; col++) {
                const { x, y } = this.cellToTopLeft(col, row)
                const rx = x + inset / 2
                const ry = y + inset / 2
                this.overlay.fillRect(rx, ry, w, h)
                this.overlay.strokeRect(rx, ry, w, h)
            }
        }
    }

    private cellToTopLeft(col: number, row: number) {
        const x = this.left + col * this.cellW
        const y = this.top + row * this.cellH
        return { x, y }
    }

    visibleCounterBounds() {
        return this.characterCountText.visible ? this.characterCountText.getBounds() : undefined
    }

    pointerToClient = (pointer: Phaser.Input.Pointer) => {
        const event = pointer.event as MouseEvent | TouchEvent
        const ev = "changedTouches" in event ? event.changedTouches[0] : event
        return { x: ev.clientX, y: ev.clientY }
    }

    worldToReact(x: number, y: number) {
        const rect = this.scene.game.canvas.getBoundingClientRect()
        const cam = this.scene.cameras.main
        const sx = (x - cam.scrollX) * cam.zoom
        const sy = (y - cam.scrollY) * cam.zoom
        return { x: rect.left + sx, y: rect.top + sy }
    }

    /** Plain geometry consumed by the pure placement rules (cached: lookups run every frame). */
    geometry(): BoardGeometry {
        if (!this.boardGeometry) {
            this.boardGeometry = {
                left: this.left,
                top: this.top,
                cellW: this.cellW,
                cellH: this.cellH,
                cols: this.cols,
                rows: this.rows,
                allowedRowStart: this.allowedRowStart,
            }
        }
        return this.boardGeometry
    }

    worldToCell(wx: number, wy: number) {
        return boardWorldToCell(this.geometry(), wx, wy)
    }

    cellToCenter(col: number, row: number) {
        return boardCellToCenter(this.geometry(), { col, row })
    }

    showHighlightAtWorld(wx: number, wy: number) {
        const cell = allowedCellAt(this.geometry(), wx, wy)
        if (!cell) {
            this.hi.setVisible(false)
            return null
        }
        const { x, y } = this.cellToCenter(cell.col, cell.row)
        this.hi.setPosition(x, y).setDisplaySize(this.cellW, this.cellH).setVisible(true)
        return cell
    }

    hideHighlight() {
        this.hi.setVisible(false)
    }

    /**
     * Decides a drop without touching the board. For units coming from the bench, capacity is
     * checked against the composition that would result (the board limit follows the highest
     * level, so replacing the top unit may lower it).
     */
    planCharacterDrop(character: Character, wx: number, wy: number, fromBench = false): { plan: DropPlan; occupant?: Character } {
        const team = this.scene.playerTeam
        const geometry = this.geometry()
        const target = allowedCellAt(geometry, wx, wy)
        const found = target ? (team.getCreatureInCell(target.col, target.row) as Character | undefined) : undefined
        const occupant = found && found !== character ? found : undefined

        const plan = planDrop({
            geometry,
            x: wx,
            y: wy,
            previousCell: fromBench ? null : confirmedCell(geometry, character.boardX, character.boardY),
            occupied: Boolean(occupant),
            fromBench,
            boardCount: team.countActive(),
            maxBoardIfAdded: fromBench ? team.maxBoardWith({ adding: character }) : this.scene.max_characters_in_board,
            maxBoardIfReplaced: fromBench ? team.maxBoardWith({ adding: character, removing: occupant }) : this.scene.max_characters_in_board,
        })

        return { plan, occupant }
    }

    /**
     * Board drags only: validates the drop first and only then touches the board, so a
     * rejected drop changes nothing. An occupied cell swaps with the dragged unit's confirmed
     * cell. Units coming from the bench enter through `PlayerTeam.enterFromBench`.
     */
    snapCharacter(character: Character, wx: number, wy: number) {
        const team = this.scene.playerTeam
        const geometry = this.geometry()
        const { plan, occupant: other } = this.planCharacterDrop(character, wx, wy)

        if (plan.kind === "reject" || plan.kind === "benchOccupant") return false

        if (plan.kind === "swap" && other) {
            // Indirect move: nothing else refreshes the displaced unit, so reapply its bonuses.
            team.placeAt(other, boardCellToCenter(geometry, plan.previousCell), { refreshStats: true })
        }

        team.placeAt(character, boardCellToCenter(geometry, plan.cell))
        return true
    }

    hideDropOverlay() {
        this.overlay.setVisible(false)
        this.hideCharacterCount()
        // The drop that follows may change the board; the counter is recomputed on the next frame.
        this.scene.invalidateCharacterCount()
    }

    showDropOverlay() {
        this.overlay.setVisible(true)
        this.updateCharacterCount()
    }

    /** Applies the counter for the current board; the text object is only touched when a field changes. */
    updateCharacterCount() {
        const view = characterCountView(
            {
                current: this.scene.playerTeam.countActive(),
                max: this.scene.max_characters_in_board,
                state: this.scene.state,
                overlayVisible: this.overlay.visible,
            },
            this.characterCountColors
        )
        this.characterCountLabel.apply(view)
    }

    hideCharacterCount() {
        this.characterCountLabel.hide()
    }

    getBandForRow(row: number, side: "player" | "enemy"): PreferredPosition | null {
        if (row < 0 || row >= this.rows) return null

        if (side === "player") {
            // bottom 3 rows
            const front = this.rows - 3 // closest to enemies
            const middle = this.rows - 2
            const back = this.rows - 1 // farthest from enemies
            if (row === front) return "front"
            if (row === middle) return "middle"
            if (row === back) return "back"
            return null
        } else {
            // top 3 rows
            const back = 0 // farthest from players
            const middle = 1
            const front = 2 // closest to players
            if (row === front) return "front"
            if (row === middle) return "middle"
            if (row === back) return "back"
            return null
        }
    }
}
