import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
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
import { navigateSound } from "../../game/systems/Audio/NavigationAudio"

const labels = { master: "Geral", music: "Música", combat: "Combate", ambient: "Ambientação", interface: "Interface" }
export function AudioSettingsDialog({ adventure = false, disabled = false }: { adventure?: boolean; disabled?: boolean }) {
    const [open, setOpen] = useState(false)
    const prefs = useSyncExternalStore(audioSettings.subscribe, audioSettings.read, audioSettings.read)
    const close = () => { if (open) navigateSound("uiClose"); setOpen(false) }
    const show = useCallback(() => { if (!open) navigateSound("uiOpen"); setOpen(true) }, [open])
    useEffect(() => {
        if (!adventure) return
        EventBus.on("audio-settings", show)
        return () => {
            EventBus.off("audio-settings", show)
        }
    }, [adventure, show])
    return (
        <>
            {!adventure && (
                <Button disabled={disabled} variant="outlined" onClick={show}>
                    Áudio
                </Button>
            )}
            <Dialog open={open} onClose={close} fullWidth maxWidth="xs" onKeyDown={(e) => e.stopPropagation()}>
                <DialogTitle>Áudio</DialogTitle>
                <DialogContent>
                    <Stack px={1}>
                        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
                            <Stack key={k}>
                                <Typography>
                                    {labels[k]} · {prefs[k]}%{k === "music" ? " · Trilha ainda indisponível" : ""}
                                </Typography>
                                {k !== "music" && (
                                    <Slider
                                        aria-label={labels[k]}
                                        value={prefs[k]}
                                        onChange={(_, v) => audioSettings.update({ [k]: Number(v) }, false)}
                                        onChangeCommitted={audioSettings.save}
                                    />
                                )}
                            </Stack>
                        ))}
                        <FormControlLabel
                            label="Silenciar tudo"
                            control={<Switch checked={prefs.muted} onChange={(_, muted) => { audioSettings.update({ muted }); navigateSound("uiSelect") }} />}
                        />
                        <FormControlLabel
                            label="Silenciar ao perder foco"
                            control={<Switch checked={prefs.muteBlur} onChange={(_, muteBlur) => { audioSettings.update({ muteBlur }); navigateSound("uiSelect") }} />}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => { audioSettings.update(defaults); navigateSound("uiConfirm") }}>Restaurar padrões</Button>
                    <Button onClick={close}>Fechar</Button>
                </DialogActions>
            </Dialog>
        </>
    )
}
