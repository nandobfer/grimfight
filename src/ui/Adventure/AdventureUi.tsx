import { previewMode } from "../../game/systems/Adventure/Expedition/AdventurePersistence"
import { useEffect, useState } from "react"
import { AdventureTouchControls } from "./AdventureTouchControls"
import { Button, Paper, Stack, ThemeProvider, Typography } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { DungeonInspector } from "./DungeonSettings"
import { training, type AdventureView } from "../../game/systems/Adventure/AdventureTypes"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import { useMuiTheme } from "../hooks/useMuiTheme"
import { AdventureEconomyHud } from "./AdventureEconomyHud"
import { ItemTooltip } from "../ItemTooltip"
import { AdventurePartyHud } from "./AdventurePartyHud"

function Meter({ value, max, extra = 0, color }: { value: number; max: number; extra?: number; color: string }) {
    const span = Math.max(max, value + extra, 1)
    const fill = (value / span) * 100,
        end = ((value + extra) / span) * 100
    return (
        <div
            style={{
                borderRadius: 4,
                textAlign: "center",
                fontSize: 13,
                textShadow: "1px 1px #000",
                background: `linear-gradient(90deg,${color} ${fill}%,#957743 ${fill}% ${end}%,#201b26 ${end}%)`,
            }}
        >
            {value} / {max}
            {extra > 0 && ` + ${extra}`}
        </div>
    )
}

const toggle = () => EventBus.emit("adventure-toggle")
export function AdventureUi({ choose, quit }: { choose: () => void; quit: () => void }) {
    const theme = useMuiTheme()
    const [view, set] = useState<AdventureView>()
    useEffect(() => {
        EventBus.on("adventure-view", set)
        EventBus.emit("adventure-query")
        return () => {
            EventBus.off("adventure-view", set)
        }
    }, [])
    if (!view) return null
    const { hp, max, shield, mana, capacity, ability, phase, remaining } = view
    const e = view.expedition
    const act = (action: string) => EventBus.emit("expedition-action", action)
    const exit = (fn: () => void) => {
        if (
            phase === "defeat" ||
            view.host === false ||
            confirm(
                `Sair${view.group ? " e encerrar a sala" : ""}? ${view.config.floor === 1 ? "Ainda não existe progresso salvo." : `Retomada no início do andar ${view.config.floor}.`}`,
            )
        )
            fn()
    }
    const hero = view.formation?.local ?? view.hero
    return (
        <ThemeProvider theme={theme}>
            <ItemTooltip />
            {phase === "playing" && e && (
                <>
                    {e.preview && view.host !== false && e.phase === "explore" && (
                        <Paper
                            sx={{
                                display: "block",
                                position: "fixed",
                                right: 8,
                                bottom: 8,
                                maxWidth: 250,
                                p: 1,
                                zIndex: 5,
                                pointerEvents: "auto",
                                background: "#140e17e8",
                            }}
                        >
                            {Object.entries({
                                gate: "Antessala",
                                fill: "Grupo completo",
                                gear: "Equipamentos",
                                fall: "Queda",
                                save: "Checkpoint",
                            }).map(([key, name]) => (
                                <Button size="small" key={key} onClick={() => act(key)}>
                                    {name}
                                </Button>
                            ))}
                            {[5, 10, 25, 50].map((f) => (
                                <Button size="small" key={f} onClick={() => act(String(f))}>
                                    {f}
                                </Button>
                            ))}
                            <Button onClick={() => act(prompt("Andar") ?? "")}>Andar…</Button>
                        </Paper>
                    )}
                    {(e.phase === "battle" || e.warning || e.ready || e.progress !== undefined) && (
                        <Paper
                            sx={{
                                display: "block",
                                position: "fixed",
                                left: "50%",
                                transform: "translateX(-50%)",
                                top: 12,
                                zIndex: 6,
                                p: 1.5,
                                width: "min(360px,65vw)",
                                textAlign: "center",
                                color: "white",
                                background: "#150e1df5",
                                border: "1px solid #be985e",
                                pointerEvents: e.ready ? "auto" : "none",
                            }}
                        >
                            {e.phase === "battle" && (
                                <>
                                    <strong>Rei Esqueleto · Fase {e.rage ? 2 : 1}</strong>
                                    <Meter value={e.hp} max={e.max} color={e.rage ? "#226dac" : "#a82840"} />
                                    <strong>{e.attack}</strong>
                                </>
                            )}
                            {e.warning && <Typography color="warning.light">{e.warning}</Typography>}
                            {e.progress !== undefined && <>Reanimando · {e.progress}%</>}
                            {e.ready && (
                                <Stack>
                                    <strong>{e.phase === "won" ? `Descer para o andar ${view.config.floor + 1}` : "Rei Esqueleto"}</strong>
                                    <small>
                                        {e.names?.join(" · ")} · {e.ready.length}/{e.names?.length} prontos
                                    </small>
                                    <Button variant="contained" onClick={() => act("ready")}>
                                        {view.group ? "Estou pronto" : e.phase === "won" ? "Descer" : "Enfrentar"}
                                    </Button>
                                    <Button onClick={() => act("cancel")}>Cancelar</Button>
                                </Stack>
                            )}
                        </Paper>
                    )}
                </>
            )}
            {view.touch && <AdventureTouchControls input={view.touch} action={view.action} />}
            <Paper
                className="adventure-hud"
                sx={{
                    display: "block",
                    '& > .party-body .MuiBox-root, & > [aria-label="Recrutamento"] .MuiBox-root': { display: "block" },
                    position: "fixed",
                    zIndex: 2,
                    left: "calc(var(--left) + 8px)",
                    top: "calc(var(--top) + 8px)",
                    p: 1.5,
                    pointerEvents: "auto",
                    background: "#100c16e8",
                    color: "white",
                    border: "1px solid #7d6045",
                }}
            >
                <Stack direction="row" spacing={1.5}>
                    <CharacterAvatar name={hero} size={58} />
                    <Stack spacing={0.5} minWidth={195}>
                        <strong style={{ textTransform: "capitalize" }}>
                            {hero} · Nv. {view.formation?.rows.find((r) => r.name === hero)?.level ?? training.level} · Andar {view.config.floor}
                        </strong>
                        <Meter value={hp} max={max} extra={shield} color="#287050" />
                        <Meter value={mana} max={capacity} color="#2359a5" />
                        <small>
                            {ability} · {shield ? "Ativa" : mana >= capacity ? "Pronta" : "Carregando"}
                        </small>
                    </Stack>
                </Stack>
                {view.formation && phase === "playing" && <AdventurePartyHud party={view.formation} />}
                {(phase === "playing" || (phase === "paused" && view.group)) && <AdventureEconomyHud view={view} />}
                {view.notice && (
                    <Typography color="warning.light" role="status">
                        {view.notice}
                    </Typography>
                )}
            </Paper>
            {phase === "playing" ? (
                <Button
                    variant="contained"
                    sx={{ position: "fixed", right: "calc(var(--right) + 8px)", top: "calc(var(--top) + 8px)" }}
                    onClick={toggle}
                >
                    <span className="mouse-help">{view.group ? "Menu · Esc" : "Pausar · Esc"}</span>
                    <span className="touch-help">{view.group ? "Menu" : "Pausar"}</span>
                </Button>
            ) : (
                <Stack
                    sx={{
                        position: "fixed",
                        inset: "var(--top) var(--right) var(--bottom) var(--left)",
                        bgcolor: "#08050a99",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <Paper
                        sx={{
                            p: 3,
                            boxSizing: "border-box",
                            maxWidth: "100%",
                            border: "1px solid #7d6045",
                            background: "#140e17",
                            maxHeight: "94%",
                            overflowY: "auto",
                        }}
                    >
                        <Stack spacing={1.5} textAlign="center">
                            <Typography variant="h5">
                                {phase === "paused" && view.group
                                    ? "Menu"
                                    : { paused: "Pausa", victory: "Vitória", defeat: "Expedição encerrada" }[phase]}
                            </Typography>
                            <Typography>Inimigos restantes: {remaining}</Typography>
                            {phase === "defeat" && (
                                <Typography>
                                    Andar {view.config.floor} · Chefes derrotados: {e?.bossesDefeated ?? view.config.floor - 1} ·{" "}
                                    {view.formation?.rows.map((r) => r.name).join(", ")}
                                </Typography>
                            )}
                            {!view.group && previewMode() && <DungeonInspector view={view} />}
                            {phase === "paused" && (
                                <Button variant="contained" onClick={toggle}>
                                    Continuar
                                </Button>
                            )}
                            {view.host !== false && (
                                <Button onClick={() => EventBus.emit("adventure-restart")}>
                                    {phase === "defeat" ? "Nova partida" : "Reiniciar encontro"}
                                </Button>
                            )}
                            <Button onClick={() => exit(choose)}>{view.group ? "Sair para o lobby" : "Trocar de herói"}</Button>
                            <Button onClick={() => exit(quit)}>Voltar ao menu</Button>
                        </Stack>
                    </Paper>
                </Stack>
            )}
        </ThemeProvider>
    )
}
