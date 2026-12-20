import { useState } from "react"
import { Button, Paper, Stack, Typography, Box } from "@mui/material"
import { CharacterRegistry } from "../../game/creature/CharacterRegistry"
import { EventBus } from "../../game/tools/EventBus"
import { renderDescription } from "../../game/tools/TokenizedText"
import type { PartyView } from "../../game/systems/Adventure/Party/AdventureParty"
import { candidates, capacity, type Companion } from "../../game/systems/Adventure/Party/AdventureRecruitment"
import { memberships, synergies } from "../../game/systems/Adventure/Party/AdventureTraits"
import { AdventureHeroPreview } from "./AdventureHeroPreview"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import { scrollBody } from "./AdventurePartyHud"

import type { EconomyView } from "../../game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { economy } from "../../game/systems/Adventure/Economy/AdventureEconomyBalance"

export function AdventureRecruitmentPanel({
    party,
    offer,
    revision,
    data,
}: {
    party: PartyView
    offer: Companion
    revision: number
    data: EconomyView
}) {
    const [choice, select] = useState("")
    const rows = party.rows,
        removed = rows.find((r) => r.id === choice),
        full = rows.length >= capacity
    const def = CharacterRegistry.definition(offer),
        s = def.sheet(rows[0].level - 1)
    const count = data.companions[choice]?.equipped.length ?? 0
    const returned = Math.min(count, economy.capacity - data.wallet.inventory.length)
    const reasons = candidates(
        rows.filter((r) => r.human).map((r) => r.name),
        memberships,
    ).find((c) => c.name === offer)?.reasons
    const after = synergies([...rows.filter((r) => r !== removed).map((r) => r.name), offer])
    const decide = (other: string) => EventBus.emit("adventure-item", { op: "use", id: `recruit:${revision}`, other })
    return (
        <Paper
            role="dialog"
            aria-label="Recrutamento"
            sx={{
                ...scrollBody,
                position: "fixed",
                inset: "0",
                margin: "auto",
                height: "fit-content",
                width: "min(580px,92vw)",
                boxSizing: "border-box",
                p: 2.5,
                zIndex: 1500,
                background: "linear-gradient(145deg,#32202b,#120e18 55%)",
                border: "1px solid #bd915e",
                color: "#fff3d9",
                boxShadow: "0 16px 64px #08040ac9",
                fontSize: 14,
            }}
        >
            <Stack direction="row" alignItems="center" gap={1}>
                <CharacterAvatar name={offer} size={68} />
                <Box flex={1}>
                    <small>
                        RECRUTAMENTO · GRUPO {rows.length}/{capacity}
                    </small>
                    <Typography variant="h5" sx={{ textTransform: "capitalize", color: "#ffd28b" }}>
                        {offer} · Nv. {s.level}
                    </Typography>
                    {s.maxHealth} PV · {s.armor} armadura · {s.attackDamage} AD · {s.attackSpeed.toFixed(2)} ataques/s
                </Box>
                <AdventureHeroPreview hero={offer} />
            </Stack>
            <strong>{s.abilityName}</strong>
            <Box mb={1} fontSize={13}>
                {renderDescription(def.describe(s.level))}
            </Box>
            <Typography color="warning.light">{reasons?.map((t) => `${t.name} com ${t.heroes.join(" e ")}`).join(" · ")}</Typography>
            {rows.some((r) => r.name === offer) && <div>Cópias não aumentam a contagem de sinergias.</div>}
            {[...new Set([...party.traits, ...after].map((t) => t.name))].map((name) => {
                const a = party.traits.find((t) => t.name === name),
                    b = after.find((t) => t.name === name)
                if (a?.count === b?.count && !memberships.find((m) => m.name === name)?.comp.includes(offer)) return null
                const delta = (b?.stage ?? 0) - (a?.stage ?? 0)
                return (
                    <Box key={name} sx={{ borderTop: "1px solid #76553c88", py: 0.5 }}>
                        <b style={{ color: delta > 0 ? "#8cf4bc" : delta < 0 ? "#ff9686" : "#e0d1c6" }}>
                            {name} · {a?.count ?? 0} → {b?.count ?? 0} ·{" "}
                            {delta > 0 ? "Ativado" : delta < 0 ? "Perdido" : b?.stage ? "Mantido" : "Inativo"}
                        </b>
                        <div>{b?.stage ? b.effect : b?.next ? `Próximo estágio (${b.next}): ${b.effect}` : a?.effect}</div>
                    </Box>
                )
            })}
            <Box sx={{ position: "sticky", bottom: -20, bgcolor: "#17111b", py: 1 }}>
                {rows.some((r) => !r.human) && (
                    <>
                        <strong>{full ? "Grupo cheio. " : ""}Substituir companheiro:</strong>
                        <Stack direction="row" flexWrap="wrap">
                            {rows
                                .filter((r) => !r.human)
                                .map((r) => (
                                    <Button key={r.id} size="small" variant={removed === r ? "contained" : "outlined"} onClick={() => select(r.id)}>
                                        #{r.id.slice(4)} {r.name} · {r.hp ? `${r.hp} PV` : "Caído"}
                                    </Button>
                                ))}
                        </Stack>
                    </>
                )}
                <Stack direction="row" gap={1} mt={1} flexWrap="wrap">
                    {choice ? (
                        <>
                            <Button variant="contained" color="warning" onClick={() => decide(choice)}>
                                {removed
                                    ? `Confirmar troca de ${removed.name} #${removed.id.slice(4)}${count ? ` · Mochila: ${returned} · Chão: ${count - returned}` : ""}`
                                    : "Confirmar recusa"}
                            </Button>
                            <Button onClick={() => select("")}>Cancelar</Button>
                        </>
                    ) : (
                        <>
                            <Button variant="contained" disabled={full} onClick={() => decide("accept")}>
                                Recrutar
                            </Button>
                            <Button onClick={() => select("decline")}>Recusar</Button>
                        </>
                    )}
                    <Button onClick={() => EventBus.emit("adventure-toggle")}>Voltar · Esc</Button>
                </Stack>
            </Box>
        </Paper>
    )
}
