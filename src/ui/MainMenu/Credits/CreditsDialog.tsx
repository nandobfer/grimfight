import { useState } from "react"
import { music, tracks } from "../../../game/systems/Audio/MusicCatalog"
import { navigateSound } from "../../../game/systems/Audio/NavigationAudio"
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Dialog, DialogContent, DialogTitle, Divider, IconButton, Link, Typography } from "@mui/material"
import { Close, ExpandMore } from "@mui/icons-material"
import { CREDITS_AI_NOTICE, CREDITS_AUTHOR, CREDITS_AUTHOR_URL, GAME_LICENSE, THIRD_PARTY_CREDITS, licenseBlocks } from "./creditsContent"

/** Contents of the credits window: authorship, AI notice, game license, third-party notices and license texts. */
export const CreditsBody = () => (
    <>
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
        <Box sx={{ flexDirection: "column", gap: 0.5 }}>
            <Typography variant="overline" color="text.secondary">Trilha musical</Typography>
            {tracks.filter(id=>music[id].distributable).map(id => <Typography variant="body2" key={id}>{music[id].title} · Fernando Burgos · {id==="steel" || id==="lastStand" ? "Sete Mundos V3 · " : ""}composição gerada com {music[id].author} (IA)</Typography>)}
            <Typography variant="body2">Síntese e amostras VSCO 2 CE de Versilian Studios (CC0).
                {" "}<Link href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">Músicas: CC BY 4.0</Link>
            </Typography>
        </Box>
        <Box sx={{ flexDirection: "column", gap: 0.5 }}>
            <Typography variant="overline" color="text.secondary">Efeitos sonoros · Piloto 01 e Combate universal 01</Typography>
            <Typography variant="body2">Exploração 17 · Astra — síntese e montagem com RPG Sounds (Kenney) e VSCO 2 CE (Versilian Studios), CC0.</Typography>
            <Typography variant="body2">Comércio 18 · Astra — síntese e montagem com RPG Sounds (Kenney) e VSCO 2 CE (Versilian Studios), CC0.</Typography>
            <Typography variant="body2">Síntese própria e amostras de Versilian Studios (VSCO 2 CE), Kenney (RPG Sounds),
                artisticdude (Battle Sound Effects), PagDev (Fireplace Sound Loop), AntumDeluge (Fire Crackling) e
                Till Behrend (Glass Break). <Link href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0 1.0</Link></Typography>
            <Typography variant="overline" color="text.secondary">Efeitos sonoros · Navegação 01</Typography>
            <Typography variant="body2">Síntese e montagem com Astra. Amostras CC0 1.0 de Kenney (RPG Sounds),
                artisticdude (Battle Sound Effects) e Versilian Studios (VSCO 2 CE).</Typography>
        </Box>
        <Box sx={{ flexDirection: "column", gap: 1 }}>
            <Typography variant="overline" color="text.secondary">Bibliotecas e fonte de terceiros</Typography>
            {THIRD_PARTY_CREDITS.map((credit) => <Box key={credit.packages[0]} sx={{ flexDirection: "column", minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{credit.packages.join(", ")} <Typography component="span" variant="caption" color="text.secondary">· {credit.license}</Typography></Typography>
                <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{credit.copyright}{credit.note ? ` · ${credit.note}` : ""}</Typography>
            </Box>)}
        </Box>
        <Box sx={{ flexDirection: "column", gap: 1 }}>
            <Typography variant="overline" color="text.secondary">Textos das licenças</Typography>
            {licenseBlocks().map(({ title, text }) => <Accordion key={title} disableGutters variant="outlined" sx={{ p: 0, gap: 0, display: "block", minWidth: 0 }}>
                <AccordionSummary expandIcon={<ExpandMore />} sx={{ width: "100%", "& .MuiAccordionSummary-content": { flex: 1, minWidth: 0 } }}><Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{title}</Typography></AccordionSummary>
                <AccordionDetails>
                    <Typography component="pre" variant="caption" sx={{ whiteSpace: "pre-wrap", fontFamily: "monospace", m: 0, overflowWrap: "anywhere" }}>{text}</Typography>
                </AccordionDetails>
            </Accordion>)}
        </Box>
    </>
)

/** "Créditos" button of the main menu and its window. Interface only: it never touches game state. */
export const CreditsDialog = ({ disabled }: { disabled?: boolean }) => {
    const [open, setOpen] = useState(false)
    const close = () => { if (open) navigateSound("uiClose"); setOpen(false) }
    return (
        <>
            <Button variant="text" disabled={disabled} onClick={() => { navigateSound("uiOpen"); setOpen(true) }}>Créditos</Button>
            <Dialog open={open} onClose={close} fullWidth maxWidth="md" aria-labelledby="credits-title"
                slotProps={{ paper: { elevation: 4, sx: { p: 0, gap: 0, width: { xs: "calc(100% - 16px)", sm: "100%" }, m: { xs: 1, sm: 4 }, maxHeight: "calc(var(--usable, 100dvh) - 16px)", overflow: "hidden" } } }}>
                <DialogTitle id="credits-title" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                    Créditos
                    <IconButton aria-label="Fechar créditos" onClick={close}><Close /></IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, p: { xs: 1.5, sm: 3 } }}>
                    <CreditsBody />
                </DialogContent>
            </Dialog>
        </>
    )
}
