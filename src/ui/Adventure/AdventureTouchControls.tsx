import { Button } from "@mui/material"
import type { PointerEvent } from "react"
import type { AdventureTouchInput, Stick } from "../../game/systems/Adventure/AdventureTouchInput"
import { EventBus } from "../../game/tools/EventBus"

export function AdventureTouchControls({ input, action }: { input: AdventureTouchInput; action?: string }) {
    function pad(stick: Stick) {
        const move = (e: PointerEvent<HTMLDivElement>) => input.update(stick, e.pointerId, e.clientX, e.clientY)
        const end = (e: PointerEvent<HTMLDivElement>) => input.end(stick, e.pointerId)
        // Pointer-only equivalent of the existing keyboard and mouse controls.
        return (
            <div
                aria-hidden="true"
                className={`stick ${stick}`}
                onPointerDown={(e) => {
                    e.preventDefault()
                    if (input.start(stick, e.pointerId, e.currentTarget)) {
                        EventBus.emit("adventure-stick", stick)
                        move(e)
                    }
                }}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                onLostPointerCapture={end}
            />
        )
    }
    return (
        <div className="touch-controls">
            {pad("move")}
            {pad("aim")}
            {action && (
                <Button
                    variant="contained"
                    onPointerDown={(event) => {
                        // A third finger does not generate a compatibility click. Match KeyE on press.
                        if (event.button !== 0) return
                        event.preventDefault()
                        event.currentTarget.setPointerCapture(event.pointerId)
                        EventBus.emit("adventure-interact")
                    }}
                    onClick={(event) => {
                        if (event.detail === 0) EventBus.emit("adventure-interact")
                    }}
                >
                    {action}
                </Button>
            )}
        </div>
    )
}
