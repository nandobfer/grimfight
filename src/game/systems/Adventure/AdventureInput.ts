import type { Point, Rect } from "./AdventureTypes"
import type { AdventureEncounter } from "./AdventureEncounter"
import type { Interactive } from "./AdventureInteraction"
import { movement, project, unit } from "./AdventureProjection"
import { AdventureTouchInput, type Stick } from "./AdventureTouchInput"

export class AdventureInput {
    readonly touch = new AdventureTouchInput()
    stick = (stick: Stick) => {
        if (stick === "aim") this.raw = undefined
        else this.keys.clear()
    }
    interact = () => {
        if (this.encounter.phase === "playing") this.action ??= "key"
    }
    private keys = new Set<string>()
    private raw?: Point
    private action?: "key" | Point
    private pending?: Interactive
    expected?: Interactive
    targetAt?: (point: Point) => Interactive | undefined
    worldPoint(e: MouseEvent) {
        return this.view && project({ x: e.clientX, y: e.clientY }, this.canvas.getBoundingClientRect(), this.view)
    }
    tap(target: Interactive, point?: Point) {
        if (this.action || this.encounter.phase !== "playing") return
        this.pending = target
        this.action = point ?? "key"
    }
    cancelTap() {
        if (this.pending) this.action = undefined
        this.pending = undefined
    }
    private view?: Rect
    private sequence = 0
    private abort = new AbortController()
    cursor?: Point
    navigate?: (event: KeyboardEvent) => boolean
    constructor(
        private canvas: HTMLCanvasElement,
        private encounter: AdventureEncounter,
        toggle: () => void,
        restart: () => void,
        onBlur?: () => void,
        bag?: () => void,
        debugging?: () => boolean,
    ) {
        const { signal } = this.abort
        window.addEventListener("resize", () => this.clear(), { signal })
        window.addEventListener("orientationchange", () => this.clear(), { signal })
        window.addEventListener(
            "keydown",
            (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
                if (e.code === "Tab" && e.target !== canvas && e.target instanceof Element && e.target.matches(":not(body, html)")) return
                if (e.code !== "Escape" && (e.target as HTMLElement | null)?.closest?.("input,textarea,select,[contenteditable=true]"))
                    return
                if (this.navigate?.(e) || e.repeat) return
                if (e.code === "Escape") toggle()
                else if (debugging?.() || e.target instanceof HTMLInputElement) return
                else if (e.code === "KeyR" && ["victory", "defeat"].includes(encounter.phase)) restart()
                else if (encounter.phase === "playing") {
                    if (e.code === "KeyI") bag?.()
                    else if (e.code === "KeyE") this.action ??= "key"
                    else this.keys.add(e.code)
                }
            },
            { signal },
        )
        window.addEventListener("keyup", (e) => this.keys.delete(e.code), { signal })
        canvas.addEventListener(
            "click",
            (e) => {
                if (!this.pending && encounter.phase === "playing" && this.view && e.button === 0)
                    this.action = project({ x: e.clientX, y: e.clientY }, canvas.getBoundingClientRect(), this.view)
            },
            { signal },
        )
        canvas.addEventListener(
            "pointermove",
            (e) => {
                if (e.pointerType !== "touch" && !this.touch.vector("aim")) this.raw = { x: e.clientX, y: e.clientY }
            },
            { signal },
        )
        canvas.addEventListener(
            "pointerleave",
            () => {
                this.raw = undefined
            },
            { signal },
        )
        const blur = () => {
            if (onBlur) {
                this.clear()
                onBlur()
                return
            }
            if (encounter.phase === "playing") toggle()
        }
        window.addEventListener("blur", blur, { signal })
        document.addEventListener(
            "visibilitychange",
            () => {
                if (document.hidden) blur()
            },
            { signal },
        )
    }
    clear() {
        this.cancelTap()
        this.expected = undefined
        this.touch.clear()
        this.keys.clear()
        this.action = undefined
        this.cursor = this.raw = undefined
    }
    dispose() {
        this.clear()
        this.abort.abort()
    }
    sample(hero: Point, view: Rect) {
        this.expected = this.pending
        this.pending = undefined
        this.view = view
        const move = this.touch.vector("move") ?? movement(this.keys)
        const cursor = (this.cursor = project(this.raw, this.canvas.getBoundingClientRect(), view))
        // A zero vector explicitly means no aim.
        const stick = this.touch.vector("aim")
        const aim = stick ?? (cursor ? unit(cursor.x - hero.x, cursor.y - hero.y) : { x: 0, y: 0 })
        this.encounter.submit({
            playerId: this.encounter.playerId,
            encounterId: this.encounter.id,
            sequence: ++this.sequence,
            moveX: move.x,
            moveY: move.y,
            aimX: aim.x,
            aimY: aim.y,
            aimSource: stick ? "touch" : "mouse",
            interaction: this.action,
        })
        this.action = undefined
    }
}
