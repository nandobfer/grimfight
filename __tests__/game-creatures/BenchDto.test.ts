import { describe, expect, it } from "vitest"
import { sanitizeBenchDtos, toBenchDto } from "../../src/game/creature/character/BenchDto"
import type { CharacterDto } from "../../src/game/creature/character/Character"

function dto(id: string, overrides: Partial<CharacterDto> = {}): CharacterDto {
    return {
        id,
        name: "dracula",
        level: 1,
        boardX: 0,
        boardY: 0,
        abilityDescription: "",
        baseCritDamageMultiplier: 1.5,
        items: [],
        ...overrides,
    }
}

describe("toBenchDto", () => {
    it("drops equipment and board position, keeping the unit itself", () => {
        const original = dto("a", { items: ["sword", "bow"], boardX: 120, boardY: 340, level: 2 })
        const stored = toBenchDto(original)

        expect(stored.items).toEqual([])
        expect(stored.boardX).toBe(0)
        expect(stored.boardY).toBe(0)
        expect(stored).toMatchObject({ id: original.id, name: original.name, level: original.level })
        expect(original.items).toEqual(["sword", "bow"])
    })
})

describe("sanitizeBenchDtos", () => {
    it("strips items from old saves instead of recreating copies", () => {
        const { characters, changed } = sanitizeBenchDtos([dto("a", { items: ["sword"] }), dto("b")])

        expect(changed).toBe(true)
        expect(characters.map((character) => character.id)).toEqual(["a", "b"])
        expect(characters.every((character) => character.items.length === 0)).toBe(true)
    })

    it("removes repeated ids, ids already on the board and malformed entries", () => {
        const raw = [dto("a"), dto("a"), dto("board"), { id: "x" }, null, "junk", dto("c")]
        const { characters, changed } = sanitizeBenchDtos(raw, ["board"])

        expect(changed).toBe(true)
        expect(characters.map((character) => character.id)).toEqual(["a", "c"])
    })

    it("reports no change for an already clean bench and is idempotent", () => {
        const clean = sanitizeBenchDtos([dto("a"), dto("b")])
        expect(clean.changed).toBe(false)

        const first = sanitizeBenchDtos([dto("a", { items: ["sword"], boardX: 5, boardY: 5 }), dto("a")])
        const second = sanitizeBenchDtos(first.characters)
        expect(second.changed).toBe(false)
        expect(second.characters).toEqual(first.characters)
    })

    it("treats a non-array payload as an empty bench", () => {
        expect(sanitizeBenchDtos({ broken: true })).toEqual({ characters: [], changed: true })
        expect(sanitizeBenchDtos(undefined)).toEqual({ characters: [], changed: false })
    })
})
