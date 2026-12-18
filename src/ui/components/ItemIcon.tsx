import React from "react"
import { ITEM_SIZE, itemPath } from "../../game/systems/Items/ItemIconLayout"

interface ItemIconProps {
    itemKey: string
    highlight?: boolean
}

export const ItemIcon: React.FC<ItemIconProps> = ({ itemKey, highlight }) => {
    return (
        <img
            src={`assets/${itemPath(itemKey)}`}
            alt={itemKey}
            draggable={false}
            width={ITEM_SIZE}
            height={ITEM_SIZE}
            style={{ display: "block", flexShrink: 0, outline: highlight ? "2px solid currentColor" : undefined }}
        />
    )
}
