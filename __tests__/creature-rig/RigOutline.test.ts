import { describe, expect, it } from "vitest"
import { applyOutline, borderContact, flipHorizontal, outlineMask, parseHexColor } from "../../scripts/creature-rig/outline"

function frame(width: number, height: number, opaque: [number, number][], alpha = 255): Uint8Array {
    const data = new Uint8Array(width * height * 4)
    for (const [x, y] of opaque) data.set([200, 100, 50, alpha], (y * width + x) * 4)
    return data
}

describe("rig outline", () => {
    it("rings a silhouette pixel on its four sides and leaves distant pixels untouched", () => {
        const body = frame(5, 5, [[2, 2]])
        const mask = outlineMask(body, 5, 5, 128)
        const marked = [...mask].flatMap((value, index) => (value ? [[index % 5, Math.floor(index / 5)]] : []))

        expect(marked).toEqual([
            [2, 1],
            [1, 2],
            [3, 2],
            [2, 3],
        ])

        const target = frame(5, 5, [[2, 2]])
        applyOutline(target, mask, parseHexColor("#1e123f"))
        expect([...target.subarray((1 * 5 + 2) * 4, (1 * 5 + 2) * 4 + 4)]).toEqual([0x1e, 0x12, 0x3f, 255])
        expect([...target.subarray((2 * 5 + 2) * 4, (2 * 5 + 2) * 4 + 4)]).toEqual([200, 100, 50, 255])
        expect(target[(0 * 5 + 0) * 4 + 3]).toBe(0)
        expect(target[(4 * 5 + 4) * 4 + 3]).toBe(0)
    })

    it("ignores translucent pixels below the silhouette threshold (shadows, halos)", () => {
        expect([...outlineMask(frame(5, 5, [[2, 2]], 60), 5, 5, 128)].every((value) => value === 0)).toBe(true)
    })

    it("mirrors frames horizontally around the frame center", () => {
        const flipped = flipHorizontal(frame(4, 1, [[0, 0]]), 4, 1)
        expect(flipped[3 * 4 + 3]).toBe(255)
        expect(flipped[3]).toBe(0)
        expect(flipHorizontal(flipped, 4, 1)).toEqual(frame(4, 1, [[0, 0]]))
    })

    it("detects drawings that touch the frame border", () => {
        expect(borderContact(frame(5, 5, [[2, 2]]), 5, 5)).toBe(false)
        expect(borderContact(frame(5, 5, [[0, 2]]), 5, 5)).toBe(true)
        expect(borderContact(frame(5, 5, [[2, 4]]), 5, 5)).toBe(true)
    })

    it("rejects colors that are not #rrggbb", () => {
        expect(() => parseHexColor("purple")).toThrow(/#rrggbb/)
    })
})
