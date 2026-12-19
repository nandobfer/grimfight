import { Button, Stack, Typography } from "@mui/material"

export function ModeSelection({ next, back, adventure }: { next: () => void; back: () => void; adventure: () => void }) {
    return <Stack spacing={1.5} width="100%" textAlign="center">
        <Typography variant="h6">Escolha o modo</Typography>
        <Button aria-label="Torre Infinita" size="large" variant="contained" onClick={next} sx={{ flexDirection:"column", py:2 }}>
            Torre Infinita
            <Typography variant="body2">Monte sua equipe e suba o máximo de andares que conseguir.</Typography>
        </Button>
        <Button aria-label="Aventura" size="large" variant="outlined" onClick={adventure} sx={{flexDirection:'column',py:2}}>
            Aventura <Typography variant="body2">Controle um herói na Dark Dungeon.</Typography>
        </Button>
        <Button onClick={back}>Voltar</Button>
    </Stack>
}
