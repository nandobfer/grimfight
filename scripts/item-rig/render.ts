import sharp from "sharp"
import type { ItemRig } from "../../assets-src/items/rig/types.ts"
import { ITEM_SIZE } from "../../src/game/systems/Items/ItemIconLayout.ts"
import { compose } from "./compose.ts"
import { normalize } from "./normalize.ts"

export async function render(rig: ItemRig) {
    return normalize(
        await sharp(Buffer.from(compose(rig, ITEM_SIZE * 8)))
            .png()
            .toBuffer(),
    )
}
