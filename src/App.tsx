import { useEffect, useRef, useState } from "react"
import { IRefPhaserGame, PhaserGame } from "./PhaserGame"
import { Ui } from "./ui/Ui"
import { EventBus } from "./game/tools/EventBus"
import { MainMenu } from "./ui/MainMenu/MainMenu"
import type { Launch } from './game/systems/Adventure/AdventureTypes'
import { AdventureUi } from './ui/Adventure/AdventureUi'
import { PreviewPage } from "./preview/PreviewPage"
import { isPreviewRoute } from "./preview/previewRoute"

type AppState = "menu" | "loading" | "playing" | "save-failed" | "heroes"

function App() {
    if (isPreviewRoute(window.location.pathname)) {
        return <PreviewPage />
    }

    return <GameApp />
}

function GameApp() {
    const [appState, setAppState] = useState<AppState>("menu")
    const [launch, setLaunch] = useState<Launch>({ kind: "continue" })
    //  References to the PhaserGame component (game and scene are exposed)
    const phaserRef = useRef<IRefPhaserGame | null>(null)

    // Event emitted from the PhaserGame component
    const currentScene = (_scene: Phaser.Scene) => {}

    useEffect(() => {
        const quitToMenu = () => {
            phaserRef.current = null
            setAppState("menu")
        }
        const finishLoading = () => {
            setAppState((current) => (current === "loading" ? "playing" : current))
        }
        const saveFailed = () => setAppState("save-failed")
        EventBus.on("run-save-failed", saveFailed)
        EventBus.on("quit-to-menu", quitToMenu)
        EventBus.on("game-ready", finishLoading)

        return () => {
            EventBus.off("run-save-failed", saveFailed)
            EventBus.off("quit-to-menu", quitToMenu)
            EventBus.off("game-ready", finishLoading)
        }
    }, [])

    return (
        <div id="app" onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
            {(appState === "loading" || appState === "playing") && <PhaserGame launch={launch} key="phaser-game" ref={phaserRef} currentActiveScene={currentScene} />}
            {appState !== "playing" && (
                <MainMenu
                    heroes={appState === 'heroes'}
                    key={appState === "save-failed" ? "save-failed" : "main-menu"}
                    saveFailed={appState === "save-failed"}
                    isLoading={appState === "loading"}
                    onLaunch={request => { setLaunch(request); setAppState("loading") }}
                />
            )}
            {(appState === "loading" || appState === "playing") && (launch.kind === 'adventure'
                ? <AdventureUi choose={() => setAppState('heroes')} quit={() => setAppState('menu')} /> : <Ui />)}
        </div>
    )
}

export default App
