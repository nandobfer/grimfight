import { createPortal } from "react-dom"
import { itemPath } from "../../game/systems/Items/ItemIconLayout"
import type { DragView } from "./useAdventureItemDrag"

export function AdventureItemDragOverlay({ drag, sale }: { drag: DragView; sale?: string }) {
    const patient = drag.patient
    const hint = patient?.hint ?? sale ?? (drag.intent.op === "drop" ? "Soltar no chão" : drag.intent.op === "buy" ? "Comprar" : "")
    return createPortal(
        <>
            {patient?.visible && (
                <div
                    style={{
                        position: "fixed",
                        pointerEvents: "none",
                        left: patient.left,
                        top: patient.top,
                        width: patient.radius * 2,
                        height: patient.radius * 2,
                        transform: "translate(-50%,-50%)",
                        borderRadius: "50%",
                        border: `3px solid ${patient.valid ? "#7affb0" : "#ff7866"}`,
                        zIndex: 1499,
                    }}
                />
            )}
            <div
                data-drag-overlay
                style={{
                    position: "fixed",
                    left: drag.x,
                    top: drag.y,
                    transform: "translate(-50%,-50%)",
                    zIndex: 9000,
                    pointerEvents: "none",
                    filter: "drop-shadow(0 2px 4px black)",
                }}
            >
                <img alt="" width={38} height={38} src={"/assets/" + itemPath(drag.key)} />
                {hint && (
                    <strong
                        style={{
                            position: "absolute",
                            top: drag.y < 55 ? 46 : -30,
                            left: 19 + Math.max(82 - drag.x, Math.min(0, innerWidth - 82 - drag.x)),
                            transform: "translateX(-50%)",
                            whiteSpace: "nowrap",
                            background: "#1c121c",
                            color: "#ffdd88",
                            padding: "3px 8px",
                            borderRadius: 6,
                        }}
                    >
                        {hint}
                    </strong>
                )}
            </div>
        </>,
        document.body,
    )
}
