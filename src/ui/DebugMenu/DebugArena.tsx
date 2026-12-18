import { useState } from "react"
import { Alert, Box, Button, Checkbox, FormControlLabel, Typography } from "@mui/material"
import type { Game } from "../../game/scenes/Game"
import { arenas } from "../../game/systems/Arena/ArenaPresets"
import { useGameState } from "../hooks/useGameState"

export function DebugArena({ game, close }: { game: Game; close: () => void }) {
    const session = game.arenaDebug
    const current = game.arena.definition
    const [index, select] = useState(arenas.indexOf(current))
    const [error, setError] = useState("")
    const [zones, setZones] = useState(session.zones)
    const idle = useGameState(game.state) === "idle"
    const selected = arenas[index]
    const apply = (action: "demo" | "apply" | "leave") => {
        try {
            game.applyArena(action === "leave" ? null : selected, action === "demo")
            close()
        } catch (e) {
            setError((e as Error).message)
        }
    }
    return (
        <Box sx={{ flexDirection: "column", gap: 0.5 }}>
            <Typography variant="subtitle2">Arena {session.active ? "· teste temporário" : ""}</Typography>
            <select
                aria-label="Arena"
                style={{ padding: 7 }}
                disabled={!idle}
                value={index}
                onChange={(e) => {
                    select(Number(e.target.value))
                    setError("")
                }}
            >
                {arenas.map((a, i) => (
                    <option key={a.name} value={i}>
                        {a.name} {a.cols}×{a.rows}
                    </option>
                ))}
            </select>
            <Typography variant="caption">
                Ativa: {current.cols}×{current.rows} · Aliados: {current.rows - current.enemyRows} fileiras · {game.playerTeam.getLength()}/{game.max_characters_in_board}{" "}
                (teto {current.capacity.allies})<br />
                Inimigos: {current.enemyRows} fileiras · {game.enemyTeam.getLength()}/{current.capacity.enemies}
            </Typography>
            <FormControlLabel
                label="Mostrar zonas"
                control={
                    <Checkbox
                        size="small"
                        checked={zones}
                        disabled={!idle}
                        onChange={(_, v) => {
                            setZones(v)
                            session.zones = v
                            game.grid.showZones(v)
                        }}
                    />
                }
            />
            <Button variant="outlined" disabled={!idle || selected === current} onClick={() => apply("apply")}>
                Aplicar arena
            </Button>
            <Button disabled={!idle || selected.capacity.allies < 12} onClick={() => apply("demo")}>
                Montar confronto ampliado
            </Button>
            {session.active && (
                <Button color="warning" disabled={!idle} onClick={() => apply("leave")}>
                    Sair do teste e restaurar partida
                </Button>
            )}
            {error && <Alert severity="warning">{error}</Alert>}
        </Box>
    )
}
