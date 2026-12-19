import { Box, Typography } from "@mui/material"
import type { CharacterDto } from "../../game/creature/character/Character"
import type { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"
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
                        if (e.pointerType === "mouse" || (e.target as Element).closest("[data-grip]"))
                            game.preparation?.startCopy(e.nativeEvent, e.currentTarget, dto)
                    }}
                    onClick={(e) => {
                        if (
                            e.detail === 0 ||
                            ("pointerType" in e.nativeEvent && e.nativeEvent.pointerType !== "mouse" && !(e.target as Element).closest("[data-grip]"))
                        )
                            EventBus.emit("select-char", { source: "bench", characterId: dto.id })
                    }}
                >
                    <span data-grip style={{ touchAction: "none", padding: "6px 10px", fontSize: 21 }}>
                        ⠿
                    </span>
                    <Typography variant="caption">
                        {String.fromCharCode(65 + i)} · Nv. {dto.level} · {game.playerTeam.store.getCost(dto.level)} 🪙{" "}
                        {selected === dto.id ? "✓" : ""}
                    </Typography>
                </Box>
            ))}
        </Box>
    )
}
