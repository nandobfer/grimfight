import { Button, LinearProgress, Stack, Typography } from "@mui/material"
import { useSyncExternalStore } from "react"
import { musicPackage, readPwa, subscribePwa } from "../../pwa/PwaRegistration"

const labels = {
    idle:"Música offline opcional", loading:"Baixando músicas", ready:"Músicas disponíveis offline",
    paused:"Download de músicas interrompido", failed:"Falha ao verificar músicas",
    quota:"Espaço insuficiente. Libere espaço e retome.",
}
const mb = (value:number) => (value / 1048576).toFixed(1)
export function MusicPackage() {
    const { music } = useSyncExternalStore(subscribePwa, readPwa)
    if (!music?.total) return null
    const { state, done, total } = music
    return <Stack>
        <Typography variant="caption" role="status">{labels[state]} · {mb(done)} / {mb(total)} MiB</Typography>
        {state === "loading" ? <>
            <LinearProgress aria-label="Download musical" variant="determinate" value={100 * done / total} />
            <Button onClick={() => musicPackage("pause")}>Interromper músicas</Button>
        </> : <>
            {state !== "ready" && <Button onClick={() => musicPackage("download")}>
                {state === "idle" ? "Baixar músicas" : "Retomar músicas"}
            </Button>}
            <Button onClick={() => musicPackage("remove")}>Remover músicas offline</Button>
        </>}
    </Stack>
}
