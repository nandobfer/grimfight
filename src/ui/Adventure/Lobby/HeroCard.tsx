import { Box, ButtonBase, Typography } from "@mui/material"
import type { KeyboardEvent } from "react"
import { characterPortraitPath } from "../../../game/creature/visual/CreatureRigCatalog"
import type { HeroEntry } from "../../../game/systems/Adventure/Lobby/AdventureHeroCatalog"
import type { HeroState } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"

const line = { width: 1, lineHeight: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } as const

export function heroCardLabel(entry: HeroEntry, level: number, state: HeroState) {
    return [entry.name, `Nv. ${level}`, entry.styleLabel, entry.abilityName, state.reservedBy ? `reservado por ${state.npc ? "NPC " : ""}J${state.reservedBy}` : ""]
        .filter(Boolean)
        .join(" · ")
}

export function HeroCard({
    entry,
    level,
    state,
    compact,
    onChoose,
    roving,
}: {
    entry: HeroEntry
    level: number
    state: HeroState
    compact: boolean
    onChoose: () => void
    roving: { tabIndex: number; ref: (node: HTMLElement | null) => void; onKeyDown: (e: KeyboardEvent) => void }
}) {
    const selected = state.mine
    return (
        <ButtonBase
            {...roving}
            aria-pressed={selected}
            aria-label={heroCardLabel(entry, level, state)}
            disabled={state.unavailable}
            onClick={onChoose}
            sx={{
                position: "relative",
                flexDirection: "column",
                justifyContent: "flex-start",
                gap: 0.25,
                minHeight: 44,
                p: compact ? 0.5 : 0.75,
                borderRadius: 1.5,
                border: "1px solid",
                borderColor: selected ? "#f8be55" : "#60484c",
                bgcolor: selected ? "#65341466" : "#130d18",
                boxShadow: selected ? "0 0 0 1px #f8be55, 0 0 18px #f8be5533" : "none",
                color: "white",
                textAlign: "center",
                transition: "border-color .15s, background-color .15s",
                "&:hover": { borderColor: "#ffce74" },
                "&.Mui-focusVisible": { outline: "2px solid #ffce74", outlineOffset: 2 },
                "&.Mui-disabled": { color: "#e0c0a8", opacity: 0.6 },
                "& > *": { pointerEvents: "none" },
            }}
        >
            <img
                loading="lazy"
                width={compact ? 52 : 64}
                height={compact ? 52 : 64}
                alt=""
                src={`/assets/${characterPortraitPath(entry.id)}`}
                style={{ imageRendering: "pixelated", filter: state.reservedBy ? "grayscale(.8)" : undefined }}
            />
            {state.reservedBy && (
                <Box
                    component="span"
                    sx={{ position: "absolute", top: 4, right: 4, px: 0.5, borderRadius: 1, fontSize: 11, fontWeight: 700, bgcolor: "#3a1f2b", color: "#ffd7a1" }}
                >
                    Com {state.npc ? "NPC " : ""}J{state.reservedBy}
                </Box>
            )}
            <Typography component="span" sx={{ ...line, fontWeight: 700, fontSize: compact ? 13 : 14 }}>
                {entry.name}{" "}
                <Box component="span" sx={{ display: "inline", fontWeight: 400, fontSize: 11, color: "#d8c3b4" }}>
                    Nv. {level}
                </Box>
            </Typography>
            <Typography component="span" sx={{ ...line, fontSize: 11, color: "#d8c3b4" }}>
                {entry.styleLabel}
            </Typography>
            {!compact && (
                <Typography component="span" color="warning.light" sx={{ ...line, fontSize: 12 }}>
                    {entry.abilityName}
                </Typography>
            )}
        </ButtonBase>
    )
}
