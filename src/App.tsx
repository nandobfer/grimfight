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
    const [message,notify]=useState('')
    const leave=()=>{if(launch.kind==='adventure')launch.session?.close();setLaunch({kind:'continue'})}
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
                    onLaunch={request => {
                        if(request.kind==='adventure'&&request.session)request.session.exit=msg=>{notify(msg);setLaunch({kind:'continue'});setAppState('heroes')}
                        setLaunch(request); setAppState("loading") }}
                />
            )}
            {(appState === "loading" || appState === "playing") && (launch.kind === 'adventure'
                ? <AdventureUi choose={() => {leave();setAppState('heroes')}} quit={() => {leave();setAppState('menu')}} /> : <Ui />)}
            {message&&<button role="alert" style={{position:'fixed',top:12,left:'35%',zIndex:100}} onClick={()=>notify('')}>{message} ×</button>}
        </div>
    )
}

export default App
