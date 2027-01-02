// src/game/grid/Grid.ts
import { canvasToClient } from "../systems/Arena/ArenaProjection"
import Phaser from "phaser"
import { Game } from "../scenes/Game"
import { Character } from "../creature/character/Character"
import { formationFor } from "../creature/character/BeastPlacement"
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

export type PreferredPosition = "front" | "middle" | "back"
export class Grid {
    private scene: Game
    private left!: number
    private top!: number
    private width!: number
    private height!: number
    cellW!: number
    cellH!: number
    cols!: number
    rows!: number
    private hi!: Phaser.GameObjects.Rectangle
    private zones!: Phaser.GameObjects.Graphics
    private depthOverArena: number

    private overlay!: Phaser.GameObjects.Graphics
    private allowedRowStart!: number
    private characterCountText!: Phaser.GameObjects.Text
    private characterCountLabel!: CharacterCountLabel
    private readonly characterCountColors: CharacterCountColors = {
        available: convertColorToString(RarityColors.uncommon),
        full: "#ffffff",
    }

    constructor(scene: Game, arena: Phaser.GameObjects.Image) {
        this.scene = scene
        this.depthOverArena = 1
        const g = scene.arena.grid
        Object.assign(this, g)
        this.width = g.cellW * g.cols
        this.height = g.cellH * g.rows
        this.zones = scene.add
            .graphics()
            .setDepth(arena.depth + 1)
            .setVisible(false)
        for (let row = 0; row < g.rows; row++)
            for (let col = 0; col < g.cols; col++) {
                const { x, y } = this.cellToTopLeft(col, row)
                this.zones.fillStyle(row < g.allowedRowStart ? 0xff5544 : 0x4ddaff, 0.24).fillRect(x + 2, y + 2, g.cellW - 4, g.cellH - 4)
            }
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

        this.redrawOverlay()

        // Character count text - positioned at arena center
        const centerX = this.left + this.width / 2
        const above = scene.arena.definition.counter === 'above'
        const centerY = above ? this.top - 55 : this.top + this.height / 2
        this.characterCountText = scene.add
            .text(centerX, centerY, "", {
                fontSize: above ? "36px" : "64px",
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

    private redrawOverlay(eligible?: (col:number,row:number)=>boolean) {
        this.overlay.clear()
        this.overlay.fillStyle(0xfff2a6, 0.12)
        this.overlay.lineStyle(1, 0xffffff, 0.2)

        const inset = 10
        const w = this.cellW - inset
        const h = this.cellH - inset

        for (let row = this.allowedRowStart; row < this.rows; row++) {
            for (let col = 0; col < this.cols; col++) {
                if(eligible&&!eligible(col,row))continue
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
        const { game, scale } = this.scene
        return canvasToClient(pointer, game.canvas.getBoundingClientRect(), scale.width, scale.height)
    }

    worldToReact(x: number, y: number) {
        const { game, scale, cameras } = this.scene
        const cam = cameras.main
        const point = { x: (x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2, y: (y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2 }
        return canvasToClient(point, game.canvas.getBoundingClientRect(), scale.width, scale.height)
    }

    showZones(visible: boolean) {
        this.zones?.setVisible(visible)
    }

    /** Plain geometry consumed by the pure placement rules (cached: lookups run every frame). */
    geometry(): BoardGeometry {
        return this.scene.arena.grid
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
    planCharacterDrop(character: Pick<Character,"boardX"|"boardY"|"level">, wx: number, wy: number, fromBench = false): { plan: DropPlan; occupant?: Character } {
        const team = this.scene.playerTeam
        const geometry = this.geometry()
        const target = allowedCellAt(geometry, wx, wy)
        const found = target ? ((team.getCreatureInCell(target.col, target.row) ?? team.minions?.getCreatureInCell(target.col,target.row)) as Character | undefined) : undefined
        // PlayerTeam.reset redeploys the guard after confirmed character placements.
        const occupant = found && found !== character && !(fromBench && found.royalShadow) ? found : undefined
        if(fromBench && target && (occupant?.master || ("name" in character && character.name==="silvano" &&
            !formationFor(geometry,team.getChildren(true).filter(u=>!u.royalShadow&&u!==occupant&&(!occupant||u.master!==occupant)),target))))
            return {plan:{kind:"reject",reason:"board-full"}}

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
        for(const u of [character,other])if(u?.master)(u.master as Character).bond?.remember()
        for(const u of [character,other])u?.bond?.deploy()
        return true
    }

    hideDropOverlay() {
        this.overlay.setVisible(false)
        this.hideCharacterCount()
        // The drop that follows may change the board; the counter is recomputed on the next frame.
        this.scene.invalidateCharacterCount()
    }

    showDropOverlay(eligible?: (col:number,row:number)=>boolean) {
        this.redrawOverlay(eligible)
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
        return this.scene.arena.band(row, side)
    }
}
