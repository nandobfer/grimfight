import { useState } from "react"
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Dialog, DialogContent, DialogTitle, Divider, IconButton, Link, Typography } from "@mui/material"
import { Close, ExpandMore } from "@mui/icons-material"
import { CREDITS_AI_NOTICE, CREDITS_AUTHOR, CREDITS_AUTHOR_URL, GAME_LICENSE, THIRD_PARTY_CREDITS, citedLicenses } from "./creditsContent"
import { LICENSE_TEXTS } from "./licenseTexts"

/** "Créditos" button of the main menu and its window. Interface only: it never touches game state. */
export const CreditsDialog = ({ disabled }: { disabled?: boolean }) => {
    const [open, setOpen] = useState(false)
    const close = () => setOpen(false)
    return (
        <>
            <Button variant="text" disabled={disabled} onClick={() => setOpen(true)}>Créditos</Button>
            <Dialog open={open} onClose={close} fullWidth maxWidth="md" aria-labelledby="credits-title"
                slotProps={{ paper: { elevation: 4, sx: { p: 0, gap: 0, width: { xs: "calc(100% - 16px)", sm: "100%" }, m: { xs: 1, sm: 4 }, maxHeight: "calc(var(--usable, 100dvh) - 16px)", overflow: "hidden" } } }}>
                <DialogTitle id="credits-title" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                    Créditos
                    <IconButton aria-label="Fechar créditos" onClick={close}><Close /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, p: { xs: 1.5, sm: 3 } }}>
                    <Box sx={{ flexDirection: "column", gap: 0.5 }}>
                        <Typography variant="overline" color="text.secondary">Autoria</Typography>
                        <Typography variant="h6"><Link href={CREDITS_AUTHOR_URL} target="_blank" rel="noopener noreferrer" underline="hover" color="inherit">{CREDITS_AUTHOR}</Link></Typography>
                    </Box>
                    <Box sx={{ flexDirection: "column", gap: 0.5 }}>
                        <Typography variant="overline" color="text.secondary">Conteúdo gerado com IA</Typography>
                        <Typography variant="body2">{CREDITS_AI_NOTICE}</Typography>
                    </Box>
                    <Box sx={{ flexDirection: "column", gap: 0.5 }}>
                        <Typography variant="overline" color="text.secondary">Licença do jogo</Typography>
                        <Typography variant="body2">{GAME_LICENSE.name} · {GAME_LICENSE.copyright}. {GAME_LICENSE.scope}</Typography>
                        <Typography variant="body2">Código-fonte: <Link href={GAME_LICENSE.source} target="_blank" rel="noopener noreferrer">{GAME_LICENSE.source}</Link></Typography>
                    </Box>
                    <Divider />
                    <Box sx={{ flexDirection: "column", gap: 1 }}>
                        <Typography variant="overline" color="text.secondary">Bibliotecas e fonte de terceiros</Typography>
                        {THIRD_PARTY_CREDITS.map((credit) => <Box key={credit.packages[0]} sx={{ flexDirection: "column", minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{credit.packages.join(", ")} <Typography component="span" variant="caption" color="text.secondary">· {credit.license}</Typography></Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{credit.copyright}{credit.note ? ` · ${credit.note}` : ""}</Typography>
                        </Box>)}
                    </Box>
                    <Box sx={{ flexDirection: "column", gap: 1 }}>
                        <Typography variant="overline" color="text.secondary">Textos das licenças</Typography>
                        {citedLicenses().map((id) => <Accordion key={id} disableGutters variant="outlined">
                            <AccordionSummary expandIcon={<ExpandMore />}><Typography variant="body2">{id}</Typography></AccordionSummary>
                            <AccordionDetails>
                                <Typography component="pre" variant="caption" sx={{ whiteSpace: "pre-wrap", fontFamily: "monospace", m: 0, overflowWrap: "anywhere" }}>{LICENSE_TEXTS[id]}</Typography>
                            </AccordionDetails>
                        </Accordion>)}
                    </Box>
                </DialogContent>
            </Dialog>
        </>
    )
}
