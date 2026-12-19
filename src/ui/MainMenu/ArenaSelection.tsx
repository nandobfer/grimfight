import { Box, Button, Typography } from "@mui/material"
import type { RunConfiguration } from "../../game/systems/Run/RunConfiguration"
import type { ArenaSizeId } from "../../game/systems/Arena/ArenaDefinition"
import { arenas } from "../../game/systems/Arena/ArenaPresets"
import { initialAppearance, themes } from "../../game/systems/Arena/ArenaThemeRegistry"
import { ArenaCard } from "./ArenaCard"

interface Props {
    size: ArenaSizeId
    onSize: (id: ArenaSizeId) => void
    onPlay: (configuration: RunConfiguration) => void
    back: () => void
}

export function ArenaSelection({size, onSize, onPlay, back}: Props) {
    return <>
        <Box sx={{alignItems:"center", width:1, justifyContent:"space-between"}}>
            <Button onClick={back}>Voltar</Button>
            <Typography variant="h6" sx={{color:"#ffda92", letterSpacing:1}}>Torre Infinita</Typography>
            <span style={{width:64}} />
        </Box>
        <Typography fontWeight={600}>Tamanho do mapa</Typography>
        <Box role="group" aria-label="Tamanho do mapa" sx={{display:"grid", gridTemplateColumns:"repeat(3,minmax(0,1fr))", width:1, maxWidth:690, gap:{xs:0.5, sm:1.5},
            "@media(max-width:340px)":{gridTemplateColumns:"1fr"}}}>
            {arenas.map(a => <Button key={a.id} aria-pressed={size === a.id} onClick={() => onSize(a.id)}
                variant={size === a.id ? "contained" : "outlined"} sx={{flexDirection:"column", px:0.25, fontSize:{xs:12,sm:15}, lineHeight:1.5}}>
                <strong>{size === a.id && <span aria-hidden>✓ </span>}{a.name}</strong>
                <span>{a.cols}×{a.rows}</span>
                <span>Até {a.capacity.enemies} inimigos</span>
            </Button>)}
        </Box>
        <Typography textAlign="center" variant="body2" color="text.secondary">Todas as arenas aceitam qualquer tamanho.</Typography>
        <Typography fontWeight={600}>Escolha a arena para jogar</Typography>
        <Box sx={{display:"grid", width:1, gridTemplateColumns:{xs:"repeat(2,minmax(0,1fr))",sm:"repeat(3,minmax(0,1fr))",md:"repeat(4,minmax(0,1fr))"},
            gap:{xs:1,sm:1.5}, "@media(max-width:340px)":{gridTemplateColumns:"1fr"}}}>
            {themes.map(theme => <ArenaCard key={theme.id} theme={theme} size={size} play={() => onPlay({
                mode:"infinite-tower", arenaSizeId:size, appearance:{ ...initialAppearance, theme:theme.id },
            })} />)}
        </Box>
    </>
}
