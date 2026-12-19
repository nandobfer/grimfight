import { Button, Stack, Typography } from "@mui/material"

export function ModeSelection({ next, back }: { next: () => void; back: () => void }) {
    return <Stack spacing={1.5} width="100%" textAlign="center">
        <Typography variant="h6">Escolha o modo</Typography>
        <Button aria-label="Torre Infinita" size="large" variant="contained" onClick={next} sx={{ flexDirection:"column", py:2 }}>
            Torre Infinita
            <Typography variant="body2">Monte sua equipe e suba o máximo de andares que conseguir.</Typography>
        </Button>
        <Button size="large" variant="outlined" disabled sx={{ gap:2, "&.Mui-disabled": { color:"#b6aab8", borderColor:"#564353" } }}>
            Aventura <Typography variant="caption">Em breve</Typography>
        </Button>
        <Button onClick={back}>Voltar</Button>
    </Stack>
}
