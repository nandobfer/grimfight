import { humanLimit } from '../../game/systems/Adventure/Party/PartyLimits'
import {dungeonChoices,dungeonLabel} from "../../game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { AdventurePersistence } from "../../game/systems/Adventure/Expedition/AdventurePersistence"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"
import { useEffect, useReducer, useState } from "react"
import { Button, Stack, Typography, TextField } from "@mui/material"
import { CharacterRegistry } from "../../game/creature/CharacterRegistry"
import { pilots, training } from "../../game/systems/Adventure/AdventureTypes"
import { renderDescription } from "../../game/tools/TokenizedText"
import { AdventureHeroPreview } from "../Adventure/AdventureHeroPreview"
import { AdventureSession } from "../../game/systems/Adventure/Multiplayer/AdventureSession"
import type { Launch } from "../../game/systems/Adventure/AdventureTypes"
import { presets } from "../../game/systems/Adventure/Dungeon/DungeonGenerator"

import { a08 } from '../../game/systems/Adventure/Heroes/AdventureA08'
import { characterPortraitPath } from '../../game/creature/visual/CreatureRigCatalog'
import { a09 } from '../../game/systems/Adventure/Heroes/AdventureA09'
import {a10} from '../../game/systems/Adventure/Heroes/AdventureA10'
const style = { ...a08, ...a09, ...a10, maximus: "Corpo a corpo · Defesa", laherce: "À distância · Arco", megumin: "À distância · Magia" }
import { entryProgress } from '../../game/systems/Adventure/Expedition/AdventureExperience'
import { adventureSheet } from '../../game/systems/Adventure/AdventureCharacterPresentation'
export function AdventureHeroSelection({ start, back }: { start: (request: Launch) => void; back: () => void }) {
    const [checkpoint, setCheckpoint] = useState(() => {
        try {
            return new AdventurePersistence(ItemRegistry).read()
        } catch {
            return "invalid" as const
        }
    })
    const [s] = useState(() => new AdventureSession(start, () => {
        try {
            const current = new AdventurePersistence(ItemRegistry).read()
            setCheckpoint(current)
            return current
        } catch {
            setCheckpoint("invalid")
        }
    }))
    function begin() {
        if (checkpoint && !s.roster.saved) {
            if (!confirm("Nova aventura apagará a expedição anterior. Continuar?")) return
            try {
                new AdventurePersistence(ItemRegistry).discard(checkpoint)
                setCheckpoint(undefined)
            } catch {
                return alert("O checkpoint mudou ou o armazenamento está indisponível. Reabra a Aventura.")
            }
        }
        s.start()
    }
    const preview = new URLSearchParams(location.search).get("preview") === "party"
    const level = s.roster.saved ? entryProgress(s.roster.saved).level : training.level
    useEffect(() => {
        if (preview && new URLSearchParams(location.search).has("shared")) s.lobby.shared = true
    }, [preview, s])
    const [, refresh] = useReducer((n) => n + 1, 0)
    const [code, setCode] = useState("")
    const [copy, setCopy] = useState("")
    const [online, setOnline] = useState(navigator.onLine)
    useEffect(() => {
        const update = () => setOnline(navigator.onLine)
        window.addEventListener("online", update)
        window.addEventListener("offline", update)
        return () => {
            window.removeEventListener("online", update)
            window.removeEventListener("offline", update)
        }
    }, [])
    useEffect(() => {
        let cancelled = false
        s.changed = refresh
        queueMicrotask(() => {
            if (!cancelled && location.hash.startsWith("#aventura=")) {
                const invite = location.hash.slice(10)
                setCode(invite)
                if (navigator.onLine) s.connect(invite)
                history.replaceState(null, "", location.pathname + location.search)
            }
        })
        return () => {
            cancelled = true
            s.changed = () => {}
            if (!s.active) s.close()
        }
    }, [s])
    const chosen = s.me?.hero,
        l = s.lobby
    const link = location.origin + location.pathname + "#aventura=" + s.code
    async function clipboard(value: string) {
        try {
            await navigator.clipboard.writeText(value)
            setCopy("Copiado!")
        } catch {
            setCopy(value)
        }
    }
    return (
        <Stack
            spacing={1.25}
            alignItems="center"
            textAlign="center"
            width="100%"
            sx={{
                "& > .MuiStack-root": { flexWrap: "wrap", justifyContent: "center", rowGap: 1 },
                "& button[aria-pressed]": { minWidth: 140 },
                overflowWrap: "anywhere",
            }}
        >
            <Typography variant="h5">Aventura · Escolha seu herói</Typography>
            {s.host &&
                checkpoint &&
                !s.code &&
                (checkpoint === "invalid" ? (
                    <strong>Expedição incompatível ou armazenamento indisponível.</strong>
                ) : (
                    <Stack>
                        <strong>
                            Continuar expedição · {checkpoint.seats[0].hero} · Andar {checkpoint.config.floor}
                            {checkpoint.floor ? " em andamento" : ""} · Nv. {entryProgress(checkpoint).level}
                        </strong>
                        <small>
                            <img width={58} alt="" src={`/assets/arenas/previews/${checkpoint.config.theme}/classic.webp`}/> {dungeonLabel(checkpoint.config.theme)} · {presets[checkpoint.config.size].label} · {new Date(checkpoint.date).toLocaleString()} ·{" "}
                            {[...checkpoint.seats.map((p) => p.hero), ...checkpoint.members.map((m) => m.name)].join(" · ")}
                        </small>
                        <Stack direction="row">
                            <Button disabled={s.busy || AdventureSession.fallen(checkpoint)} onClick={() => s.resume(checkpoint, true)}>
                                Continuar sozinho
                            </Button>
                            <Button disabled={!online || s.busy} onClick={() => s.resume(checkpoint, false)}>
                                Reunir grupo
                            </Button>
                        </Stack>
                        {AdventureSession.fallen(checkpoint) && <small>Seu herói está caído. Reúna o grupo com um herói vivo para reanimá-lo.</small>}
                    </Stack>
                ))}
            {preview && s.host && (
                <Button
                    variant={l.shared ? "contained" : "outlined"}
                    onClick={() => {
                        l.shared = !l.shared
                        s.configure(l.config.size, l.seed)
                    }}
                >
                    Prévia · Humanos com trait comum
                </Button>
            )}
            {l.shared && <small>Prévia cooperativa: J1 Laherce, J2 Vania, J3 Megumin e J4 Maximus ao iniciar.</small>}
            <Stack direction="row" spacing={1}>
                {dungeonChoices.map(({id,label})=><Button key={id} disabled={!s.host||!!s.roster.saved} aria-pressed={l.config.theme===id} variant={l.config.theme===id?'contained':'outlined'} onClick={()=>s.configure(l.config.size,l.seed,id)}>
                    <Stack alignItems="center"><img src={`/assets/arenas/previews/${id}/classic.webp`} width={88} alt=""/>{label}</Stack>
                </Button>)}
            </Stack>
            <Stack direction="row" alignItems="center" spacing={1}>
                {(Object.keys(presets) as (keyof typeof presets)[]).map((size) => (
                    <Button
                        key={size}
                        disabled={!s.host}
                        variant={size === l.config.size ? "contained" : "outlined"}
                        onClick={() => s.configure(size, l.seed)}
                    >
                        {presets[size].label}
                    </Button>
                ))}
                <TextField
                    size="small"
                    label="Seed"
                    placeholder="Aleatória"
                    sx={{ width: 145 }}
                    disabled={!s.host}
                    value={l.seed}
                    onChange={(e) => s.configure(l.config.size, e.target.value)}
                />
                {s.host && (
                    <Button onClick={() => s.configure(l.config.size, String(crypto.getRandomValues(new Uint32Array(1))[0]))}>Nova seed</Button>
                )}
            </Stack>
            <Stack width="100%" sx={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(155px,1fr))',gap:1, maxHeight:'45dvh',minHeight:140,overflowY:'auto',overscrollBehavior:'contain',touchAction:'pan-y'}}>
                {pilots.map((hero) => (
                    <Button
                        key={hero}
                        aria-pressed={hero === chosen}
                        disabled={s.busy || l.members.some((m) => m.id !== s.id && m.hero === hero)}
                        onClick={() => s.choose(hero)}
                        variant="outlined"
                        sx={{
                            flex: 1,
                            flexDirection: "column",
                            gap: 0.3,
                            py: 1,
                            "&.Mui-disabled": { color: "#e0c0a8", opacity: 0.65 },
                            color: "white",
                            borderColor: hero === chosen ? "#f8be55" : "#60484c",
                            bgcolor: hero === chosen ? "#65341466" : "#130d18",
                        }}
                    >
                        {hero === chosen ? <AdventureHeroPreview hero={hero} /> : <img loading="lazy" width={84} height={84} alt="" src={`/assets/${characterPortraitPath(hero)}`} />}
                        {hero[0].toUpperCase() + hero.slice(1)} · Nv. {level}
                        <Typography variant="caption">
                            {l.members.some((m) => m.hero === hero && m.id !== s.id)
                                ? `Reservado · J${l.members.find((m) => m.hero === hero)?.slot}`
                                : style[hero]}
                        </Typography>
                        <Typography color="warning.light">{CharacterRegistry.definition(hero).profile.abilityName}</Typography>
                    </Button>
                ))}
            </Stack>
            <Typography component="div">
                {chosen ? renderDescription(CharacterRegistry.definition(chosen).ctor.describeAbility(adventureSheet(CharacterRegistry.definition(chosen), level))) : "Selecione um herói disponível."}
            </Typography>
            <Stack direction="row" spacing={2} alignItems="center">
                <strong>Grupo · {l.members.length}/{humanLimit}</strong>
                {l.members.map((m) => (
                    <Typography key={m.id} color={m.ready && m.online ? "success.light" : "warning.light"}>
                        J{m.slot}
                        {m.id === s.id ? " (você)" : ""} · {m.hero || "Escolhendo"} ·{" "}
                        {!m.online ? "Reconectando" : m.id === "host" ? "Anfitrião" : m.ready ? "Pronto" : "Aguardando"}
                    </Typography>
                ))}
            </Stack>
            {s.host && (
                <Stack direction="row" spacing={1} alignItems="center">
                    {s.code ? (
                        <>
                            <strong data-testid="room">{s.code}</strong>
                            <Button onClick={() => clipboard(s.code)}>Copiar código</Button>
                            <Button onClick={() => clipboard(link)}>Copiar link</Button>
                            <span style={{ userSelect: "all" }}>{copy}</span>
                        </>
                    ) : (
                        <>
                            <Button disabled={!online || s.busy} variant="outlined" onClick={() => s.connect()}>
                                Convidar amigos
                            </Button>
                            <TextField label="Código da sala" size="small" value={code} onChange={(e) => setCode(e.target.value)} />
                            <Button disabled={!online || s.busy} onClick={() => s.connect(code)}>
                                Entrar com código
                            </Button>
                        </>
                    )}
                </Stack>
            )}
            {!l.validSeed && <small>Seed: 0 a 4294967295</small>}
            {s.needsAlly && <small>É preciso um herói vivo para reanimar o anfitrião.</small>}
            {s.status && (
                <Typography role="status" color="warning.light">
                    {s.status}
                </Typography>
            )}
            {!online && <strong role="status">O modo cooperativo precisa de conexão com a internet.</strong>}
            <small className="touch-help">Mova com o direcional esquerdo, mire com o direito e toque na ação para abrir portas.</small>
            <small className="mouse-help">WASD ou setas para mover · Mire com o mouse para atacar · E ou clique para abrir portas</small>
            <Stack direction="row" spacing={2}>
                <Button onClick={back}>Voltar</Button>
                {s.host ? (
                    <Button variant="contained" disabled={!l.canStart || s.busy || s.needsAlly} onClick={begin}>
                        {checkpoint && !s.roster.saved ? "Nova aventura" : "Iniciar aventura"}
                    </Button>
                ) : (
                    <Button variant="contained" disabled={!chosen || s.busy} onClick={() => s.ready()}>
                        {s.me?.ready ? "Cancelar prontidão" : "Estou pronto"}
                    </Button>
                )}
            </Stack>
        </Stack>
    )
}
