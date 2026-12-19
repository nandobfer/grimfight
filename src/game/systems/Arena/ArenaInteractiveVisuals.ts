import type { Game } from "../../scenes/Game"
import { NpcGlow } from "../../fx/NpcGlow"
import { perimeter } from "./ArenaAnchors"
import { resolveTheme } from "./ArenaThemeRegistry"
import type { ArenaTheme } from "./ArenaTheme"

/** Each animation uses the same untrimmed canvas, pivot and input rectangle. */
export abstract class ArenaEstablishment extends Phaser.GameObjects.Image {
    declare scene: Game
    readonly npcGlow: NpcGlow
    private hovering = false
    private dragging = false
    private gesture = 0
    private clock = 0
    private theme: ArenaTheme
    private readonly role: "shop" | "tavern"
    constructor(scene: Game, role: "shop" | "tavern", toggle: () => void) {
        const { x, y } = perimeter(scene.arena)[role]
        const theme = resolveTheme(scene.appearance ?? scene.arenaDebug.appearance)
        super(scene, x, y, theme.id, theme.interactives[role].idle[0])
        this.theme = theme
        this.role = role
        scene.add.existing(this)
        this.setPipeline("Light2D")
        this.setScale(0.5)
        this.npcGlow = new NpcGlow(this, role === "shop" ? 0xffdf5c : 0xff9c42)
        this.setInteractive({ useHandCursor: true, dropZone: true })
        this.on("pointerover", () => this.onHoverGlow())
        this.on("pointerout", () => this.onHoverGlow(false))
        this.on("pointerup", (pointer: Phaser.Input.Pointer) => {
            if (scene.state !== "idle") return
            const start = scene.camera.getWorldPoint(pointer.downX, pointer.downY)
            if (this.dragging || !this.getBounds().contains(start.x, start.y)) return
            this.greet()
            toggle()
        })
    }
    greet() {
        this.gesture = 500
    }
    protected get labelY() {
        const p = this.theme.interactives[this.role]
        return this.y - p.pivot.y + p.labelY
    }
    private get currentFrame() {
        const p = this.theme.interactives[this.role]
        const frames = this.hovering || this.dragging || this.gesture > 0 ? p.active : p.idle
        return frames[Math.floor(this.clock / 160) % frames.length]
    }
    applyTheme(theme: ArenaTheme) {
        this.theme = theme
        this.setTexture(theme.id, this.currentFrame)
        this.positionLabel(this.labelY)
    }
    protected abstract positionLabel(y: number): void
    animate(delta: number, speed: number) {
        this.gesture = Math.max(0, this.gesture - delta)
        this.clock += delta * (this.gesture || this.hovering || this.dragging ? 1 : speed)
        const frame = this.currentFrame
        if (this.frame.name !== frame) this.setFrame(frame)
    }
    onHoverGlow(active = true) {
        this.hovering = active
        if (!this.dragging) this.npcGlow.hover(active)
    }
    onCharacterDragGlow(active = true) {
        this.dragging = active
        this.npcGlow.drag(active)
        if (!active && this.hovering) this.npcGlow.hover()
    }
}
