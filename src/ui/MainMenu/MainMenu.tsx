import React, { useEffect, useRef, useState } from "react"
import { Box, Button, GlobalStyles, LinearProgress, Paper, Stack, ThemeProvider, Typography } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { Logo } from "../components/Logo"
import { RecordHistory } from "../GameMenu/RecordHistory/RecordHistory"
import { useMuiTheme } from "../hooks/useMuiTheme"
import { RUN_STORAGE_KEYS } from "../../game/tools/RunStorage"
import type { Launch } from '../../game/systems/Adventure/AdventureTypes'
import { AdventureHeroSelection } from './AdventureHeroSelection'
import { classic } from "../../game/systems/Arena/ArenaPresets"
import { ModeSelection } from "./ModeSelection"
import { ArenaSelection } from "./ArenaSelection"
import { PwaMenu } from '../Pwa/PwaMenu'
import { DesktopMenu } from '../Desktop/DesktopMenu'
import { desktop } from '../../platform/desktop'
import { analytics } from '../../platform/analytics'
import { gameStorage } from '../../platform/gameStorage'
import { CreditsDialog } from './Credits/CreditsDialog'
import { AudioSettingsDialog } from "../Audio/AudioSettingsDialog"
import { audioSession } from "../../game/systems/Audio/AudioSession"
import { navigateSound } from "../../game/systems/Audio/NavigationAudio"

const hasSavedRun = () => RUN_STORAGE_KEYS.some((key) => gameStorage().getItem(key) !== null)

interface MainMenuProps {
    saveFailed?: boolean
    isLoading?: boolean
    heroes?: boolean
    onLaunch: (request: Launch) => void
}

export const MainMenu: React.FC<MainMenuProps> = (props) => {
    const theme = useMuiTheme()
    const [canContinue, setCanContinue] = useState(() => hasSavedRun())
    const [progress, setProgress] = useState(0)

    useEffect(() => {
        const refreshSavedRun = () => setCanContinue(hasSavedRun())
        window.addEventListener("focus", refreshSavedRun)
        window.addEventListener("storage", refreshSavedRun)

        return () => {
            window.removeEventListener("focus", refreshSavedRun)
            window.removeEventListener("storage", refreshSavedRun)
        }
    }, [])

    useEffect(() => {
        const updateProgress = (value: number) => {
            if (typeof value === "number") setProgress(value)
        }
        EventBus.on("load-progress", updateProgress)

        return () => {
            EventBus.off("load-progress", updateProgress)
        }
    }, [])

    const starting = useRef(false)
    useEffect(() => {
        if (!props.isLoading) {
            starting.current = false
            setProgress(0)
        }
    }, [props.isLoading])

    const [step, setStep] = useState<"menu" | "mode" | "arena" | 'heroes'>(props.heroes || location.hash.startsWith('#aventura=') ? 'heroes' : 'menu')
    useEffect(() => {
        if (!props.isLoading) {
            analytics?.view(step)
            audioSession.menu(step === "menu" ? "grimfight" : "gathering")
        }
    }, [step, props.isLoading])
    const [size, setSize] = useState(classic.id)
    const launch = (request: Launch) => {
        if (starting.current || props.isLoading) return
        starting.current = true
        navigateSound(request.kind === "new" ? "uiArena" : "uiConfirm")
        props.onLaunch(request)
    }
    const changeStep = (next: typeof step, back = false) => {
        if (next === step || props.isLoading) return
        navigateSound(back ? "uiBack" : next === "mode" ? "uiPress" : "uiMode")
        setStep(next)
    }
    const choosing = (step === "arena" || step === 'heroes') && !props.isLoading
    const heroes = step === 'heroes' && !props.isLoading

    return (
        <ThemeProvider theme={theme}>
            <GlobalStyles
                styles={{
                    "@keyframes grimMenuGradient": {
                        "0%": { transform: "translate3d(-8%, -6%, 0) scale(1)", opacity: 0.75 },
                        "50%": { transform: "translate3d(7%, 5%, 0) scale(1.18)", opacity: 1 },
                        "100%": { transform: "translate3d(-8%, -6%, 0) scale(1)", opacity: 0.75 },
                    },
                    "@keyframes grimMenuPulse": {
                        "0%": { opacity: 0.45, transform: "scale(1)" },
                        "50%": { opacity: 0.82, transform: "scale(1.05)" },
                        "100%": { opacity: 0.45, transform: "scale(1)" },
                    },
                }}
            />
            <Box
                sx={{
                    position: "fixed",
                    inset: 'var(--top) var(--right) var(--bottom) var(--left)',
                    zIndex: 20,
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    px: { xs: 2, sm: 4 },
                    py: 1,
                    boxSizing: "border-box",
                    "& button:focus-visible": { outline: "2px solid #ffda80", outlineOffset: 2 },
                    background:
                        "radial-gradient(circle at 20% 18%, rgba(127, 29, 29, 0.52), transparent 30%), radial-gradient(circle at 78% 18%, rgba(88, 28, 135, 0.45), transparent 28%), linear-gradient(145deg, #050409 0%, #0b0712 42%, #17080b 100%)",
                    color: "common.white",
                    "&::before": {
                        content: '""',
                        position: "absolute",
                        inset: "-22%",
                        background:
                            "radial-gradient(circle at 32% 38%, rgba(190, 24, 93, 0.26), transparent 24%), radial-gradient(circle at 64% 54%, rgba(245, 158, 11, 0.18), transparent 22%), radial-gradient(circle at 50% 74%, rgba(59, 7, 100, 0.42), transparent 28%)",
                        filter: "blur(28px)",
                        animation: "grimMenuGradient 18s ease-in-out infinite",
                    },
                    "&::after": {
                        content: '""',
                        position: "absolute",
                        inset: 0,
                        background:
                            "linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.018) 1px, transparent 1px)",
                        backgroundSize: "54px 54px",
                        maskImage: "radial-gradient(circle at center, black 0%, transparent 75%)",
                    },
                }}
            >
                <Box
                    sx={{
                        position: "absolute",
                        width: { xs: 260, sm: 420 },
                        height: { xs: 260, sm: 420 },
                        borderRadius: "50%",
                        background: "radial-gradient(circle, rgba(234, 88, 12, 0.26), rgba(88, 28, 135, 0.06) 58%, transparent 72%)",
                        filter: "blur(10px)",
                        animation: "grimMenuPulse 7s ease-in-out infinite",
                    }}
                />
                <Box sx={{ position: "relative", maxWidth:'100%', zIndex: 1, flexDirection: "column", alignItems: "center", gap: 2, width: heroes ? "min(96vw, 1280px)" : choosing ? "min(94vw, 1080px)" : { xs: "min(86vw, 340px)", sm: "min(92vw, 520px)" } }}>
                    <Paper
                        key={step}
                        elevation={18}
                        sx={{
                            position: "relative",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: choosing ? 1 : { xs: 1.25, sm: 3 },
                            boxSizing: "border-box",
                            maxHeight: props.isLoading ? "calc(var(--usable) * .72)" : "calc(var(--usable) - 20px)",
                            ...(heroes && { height: "calc(var(--usable) - 20px)" }),
                            '@media(max-height:480px)': {py:1,gap:1,'& > .MuiAvatar-root':{maxHeight:'16dvh','& img':{objectFit:'contain'}}},
                            overflowY: heroes ? "hidden" : "auto",
                            width: 1,
                            px: heroes ? { xs: 1, sm: 2 } : choosing ? {xs: 1, sm: 3} : { xs: 2, sm: 6 },
                            py: heroes ? { xs: 1, sm: 1.5 } : choosing ? 2 : { xs: 2.5, sm: 5 },
                            "& > *": { flexShrink: 0 },
                            border: "1px solid rgba(250, 204, 21, 0.22)",
                            background:
                                "linear-gradient(180deg, rgba(20, 14, 23, 0.86), rgba(7, 6, 10, 0.94)), radial-gradient(circle at top, rgba(127, 29, 29, 0.38), transparent 52%)",
                            boxShadow: "0 24px 80px rgba(0,0,0,0.72), inset 0 0 42px rgba(127, 29, 29, 0.18)",
                            backdropFilter: "blur(18px)",
                        }}
                    >
                        {!choosing && <Logo size={{ xs: 220, sm: 360 }} />}
                        {props.isLoading ? null : step === 'heroes' ? (
                            <AdventureHeroSelection back={() => changeStep('mode', true)} start={launch} />
                        ) : choosing ? (
                            <ArenaSelection size={size} onSize={value => {
                                if (value !== size) navigateSound("uiSelect")
                                setSize(value)
                            }} back={() => changeStep("mode", true)} onPlay={configuration => launch({kind:"new", configuration})} />
                        ) : step === "mode" ? (
                            <ModeSelection adventure={() => changeStep('heroes')} back={() => changeStep("menu", true)} next={() => changeStep("arena")} />
                        ) : <>
                        {props.saveFailed && <Typography role="alert" color="error.light" align="center">
                            Não foi possível salvar a nova partida. Verifique o espaço disponível {desktop() ? "no disco" : "no navegador"} e tente novamente.
                        </Typography>}
                        <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.7)", letterSpacing: { xs: 1.5, sm: 3 }, fontSize: { xs: "0.7rem", sm: "0.875rem" }, textTransform: "uppercase", textAlign: "center" }}>
                            Conquiste a Torre Infinita
                        </Typography>
                        <Stack sx={{ width: 1, gap: { xs: 1, sm: 1.5 } }}>
                            <Button size="large" variant="contained" onClick={() => { setSize(classic.id); changeStep("mode") }}>
                                Jogar
                            </Button>
                            <Button size="large" variant="outlined" disabled={!canContinue} onClick={() => launch({kind:"continue"})}>
                                Continuar
                            </Button>
                            <RecordHistory buttonLabel="Histórico" buttonVariant="text" disabled={props.isLoading} />
                            <AudioSettingsDialog disabled={props.isLoading} />
                            <CreditsDialog disabled={props.isLoading} />
                            {desktop() ? <DesktopMenu /> : <PwaMenu />}
                        </Stack>
                        </>}
                    </Paper>
                    {props.isLoading && <Box
                        sx={{
                            width: 1,
                            flexDirection: "column",
                            gap: 1,
                            visibility: props.isLoading ? "visible" : "hidden",
                            opacity: props.isLoading ? 1 : 0,
                            pointerEvents: "none",
                            transition: "opacity 180ms ease",
                        }}
                    >
                        <LinearProgress
                            variant="determinate"
                            value={progress * 100}
                            sx={{
                                height: 8,
                                borderRadius: 99,
                                backgroundColor: "rgba(255,255,255,0.12)",
                                boxShadow: "0 0 24px rgba(250, 204, 21, 0.28)",
                            }}
                        />
                        <Typography variant="caption" sx={{ width: 1, textAlign: "center", color: "rgba(255,255,255,0.72)", letterSpacing: 1 }}>
                            Carregando partida
                        </Typography>
                    </Box>}
                </Box>
            </Box>
        </ThemeProvider>
    )
}
