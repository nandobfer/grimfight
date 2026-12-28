import type { AdventureSession } from "../Multiplayer/AdventureSession"
import type { NavigationCue } from "../../Audio/NavigationSounds"

/** Snapshot only public transitions. Never copy a code, message, seed or player identifier. */
export function lobbyAudioState(s: AdventureSession) {
    const { lobby } = s
    return {
        room: Boolean(s.code),
        guest: !s.host && !!s.me,
        connecting: s.busy,
        reconnecting: Boolean(s.deadline),
        authorization: s.decision?.kind === "authorize" ? s.decision.ticket : undefined,
        dismissal: s.decision?.kind === "dismiss" ? s.decision.ticket : undefined,
        size: lobby.config.size,
        theme: lobby.config.theme,
        revision: lobby.revision,
        seats: lobby.members.map(({ slot, hero, online, ready }) => ({ slot, hero, online, ready })),
        npcs: lobby.npcs.map(({ slot, hero }) => ({ slot, hero })),
    }
}
type State = ReturnType<typeof lobbyAudioState>

export function lobbyTransition(before: State, after: State): NavigationCue | undefined {
    if (after.reconnecting) return before.reconnecting ? undefined : "uiNotice"
    if (before.reconnecting || after.connecting) return
    if (after.room && !before.room) return "uiInvite"
    if (after.guest && !before.guest) return "uiJoin"
    if (before.guest !== after.guest || before.room !== after.room) return
    if (after.authorization !== undefined && after.authorization !== before.authorization) return "uiInvite"
    if (after.dismissal !== undefined && before.dismissal !== after.dismissal) return "uiOpen"
    if (after.seats.length !== before.seats.length) return after.seats.length > before.seats.length ? "uiJoin" : "uiLeave"
    if (after.size !== before.size || after.theme !== before.theme) return "uiSelect"
    if (after.revision !== before.revision) return // typing a seed can reset the whole party
    if (after.npcs.length < before.npcs.length) return "uiCancel"
    if (after.npcs.some(n => before.npcs.find(p => p.slot === n.slot)?.hero !== n.hero)) return "uiHero"
    for (const seat of after.seats) {
        const prior = before.seats.find(p => p.slot === seat.slot)
        if (!prior) continue
        if (!seat.online && prior.online) return "uiNotice"
        if (!seat.online || !prior.online) continue
        if (prior.hero !== seat.hero) return "uiHero"
        if (prior.ready !== seat.ready) return seat.ready ? "uiReady" : "uiCancel"
    }
}
