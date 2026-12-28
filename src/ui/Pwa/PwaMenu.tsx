import { Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress } from "@mui/material"
import { useState, useSyncExternalStore } from "react"
import { MusicPackage } from "./MusicPackage"
import { appleMobile, installGame, pauseDownload, readPwa, retry, subscribePwa } from "../../pwa/PwaRegistration"

const labels = {
    checking: "Verificando arquivos do jogo…",
    loading: "Preparando jogo offline",
    ready: "Disponível offline",
    waiting: "Atualização pronta para a próxima abertura",
    complete: "Concluindo…",
    quota: "Espaço insuficiente. Libere espaço para concluir o download offline.",
    failed: "Download interrompido. Alguns arquivos precisam ser baixados novamente para jogar offline.",
}
const mb = (bytes: number) => (bytes / 1048576).toFixed(1)
export function PwaMenu() {
    const { installed, prompt, status, done = 0, total = 0, updating } = useSyncExternalStore(subscribePwa, readPwa)
    const [instructions, show] = useState(false)
    const apple = appleMobile(navigator.userAgent, navigator.maxTouchPoints)
    const percent = total ? Math.floor((100 * done) / total) : 0
    return (
        <>
            {import.meta.env.PROD && window.isSecureContext && !installed && (prompt || apple) && (
                <Button variant="outlined" onClick={() => (prompt ? void installGame() : show(true))}>
                    Instalar jogo
                </Button>
            )}
            <Dialog open={instructions} onClose={() => show(false)}>
                <DialogTitle>Instalar jogo</DialogTitle>
                <DialogContent>
                    No Safari, toque em Compartilhar, escolha Adicionar à Tela de Início e confirme em Adicionar. Abra pelo ícone com
                    internet e aguarde “Disponível offline”.
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => show(false)}>Entendi</Button>
                </DialogActions>
            </Dialog>
            {status && (
                <div style={{ textAlign: "center", fontSize: 12, color: "#ffda92" }}>
                    <span role="status">{updating && status === "loading" ? "Baixando atualização" : labels[status]}</span>
                    {status === "loading" && (
                        <>
                            {" "}
                            · {percent}%<LinearProgress aria-label="Download offline" variant="determinate" value={percent} />
                            {mb(done)} / {mb(total)} MiB{" "}
                            <Button size="small" onClick={pauseDownload}>
                                Interromper
                            </Button>
                        </>
                    )}
                    {(status === "quota" || status === "failed") && (
                        <Button size="small" onClick={retry}>
                            Retomar
                        </Button>
                    )}
                </div>
            )}
            <MusicPackage />
            <small className="rotate-tip">Gire o aparelho para ampliar a área de jogo.</small>
        </>
    )
}
