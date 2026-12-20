import sharp from "sharp"
import type { ItemRig } from "../../assets-src/items/rig/types.ts"
import { ITEM_SIZE } from "../../src/game/systems/Items/ItemIconLayout.ts"
import { compose } from "./compose.ts"

export async function render(rig: ItemRig) {
    return normalize(
        await sharp(Buffer.from(compose(rig, ITEM_SIZE * 8)))
            .png()
            .toBuffer(),
    )
}

function normalize(input: Buffer) {
    return sharp(input)
        .resize(ITEM_SIZE, ITEM_SIZE, { fit: "contain", background: "#00000000", kernel: "lanczos3" })
        .sharpen({ sigma: 0.55 })
        .png({ compressionLevel: 9 })
        .toBuffer()
}
