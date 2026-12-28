import { Box, Chip, Stack, Tab, Tabs, Typography, useMediaQuery } from "@mui/material"
import { useEffect, useMemo, useRef, useState } from "react"
import { CharacterRegistry } from "../../game/creature/CharacterRegistry"
import { pilots, type Launch } from "../../game/systems/Adventure/AdventureTypes"
import { memberships } from "../../game/systems/Adventure/Party/AdventureTraits"
import { heroEntries, noFilter, type HeroFilter } from "../../game/systems/Adventure/Lobby/AdventureHeroCatalog"
import { humanLimit } from "../../game/systems/Adventure/Party/PartyLimits"
import { useAdventureLobby } from "../Adventure/Lobby/useAdventureLobby"
import { CheckpointCard } from "../Adventure/Lobby/CheckpointCard"
import { ExpeditionPanel } from "../Adventure/Lobby/ExpeditionPanel"
import { HeroDetail } from "../Adventure/Lobby/HeroDetail"
import { HeroPicker } from "../Adventure/Lobby/HeroPicker"
import { InvitePanel } from "../Adventure/Lobby/InvitePanel"
import { LobbyFooter } from "../Adventure/Lobby/LobbyFooter"
import { DecisionDialog, NewAdventureDialog } from "../Adventure/Lobby/LobbyDialogs"
import { PartySeats } from "../Adventure/Lobby/PartySeats"
import { navigateSound } from "../../game/systems/Audio/NavigationAudio"

/** Narrow or short screens switch to tabs; wider ones show every region side by side. */
export const compactQuery = "(max-width:899px), (max-height:559px)"
type LobbyTab = "hero" | "expedition" | "party"

const scrollRegion = { minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", touchAction: "pan-y" } as const

export function AdventureHeroSelection({ start, back }: { start: (request: Launch) => void; back: () => void }) {
    const { s, view, checkpoint, code, setCode, preview, confirmNew, actions } = useAdventureLobby(start)
    const compact = useMediaQuery(compactQuery, { noSsr: true })
    const wide = useMediaQuery("(min-width:1280px)", { noSsr: true })
    const [tab, setTab] = useState<LobbyTab>(() => (s.host && checkpoint && !s.code ? "expedition" : "hero"))
    const [filter, setFilter] = useState<HeroFilter>(noFilter)
    // Seat whose NPC hero is being chosen with the shared hero grid.
    const [npcSlot, setNpcSlot] = useState<number>()
    const editedSeat = npcSlot === undefined ? undefined : view.seats.find((seat) => seat.slot === npcSlot)
    const editable = !!editedSeat && view.managesNpcs && (editedSeat.empty || editedSeat.npc)
    useEffect(() => {
        // A guest took the seat, the room started connecting or the adventure began: drop the pending pick.
        if (npcSlot !== undefined && !editable) setNpcSlot(undefined)
    }, [npcSlot, editable])
    const finishNpc = () => {
        setNpcSlot(undefined)
        if (compact) setTab("party")
    }
    const editNpc = (slot: number) => {
        if (slot !== npcSlot) navigateSound("uiOpen")
        setNpcSlot(slot)
        if (compact) setTab("hero")
    }
    const entries = useMemo(
        () => heroEntries({ pilots, profile: (hero) => CharacterRegistry.definition(hero).profile, memberships }),
        [],
    )
    const chosen = entries.find((e) => e.id === view.you?.hero)
    // Compact: the detail sits above the grid in the same scroll, so a pick made further down scrolls back to it.
    // Any change of the confirmed hero counts, whichever pick it came from; one confirmed while another tab
    // is open waits until Herói is shown again.
    const panel = useRef<HTMLDivElement>(null)
    const confirmed = useRef(chosen?.id)
    const reveal = useRef(false)
    useEffect(() => {
        if (chosen?.id !== confirmed.current) {
            confirmed.current = chosen?.id
            reveal.current = !!chosen
        }
        if (!reveal.current) return
        if (!compact) reveal.current = false
        else if (tab === "hero") {
            reveal.current = false
            panel.current?.scrollTo({ top: 0 })
        }
    }, [chosen, compact, tab])
    const configure = (size: Parameters<typeof s.configure>[0], seed: string, theme?: Parameters<typeof s.configure>[2]) => s.configure(size, seed, theme)
    const primary = () => (view.primary.kind === "ready" ? s.ready() : actions.begin())

    const checkpointCard = view.checkpoint && (
        <CheckpointCard
            checkpoint={view.checkpoint}
            onSolo={() => checkpoint && checkpoint !== "invalid" && actions.resume(checkpoint, true)}
            onGather={() => checkpoint && checkpoint !== "invalid" && actions.resume(checkpoint, false)}
        />
    )
    const expedition = view.role !== "joining" && (
        <ExpeditionPanel config={view.config} preview={preview && s.host} shared={s.lobby.shared} onConfigure={configure} onShared={actions.toggleShared} />
    )
    const party = view.role === "joining" ? (
        <Typography sx={{ color: "#d8c3b4" }}>Entrando na sala…</Typography>
    ) : (
        <PartySeats
            seats={view.seats}
            members={view.members}
            editing={npcSlot}
            companions={view.savedCompanions}
            onAddNpc={editNpc}
            onRemoveNpc={(slot) => {
                if (slot === npcSlot) setNpcSlot(undefined)
                s.removeNpc(slot)
            }}
        />
    )
    const invite = (
        <InvitePanel invite={view.invite} code={code} onCode={setCode} onInvite={actions.invite} onJoin={actions.join} busy={s.busy} />
    )
    const picker = (
        <HeroPicker
            entries={entries}
            view={view}
            filter={filter}
            onFilter={next => {
                if (next.style !== filter.style || next.trait !== filter.trait) navigateSound("uiSelect")
                setFilter(next)
            }}
            onChoose={(hero) => {
                if (npcSlot === undefined) return s.choose(hero)
                s.setNpc(npcSlot, hero)
                finishNpc()
            }}
            compact={compact}
            npcSlot={npcSlot}
            onCancel={() => { navigateSound("uiCancel"); finishNpc() }}
        />
    )
    const detail = <HeroDetail entry={chosen} level={view.level} locked={!!view.heroLocked} compact={compact || !wide} />

    return (
        <Stack sx={{ width: 1, height: 1, minHeight: 0, gap: 1, textAlign: "left" }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexShrink: 0 }}>
                <Typography variant={compact ? "h6" : "h5"} component="h2" sx={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
                    Aventura · Escolha seu herói
                </Typography>
                <Chip size="small" label={view.roleLabel} sx={{ bgcolor: "#3a2430", color: "#ffe3ad", fontWeight: 700 }} />
            </Stack>
            {compact ? (
                <>
                    <Tabs
                        value={tab}
                        onChange={(_, value: LobbyTab) => {
                            if (tab !== value) navigateSound("uiSelect")
                            setTab(value)
                        }}
                        variant="fullWidth"
                        sx={{ flexShrink: 0, minHeight: 44, "& .MuiTab-root": { minHeight: 44, py: 0 } }}
                    >
                        <Tab value="hero" label="Herói" />
                        <Tab value="expedition" label="Expedição" />
                        <Tab value="party" label={view.role === "joining" ? "Grupo" : `Grupo ${view.members}/${humanLimit}`} />
                    </Tabs>
                    <Stack ref={panel} role="tabpanel" sx={{ ...scrollRegion, flex: 1, gap: 1.25, px: 0.25 }}>
                        {tab === "hero" && (
                            <>
                                {detail}
                                {picker}
                            </>
                        )}
                        {tab === "expedition" && (
                            <>
                                {checkpointCard}
                                {expedition}
                            </>
                        )}
                        {tab === "party" && (
                            <>
                                {party}
                                {invite}
                            </>
                        )}
                    </Stack>
                </>
            ) : (
                <Box
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        display: "grid",
                        gap: 1.5,
                        gridTemplateColumns: wide ? "300px minmax(0, 1fr) 300px" : "280px minmax(0, 1fr)",
                    }}
                >
                    <Stack sx={{ ...scrollRegion, gap: 1.5, pr: 0.5 }}>
                        {checkpointCard}
                        {expedition}
                        {party}
                        {invite}
                    </Stack>
                    <Stack sx={{ minHeight: 0, gap: 1 }}>
                        {!wide && <Box sx={{ ...scrollRegion, display: "block", maxHeight: "34%", flexShrink: 0, p: 1, borderRadius: 1.5, bgcolor: "#130d1899" }}>{detail}</Box>}
                        {picker}
                    </Stack>
                    {wide && <Box sx={{ ...scrollRegion, display: "block", p: 1, borderRadius: 1.5, bgcolor: "#130d1899" }}>{detail}</Box>}
                </Box>
            )}
            <LobbyFooter primary={view.primary} notices={view.notices} onBack={back} onPrimary={primary} compact={compact} />
            <NewAdventureDialog
                open={!!confirmNew}
                checkpoint={view.checkpoint}
                error={confirmNew?.error}
                onCancel={actions.cancelNew}
                onConfirm={actions.confirmNew}
            />
            <DecisionDialog decision={view.role === "host" || view.role === "solo" ? s.decision : undefined} onDecide={(ticket, answer) => s.decide(ticket, answer)} />
        </Stack>
    )
}
