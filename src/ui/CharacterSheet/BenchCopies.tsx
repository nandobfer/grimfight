import { Box, Typography } from "@mui/material"
import type { CharacterDto } from "../../game/creature/character/Character"
import type { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"
import { GoldCoin } from "../components/GoldCoin"
export function BenchCopies({ game, copies, selected }: { game: Game; copies: CharacterDto[]; selected: string }) {
    return (
        <Box sx={{ display: "block" }}>
            <Typography variant="caption">Cópias · arraste pelo símbolo ⠿</Typography>
            {copies.map((dto, i) => (
                <Box
                    key={dto.id}
                    data-copy={dto.id}
                    aria-current={selected === dto.id}
                    sx={{
                        alignItems: "center",
                        cursor: "grab",
                        bgcolor: selected === dto.id ? "#754524" : "#211b21",
                        borderBottom: "1px solid #947044",
                        minHeight: 36,
                        touchAction: "pan-y",
                        userSelect: "none",
                    }}
                    onPointerDown={(e) => {
                        const tapOnly = e.pointerType !== "mouse" && !(e.target as Element).closest("[data-grip]")
                        game.preparation?.startCopy(e.nativeEvent, e.currentTarget, dto, tapOnly)
                    }}
                    onClick={(e) => {
                        // Pointer activation was already handled on release, even for legacy MouseEvent clicks.
                        if (e.detail === 0) EventBus.emit("select-char", { source: "bench", characterId: dto.id })
                    }}
                >
                    <span data-grip style={{ display: "inline-block", touchAction: "none", padding: "6px 10px", fontSize: 21 }}>
                        ⠿
                    </span>
                    <Typography variant="caption">{String.fromCharCode(65 + i)} · Nv. {dto.level} ·&nbsp;</Typography>
                    <GoldCoin quantity={game.playerTeam.store.getCost(dto.level)} size={14} fontSize={12} reverted price />
                    {selected === dto.id && <Typography variant="caption">&nbsp;✓</Typography>}
                </Box>
            ))}
        </Box>
    )
}
