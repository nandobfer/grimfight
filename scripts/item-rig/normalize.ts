import sharp from "sharp"
import { ITEM_SIZE } from "../../src/game/systems/Items/ItemIconLayout.ts"

export function normalize(input: Buffer) {
    return sharp(input)
        .resize(ITEM_SIZE, ITEM_SIZE, { fit: "contain", background: "#00000000", kernel: "lanczos3" })
        .sharpen({ sigma: 0.55 })
        .png({ compressionLevel: 9 })
        .toBuffer()
}
