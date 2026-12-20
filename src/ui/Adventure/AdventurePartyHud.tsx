import { Button, Stack, Box } from "@mui/material"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import type { PartyView } from "../../game/systems/Adventure/Party/AdventureParty"
import { companions, candidates } from "../../game/systems/Adventure/Party/AdventureRecruitment"
import { memberships } from "../../game/systems/Adventure/Party/AdventureTraits"
import { EventBus } from "../../game/tools/EventBus"
import { useEffect, useState } from "react"
import { allyLabel } from "../../game/systems/Adventure/Economy/AdventureItemTargets"

export const scrollBody = {
    display: "block",
    overflowY: "auto",
    overscrollBehavior: "contain",
    touchAction: "pan-y",
    maxHeight: "calc(100dvh - 32px)",
}
export function AdventurePartyHud({ party, browsing }: { party: PartyView; browsing?:boolean }) {
    const [target, setTarget] = useState<string>()
    useEffect(() => {
        EventBus.on("potion-focus", setTarget)
        return () => {
            EventBus.off("potion-focus", setTarget)
        }
    }, [])
    return (
        <>
            <Box className="party-body" sx={{ ...scrollBody, maxHeight: "max(54px,calc(100dvh - 220px))", fontSize: 12 }}>
                {party.shared && <strong>Prévia · Attacker compartilhado</strong>}
                {party.rows
                    .filter((r) => !r.human || r.name !== party.local)
                    .map((r) => (
                        <Stack
                            key={r.id}
                            data-ally={r.id}
                            sx={{ boxShadow: target === r.id ? "inset 0 0 0 2px #7affb0" : undefined }}
                            direction="row"
                            spacing={1}
                            alignItems="center"
                            mt={0.65}
                        >
                            <CharacterAvatar name={r.name} size={32} />
                            <Box flex={1}>
                                <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
                                    <b style={{ textTransform: "capitalize", color: r.human ? "#9eeaff" : "#ffd593" }}>
                                        {allyLabel(r.name, r.id)} · {r.level}
                                    </b>
                                    <span>{r.state}</span>
                                </Stack>
                                <div
                                    style={{
                                        background: `linear-gradient(90deg,#287050 ${(100 * r.hp) / r.max}%,#281f27 0)`,
                                        fontSize: 11,
                                        textAlign: "center",
                                        borderRadius: 4,
                                    }}
                                >
                                    {r.hp} / {r.max}
                                    {r.shield > 0 ? ` + ${r.shield}` : ""}
                                </div>
                            </Box>
                        </Stack>
                    ))}
                {party.traits
                    .filter((t) => t.stage)
                    .map((t) => (
                        <details key={t.name} style={{ maxWidth: 260, color: "#ffcf86" }}>
                            <summary style={{ cursor: "pointer" }}>
                                {t.name} · {t.count}
                                {t.next ? ` / ${t.next}` : ""}
                            </summary>
                            {t.effect}
                        </details>
                    ))}
            </Box>
            {party.preview && !browsing && (
                <Box
                    component="details"
                    sx={{
                        ...scrollBody,
                        position: "fixed",
                        right: 12,
                        bottom: 18,
                        width: 190,
                        background: "#17101afa",
                        border: "1px solid #97724b",
                        p: 1,
                        maxHeight: "60dvh",
                    }}
                >
                    <summary style={{ cursor: "pointer" }}>Prévia · Grupo</summary>
                    {Object.entries({
                        gate: "Ir à antessala",
                        fight: "Preparar combate",
                        corridor: "Combate no corredor",
                        roll: "Sortear oferta",
                        restore: "Restaurar oferta",
                        fill: "Preencher grupo",
                        clear: "Limpar NPCs",
                    }).map(([id, label]) => (
                        <Button key={id} fullWidth onClick={() => EventBus.emit("party-preview", id)}>
                            {label}
                        </Button>
                    ))}
                    <small>Oferecer compatível / adicionar</small>
                    {companions.map((n) => (
                        <Stack key={n} direction="row">
                            <Button
                                disabled={
                                    !candidates(
                                        party.rows.filter((r) => r.human).map((r) => r.name),
                                        memberships,
                                    ).some((c) => c.name === n)
                                }
                                fullWidth
                                onClick={() => EventBus.emit("party-preview", n)}
                            >
                                {n}
                            </Button>
                            <Button aria-label={"Adicionar " + n} onClick={() => EventBus.emit("party-preview", "+" + n)}>
                                +
                            </Button>
                        </Stack>
                    ))}
                </Box>
            )}
        </>
    )
}
