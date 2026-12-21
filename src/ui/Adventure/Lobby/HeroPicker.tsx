import { Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material"
import {
    filterHeroes,
    orderHeroes,
    styleFilters,
    traitOptions,
    type HeroEntry,
    type HeroFilter,
} from "../../../game/systems/Adventure/Lobby/AdventureHeroCatalog"
import type { LobbyView } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
import type { Pilot } from "../../../game/systems/Adventure/AdventureTypes"
import { HeroCard } from "./HeroCard"
import { OptionGroup } from "./OptionGroup"
import { useRovingFocus } from "./useRovingFocus"

export function HeroPicker({
    entries,
    view,
    filter,
    onFilter,
    onChoose,
    compact,
    npcSlot,
    onCancel,
}: {
    entries: readonly HeroEntry[]
    view: LobbyView
    filter: HeroFilter
    onFilter: (filter: HeroFilter) => void
    onChoose: (hero: Pilot) => void
    compact: boolean
    /** Seat whose NPC hero is being chosen; the grid then follows that NPC's reservations. */
    npcSlot?: number
    onCancel?: () => void
}) {
    const locked = npcSlot === undefined ? view.heroLocked : undefined
    const state = (hero: Pilot) => view.heroState(hero, npcSlot)
    const shown = locked
        ? entries.filter((e) => e.id === locked)
        : orderHeroes(filterHeroes(entries, filter), (hero) => state(hero as Pilot).reservedBy)
    const states = shown.map((e) => state(e.id))
    const roving = useRovingFocus(
        states.map((s) => ({ selected: s.mine, disabled: s.unavailable })),
        true,
    )
    const filtered = filter.query || filter.style !== "all" || filter.trait
    return (
        // Compact: the tab panel is the only vertical scroll region, so the grid grows with its cards.
        <Stack sx={compact ? { flexShrink: 0, gap: 1 } : { minHeight: 0, flex: 1, gap: 1 }}>
            {npcSlot !== undefined && (
                <Stack direction="row" role="status" sx={{ alignItems: "center", gap: 1, p: 0.75, borderRadius: 1.5, border: "1px solid #4a5a66", bgcolor: "#0f1218" }}>
                    <Typography component="span" sx={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14 }}>
                        Escolha o herói do NPC · Lugar {npcSlot}
                    </Typography>
                    {onCancel && (
                        <Button size="small" variant="outlined" onClick={onCancel} sx={{ minHeight: 44 }}>
                            Cancelar
                        </Button>
                    )}
                </Stack>
            )}
            {locked ? (
                <Typography variant="body2" sx={{ color: "#d8c3b4" }}>
                    Herói da expedição: a retomada continua com o mesmo herói.
                </Typography>
            ) : (
                <Stack sx={{ gap: 0.75 }}>
                    <Stack direction="row" sx={{ gap: 1 }}>
                        <TextField
                            size="small"
                            type="search"
                            label="Buscar herói"
                            value={filter.query}
                            onChange={(e) => onFilter({ ...filter, query: e.target.value })}
                            sx={{ flex: 1, minWidth: 0 }}
                        />
                        <TextField
                            select
                            size="small"
                            label="Trait"
                            value={filter.trait}
                            onChange={(e) => onFilter({ ...filter, trait: e.target.value })}
                            sx={{ width: compact ? 120 : 160 }}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            {traitOptions(entries).map((t) => (
                                <MenuItem key={t} value={t}>
                                    {t}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>
                    <OptionGroup
                        label="Estilo"
                        options={styleFilters.map((f) => ({ id: f.id, label: f.label }))}
                        value={filter.style}
                        onChange={(style) => onFilter({ ...filter, style })}
                        sx={compact ? { flexWrap: "nowrap", overflowX: "auto", pb: 0.5 } : undefined}
                        itemSx={{ minHeight: compact ? 44 : 36, px: 1.25, fontSize: 13, flexShrink: 0, borderRadius: 4 }}
                    />
                </Stack>
            )}
            {shown.length ? (
                <Box
                    data-testid="hero-grid"
                    role="group"
                    aria-label="Heróis"
                    sx={{
                        display: "grid",
                        gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 92 : 112}px, 1fr))`,
                        alignContent: "start",
                        gridAutoRows: "max-content",
                        gap: 0.75,
                        ...(compact ? { flexShrink: 0 } : { flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", touchAction: "pan-y" }),
                        p: 0.5,
                    }}
                >
                    {shown.map((entry, i) => (
                        <HeroCard
                            key={entry.id}
                            entry={entry}
                            level={view.level}
                            state={states[i]}
                            compact={compact}
                            onChoose={() => onChoose(entry.id)}
                            roving={roving(i)}
                        />
                    ))}
                </Box>
            ) : (
                <Stack sx={{ alignItems: "center", gap: 1, py: 3 }}>
                    <Typography>Nenhum herói encontrado.</Typography>
                    {filtered && (
                        <Button variant="outlined" onClick={() => onFilter({ query: "", style: "all", trait: "" })}>
                            Limpar filtros
                        </Button>
                    )}
                </Stack>
            )}
        </Stack>
    )
}
