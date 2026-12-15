import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { FIRE_SEQUENCE_LIST, FIRE_SEQUENCES, fireFrameNames, fireGeneratedSize, fireSpriteScale, type FireSequence } from "../../src/game/fx/FireTextures"
import { FIRE_TEXTURE_BUDGET_BYTES, framesRgbaBytes, pagesRgbaBytes, withinFireBudget } from "../../scripts/fire-atlas/budget"
import { packAtlas, packingProblems, packShelves, type PackItem } from "../../scripts/fire-atlas/pack"
import { alphaBounds, blitRgba, cropRgba, frameDedupeKey, trimRect } from "../../scripts/fire-atlas/trim"

const root = process.cwd()

interface AtlasJson {
    frames: Record<
        string,
        {
            frame: { x: number; y: number; w: number; h: number }
            trimmed: boolean
            spriteSourceSize: { x: number; y: number; w: number; h: number }
            sourceSize: { w: number; h: number }
        }
    >
    meta: { size: { w: number; h: number }; image: string }
}

const readAtlas = (sequence: FireSequence): AtlasJson => JSON.parse(readFileSync(join(root, "public/assets", sequence.atlasPath), "utf8"))
const read = (path: string) => readFileSync(join(root, path), "utf8")

/** Width/height of a PNG straight from its IHDR chunk. */
function pngSize(path: string) {
    const header = readFileSync(join(root, "public/assets", path)).subarray(16, 24)
    return { width: header.readUInt32BE(0), height: header.readUInt32BE(4) }
}

describe("fire atlases budget", () => {
    it("the three loaded atlases stay below the RGBA budget, counting each whole page once", () => {
        const pages = FIRE_SEQUENCE_LIST.map((sequence) => pngSize(sequence.texturePath))
        const bytes = pagesRgbaBytes(pages)

        expect(new Set(FIRE_SEQUENCE_LIST.map((sequence) => sequence.key)).size).toBe(FIRE_SEQUENCE_LIST.length)
        expect(bytes).toBeGreaterThan(0)
        expect(withinFireBudget(bytes)).toBe(true)
        expect(bytes).toBeLessThan(FIRE_TEXTURE_BUDGET_BYTES)
    })

    it("the JSON page size matches the committed PNG", () => {
        for (const sequence of FIRE_SEQUENCE_LIST) {
            const atlas = readAtlas(sequence)
            expect(pngSize(sequence.texturePath)).toEqual({ width: atlas.meta.size.w, height: atlas.meta.size.h })
            expect(sequence.texturePath.endsWith(atlas.meta.image)).toBe(true)
        }
    })

    it("counts empty page space and every loaded frame", () => {
        expect(pagesRgbaBytes([{ width: 10, height: 10 }])).toBe(10 * 10 * 4)
        expect(pagesRgbaBytes([{ width: 10, height: 10 }, { width: 10, height: 10 }])).toBe(2 * 10 * 10 * 4)
        expect(framesRgbaBytes(3, { width: 4, height: 5 })).toBe(3 * pagesRgbaBytes([{ width: 4, height: 5 }]))
        expect(withinFireBudget(FIRE_TEXTURE_BUDGET_BYTES)).toBe(false)
    })
})

describe("fire atlases integrity", () => {
    for (const sequence of FIRE_SEQUENCE_LIST) {
        describe(sequence.key, () => {
            const atlas = readAtlas(sequence)
            const names = fireFrameNames(sequence)
            const generated = fireGeneratedSize(sequence)

            it("holds exactly the animation frames, in order, and nothing else", () => {
                expect(names).toHaveLength(sequence.frameCount)
                expect(Object.keys(atlas.frames).sort()).toEqual([...names].sort())
                expect(new Set(names).size).toBe(names.length)
            })

            it("every frame shares the untrimmed source size and its trim fits inside it", () => {
                for (const name of names) {
                    const frame = atlas.frames[name]
                    expect(frame.sourceSize).toEqual({ w: generated.width, h: generated.height })
                    expect(frame.frame.w).toBe(frame.spriteSourceSize.w)
                    expect(frame.frame.h).toBe(frame.spriteSourceSize.h)
                    expect(frame.spriteSourceSize.x).toBeGreaterThanOrEqual(0)
                    expect(frame.spriteSourceSize.y).toBeGreaterThanOrEqual(0)
                    expect(frame.spriteSourceSize.x + frame.spriteSourceSize.w).toBeLessThanOrEqual(frame.sourceSize.w)
                    expect(frame.spriteSourceSize.y + frame.spriteSourceSize.h).toBeLessThanOrEqual(frame.sourceSize.h)
                }
            })

            it("frames stay inside the page and distinct frames never overlap", () => {
                const rects = new Map<string, { x: number; y: number; w: number; h: number }>()
                for (const name of names) {
                    const { frame } = atlas.frames[name]
                    expect(frame.x + frame.w).toBeLessThanOrEqual(atlas.meta.size.w)
                    expect(frame.y + frame.h).toBeLessThanOrEqual(atlas.meta.size.h)
                    rects.set(`${frame.x},${frame.y},${frame.w},${frame.h}`, frame)
                }
                const unique = [...rects.values()]
                for (let i = 0; i < unique.length; i++) {
                    for (const other of unique.slice(i + 1)) {
                        const a = unique[i]
                        const disjoint = a.x + a.w <= other.x || other.x + other.w <= a.x || a.y + a.h <= other.y || other.y + other.h <= a.y
                        expect(disjoint).toBe(true)
                    }
                }
            })

            it("keeps the original apparent size on screen", () => {
                const scale = fireSpriteScale(sequence)
                const original = { width: sequence.sourceSize.width * sequence.displayScale, height: sequence.sourceSize.height * sequence.displayScale }
                expect(Math.abs(generated.width * scale.x - original.width)).toBeLessThanOrEqual(1)
                expect(Math.abs(generated.height * scale.y - original.height)).toBeLessThanOrEqual(1)
                expect(generated.width).toBeLessThan(sequence.sourceSize.width)
            })
        })
    }

    it("FireHit keeps only the frames its animation plays", () => {
        expect(FIRE_SEQUENCES.fireHit.frameCount).toBeLessThan(readdirSync(join(root, FIRE_SEQUENCES.fireHit.sourceDir)).length)
    })

    it("an alternative apparent scale (Banguela orb) is compensated proportionally", () => {
        const torch = FIRE_SEQUENCES.torch
        const half = fireSpriteScale(torch, torch.displayScale / 2)
        const full = fireSpriteScale(torch)
        expect(half.x * 2).toBeCloseTo(full.x)
        expect(half.y * 2).toBeCloseTo(full.y)
    })

    it("the Fireball hitbox in the world is the same as with the original frames", () => {
        const fireball = FIRE_SEQUENCES.fireball
        const hitboxRatio = Number(read("src/game/objects/Projectile/Fireball.ts").match(/setSize\(this\.width \* ([\d.]+), this\.height \* \1\)/)?.[1])
        expect(hitboxRatio).toBeGreaterThan(0)

        const generated = fireGeneratedSize(fireball)
        const scale = fireSpriteScale(fireball)
        const before = { width: fireball.sourceSize.width * hitboxRatio * fireball.displayScale, height: fireball.sourceSize.height * hitboxRatio * fireball.displayScale }
        expect(generated.width * hitboxRatio * scale.x).toBeCloseTo(before.width, 6)
        expect(generated.height * hitboxRatio * scale.y).toBeCloseTo(before.height, 6)
    })
})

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

    it("atlas frames sharing a page rectangle have the same trimmed size", () => {
        for (const sequence of FIRE_SEQUENCE_LIST) {
            const sizes = new Map<string, string>()
            for (const entry of Object.values(readAtlas(sequence).frames)) {
                const position = `${entry.frame.x},${entry.frame.y}`
                const size = `${entry.frame.w}x${entry.frame.h}`
                expect(sizes.get(position) ?? size).toBe(size)
                sizes.set(position, size)
            }
        }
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

describe("fire textures source contracts", () => {
    it("the Preloader loads the atlases from the manifest instead of the per-frame images", () => {
        const preloader = read("src/game/scenes/Preloader.ts")
        expect(preloader).not.toContain("particles/fx1")
        expect(preloader).not.toMatch(/`fire(ball|hit)?\$\{i\}`/)
        expect(preloader).toMatch(/load\.atlas\(sequence\.key, sequence\.texturePath, sequence\.atlasPath\)/)
        expect(preloader).toContain("FIRE_SEQUENCE_LIST")
    })

    it("nothing in src loads the original frames (only the generator manifest points at assets-src)", () => {
        const files = (dir: string): string[] =>
            readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) =>
                entry.isDirectory() ? files(`${dir}/${entry.name}`) : /\.tsx?$/.test(entry.name) ? [`${dir}/${entry.name}`] : []
            )
        const offenders = files("src").filter((file) => read(file).replaceAll("assets-src/particles/fx1", "").includes("particles/fx1"))
        expect(offenders).toEqual([])
    })

    it("fire classes use the atlas manifest and Banguela keeps the orb apparent scale", () => {
        expect(read("src/game/objects/Projectile/Fireball.ts")).toContain("FIRE_SEQUENCES.fireball")
        expect(read("src/game/fx/FireHit.ts")).toContain("FIRE_SEQUENCES.fireHit")
        expect(read("src/game/fx/FireEffect.ts")).toContain("FIRE_SEQUENCES.torch")
        const banguela = read("src/game/creature/classes/Banguela.ts")
        expect(banguela).toContain("orb.setApparentScale(")
        expect(banguela).not.toContain("orb.setScale(")
    })
})
