import { Box, Button, Chip, Stack, Tooltip, Typography } from "@mui/material"
import { useMemo, useState } from "react"
import { CharacterRegistry } from "../../../game/creature/CharacterRegistry"
import { adventureSheet, passiveAbility } from "../../../game/systems/Adventure/AdventureCharacterPresentation"
import { synergies } from "../../../game/systems/Adventure/Party/AdventureTraits"
import type { HeroEntry } from "../../../game/systems/Adventure/Lobby/AdventureHeroCatalog"
import { renderDescription } from "../../../game/tools/TokenizedText"
import { AdventureHeroPreview } from "../AdventureHeroPreview"

const traitEffects = new Map<string, ReturnType<typeof synergies>>()
/** Trait effects of a single hero; instances are built once per hero. */
function effectsOf(hero: string) {
    let effects = traitEffects.get(hero)
    if (!effects) traitEffects.set(hero, (effects = synergies([hero])))
    return effects
}

export function ControlsHelp() {
    return (
        <Box sx={{ fontSize: 12, color: "#bfa99c" }}>
            <small className="touch-help">Mova com o direcional esquerdo. O ataque é automático; mire com o direito para escolher o alvo. Toque na ação para abrir portas.</small>
            <small className="mouse-help">WASD ou setas para mover · Ataque automático; mire com o mouse para escolher o alvo · E ou clique para abrir portas</small>
        </Box>
    )
}

export function HeroDetail({
    entry,
    level,
    locked,
    compact,
}: {
    entry?: HeroEntry
    level: number
    locked: boolean
    compact: boolean
}) {
    const [open, setOpen] = useState(false)
    const hero = entry?.id
    const detail = useMemo(() => {
        if (!hero) return
        const def = CharacterRegistry.definition(hero)
        return {
            passive: passiveAbility({ baseMaxMana: def.profile.baseMaxMana, name: hero }),
            description: renderDescription(def.ctor.describeAbility(adventureSheet(def, level))),
            traits: effectsOf(hero),
        }
    }, [hero, level])
    if (!entry || !detail)
        return (
            <Typography sx={{ color: "#d8c3b4", p: 1 }} role="note">
                Selecione um herói disponível.
            </Typography>
        )
    const expanded = !compact || open
    return (
        <Stack sx={{ gap: 0.75, minHeight: 0, flexShrink: 0 }} aria-label={`Herói escolhido: ${entry.name}`} role="region">
            <Stack direction={compact ? "row" : "column"} sx={{ alignItems: "center", gap: compact ? 1 : 0.5 }}>
                <Box sx={{ display: "flex", justifyContent: "center", flexShrink: 0 }}>
                    <AdventureHeroPreview key={entry.id} hero={entry.id} scale={compact ? 1 : 1.8} />
                </Box>
                <Stack sx={{ alignItems: compact ? "flex-start" : "center", textAlign: compact ? "left" : "center", minWidth: 0 }}>
                    <Typography variant="h6" component="p" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                        {entry.name} · Nv. {level}
                    </Typography>
                    {locked && <Chip size="small" color="warning" label="Herói da expedição" sx={{ my: 0.25 }} />}
                    <Typography variant="body2" sx={{ color: "#d8c3b4" }}>
                        {entry.styleLabel}
                    </Typography>
                    <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
                        <Typography color="warning.light" sx={{ fontWeight: 700 }}>
                            {entry.abilityName}
                        </Typography>
                        {detail.passive && <Chip size="small" variant="outlined" label="Passiva" />}
                    </Stack>
                </Stack>
                {compact && (
                    <Button size="small" sx={{ ml: "auto", minHeight: 44 }} aria-expanded={open} onClick={() => setOpen(!open)}>
                        {open ? "Ocultar" : "Detalhes"}
                    </Button>
                )}
            </Stack>
            {expanded && (
                <>
                    <Typography component="div" variant="body2" sx={{ textAlign: "left" }}>
                        {detail.description}
                    </Typography>
                    {detail.traits.length > 0 && (
                        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }} aria-label="Traits">
                            {detail.traits.map((t) => (
                                <Tooltip key={t.name} title={t.effect} enterTouchDelay={0}>
                                    <Chip size="small" tabIndex={0} label={t.name} sx={{ bgcolor: "#2a1b24" }} />
                                </Tooltip>
                            ))}
                        </Stack>
                    )}
                    <ControlsHelp />
                </>
            )}
        </Stack>
    )
}
