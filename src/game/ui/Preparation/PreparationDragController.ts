import type { Game } from "../../scenes/Game"
import { duringTrade } from "../../systems/Audio/CommerceAudio"
import { EventBus } from "../../tools/EventBus"
import type { CharacterDto } from "../../creature/character/Character"
import { allowedCellAt, cellToCenter } from "../../creature/character/BoardPlacement"
import { isCancelledDragEvent } from "../../creature/character/DragEnd"
import { PreparationCharacterSprite } from "./PreparationCharacterSprite"
import { inside, type Rect } from "../../systems/Arena/ArenaPreparationLayout"
import type { PreparationHud } from "./PreparationHud"
import type { StoreDetailsButton } from './StoreDetailsButton'
import { canvasPoint, interruptions, moved, release } from '../PointerGesture'

type Source = "store" | "bench"
export const LONG_PRESS_MS = 500
export type Zone = {
    rect?: Rect // DOM copy rows use their live element at release.
    tap: () => void
    source?: Source
    dto?: CharacterDto
    scroll?: boolean
    tapOnly?: boolean
    offerIndex?: number
    details?: StoreDetailsButton
    disabled?: boolean
    plate?: Phaser.GameObjects.Image
    figure?: PreparationCharacterSprite
}
type Press = {
    id: number
    startedAt: number
    zone: Zone
    target: Element
    x: number
    y: number
    state: "pressed" | "scroll" | "drag"
    figure?: PreparationCharacterSprite
}

export class PreparationDragController {
    private press?: Press
    private events = new AbortController()
    constructor(
        private scene: Game,
        private hud: PreparationHud,
    ) {
        const canvas = scene.game.canvas
        const options = { capture: true, signal: this.events.signal }
        canvas.addEventListener(
            "pointerdown",
            (e) => {
                if (hud.purchase.active) {
                    hud.purchase.cancel()
                    hud.update()
                }
                const p = this.point(e),
                    zone = hud.hit(p.x, p.y)
                if (!zone) {
                    EventBus.emit("select-char", null)
                    return
                }
                e.preventDefault()
                this.start(e, zone, canvas)
            },
            options,
        )
        // Phaser consumes native touch/mouse events separately. Keep HUD presses out of Arcade input.
        for (const type of ["touchstart", "mousedown"])
            window.addEventListener(
                type,
                (e) => {
                    if (this.press && e.target === canvas) e.stopImmediatePropagation()
                },
                options,
            )
        window.addEventListener("pointermove", this.move, options)
        window.addEventListener("pointerup", this.finish, options)
        interruptions(this.interrupt, options)
        canvas.addEventListener(
            "wheel",
            (e) => {
                const p = this.point(e)
                if (!this.press && hud.panelAt(p.x, p.y) === "bench") {
                    e.stopImmediatePropagation()
                    hud.page(Math.sign(e.deltaY))
                }
            },
            options,
        )
    }
    private interrupt = (event: Event) => {
        if ("pointerId" in event && event.pointerId !== this.press?.id) return
        this.cancel()
    }
    private point(e: Pick<MouseEvent, "clientX" | "clientY">) {
        return canvasPoint(this.scene,e)
    }
    start(e: PointerEvent, zone: Zone, target: Element) {
        if (this.press || e.button !== 0 || zone.disabled || !this.scene.canPrepare() || this.scene.game.isPaused) return
        target.setPointerCapture(e.pointerId)
        zone.plate?.setTint(0xffb475)
        zone.details?.highlight('pressed')
        this.press = { id: e.pointerId, startedAt: e.timeStamp, zone, target, x: e.clientX, y: e.clientY, state: "pressed" }
    }
    private valid(zone: Zone) {
        const { dto, source } = zone,
            team = this.scene.playerTeam
        if (zone.disabled || !this.scene.canPrepare() || this.scene.game.isPaused) return false
        if (!dto) return true
        return source === "store" ? team.store.currentOffer(dto.id, zone.offerIndex ?? -1)?.character === dto : team.bench.getCharacter(dto.id) === dto
    }
    validate() {
        if (this.press && !this.valid(this.press.zone)) this.cancel()
    }
    private move = (e: PointerEvent) => {
        const a = this.press,
            p = this.point(e)
        if (!a) {
            this.hud.hover(p.x, p.y)
            return
        }
        if (a.id !== e.pointerId) return
        if (!this.valid(a.zone)) return this.cancel()
        const { dto, source } = a.zone
        if (a.state === "pressed") {
            if (!moved(e,a)) return
            if (a.zone.scroll) {
                a.state = "scroll"
                return
            }
            if (a.zone.tapOnly || !dto || !source) return this.cancel()
            a.state = "drag"
            this.scene.audioDirector?.play("liftHero")
            EventBus.emit("preparation-drag", true)
            const size = a.zone.figure ? a.zone.figure.scaleX * 64 : this.hud.layout.guests[0].size
            a.figure = new PreparationCharacterSprite(this.scene, dto.name, p.x, p.y, size, 0)
            a.figure.cameraFilter = 0
            this.hud.root.add(a.figure)
            a.zone.figure?.setAlpha(0.14)
            this.hud.indicate(source)
            const grid = this.scene.grid
            grid.showDropOverlay((col, row) => {
                if (source === "store") return !!this.scene.playerTeam.store.plan(dto.id, { kind: "board", cell: { col, row } })
                const { x, y } = grid.cellToCenter(col, row)
                const { plan, occupant } = grid.planCharacterDrop(dto, x, y, true)
                return plan.kind !== "reject" && !occupant?.merging
            })
            if (source === "bench") {
                this.scene.shopkeeper.onCharacterDragGlow(true)
                this.scene.shopkeeper.renderCharacterCost(dto)
            } else {
                this.scene.tavern.onCharacterDragGlow(true)
                this.scene.tavern.renderStoreLabel()
            }
        }
        if (!a.figure || !dto || !source) return
        a.figure.setPosition(p.x, p.y + (e.pointerType === "touch" ? -18 : a.figure.scaleX * 24))
        const result = this.resolve(dto, source, p, e)
        if (source === "store") {
            this.hud.indicate(source, result?.reserve ? "bench" : undefined)
        }
        const shortage=dto.name==="silvano"&&!result&&!this.hud.targetAt(p.x,p.y)
        if (shortage) this.hud.showReserveHint(a.figure, "Silvano precisa de 3 casas livres:\numa para ele e duas para suas feras.")
        else this.hud.showReserveHint(result?.redirected ? a.figure : undefined)
        if (result?.cell) this.scene.grid.showHighlightAtWorld(result.world.x, result.world.y)
        else this.scene.grid.hideHighlight()
        if (result) a.figure.clearTint()
        else a.figure.setTint(0xff8172)
    }
    private resolve(dto: CharacterDto, source: Source, p: { x: number; y: number }, e: PointerEvent) {
        // Pointer capture keeps dispatching to the origin even when a modal covers the destination.
        if (document.elementFromPoint && document.elementFromPoint(e.clientX, e.clientY) !== this.scene.game.canvas) return
        const { camera, playerTeam: team, grid } = this.scene
        const world = camera.getWorldPoint(p.x, p.y),
            { x, y } = world
        if (p.x < 0 || p.y < 0 || p.x >= camera.width || p.y >= camera.height) return
        const panel = this.hud.targetAt(p.x, p.y)
        if (panel === "block") return
        const shop = panel === "store"
        const bench = panel === "bench"
        const cell = shop || bench ? null : allowedCellAt(grid.geometry(), x, y)
        if (source === "store") {
            const dest = bench ? { kind: "bench" as const } : cell ? { kind: "board" as const, cell } : undefined
            if (!dest) return
            const plan = team.store.plan(dto.id, dest)
            if (!plan) return
            const reserve = plan.destination.kind === "bench"
            return { world, cell: reserve ? null : cell, reserve, redirected: reserve && !!cell, commit: () => team.store.buy(dto.id, dest) }
        }
        if (!shop && !cell) return
        const placement = grid.planCharacterDrop(dto, x, y, true)
        if (!shop && (placement.plan.kind === "reject" || placement.occupant?.merging)) return
        return {
            world,
            cell,
            commit: () => {
                const outcome = team.settleBenchGhost(dto.id, {
                    cancelled: false,
                    overShopkeeper: () => shop,
                    plan: () => placement,
                    cellCenter: (c) => cellToCenter(grid.geometry(), c),
                })
                return outcome === "sold" || outcome === "entered"
            },
        }
    }
    private finish = (e: PointerEvent) => {
        const a = this.press
        if (!a || a.id !== e.pointerId) return
        duringTrade(this.scene.audioDirector?.commerce, a, () => this.resolveRelease(a, e))
    }
    private resolveRelease(a: Press, e: PointerEvent) {
        if (isCancelledDragEvent(e) || !this.valid(a.zone)) return this.cancel()
        const p = this.point(e),
            { dto, source } = a.zone
        this.release(a)
        if (a.state === "pressed") {
            if (e.timeStamp - a.startedAt >= LONG_PRESS_MS) return
            if (source === 'store') {
                if (Math.hypot(e.clientX-a.x,e.clientY-a.y) >= (e.pointerType === 'touch' ? 10 : 6)) return
                if (document.elementFromPoint(e.clientX,e.clientY) !== this.scene.game.canvas) return
                const hit = this.hud.hit(p.x,p.y)
                if (!hit || hit.dto !== dto || hit.tapOnly !== a.zone.tapOnly || hit.offerIndex !== a.zone.offerIndex) return
                return hit.tap()
            }
            // Pointer capture keeps event.target on the pressed row even after crossing its edge.
            if (a.zone.rect ? inside(a.zone.rect, p.x, p.y) : a.target.contains(document.elementFromPoint(e.clientX, e.clientY))) a.zone.tap()
        } else if (a.state === "scroll") this.hud.page(Math.sign(this.hud.layout.side ? a.y - e.clientY : a.x - e.clientX))
        else if (dto && source) {
            const destination = this.resolve(dto, source, p, e)
            const success = destination?.commit()
            const audio = this.scene.audioDirector
            if (success) audio?.play("landHero", destination?.cell ? destination.world : undefined)
            else if (!destination || source === "bench") {
                const origin = a.zone.rect && inside(a.zone.rect, p.x, p.y)
                audio?.commerce?.report(origin ? "cancelled" : "refused")
            }
            this.clear(a, success ? 'accepted' : 'refused')
        }
    }
    private release(a: Press) {
        this.press = undefined
        a.zone.plate?.clearTint()
        a.zone.details?.highlight('idle')
        release(a.target,a.id)
    }
    private clear(a: Press, outcome: 'accepted' | 'refused' | 'cancelled' = 'cancelled') {
        const figure = a.figure
        if (!figure) return
        const { grid, shopkeeper, tavern } = this.scene
        grid.hideDropOverlay()
        grid.hideHighlight()
        shopkeeper.onCharacterDragGlow(false)
        shopkeeper.hideCharacterCost()
        tavern.onCharacterDragGlow(false)
        tavern.hideStoreLabel()
        EventBus.emit("preparation-drag", false)
        this.hud.indicate()
        this.hud.showReserveHint()
        if (a.zone.figure?.active) a.zone.figure.setAlpha(1)
        if (outcome === 'accepted') figure.destroy()
        else if (outcome === 'refused' && a.zone.source === 'store' && a.zone.offerIndex !== undefined && a.zone.figure?.active && a.zone.dto) {
            this.hud.purchase.play(a.zone.offerIndex, a.zone.dto.name, { reason: 'refused', dragged: figure }, a.zone.figure)
        } else this.hud.returnFigure(figure, this.point({ clientX: a.x, clientY: a.y }))
    }
    cancel = () => {
        const a = this.press
        if (a) {
            if (a.state === "drag") this.scene.audioDirector?.commerce?.report("cancelled")
            this.release(a)
            this.clear(a)
        }
    }
    dispose() {
        this.events.abort()
        this.cancel()
    }
}
