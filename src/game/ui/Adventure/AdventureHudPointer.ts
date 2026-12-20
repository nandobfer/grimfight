import type { AdventureInput } from "../../systems/Adventure/AdventureInput"
import type { Stick } from "../../systems/Adventure/AdventureTouchInput"
import type { Zone } from "./AdventurePanel"
import { canvasPoint, interruptions, release, moved } from "../PointerGesture"

export class AdventureHudPointer {
    private abort = new AbortController()
    private held = new Map<
        number,
        { name: string; x: number; y: number; stick?: Stick; target?: Zone["target"]; start: number; dragged: boolean }
    >()
    private oldAction: string
    private consumed = new Set<number>()
    get actionPressed() {
        for (const p of this.held.values()) if (p.name === "interact" && p.target && !p.dragged) return true
        return false
    }
    constructor(
        scene: Phaser.Scene,
        private input: AdventureInput,
        hit: (x: number, y: number, touch: boolean) => Zone | undefined,
        private paint: (z?: Zone, down?: boolean) => void,
        private aim: (x: number, y: number) => void,
        private moveStarted?: () => void,
    ) {
        const canvas = scene.game.canvas,
            options = { capture: true, passive: false, signal: this.abort.signal }
        this.oldAction = canvas.style.touchAction
        canvas.style.touchAction = "none"
        const consume = (e: Event) => {
            e.preventDefault()
            e.stopImmediatePropagation()
        }
        const zone = (e: MouseEvent, touch = false) => {
            const { x, y } = canvasPoint(scene, e)
            return hit(x, y, touch)
        }
        window.addEventListener(
            "pointerdown",
            (e) => {
                if (e.target !== canvas || e.button) return
                const id = e.pointerId,
                    z = zone(e, e.pointerType === "touch")
                if (e.isPrimary !== false) this.consumed.clear()
                if (!z) return
                consume(e)
                this.consumed.add(id)
                if (this.held.has(id) || (z.name === "interact" && [...this.held.values()].some((p) => p.name === "interact"))) return
                const stick = z.name === "move" || z.name === "aim" ? z.name : undefined
                let target = z.target
                if (stick) {
                    if (!input.touch.start(stick, id, canvas, { left: z.x, top: z.y, width: z.width, height: z.height })) return
                    input.stick(stick)
                    const point = input.worldPoint(e)
                    if (point) target = input.targetAt?.(point)
                    if (stick === "aim") this.aim(z.x + z.width / 2, z.y + z.height / 2)
                    else this.moveStarted?.()
                } else canvas.setPointerCapture(id)
                this.held.set(id, { name: z.name, x: e.clientX, y: e.clientY, stick, target, start: e.timeStamp, dragged: false })
                if (z.name === "interact" && !target) z.tap?.() // desktop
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
                p.dragged ||= moved(e, p)
                if (p.stick) {
                    const { x, y } = canvasPoint(scene, e)
                    input.touch.update(p.stick, e.pointerId, x, y)
                    const v = input.touch.vector(p.stick)
                    p.dragged ||= !!(v?.x || v?.y)
                    paint()
                } else if (p.name === "interact" && p.target && (p.dragged || zone(e)?.target !== p.target)) {
                    p.dragged = true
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
                if (p.stick) {
                    const { x, y } = canvasPoint(scene, e)
                    input.touch.update(p.stick, e.pointerId, x, y)
                    const v = input.touch.vector(p.stick)
                    p.dragged ||= !!(v?.x || v?.y)
                    input.touch.end(p.stick, e.pointerId)
                } else release(canvas, e.pointerId)
                const z = zone(e)
                paint(z?.hint && p.name === z.name ? z : undefined)
                if (p.dragged || moved(e, p)) return
                if (p.stick) {
                    if (!p.target || z || e.timeStamp - p.start > 350) return
                    const point = input.worldPoint(e)
                    if (point && input.targetAt?.(point) === p.target) input.tap(p.target, point)
                } else if (p.name === "interact") {
                    if (p.target && z?.target === p.target) input.tap(p.target)
                } else if (z?.name === p.name) z.tap?.()
            },
            options,
        )
        window.addEventListener(
            "click",
            (e) => {
                const pointer = e as PointerEvent
                if (
                    e.target === canvas &&
                    (this.consumed.delete(pointer.pointerId) || (this.consumed.size && !pointer.pointerId) || zone(e))
                )
                    consume(e)
            },
            options,
        )
        interruptions((e) => {
            if (e.type === "pointercancel" || !("pointerId" in e) || this.held.has(Number(e.pointerId))) this.clear()
        }, options)
        for (const type of ["resize", "orientationchange"]) window.addEventListener(type, () => this.clear(), options)
        this.canvas = canvas
    }
    private canvas: HTMLCanvasElement
    sync(world: boolean, map: boolean, target?: Zone["target"]) {
        if (!world) this.input.cancelTap()
        for (const [id, p] of this.held) {
            if (p.name === "interact" && p.target && p.target !== target) p.dragged = true
            if (world || (!p.stick && p.name !== "interact")) continue
            p.dragged = true
            if (map && p.stick === "move") continue
            this.held.delete(id)
            if (p.stick) this.input.touch.end(p.stick, id)
            release(this.canvas, id)
        }
    }
    clear() {
        this.input.cancelTap()
        const ids = [...this.held.keys()]
        this.held.clear()
        this.input.touch.clear()
        for (const id of ids) release(this.canvas, id)
        this.paint()
    }
    dispose() {
        this.canvas.style.touchAction = this.oldAction
        this.abort.abort()
        this.clear()
        this.consumed.clear()
    }
}
