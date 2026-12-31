import { useState } from "react"
import { Button, TextField } from "@mui/material"
import type { Game } from "../../game/scenes/Game"
import { tideGroups, type TideGroup } from "../../game/systems/Debug/NeryssaScenario"

export function DebugNeryssa({ game, close }: { game: Game; close: () => void }) {
    const [bonus, setBonus] = useState(300)
    return (
        <details open={!!game.tideDemo}>
            <summary>Neryssa — Maré da Vida</summary>
            <TextField
                label="AP elevado · bônus (%)"
                type="number"
                size="small"
                value={bonus}
                onChange={(e) => setBonus(Math.max(0, Number(e.target.value) || 0))}
            />
            {(Object.keys(tideGroups) as TideGroup[]).map((name) => (
                <Button
                    key={name}
                    disabled={!game.tideDemo && (!game.canPrepare() || game.isDebugSessionActive() || game.arenaDebug.active)}
                    onClick={() => {
                        game.previewTide(name, bonus)
                        close()
                    }}
                >
                    {name}
                </Button>
            ))}
            {game.tideDemo && (
                <Button
                    color="warning"
                    onClick={() => {
                        game.closeTidePreview()
                        close()
                    }}
                >
                    Encerrar demonstração
                </Button>
            )}
        </details>
    )
}
