import { useEffect, useRef, useState } from "react"
import { IRefPhaserGame, PhaserGame } from "./PhaserGame"
import { Ui } from "./ui/Ui"
import { enableAudio } from "./game/main"
import { audioSession } from "./game/systems/Audio/AudioSession"
import { navigation, navigateSound } from "./game/systems/Audio/NavigationAudio"
import { analytics } from "./platform/analytics"
import { observeMusicPackage } from "./pwa/PwaRegistration"
import { EventBus } from "./game/tools/EventBus"
import { MainMenu } from "./ui/MainMenu/MainMenu"
import type { Launch } from './game/systems/Adventure/AdventureTypes'
import { playerMessage } from './game/systems/Adventure/Multiplayer/AdventureLobby'
import { AdventureUi } from './ui/Adventure/AdventureUi'
import { lazy, Suspense } from 'react'
const PreviewPage = lazy(() => import('./preview/PreviewPage').then(m => ({default:m.PreviewPage})))
import { isPreviewRoute } from "./preview/previewRoute"

type AppState = "menu" | "loading" | "playing" | "save-failed" | "heroes"

function App() {
    if (isPreviewRoute(window.location.pathname)) {
        return <Suspense fallback={null}><PreviewPage /></Suspense>
    }

    return <GameApp />
}

function GameApp() {
    useEffect(() => {
        navigation.metric = analytics?.navigation
        const stopMusic = audioSession.mount()
        const stop = navigation.mount()
        const stopMenu = analytics?.observeMenu()
        audioSession.report = analytics?.recordMusic
        const offPackage = analytics && observeMusicPackage(({state,bytes}) => {
            if (bytes) analytics?.recordMusic("bytes", bytes)
            if (state === "quota" || state === "failed") analytics?.recordMusic("cache")
        })
        return () => {
            offPackage?.()
            stopMenu?.()
            stop()
            stopMusic()
            audioSession.report = undefined
            navigation.metric = undefined
        }
    }, [])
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
        const saveFailed = () => { navigation.returnToMenu("uiReject"); setAppState("save-failed") }
        const resumeFailed = () => {
            if (launch.kind !== "adventure") return
            navigation.returnToMenu("uiReject")
            leave()
            notify("O checkpoint mudou ou está indisponível. Confira a expedição antes de continuar.")
            setAppState("heroes")
        }
        EventBus.on("adventure-resume-failed", resumeFailed)
        const loadFailed = () => {
            navigation.returnToMenu("uiReject")
            if (launch.kind === 'adventure') launch.session?.close()
            setAppState('menu')
            notify('Falha ao carregar arquivos. Confira a conexão e tente novamente.')
        }
        EventBus.on('load-failed', loadFailed)
        EventBus.on("run-save-failed", saveFailed)
        EventBus.on("quit-to-menu", quitToMenu)
        EventBus.on("game-ready", finishLoading)

        return () => {
            EventBus.off("adventure-resume-failed", resumeFailed)
            EventBus.off("run-save-failed", saveFailed)
            EventBus.off('load-failed', loadFailed)
            EventBus.off("quit-to-menu", quitToMenu)
            EventBus.off("game-ready", finishLoading)
        }
    }, [launch])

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
                        enableAudio()
                        if(request.kind==='adventure'&&request.session)request.session.exit=msg=>{navigation.returnToMenu("uiReject");notify(playerMessage(msg));setLaunch({kind:'continue'});setAppState('heroes')}
                        setLaunch(request); setAppState("loading") }}
                />
            )}
            {(appState === "loading" || appState === "playing") && (launch.kind === 'adventure'
                ? <AdventureUi choose={() => {leave();setAppState('heroes')}} quit={() => {leave();setAppState('menu')}} /> : <Ui />)}
            {message&&<button role="alert" style={{position:'fixed',top:12,left:'35%',zIndex:100}} onClick={()=>{navigateSound("uiClose");notify('')}}>{message} ×</button>}
        </div>
    )
}

export default App
