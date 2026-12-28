import { useEffect, useReducer, useState } from "react"
import { AdventurePersistence, type Save } from "../../../game/systems/Adventure/Expedition/AdventurePersistence"
import { ItemRegistry } from "../../../game/systems/Items/ItemRegistry"
import { AdventureSession } from "../../../game/systems/Adventure/Multiplayer/AdventureSession"
import type { Launch } from "../../../game/systems/Adventure/AdventureTypes"
import { lobbyView } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
import { lobbyAudioState, lobbyTransition } from "../../../game/systems/Adventure/Lobby/LobbyAudio"
import { navigateSound } from "../../../game/systems/Audio/NavigationAudio"

export const discardFailed = "O checkpoint mudou ou o armazenamento está indisponível. Reabra a Aventura."
export const startBlocked = "A sala não pode iniciar agora: confira quem está pronto. Nada foi apagado."

/** Owns the lobby session for the screen's lifetime: storage, connectivity, invite links and decisions. */
export function useAdventureLobby(start: (request: Launch) => void) {
    const [checkpoint, setCheckpoint] = useState<Save | "invalid" | undefined>(() => {
        try {
            return new AdventurePersistence(ItemRegistry).read()
        } catch {
            return "invalid" as const
        }
    })
    const [s] = useState(
        () =>
            new AdventureSession(start, () => {
                try {
                    const current = new AdventurePersistence(ItemRegistry).read()
                    setCheckpoint(current)
                    return current
                } catch {
                    setCheckpoint("invalid")
                }
            }),
    )
    const preview = new URLSearchParams(location.search).get("preview") === "party"
    useEffect(() => {
        if (preview && new URLSearchParams(location.search).has("shared")) s.lobby.shared = true
    }, [preview, s])
    const [, refresh] = useReducer((n: number) => n + 1, 0)
    const [code, setCode] = useState("")
    const [joining, setJoining] = useState(false)
    const [online, setOnline] = useState(navigator.onLine)
    const [confirmNew, setConfirmNew] = useState<{ error?: string }>()
    useEffect(() => {
        const update = () => {
            if (!navigator.onLine) navigateSound("uiNotice")
            setOnline(navigator.onLine)
        }
        window.addEventListener("online", update)
        window.addEventListener("offline", update)
        return () => {
            window.removeEventListener("online", update)
            window.removeEventListener("offline", update)
        }
    }, [])
    useEffect(() => {
        let cancelled = false
        let previous = lobbyAudioState(s)
        s.changed = (feedback) => {
            const current = lobbyAudioState(s)
            if (!feedback && !previous.reconnecting && current.guest && previous.guest && current.revision < previous.revision) {
                refresh()
                return
            }
            const cue = feedback ?? lobbyTransition(previous, current)
            previous = current
            if (cue && cue !== "silent" && !s.active) navigateSound(cue)
            refresh()
        }
        queueMicrotask(() => {
            if (!cancelled && location.hash.startsWith("#aventura=")) {
                const invite = location.hash.slice(10)
                setCode(invite)
                if (navigator.onLine) {
                    setJoining(true)
                    s.connect(invite)
                }
                history.replaceState(null, "", location.pathname + location.search)
            }
        })
        return () => {
            cancelled = true
            s.changed = () => {}
            if (!s.active) s.close()
        }
    }, [s])
    const view = lobbyView({
        id: s.id,
        host: s.host,
        code: s.code,
        busy: s.busy,
        status: s.status,
        deadline: s.deadline,
        now: Date.now(),
        joining,
        online,
        needsAlly: s.needsAlly,
        lobby: s.lobby,
        saved: s.roster.saved,
        checkpoint,
        decision: s.decision,
    })
    const actions = {
        invite() {
            setJoining(false)
            s.connect()
        },
        join() {
            setJoining(true)
            s.connect(code)
        },
        /** Starts, or asks first when a new adventure would discard the saved expedition. */
        begin() {
            if (checkpoint && !s.roster.saved) {
                navigateSound("uiOpen")
                setConfirmNew({})
            }
            else s.start()
        },
        cancelNew() {
            if (confirmNew) navigateSound("uiCancel")
            setConfirmNew(undefined)
        },
        confirmNew() {
            if (!checkpoint) return setConfirmNew(undefined)
            // The room is revalidated before discarding: someone may have cancelled readiness while the dialog was open.
            const refused = s.startOver(() => {
                new AdventurePersistence(ItemRegistry).discard(checkpoint)
                setCheckpoint(undefined)
                setConfirmNew(undefined)
            })
            if (refused) {
                navigateSound("uiReject")
                setConfirmNew({ error: refused === "blocked" ? startBlocked : discardFailed })
            }
        },
        resume(save: Save, solo: boolean) {
            setJoining(false)
            s.resume(save, solo)
        },
        toggleShared() {
            s.lobby.shared = !s.lobby.shared
            s.configure(s.lobby.config.size, s.lobby.seed)
        },
    }
    return { s, view, checkpoint, online, code, setCode, preview, confirmNew, actions }
}
