import { useEffect, useState, useSyncExternalStore } from "react"
import {
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    FormControlLabel,
    Slider,
    Stack,
    Switch,
    Typography,
} from "@mui/material"
import { audioSettings, defaults } from "../../game/systems/Audio/AudioSettings"
import { EventBus } from "../../game/tools/EventBus"
import { audioSession } from "../../game/systems/Audio/AudioSession"

const labels = { master: "Geral", music: "Música", combat: "Combate", ambient: "Ambientação", interface: "Interface" }
export function AudioSettingsDialog({ adventure = false, disabled = false }: { adventure?: boolean; disabled?: boolean }) {
    const [open, setOpen] = useState(false)
    const prefs = useSyncExternalStore(audioSettings.subscribe, audioSettings.read, audioSettings.read)
    useEffect(() => {
        if (!adventure) return
        const show = () => setOpen(true)
        EventBus.on("audio-settings", show)
        return () => {
            EventBus.off("audio-settings", show)
        }
    }, [adventure])
    return (
        <>
            {!adventure && (
                <Button disabled={disabled} variant="outlined" onClick={() => setOpen(true)}>
                    Áudio
                </Button>
            )}
            <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs" onKeyDown={(e) => e.stopPropagation()}>
                <DialogTitle>Áudio</DialogTitle>
                <DialogContent>
                    <Stack px={1}>
                        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
                            <Stack key={k}>
                                <Typography>
                                    {labels[k]} · {prefs[k]}%
                                </Typography>
                                    <Slider
                                        aria-label={labels[k]}
                                        value={prefs[k]}
                                        onChange={(_, v) => audioSettings.update({ [k]: Number(v) }, false)}
                                        onChangeCommitted={audioSettings.save}
                                    />
                            </Stack>
                        ))}
                        {open && <MusicRetry />}
                        <FormControlLabel
                            label="Silenciar tudo"
                            control={<Switch checked={prefs.muted} onChange={(_, muted) => audioSettings.update({ muted })} />}
                        />
                        <FormControlLabel
                            label="Silenciar ao perder foco"
                            control={<Switch checked={prefs.muteBlur} onChange={(_, muteBlur) => audioSettings.update({ muteBlur })} />}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => audioSettings.update(defaults)}>Restaurar padrões</Button>
                    <Button onClick={() => setOpen(false)}>Fechar</Button>
                </DialogActions>
            </Dialog>
        </>
    )
}

function MusicRetry() {
    const [failed,setFailed] = useState(false)
    useEffect(() => {
        const refresh = () => setFailed(audioSession.music?.snapshot.state === "Falha ao carregar")
        refresh()
        const timer = window.setInterval(refresh,500)
        return () => window.clearInterval(timer)
    },[])
    return failed ? <Button onClick={audioSession.retry}>Música indisponível · Tentar novamente</Button> : null
}
