import { Box, ClickAwayListener, Drawer } from "@mui/material"
import { CharacterSheet } from "./CharacterSheet"
import { BenchCopies } from "./BenchCopies"
import { useCharacterSelection } from "./useCharacterSelection"
import type { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"

export function CharacterDrawer({ game }: { game: Game }) {
    const { view, hidden } = useCharacterSelection(game)
    const close = () => EventBus.emit("select-char", null)
    return (
        <ClickAwayListener
            mouseEvent="onPointerDown"
            touchEvent={false}
            onClickAway={(e) => {
                if (!hidden && e.target !== game.game.canvas) close()
            }}
        >
            <Box sx={{ display: "contents" }}>
                <Drawer
                    open={!!view}
                    onClose={close}
                    anchor="right"
                    variant="persistent"
                    slotProps={{
                        paper: {
                            sx: {
                                height: "min-content",
                                maxHeight: "calc(var(--usable) * .64)",
                                right: 'var(--right)',
                                overscrollBehavior: 'contain',
                                overflowY: "auto",
                                pointerEvents: view && !hidden ? "auto" : "none",
                                opacity: hidden ? 0 : 1,
                                top: "calc(var(--top) + var(--usable) * .16)",
                                padding: 2,
                                gap: 1,
                                flexDirection: "column",
                                width: "min(62vw,225px)",
                                borderRadius: "12px 0 0 12px",
                            },
                        },
                    }}
                >
                    {view && (
                        <CharacterSheet key={view.character.id} character={view.character}>
                            {"copies" in view && view.copies && <BenchCopies game={game} copies={view.copies} selected={view.character.id} />}
                        </CharacterSheet>
                    )}
                </Drawer>
            </Box>
        </ClickAwayListener>
    )
}
