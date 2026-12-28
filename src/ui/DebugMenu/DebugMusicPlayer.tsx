import { useEffect, useState } from "react"
import { Button, Checkbox, FormControlLabel, Stack, Typography } from "@mui/material"
import { audioSession } from "../../game/systems/Audio/AudioSession"
import { tracks, music } from "../../game/systems/Audio/MusicCatalog"
import { AudioDirector } from "../../game/systems/Audio/AudioDirector"

export function DebugMusicPlayer() {
    const player = audioSession.music
    const [repeat, setRepeat] = useState(true)
    useEffect(() => () => {
        if (AudioDirector.current?.debug) player?.stop()
    }, [player])
    const info = player?.snapshot
    const track = info?.key && music[info.key]
    const paused = info?.state === "Pausada"
    return <Stack gap={1}>
        <Typography>Músicas</Typography>
        {tracks.map(key => <Button key={key} disabled={!player} onClick={() => {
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
