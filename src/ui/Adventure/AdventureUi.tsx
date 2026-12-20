import { previewMode } from "../../game/systems/Adventure/Expedition/AdventurePersistence"
import { useEffect, useState } from "react"
import { AdventureTouchControls } from "./AdventureTouchControls"
import { Button, Paper, Stack, ThemeProvider, Typography } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { DungeonInspector } from "./DungeonSettings"
import { training, type AdventureView } from "../../game/systems/Adventure/AdventureTypes"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import { useMuiTheme } from "../hooks/useMuiTheme"
import { Counters } from "../Counters/Counters"
import { AdventureDebugMenu } from "./AdventureDebugMenu"
import { AdventureRecruitmentPanel } from "./AdventureRecruitmentPanel"
import type { EconomyView } from "../../game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventurePartyHud } from "./AdventurePartyHud"

function Meter({
    value,
    max,
    extra = 0,
    color,
    graphic,
}: {
    value: number
    max: number
    extra?: number
    color: string
    graphic?: boolean
}) {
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
            {graphic ? "\u00a0" : `${value} / ${max}`}
        </div>
    )
}

const toggle = () => EventBus.emit("adventure-toggle")
export function AdventureUi({ choose, quit }: { choose: () => void; quit: () => void }) {
    const theme = useMuiTheme()
    const [view, set] = useState<AdventureView>()
    const [data, update] = useState<EconomyView>()
    const [notice, notify] = useState("")
    useEffect(() => {
        let timer: number | undefined
        const sync = (next: EconomyView) => {
            update(next)
            if (next.full || (next.panel !== "debug" && next.panel !== "recruit")) notify("")
            else if (next.message) {
                window.clearTimeout(timer)
                notify(next.message)
                timer = window.setTimeout(() => notify(""), 2300)
            }
        }
        EventBus.on("adventure-economy", sync)
        EventBus.on("adventure-view", set)
        EventBus.emit("adventure-query")
        return () => {
            EventBus.off("adventure-view", set)
            EventBus.off("adventure-economy", sync)
            window.clearTimeout(timer)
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
                `Sair${view.group ? " e encerrar a sala" : ""}? Você poderá continuar de onde parou no andar ${view.config.floor}.`,
            )
        ) {
            if(phase!=='defeat'&&view.host!==false){
                const result={ok:false}
                EventBus.emit('adventure-save-exit',result)
                if(!result.ok&&!confirm('Não foi possível salvar. Cancelar para tentar novamente ou sair perdendo as últimas alterações?'))return
            }
            fn()
        }
    }
    const hero = view.formation?.local ?? view.hero
    const inventory = data?.panel === "bag" || data?.panel === "shop"
    const active = phase === "playing" && hp > 0 && !view.notice
    return (
        <ThemeProvider theme={theme}>
            {phase === "playing" && e && (
                <>
                    {!inventory && e.preview && view.host !== false && e.phase === "explore" && (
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
                            className={inventory && e.phase === "battle" ? "adventure-boss-browsing" : undefined}
                            sx={{
                                display: "block",
                                position: "fixed",
                                left: "50%",
                                transform: "translateX(-50%)",
                                top: "calc(var(--top) + 12px)",
                                "@media (max-width: 1200px)": { top: "calc(var(--top) + 52px)" },
                                "@media (max-width: 760px)": { p: 0.5, fontSize: 13 },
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
            {!data?.panel && view.touch && <AdventureTouchControls input={view.touch} action={view.action} />}
            <Paper
                className={`adventure-hud${inventory ? " browsing" : ""}${e?.phase === "battle" ? " battling" : ""}`}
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
                            {hero} · Nv. {view.formation?.rows.find((r) => r.name === hero)?.level ?? training.level}
                        </strong>
                        <Meter value={hp} max={max} extra={shield} color="#287050" graphic />
                        <Meter value={mana} max={capacity} color="#2359a5" />
                        <small>
                            {ability} · {shield ? "Ativa" : mana >= capacity ? "Pronta" : "Carregando"}
                        </small>
                    </Stack>
                </Stack>
                {view.formation && phase === "playing" && <AdventurePartyHud party={view.formation} browsing={inventory} />}
                {active && data && (!data.panel || data.panel === "debug") && (
                    <AdventureDebugMenu open={data.panel === "debug"} restart={view.host !== false} />
                )}
                {active && data?.panel === "recruit" && view.formation && data.formation?.offer && (
                    <AdventureRecruitmentPanel
                        key={data.formation.revision}
                        data={data}
                        party={view.formation}
                        offer={data.formation.offer}
                        revision={data.formation.revision}
                    />
                )}
                {notice && (
                    <Typography
                        role="status"
                        sx={{ position: "fixed", bottom: 20, left: "40%", zIndex: 1510, background: "#241923", p: 1 }}
                    >
                        {notice}
                    </Typography>
                )}
                {view.notice && (
                    <Typography color="warning.light" role="status">
                        {view.notice}
                    </Typography>
                )}
            </Paper>
            <Stack
                direction="row"
                alignItems="center"
                spacing={1}
                sx={{ position: "fixed", right: "calc(var(--right) + 8px)", top: "calc(var(--top) + 8px)" }}
            >
                {data && <Counters gameFloor={view.config.floor} playerLives={`${hp}/${max}`} playerGold={data.wallet.gold} />}
                {phase === "playing" && (
                    <Button variant="contained" size="small" onClick={toggle}>
                        <span className="mouse-help">{view.group ? "Menu · Esc" : "Pausar · Esc"}</span>
                        <span className="touch-help">{view.group ? "Menu" : "Pausar"}</span>
                    </Button>
                )}
            </Stack>
            {phase !== "playing" && (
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
