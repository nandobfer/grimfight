import type { AdventureInput } from "../../systems/Adventure/AdventureInput"
import type { Stick } from "../../systems/Adventure/AdventureTouchInput"
import type { Zone } from "./AdventurePanel"
import { canvasPoint, interruptions, release, moved } from "../PointerGesture"

export class AdventureHudPointer {
    private abort = new AbortController()
    private held = new Map<number, { name: string; x: number; y: number; stick?: Stick }>()
    private consumed = new Set<number>()
    constructor(
        scene: Phaser.Scene,
        private input: AdventureInput,
        hit: (x: number, y: number) => Zone | undefined,
        private paint: (z?: Zone, down?: boolean) => void,
    ) {
        const canvas = scene.game.canvas,
            options = { capture: true, signal: this.abort.signal }
        const consume = (e: Event) => {
            e.preventDefault()
            e.stopImmediatePropagation()
        }
        const zone = (e: MouseEvent) => {
            const { x, y } = canvasPoint(scene, e)
            return hit(x, y)
        }
        window.addEventListener(
            "pointerdown",
            (e) => {
                if (e.target !== canvas || e.button) return
                const id = e.pointerId,
                    z = zone(e)
                // Only the primary contact can produce a compatibility click.
                if (e.isPrimary !== false) this.consumed.clear()
                if (!z) return
                consume(e)
                if (e.isPrimary !== false) this.consumed.add(id)
                const stick = z.name === "move" || z.name === "aim" ? z.name : undefined
                if (stick) {
                    if (!input.touch.start(stick, id, canvas, { left: z.x, top: z.y, width: z.width, height: z.height })) return
                    input.stick(stick)
                    const { x, y } = canvasPoint(scene, e)
                    input.touch.update(stick, id, x, y)
                } else canvas.setPointerCapture(id)
                this.held.set(id, { name: z.name, x: e.clientX, y: e.clientY, stick })
                if (z.name === "interact") z.tap?.()
                paint(z, true)
            },
            options,
        )
        window.addEventListener(
            "pointermove",
            (e) => {
                const p = this.held.get(e.pointerId)
                if (!p) {
                    if (e.pointerType === "touch") return
                    const z = e.target === canvas ? zone(e) : undefined
                    paint(z)
                    if (z && z.name !== "map-surface") consume(e)
                    return
                }
                consume(e)
                if (p.stick) {
                    const { x, y } = canvasPoint(scene, e)
                    input.touch.update(p.stick, e.pointerId, x, y)
                    paint()
                }
            },
            options,
        )
        window.addEventListener(
            "pointerup",
            (e) => {
                const p = this.held.get(e.pointerId)
                if (!p) return
                consume(e)
                this.held.delete(e.pointerId)
                if (p.stick) input.touch.end(p.stick, e.pointerId)
                else release(canvas, e.pointerId)
                const z = zone(e)
                paint(z?.hint && p.name === z.name ? z : undefined)
                if (!p.stick && p.name !== "interact" && z?.name === p.name && !moved(e, p)) z.tap?.()
            },
            options,
        )
        window.addEventListener(
            "click",
            (e) => {
                if (e.target === canvas && (this.consumed.delete((e as PointerEvent).pointerId) || zone(e))) consume(e)
            },
            options,
        )
        interruptions((e) => {
            if (!("pointerId" in e) || this.held.has(Number(e.pointerId))) this.clear()
        }, options)
        for (const type of ["resize", "orientationchange"]) window.addEventListener(type, () => this.clear(), options)
        this.canvas = canvas
    }
    private canvas: HTMLCanvasElement
    clear() {
        const ids = [...this.held.keys()]
        this.held.clear()
        this.input.touch.clear()
        for (const id of ids) release(this.canvas, id)
        this.paint()
    }
    dispose() {
        this.abort.abort()
        this.clear()
        this.consumed.clear()
    }
}
