import type { Point, Rect } from "./AdventureTypes"
import type { AdventureEncounter } from "./AdventureEncounter"
import { movement, project, unit } from "./AdventureProjection"

export class AdventureInput {
    private keys = new Set<string>()
    private raw?: Point
    private sequence = 0
    private abort = new AbortController()
    cursor?: Point
    constructor(
        private canvas: HTMLCanvasElement,
        private encounter: AdventureEncounter,
        toggle: () => void,
        restart: () => void,
    ) {
        const { signal } = this.abort
        window.addEventListener(
            "keydown",
            (e) => {
                if (e.repeat) return
                if (e.code === "Escape") toggle()
                else if (e.code === "KeyR" && ["victory", "defeat"].includes(encounter.phase)) restart()
                else if (encounter.phase === "playing") this.keys.add(e.code)
            },
            { signal },
        )
        window.addEventListener("keyup", (e) => this.keys.delete(e.code), { signal })
        canvas.addEventListener(
            "pointermove",
            (e) => {
                this.raw = { x: e.clientX, y: e.clientY }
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
        this.keys.clear()
        this.cursor = this.raw = undefined
    }
    dispose() {
        this.clear()
        this.abort.abort()
    }
    sample(hero: Point, view: Rect) {
        const move = movement(this.keys)
        const cursor = (this.cursor = project(this.raw, this.canvas.getBoundingClientRect(), view))
        // A zero vector explicitly means no aim.
        const aim = cursor ? unit(cursor.x - hero.x, cursor.y - hero.y) : { x: 0, y: 0 }
        this.encounter.submit({
            playerId: this.encounter.playerId,
            encounterId: this.encounter.id,
            sequence: ++this.sequence,
            moveX: move.x,
            moveY: move.y,
            aimX: aim.x,
            aimY: aim.y,
        })
    }
}
