import { Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Typography } from "@mui/material"
import { Fragment, useState } from "react"
import type { SessionDecision } from "../../../game/systems/Adventure/Multiplayer/AdventureSession"
import type { CheckpointView } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
import { heroDisplayName } from "../../../game/systems/Adventure/Lobby/AdventureHeroCatalog"
import { navigateSound } from "../../../game/systems/Audio/NavigationAudio"

const paper = { paper: { sx: { bgcolor: "#1b1220", backgroundImage: "none", border: "1px solid #60484c", width: "min(520px, 92vw)" } } }

export function NewAdventureDialog({
    open,
    checkpoint,
    error,
    onCancel,
    onConfirm,
}: {
    open: boolean
    checkpoint?: CheckpointView
    error?: string
    onCancel: () => void
    onConfirm: () => void
}) {
    return (
        <Dialog open={open} onClose={onCancel} aria-labelledby="new-adventure-title" slotProps={paper}>
            <DialogTitle id="new-adventure-title">Começar nova aventura?</DialogTitle>
            <DialogContent>
                <Typography>
                    {checkpoint?.kind === "save"
                        ? `A expedição salva de ${checkpoint.heroName} (andar ${checkpoint.floor}, Nv. ${checkpoint.level}, ${checkpoint.dungeon}) será apagada, com heróis, companheiros e itens.`
                        : "A expedição salva incompatível será descartada."}
                </Typography>
                {error && (
                    <Typography role="alert" color="error.light" sx={{ mt: 1 }}>
                        {error}
                    </Typography>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onCancel}>Cancelar</Button>
                <Button variant="contained" color="error" onClick={onConfirm}>
                    Apagar e começar
                </Button>
            </DialogActions>
        </Dialog>
    )
}

function DismissContent({
    decision,
    onDecide,
}: {
    decision: Extract<SessionDecision, { kind: "dismiss" }>
    onDecide: (indices: number[] | undefined) => void
}) {
    const [chosen, setChosen] = useState<number[]>([])
    const toggle = (i: number) => {
        if (chosen.includes(i) || chosen.length < decision.excess) navigateSound("uiSelect")
        setChosen((list) => (list.includes(i) ? list.filter((n) => n !== i) : list.length < decision.excess ? [...list, i] : list))
    }
    return (
        <>
            <DialogTitle id="decision-title">Dispensar companheiros</DialogTitle>
            <DialogContent>
                <Typography>
                    O grupo passou da capacidade. Escolha {decision.excess === 1 ? "1 companheiro" : `${decision.excess} companheiros`} para dispensar.
                    Equipamentos voltam à mochila do anfitrião; o excedente fica na entrada.
                </Typography>
                <Stack sx={{ mt: 1 }}>
                    {decision.members.map((m, i) => (
                        <FormControlLabel
                            key={m.serial}
                            control={<Checkbox checked={chosen.includes(i)} onChange={() => toggle(i)} disabled={!chosen.includes(i) && chosen.length >= decision.excess} />}
                            label={`${heroDisplayName(m.name)} #${m.serial}`}
                        />
                    ))}
                </Stack>
                <Typography variant="body2" sx={{ color: "#d8c3b4" }}>
                    {chosen.length}/{decision.excess} selecionado{decision.excess > 1 ? "s" : ""}
                </Typography>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => onDecide(undefined)}>Cancelar</Button>
                <Button variant="contained" disabled={chosen.length !== decision.excess} onClick={() => onDecide(chosen)}>
                    Dispensar e iniciar
                </Button>
            </DialogActions>
        </>
    )
}

/**
 * Host decisions requested by the session, answered without blocking the page. Each answer carries the ticket of the
 * request on screen, and the controls remount when the request changes, so a press never lands on the next request.
 */
export function DecisionDialog({
    decision,
    onDecide,
}: {
    decision?: SessionDecision
    onDecide: (ticket: number, answer: boolean | number[] | undefined) => void
}) {
    return (
        <Dialog
            open={!!decision}
            onClose={() => decision && onDecide(decision.ticket, decision.kind === "authorize" ? false : undefined)}
            aria-labelledby="decision-title"
            slotProps={paper}
        >
            {decision?.kind === "authorize" && (
                <Fragment key={decision.ticket}>
                    <DialogTitle id="decision-title">Autorizar recuperação?</DialogTitle>
                    <DialogContent>
                        <Typography>
                            J{decision.slot} quer recuperar {heroDisplayName(decision.hero)} e seus itens sem a credencial desta expedição.
                        </Typography>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => onDecide(decision.ticket, false)}>Recusar</Button>
                        <Button variant="contained" onClick={() => onDecide(decision.ticket, true)}>
                            Autorizar
                        </Button>
                    </DialogActions>
                </Fragment>
            )}
            {decision?.kind === "dismiss" && (
                <DismissContent key={decision.ticket} decision={decision} onDecide={(indices) => onDecide(decision.ticket, indices)} />
            )}
        </Dialog>
    )
}
