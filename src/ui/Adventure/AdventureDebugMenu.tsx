import { Button } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { supportedItems } from "../../game/systems/Adventure/Economy/AdventureInventory"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"
import { DebugMenuPanel } from "../DebugMenu/DebugMenuPanel"
import { DebugItems } from "../DebugMenu/DebugItems"

const send = (op: "debug" | "close" | "spawn", id = "") => EventBus.emit("adventure-item", { op, id })
export function AdventureDebugMenu({ open, restart }: { open: boolean; restart: boolean }) {
    return (
        <DebugMenuPanel modal open={open} show={() => send("debug")} close={() => send("close")}>
            <DebugItems keys={[...supportedItems(ItemRegistry)]} spawn={(key) => send("spawn", key)} />
            {restart && (
                <Button color="error" variant="outlined" onClick={() => EventBus.emit("adventure-restart")}>
                    Reiniciar encontro
                </Button>
            )}
        </DebugMenuPanel>
    )
}
