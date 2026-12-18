import React, { useEffect, useRef, useState } from "react"
import { Popper } from "@mui/material"
import { Item, PointerPosition } from "../game/systems/Items/Item"
import { EventBus } from "../game/tools/EventBus"
import type { GameState } from "../game/scenes/Game"
import type { ItemMetadata } from "../game/systems/Items/ItemMetadata"
import { ItemTooltipContent } from "./components/ItemTooltipContent"

export const ItemTooltip: React.FC = () => {
    const [item, setItem] = useState<Item | ItemMetadata | null>(null)
    const [anchorEl, setAnchorEl] = useState<null | (() => HTMLElement)>(null)
    const popper = useRef<HTMLDivElement>(null)
    const [scrollable, setScrollable] = useState(false)

    // assume pos.clientX / pos.clientY are viewport coords (MouseEvent.clientX/Y)
    // If your event gives pageX/pageY, convert: client = page - scroll.

    useEffect(() => {
        // Phaser clears hover on touch release. Keep only an overflowing tap
        // open for a second gesture; actual item drags stay on the canvas.
        let tap: Touch | undefined
        let pinned = false
        const dismiss = () => {
            tap = undefined
            pinned = false
            setScrollable(false)
            setItem(null)
            setAnchorEl(null)
        }
        const onGameState = (state: GameState) => {
            if (state === "fighting") dismiss()
        }
        const start = (event: TouchEvent) => {
            if (popper.current?.contains(event.target as Node)) return
            if (pinned) dismiss()
            tap = event.target instanceof HTMLCanvasElement ? event.touches[0] : undefined
        }
        const end = (event: TouchEvent) => {
            const first = tap
            tap = undefined
            const last = event.changedTouches[0]
            if (!first || !last || Math.hypot(last.clientX - first.clientX, last.clientY - first.clientY) > 6) return
            const panel = popper.current?.firstElementChild
            if (panel && panel.scrollHeight > panel.clientHeight) {
                pinned = true
                setScrollable(true)
            }
        }
        const handle = (item: Item | ItemMetadata | null, pos?: PointerPosition & { clientX?: number; clientY?: number }) => {
            if (pinned && !item) return
            pinned = false
            setScrollable(false)
            setItem(item)
            if (item && pos) {
                const left = pos.clientX ?? pos.x // ensure these are CLIENT coords
                const top = pos.clientY ?? pos.y

                // Virtual anchor at the cursor (viewport space)
                const virtualEl = {
                    getBoundingClientRect: () => new DOMRect(left, top, 0, 0),
                    // helps Popper when computing styles
                    contextElement: document.body,
                } as unknown as HTMLElement

                setAnchorEl(() => virtualEl)
            } else {
                setAnchorEl(null)
            }
        }

        document.addEventListener("touchstart", start, true)
        document.addEventListener("touchend", end, true)
        EventBus.on("item-tooltip", handle)
        EventBus.on("gamestate", onGameState)
        return () => {
            document.removeEventListener("touchstart", start, true)
            document.removeEventListener("touchend", end, true)
            EventBus.off("item-tooltip", handle)
            EventBus.off("gamestate", onGameState)
        }
    }, [])

    return (
        <Popper
            ref={popper}
            open={!!item}
            anchorEl={anchorEl}
            placement="right-start"
            modifiers={[
                // Leave room for the full-size snap preview below the target on narrow screens.
                { name: "offset", options: { offset: ({ placement }: { placement: string }) => [0, placement === "bottom" && item && !(item instanceof Item) ? 40 : 22] } },
                { name: "flip", options: { fallbackPlacements: ["left-start", "bottom", "top"], padding: 8 } },
                { name: "preventOverflow", options: { boundary: "viewport", padding: 8, altAxis: true, tether: true } },
                { name: "computeStyles", options: { adaptive: false } }, // reduces “jump” when size changes
            ]}
            sx={{
                pointerEvents: scrollable ? "auto" : "none",
                zIndex: 9999,
            }}
        >
            {item && <ItemTooltipContent item={item} />}
        </Popper>
    )
}
