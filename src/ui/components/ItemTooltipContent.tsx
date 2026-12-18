import React from "react"
import { Box, Divider, Paper, Typography } from "@mui/material"
import { Item } from "../../game/systems/Items/Item"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"
import type { ItemMetadata } from "../../game/systems/Items/ItemMetadata"
import { ItemIcon } from "./ItemIcon"
import { ItemRecipe } from "./ItemRecipe"

interface ItemTooltipContentProps {
    item: Item | ItemMetadata
    hideBackground?: boolean
}

export const ItemTooltipContent: React.FC<ItemTooltipContentProps> = ({ item, hideBackground }) => {
    // Merge previews are plain metadata (never components): recipes need a live game.
    const game = item instanceof Item ? item.scene : undefined
    const isComponent = ItemRegistry.isComponent(item)
    const recipes = ItemRegistry.getComponentRecipes(item.key)
    const compact = "@media (max-height: 520px) and (min-width: 300px)"
    const short = "@media (max-height: 260px) and (min-width: 300px)"

    return (
        <Paper
            elevation={hideBackground ? 0 : undefined}
            sx={{
                padding: hideBackground ? 0 : 1,
                flexDirection: "column",
                gap: 1,
                bgcolor: hideBackground ? "transparent" : undefined,
                paddingTop: hideBackground ? 0.5 : undefined,
                width: "min(224px, calc(100vw - 40px))",
                ...(isComponent && game && {
                    [compact]: { width: 284, p: 0.5, gap: 0.5 },
                    [short]: {
                        display: "grid", gridTemplateColumns: "max-content 1fr", alignItems: "center",
                        p: "2px 4px", rowGap: "2px", columnGap: 1,
                        "& > hr": { display: "none" },
                    },
                    ...(!hideBackground && {
                        maxHeight: "calc(100dvh - 16px)", overflowY: "auto", overscrollBehavior: "contain",
                        touchAction: "pan-y", scrollbarWidth: "none", "& > *": { flexShrink: 0 },
                    }),
                }),
                boxSizing: "border-box",
                overflowWrap: "anywhere",
            }}
        >
            <Box sx={{ alignItems: "center", gap: 1 }}>
                <ItemIcon itemKey={item.key} />
                <Typography fontWeight={"bold"} fontSize={14} color="primary.main">
                    {item.name}
                </Typography>
            </Box>
            <Divider />
            {item.descriptionLines.map((line, index) => (
                <Typography key={line + index} fontSize={12}>
                    {line}
                </Typography>
            ))}

            {isComponent && game && (
                <>
                    <Divider />
                    <Box sx={{
                        display: "grid", gap: 0.5,
                        [compact]: {
                            gridTemplateColumns: "repeat(2, max-content)",
                            "& > div": { gap: "2px" },
                            "& svg": { fontSize: 14 },
                        },
                        [short]: { gridColumn: "1 / -1", rowGap: 0 },
                    }}>
                        {recipes.map((recipe, index) => (
                            <ItemRecipe recipe={recipe} key={recipe.result + index} game={game} />
                        ))}
                    </Box>
                </>
            )}
        </Paper>
    )
}
