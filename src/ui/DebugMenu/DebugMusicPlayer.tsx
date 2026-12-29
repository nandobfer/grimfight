import { useEffect, useRef, useState } from "react"
import { Button, Checkbox, FormControlLabel, Stack, Typography } from "@mui/material"
import { audioSession } from "../../game/systems/Audio/AudioSession"
import { tracks, music } from "../../game/systems/Audio/MusicCatalog"
import { AudioDirector } from "../../game/systems/Audio/AudioDirector"
import { adventureCatalog, privateTracks } from "../../game/systems/Audio/AdventureMusicCatalog"

export function DebugMusicPlayer() {
    const player = audioSession.music
    const [repeat, setRepeat] = useState(true)
    const [error,setError] = useState(false)
    const checking=useRef<AbortController | undefined>(undefined)
    const [busy,setBusy]=useState(false)
    const available = () => privateTracks.filter(key=>adventureCatalog.available(key))
    const [attached,setAttached] = useState(available)
    useEffect(() => () => {
        checking.current?.abort()
        if (AudioDirector.current?.debug) player?.stop()
    }, [player])
    const info = player?.snapshot
    const track = info?.key && music[info.key]
    const paused = info?.state === "Pausada"
    return <Stack gap={1}>
        <Typography>Músicas</Typography>
        {!!privateTracks.length && <Button component="label" disabled={busy}>
            {busy ? "Conferindo blocos…" : error ? "Confira os blocos e use HTTPS ou localhost" : "Escuta privada · selecionar todos os blocos de uma ou mais músicas"}
            <input hidden multiple type="file" accept=".mp3" onChange={async event=>{
                const files=Array.from(event.target.files ?? [])
                event.target.value=""
                checking.current?.abort()
                const check=checking.current=new AbortController()
                setBusy(true)
                const ok=await adventureCatalog.audition(files,check.signal)
                if(check.signal.aborted) return
                setBusy(false)
                setError(!ok)
                if(ok) setAttached(available())
            }}/>
        </Button>}
        {[...tracks,...attached].map(key => <Button key={key} disabled={!player} onClick={() => {
            AudioDirector.current?.stopPreview()
            player?.stop()
            player?.select(key, repeat)
        }}>{music[key].title} · r{music[key].revision}</Button>)}
        <Typography variant="caption" role="status">
            {info?.state ?? "Web Audio indisponível"} {track && info && `${track.title} · ${Math.floor(info.position)} / ${Math.ceil(track.frames / track.rate)} s`}
        </Typography>
        <Stack direction="row" flexWrap="wrap">
            <FormControlLabel label="Loop" control={<Checkbox checked={repeat} onChange={(_, value) => {
                setRepeat(value)
                if (info?.key) player?.select(info.key, value)
            }} />} />
            <Button disabled={!track} onClick={() => player?.pause(!paused)}>{paused ? "Continuar" : "Pausar"}</Button>
            <Button onClick={() => player?.stop()}>Parar música</Button>
            {info?.state === "Falha ao carregar" && <Button onClick={() => player?.retry()}>Tentar novamente</Button>}
        </Stack>
    </Stack>
}
