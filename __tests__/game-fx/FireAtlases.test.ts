import { describe, expect, it } from "vitest"
import { packAtlas, packingProblems, packShelves, type PackItem } from "../../scripts/fire-atlas/pack"
import { alphaBounds, blitRgba, cropRgba, frameDedupeKey, trimRect } from "../../scripts/fire-atlas/trim"

describe("fire atlas packing and trimming", () => {
    const items: PackItem[] = [
        { id: "a", width: 30, height: 20 },
        { id: "b", width: 12, height: 40 },
        { id: "c", width: 25, height: 25 },
        { id: "d", width: 5, height: 5 },
    ]

    it("packs without overlap and respecting the padding", () => {
        const page = packAtlas(items, { padding: 2, maxSize: 256 })
        expect(page.placements).toHaveLength(items.length)
        expect(packingProblems(page, 2)).toEqual([])
    })

    it("chooses a page no larger than a single-row or single-column layout", () => {
        const page = packAtlas(items, { padding: 2, maxSize: 256 })
        const row = packShelves(items, 256, 2)
        expect(page.width * page.height).toBeLessThanOrEqual(row.width * row.height)
    })

    it("detects overlapping placements", () => {
        const page = { width: 50, height: 50, placements: [{ id: "a", x: 0, y: 0, width: 10, height: 10 }, { id: "b", x: 5, y: 5, width: 10, height: 10 }] }
        expect(packingProblems(page, 0)).not.toEqual([])
    })

    it("fails when the frames do not fit the page limit", () => {
        expect(() => packAtlas(items, { padding: 2, maxSize: 30 })).toThrow()
        expect(() => packAtlas([], { padding: 2, maxSize: 30 })).toThrow()
    })

    it("deduplicates only frames with the same pixels and the same dimensions", () => {
        const twoPixels = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255])
        const tall = frameDedupeKey({ width: 1, height: 2 }, twoPixels)
        const wide = frameDedupeKey({ width: 2, height: 1 }, twoPixels)

        expect(tall).not.toBe(wide)
        expect(frameDedupeKey({ width: 1, height: 2 }, new Uint8Array(twoPixels))).toBe(tall)
        expect(frameDedupeKey({ width: 1, height: 2 }, new Uint8Array([0, 0, 255, 255, 0, 255, 0, 255]))).not.toBe(tall)
    })

    it("trims to the alpha bounds and keeps one transparent pixel for empty frames", () => {
        const width = 4
        const height = 3
        const pixels = new Uint8Array(width * height * 4)
        expect(alphaBounds(pixels, width, height)).toBeNull()
        expect(trimRect(pixels, width, height)).toEqual({ x: 0, y: 0, width: 1, height: 1 })

        pixels[(1 * width + 2) * 4 + 3] = 255
        pixels[(2 * width + 1) * 4 + 3] = 10
        const rect = trimRect(pixels, width, height)
        expect(rect).toEqual({ x: 1, y: 1, width: 2, height: 2 })

        const crop = cropRgba(pixels, width, rect)
        const page = new Uint8Array(width * height * 4)
        blitRgba(page, width, crop, rect)
        expect(page).toEqual(pixels)
    })
})
