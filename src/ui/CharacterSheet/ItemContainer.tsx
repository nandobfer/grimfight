import React, { useState } from "react"
import { Button, Tooltip } from "@mui/material"
import { Item } from "../../game/systems/Items/Item"
import { ItemTooltipContent } from "../components/ItemTooltipContent"
import { ItemIcon } from "../components/ItemIcon"

interface ItemContainerProps {
    item: Item
}

export const ItemContainer: React.FC<ItemContainerProps> = ({ item }) => {
    const [showTooltip, setShowTooltip] = useState(false)

    const openTooltip = () => {
        setShowTooltip(true)
    }

    const hideTooltip = () => {
        setShowTooltip(false)
    }

    const onClick = () => {
        // Unequipping returns the item to the backpack; the game ignores it during combat.
        item.user?.requestUnequip(item)
    }

    return (
        <Tooltip
            title={<ItemTooltipContent item={item} hideBackground />}
            placement="auto"
            disableInteractive
            open={showTooltip}
            onMouseEnter={() => openTooltip()}
            onClick={() => openTooltip()}
            onMouseLeave={() => hideTooltip()}
        >
            <Button sx={{ padding: 0, minWidth: 44, minHeight: 44 }} variant="outlined" onClick={onClick}>
                <ItemIcon itemKey={item.key} />
            </Button>
        </Tooltip>
    )
}
