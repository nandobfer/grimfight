import { useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react"
import { AdventureItemDrag, type Destination, type Intent } from "../../game/systems/Adventure/Economy/AdventureItemDrag"
import type { EconomyView } from "../../game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"
import type { Copy } from "../../game/systems/Adventure/Economy/AdventureInventory"
import { EventBus } from "../../game/tools/EventBus"
import { AdventureHealthPotion as Potion } from "../../game/systems/Adventure/Economy/AdventureHealthPotion"

type Press = Copy & { pointer: number; node: HTMLElement; touch: boolean; x: number; y: number; active: boolean }
export type DragView = Copy & { x: number; y: number; target?: string; intent: Intent; patient?: ReturnType<EconomyView["targetAt"]> }

function destination(hit: Element | null): Destination {
    if (hit?.closest("[data-merchant]")) return "shop"
    const slot = hit?.closest<HTMLElement>("[data-slot]")
    if (slot && !slot.hasAttribute("data-linked")) {
        const [area, index] = slot.dataset.slot!.split(":")
        return { area: area === "gear" ? "gear" : "bag", index: Number(index) }
    }
    return hit?.matches("#game-container canvas") ? "world" : "cancel"
}

function scrollEdge(hit: Element | null, y: number) {
    for (let el = hit; el; el = el.parentElement) {
        if (!el.hasAttribute("data-scroll") || el.scrollHeight <= el.clientHeight) continue
        const { top, bottom } = el.getBoundingClientRect()
        const step = y < Math.max(0, top) + 26 ? -9 : y > Math.min(innerHeight, bottom) - 26 ? 9 : 0
        const before = el.scrollTop
        el.scrollTop += step
        if (before !== el.scrollTop) return true
    }
    return false
}

export function useAdventureItemDrag(data: EconomyView, commit: (id: string, intent: Intent) => void, focus?: string) {
    const [resolver] = useState(() => new AdventureItemDrag(ItemRegistry))
    const [view, show] = useState<DragView>()
    const press = useRef<Press | undefined>(undefined),
        suppress = useRef(false),
        frame = useRef(0)
    const latest = useRef(data)
    latest.current = data
    function clear() {
        const p = press.current
        if (!p) return
        press.current = undefined
        cancelAnimationFrame(frame.current)
        if (p.node.hasPointerCapture(p.pointer)) p.node.releasePointerCapture(p.pointer)
        show(undefined)
        EventBus.emit("potion-focus", undefined)
        EventBus.emit("item-tooltip", null)
    }
    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            if (e.key === "Escape" || e.code === "KeyI") clear()
        }
        window.addEventListener("blur", clear)
        window.addEventListener("keydown", key, true)
        return () => {
            window.removeEventListener("blur", clear)
            window.removeEventListener("keydown", key, true)
            clear()
        }
    }, [])
    function resolve(p: Press, hit: Element | null): Pick<DragView, "intent" | "target" | "patient"> {
        const { wallet, market, panel } = latest.current
        const dest = destination(hit)
        const portrait = hit?.closest<HTMLElement>("[data-ally]")?.dataset.ally
        // A translucent bag lets map targets win. Swap occupied slots only away from a character.
        const bagSlot = typeof dest === "object" && dest.area === "bag"
        if (p.key === Potion.key && wallet.inventory.some((i) => i.id === p.id) && (portrait || dest === "world" || bagSlot)) {
            const patient = latest.current.targetAt(p.x, p.y, portrait)
            if (patient !== undefined || !bagSlot) return { patient, intent: patient?.valid ? { op: "drink", target: patient.id } : { op: "cancel" } }
        }
        const intent = resolver.resolve(p.id, dest, wallet, market.offers, panel === "shop")
        if (focus && wallet.equipped.some((i) => i.id === p.id) && (intent.op === "drop" || intent.op === "sell")) return { intent: { op: "cancel" } }
        return { intent, target: typeof dest === "object" && intent.op !== "cancel" ? `${dest.area}:${dest.index}` : undefined }
    }
    function update() {
        const p = press.current
        if (!p?.active) return
        cancelAnimationFrame(frame.current)
        const hit = document.elementFromPoint(p.x, p.y)
        const { intent, target, patient } = resolve(p, hit)
        if (p.key === Potion.key) EventBus.emit("potion-focus", patient?.id)
        show({ id: p.id, key: p.key, x: p.x, y: p.y - (p.touch ? 40 : 0), intent, target, patient })
        EventBus.emit("item-tooltip", intent.result ? ItemRegistry.describe(intent.result) : null, { clientX: p.x, clientY: p.y })
        if (scrollEdge(hit, p.y) || (p.key === Potion.key && latest.current.wallet.inventory.some((i) => i.id === p.id)))
            frame.current = requestAnimationFrame(update)
    }
    useEffect(() => clear(), [focus, data.epoch, data.formation?.revision])
    useEffect(() => {
        const p = press.current
        if (!p) return
        const { inventory, equipped } = data.wallet
        if (data.full || !p.node.isConnected || ![...inventory, ...equipped, ...data.market.offers].some((item) => item.id === p.id)) clear()
        else update()
    }, [data.wallet.inventory, data.wallet.equipped, data.market, data.full])
    const cancel = (e: PointerEvent) => {
        if (press.current?.pointer === e.pointerId) clear()
    }
    const bind = (item?: Copy) => ({
        onPointerDown(e: PointerEvent<HTMLElement>) {
            if (!e.isPrimary || e.button || press.current) return
            suppress.current = false
            if (!item) return
            e.currentTarget.setPointerCapture(e.pointerId)
            press.current = {
                id: item.id,
                key: item.key,
                pointer: e.pointerId,
                node: e.currentTarget,
                touch: e.pointerType === "touch",
                active: false,
                x: e.clientX,
                y: e.clientY,
            }
        },
        onPointerMove(e: PointerEvent) {
            const p = press.current
            if (!p || e.pointerId !== p.pointer || (!p.active && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6)) return
            p.active = suppress.current = true
            p.x = e.clientX
            p.y = e.clientY
            update()
        },
        onPointerUp(e: PointerEvent) {
            const p = press.current
            if (!p || e.pointerId !== p.pointer) return
            p.x = e.clientX
            p.y = e.clientY
            const { intent } = resolve(p, document.elementFromPoint(e.clientX, e.clientY))
            clear()
            if (p.active) commit(p.id, intent)
        },
        onClickCapture(e: MouseEvent) {
            if (suppress.current && e.detail) {
                e.stopPropagation()
                e.preventDefault()
                suppress.current = false
            }
        },
        onPointerCancel: cancel,
        onLostPointerCapture: cancel,
    })
    return { bind, view }
}
