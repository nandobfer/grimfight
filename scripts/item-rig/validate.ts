import sharp from "sharp"
import { ITEM_SIZE } from "../../src/game/systems/Items/ItemIconLayout.ts"

export async function validate(expected: Buffer, actual?: Buffer) {
    if (!actual) throw Error("missing PNG")
    const { width, height, format } = await sharp(actual).metadata()
    if (format !== "png" || width !== ITEM_SIZE || height !== ITEM_SIZE) throw Error(`invalid ${format} ${width}x${height}`)
    if (!expected.equals(actual)) throw Error("PNG differs from source")
}
