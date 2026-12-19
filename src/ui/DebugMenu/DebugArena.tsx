import { themes, type ArenaThemeId } from "../../game/systems/Arena/ArenaThemeRegistry"
import { useState } from "react"
import { Alert, Box, Button, Checkbox, FormControlLabel, Typography } from "@mui/material"
import type { Game } from "../../game/scenes/Game"
import { arenas } from "../../game/systems/Arena/ArenaPresets"
import { useGameState } from "../hooks/useGameState"

export function DebugArena({ game, close }: { game: Game; close: () => void }) {
    const session = game.arenaDebug
    const current = game.arena.definition
    const [theme, setTheme] = useState(session.appearance.theme)
    const [seed, setSeed] = useState(String(session.appearance.seed))
    const unchanged = theme === session.appearance.theme && Number(seed) === session.appearance.seed
    const [index, select] = useState(arenas.findIndex(a => a.id === current.id))
    const [error, setError] = useState("")
    const [zones, setZones] = useState(session.zones)
    const idle = useGameState(game.state) === "idle"
    const selected = arenas[index]
    const apply = (action: "demo" | "apply" | "leave") => {
        try {
            if (action === "leave") game.applyArena(null)
            else game.applyArena(selected, action === "demo", { theme, seed: seed === "" ? NaN : Number(seed) })
            close()
        } catch (e) {
            setError((e as Error).message)
        }
    }
    return (
        <Box sx={{ flexDirection: "column", gap: 0.5 }}>
            <Typography variant="subtitle2">Arena {session.active ? "· teste temporário" : ""}</Typography>
            <label htmlFor="arena-size">Tamanho</label>
            <select
                id="arena-size"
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
            <label htmlFor="arena-theme">Tema</label>
            <select id="arena-theme" style={{ padding: 7 }} disabled={!idle} value={theme} onChange={(e) => setTheme(e.target.value as ArenaThemeId)}>
                {themes.map((t) => (
                    <option key={t.id} value={t.id}>
                        {t.label}
                    </option>
                ))}
            </select>
            <label htmlFor="arena-seed">Seed visual</label>
            <input
                id="arena-seed"
                type="number"
                min={0}
                max={4294967295}
                style={{ padding: 7 }}
                disabled={!idle}
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
            />
            <Typography variant="caption">
                Ativa: {current.cols}×{current.rows} · Aliados: {current.rows - current.enemyRows} fileiras · {game.playerTeam.getLength()}/
                {game.max_characters_in_board} (teto {current.capacity.allies})<br />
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
            <Button variant="outlined" disabled={!idle || (selected.id === current.id && unchanged)} onClick={() => apply("apply")}>
                Aplicar arena
            </Button>
            <Button disabled={!idle || selected.capacity.allies < 12} onClick={() => apply("demo")}>
                Montar confronto ampliado
            </Button>
            {game.hasArenaOverride && (
                <Button color="warning" disabled={!idle} onClick={() => apply("leave")}>
                    Sair do teste e restaurar partida
                </Button>
            )}
            {error && <Alert severity="warning">{error}</Alert>}
        </Box>
    )
}
