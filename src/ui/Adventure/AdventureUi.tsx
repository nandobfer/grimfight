import { previewMode } from "../../game/systems/Adventure/Expedition/AdventurePersistence"
import { useEffect, useState } from "react"
import { Box, Button, Paper, Stack, ThemeProvider, Typography } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { DungeonInspector } from "./DungeonSettings"
import { pilots,type AdventureView } from "../../game/systems/Adventure/AdventureTypes"
import { useMuiTheme } from "../hooks/useMuiTheme"
import { AdventureDebugMenu } from "./AdventureDebugMenu"
import { AudioSettingsDialog } from "../Audio/AudioSettingsDialog"
import type { EconomyView } from "../../game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { companions, candidates } from "../../game/systems/Adventure/Party/AdventureRecruitment"
import { memberships } from "../../game/systems/Adventure/Party/AdventureTraits"
export const scrollBody = {
    display: "block",
    overflowY: "auto",
    overscrollBehavior: "contain",
    touchAction: "pan-y",
    maxHeight: "calc(100dvh - 32px)",
}
export function AdventureUi({ choose, quit }: { choose: () => void; quit: () => void }) {
    const theme = useMuiTheme()
    const [view, set] = useState<AdventureView>()
    const [data, update] = useState<EconomyView>()
    const [notice, notify] = useState("")
    const [covered, cover] = useState(false)
    useEffect(() => {
        const exit = (key: string) => (key === "choose" ? choose() : quit())
        EventBus.on("adventure-exit", exit)
        return () => {
            EventBus.off("adventure-exit", exit)
        }
    }, [choose, quit])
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
        EventBus.on("adventure-overlay", cover)
        EventBus.on("adventure-economy", sync)
        EventBus.on("adventure-view", set)
        EventBus.emit("adventure-query")
        return () => {
            EventBus.off("adventure-overlay", cover)
            EventBus.off("adventure-view", set)
            EventBus.off("adventure-economy", sync)
            window.clearTimeout(timer)
        }
    }, [])
    if (!view) return null
    const { phase, formation: party } = view
    const e = view.expedition
    const act = (action: string) => EventBus.emit("expedition-action", action)
    const inventory = !!data?.panel || covered
    const browsing = inventory
    return (
        <ThemeProvider theme={theme}>
            {phase==="paused" && <AudioSettingsDialog adventure />}
            {phase === "playing" && party && (
                <>
                    {party.preview && !browsing && (
                        <Box
                            component="details"
                            sx={{
                                ...scrollBody,
                                position: "fixed",
                                right: 12,
                                bottom: heroPreview()?180:18,
                                width: 190,
                                background: "#17101afa",
                                border: "1px solid #97724b",
                                p: 1,
                                maxHeight: "60dvh",
                            }}
                        >
                            <summary style={{ cursor: "pointer" }}>Prévia · Grupo</summary>
                            {heroPreview()&&<>
                                {previewMode()==='a09' && <Button fullWidth onClick={()=>EventBus.emit('party-preview','door')}>Abrir/fechar porta próxima</Button>}
                                {!view.group&&<label>Trocar de herói · nova tentativa
                                    <select aria-label="Trocar de herói" value={view.hero} onChange={e=>EventBus.emit('a08-hero',e.target.value)}>
                                        {pilots.map(n=><option key={n}>{n}</option>)}
                                    </select>
                                </label>}
                                <Button fullWidth onClick={()=>EventBus.emit('party-preview','resource')}>Completar recurso</Button>
                                {previewMode()==='a10'&&<Button fullWidth onClick={()=>EventBus.emit('party-preview','wound')}>Ferir grupo</Button>}
                                {previewMode()==='a10'&&<Button fullWidth onClick={()=>EventBus.emit('party-preview','split')}>Separar grupo</Button>}
                                {previewMode()==='a10'&&<label>Destino <select onChange={e=>EventBus.emit('party-preview','destiny:'+e.target.value)}>{[0,1,40,60,70,80,90,95,100].map(n=><option key={n} value={n}>{n||'Aleatório'}</option>)}</select></label>}
                                {party.rows.filter(r=>!r.human).map(r=><Button key={r.id} onClick={()=>EventBus.emit('party-preview','-'+r.id.slice(4))}>Remover {r.name}</Button>)}
                            </>}
                            {Object.entries({
                                gate: "Ir à antessala",
                                fight: ['a08','a09'].includes(previewMode()??'')?'Sala aberta':"Preparar combate",
                                corridor: "Combate no corredor",
                                roll: "Sortear oferta",
                                restore: "Restaurar oferta",
                                fill: "Preencher grupo",
                                clear: "Limpar NPCs",
                            }).map(([id, label]) => (
                                <Button key={id} fullWidth onClick={() => EventBus.emit("party-preview", id)}>
                                    {label}
                                </Button>
                            ))}
                            <small>Oferecer compatível / adicionar</small>
                            {companions.map((n) => (
                                <Stack key={n} direction="row">
                                    <Button
                                        disabled={
                                            !candidates(
                                                party.rows.filter((r) => r.human).map((r) => r.name),
                                                memberships,
                                            ).some((c) => c.name === n)
                                        }
                                        fullWidth
                                        onClick={() => EventBus.emit("party-preview", n)}
                                    >
                                        {n}
                                    </Button>
                                    <Button aria-label={"Adicionar " + n} onClick={() => EventBus.emit("party-preview", "+" + n)}>
                                        +
                                    </Button>
                                </Stack>
                            ))}
                        </Box>
                    )}
                </>
            )}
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
                </>
            )}
            {!covered && data?.panel === "debug" && (
                <Stack sx={{ position: "fixed", left: 10, top: 110 }}>
                    <AdventureDebugMenu open restart={view.host !== false} />
                    {notice && <Typography role="status">{notice}</Typography>}
                </Stack>
            )}
            {!covered && phase === "paused" && !view.group && previewMode() && (
                <Stack
                    sx={{
                        position: "fixed",
                        left: 8,
                        top: 6,
                        background: "#150e1d",
                        pointerEvents: "auto",
                        maxHeight: "95dvh",
                        overflowY: "auto",
                    }}
                >
                    <DungeonInspector view={view} />
                </Stack>
            )}
        </ThemeProvider>
    )
}
import { heroPreview } from '../../game/systems/Adventure/Heroes/AdventureA09'
