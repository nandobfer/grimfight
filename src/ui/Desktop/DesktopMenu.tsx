import { Button, LinearProgress } from "@mui/material"
import type { ButtonProps } from "@mui/material/Button"
import { useEffect, useState } from "react"
import { desktop, type ContentUpdate } from "../../platform/desktop"

/** Window mode switch. Renders nothing outside the desktop app. */
export function FullscreenButton({ variant }: Pick<ButtonProps, "variant">) {
    const shell = desktop()
    const [fullscreen, setFullscreen] = useState(false)
    useEffect(() => shell?.onFullscreen(setFullscreen), [shell])
    if (!shell) return null
    return (
        <Button variant={variant} onClick={() => shell.toggleFullscreen()}>
            {fullscreen ? "Modo janela" : "Tela cheia"}
        </Button>
    )
}

/** Desktop entries of the main menu: window, content update and exit. */
export function DesktopMenu() {
    const shell = desktop()
    const [update, setUpdate] = useState<ContentUpdate>({ state: "idle" })
    useEffect(() => shell?.onUpdate(setUpdate), [shell])
    useEffect(() => shell?.ready(), [shell])
    if (!shell) return null
    const { state, done = 0, total = 0 } = update
    const percent = total ? Math.floor((100 * done) / total) : 0
    return (
        <>
            <FullscreenButton variant="text" />
            <Button variant="text" color="secondary" onClick={() => shell.quit()}>
                Sair do jogo
            </Button>
            {state !== "idle" && (
                <div style={{ textAlign: "center", fontSize: 12, color: "#ffda92" }}>
                    <span role="status">
                        {state === "loading" && `Baixando atualização · ${percent}%`}
                        {state === "ready" && "Atualização pronta"}
                        {state === "failed" && "Não foi possível baixar a atualização. O jogo tentará de novo em alguns minutos."}
                        {state === "shell" && "A próxima atualização exige uma versão mais nova do aplicativo."}
                    </span>
                    {state === "loading" && <LinearProgress aria-label="Download da atualização" variant="determinate" value={percent} />}
                    {state === "ready" && (
                        <Button size="small" onClick={() => shell.applyUpdate()}>
                            Reiniciar e atualizar
                        </Button>
                    )}
                </div>
            )}
        </>
    )
}
