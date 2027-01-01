import { useState } from "react"
import { Button, Box, Typography } from "@mui/material"
import type { Game } from "../../game/scenes/Game"
import { RODOLFO_OUTCOMES, RODOLFO_OUTCOME_NAME } from "../../game/creature/classes/RodolfoDestiny"
import type { FatePreview } from "../../game/systems/Debug/RodolfoFxScenario"

export function DebugRodolfoFx({ game, close }: { game: Game; close: () => void }) {
    const [group, setGroup] = useState(game.rodolfoDemo?.group ?? true)
    const [error, setError] = useState("")
    function play(action: FatePreview) {
        try {
            game.previewFate(action, group)
            close()
        } catch (e) {
            setError(String(e))
        }
    }
    const active = !!game.rodolfoDemo
    return (
        <details open={active}>
            <summary style={{ cursor: "pointer" }}>Rodolfo — Fate Sorcery / Cássio — Últimos Ritos</summary>
            <Box display="flex" flexWrap="wrap" gap={0.5}>
                {[false, true].map((g) => (
                    <Button key={String(g)} size="small" variant={group === g ? "contained" : "outlined"} onClick={() => setGroup(g)}>
                        {g ? "Grupo" : "Alvo único"}
                    </Button>
                ))}
                <Box
                    component="fieldset"
                    disabled={!active && (!game.canPrepare() || game.isDebugSessionActive() || game.arenaDebug.active)}
                    sx={{ border: 0, p: 0, m: 0 }}
                >
                    <Button size="small" onClick={() => play("basic")}>
                        Ataque básico
                    </Button>
                    {RODOLFO_OUTCOMES.map((k) => (
                        <Button size="small" key={k} onClick={() => play(k)}>
                            {RODOLFO_OUTCOME_NAME[k]}
                        </Button>
                    ))}
                    <Button onClick={() => play("all")}>Reproduzir sequência completa</Button>
                    <Button onClick={() => play("cassio")}>Cássio: Últimos Ritos</Button>
                    <Button onClick={() => play("cassio-retarget")}>Cássio: troca de vítima</Button>
                </Box>
                {active && (
                    <Button
                        color="warning"
                        onClick={() => {
                            game.closeFatePreview()
                            close()
                        }}
                    >
                        Encerrar demonstração
                    </Button>
                )}
                {error && <Typography color="error">{error}</Typography>}
            </Box>
        </details>
    )
}
