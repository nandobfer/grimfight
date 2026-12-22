import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FileStorage, fileName } from "../../desktop/src/fileStorage"
import { MIGRATED_KEY, MOVING_KEY } from "../../src/platform/desktop"
import { GAME_RECORDS_KEY, RUN_STORAGE_KEYS } from "../../src/game/tools/RunStorage"
import { GRAPHICS_PRESET_STORAGE_KEY } from "../../src/game/systems/Graphics/GraphicsQuality"

/** Regular files the system refuses to read or to move. */
const denied = vi.hoisted(() => ({ read: new Set<string>(), move: new Set<string>() }))
vi.mock("node:fs", async (original) => {
    const fs = await original<typeof import("node:fs")>()
    const check = (paths: Set<string>, path: unknown) => {
        if (paths.has(String(path))) throw Object.assign(Error("EACCES"), { code: "EACCES" })
    }
    return {
        ...fs,
        readFileSync: (...args: Parameters<typeof fs.readFileSync>) => (check(denied.read, args[0]), fs.readFileSync(...args)),
        renameSync: (...args: Parameters<typeof fs.renameSync>) => (check(denied.move, args[0]), fs.renameSync(...args)),
    }
})

const expedition = "grimfight:adventure:expedition"
const ticket = `grimfight:return:${"A1".repeat(16)}:laherce`
const keys = [...RUN_STORAGE_KEYS, GAME_RECORDS_KEY, GRAPHICS_PRESET_STORAGE_KEY, expedition, ticket]

let root: string
const report = vi.fn()
const open = () => new FileStorage(root, report)
const value = (storage: FileStorage, key: string) => new Map(storage.entries()).get(key)
const path = (key: string) => join(root, "saves", fileName(key))

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "grim-saves-"))
    report.mockClear()
    denied.read.clear()
    denied.move.clear()
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("desktop saves", () => {
    it("keeps every game key across launches", () => {
        const storage = open()
        for (const key of keys) storage.set(key, `{"${key}":"ação\\n 🗡 \u2028"}\n`)
        expect(open().entries().sort()).toEqual(storage.entries().sort())
        expect(report).not.toHaveBeenCalled()
    })

    it("keeps machine preferences out of the folder a cloud may sync", () => {
        const storage = open()
        for (const key of keys) storage.set(key, "x")
        storage.set(MIGRATED_KEY, "1")
        storage.set(MOVING_KEY, "[]")
        expect(readdirSync(join(root, "settings")).sort()).toEqual([GRAPHICS_PRESET_STORAGE_KEY, MIGRATED_KEY, MOVING_KEY].map(fileName).sort())
        expect(readdirSync(join(root, "saves"))).toHaveLength(keys.length - 1)
    })

    it.each([...keys, "con", "NUL", "com1", "../../fora", "a/b\\c", "fim.", "a*b?", "~x"])("names %s with a file valid on Windows", (key) => {
        const name = fileName(key)
        expect(name).toMatch(/^[A-Za-z0-9%_-]+\.save$/)
        expect(name).not.toMatch(/^(con|prn|aux|nul|com\d|lpt\d)\./i)
        expect(decodeURIComponent(name.slice(0, -5))).toBe(key)
    })

    it.each(["", "k".repeat(181)])("refuses an unusable key", (key) => expect(() => fileName(key)).toThrow())

    it.each([
        ["empty", (file: string) => truncateSync(file, 0)],
        ["cut short", (file: string) => writeFileSync(file, readFileSync(file).subarray(0, -1))],
        ["altered", (file: string) => writeFileSync(file, readFileSync(file, "utf8") + " ")],
        ["missing", (file: string) => rmSync(file)],
    ])("uses the previous save when the file is %s", (_name, damage) => {
        const storage = open()
        storage.set("progress", "first")
        storage.set("progress", "second")
        damage(path("progress"))
        const recovered = open()
        expect(value(recovered, "progress")).toBe("first")
        expect(report).toHaveBeenCalledWith(expect.stringContaining("using the previous copy"))
        // The damaged file never takes the place of the good copy.
        recovered.set("progress", "third")
        truncateSync(path("progress"), 0)
        expect(value(open(), "progress")).toBe("first")
    })

    it("reports a save without any readable copy and lets the game start over", () => {
        open().set("progress", "only")
        truncateSync(path("progress"), 0)
        const storage = open()
        expect(value(storage, "progress")).toBeUndefined()
        expect(report).toHaveBeenCalledWith(expect.stringContaining("no readable copy left"))
        storage.set("progress", "new")
        expect(value(open(), "progress")).toBe("new")
    })

    describe("with a save that exists but can't be read", () => {
        // A directory refuses to be read as a file on every system, even as root.
        const lock = (file: string) => {
            rmSync(file, { force: true })
            mkdirSync(file)
            writeFileSync(join(file, "original"), "newer")
        }
        const original = (key: string) => readFileSync(join(path(key) + ".unread", "original"), "utf8")
        beforeEach(() => {
            const storage = open()
            storage.set("progress", "first")
            storage.set("progress", "second")
            storage.set("bench", "bench")
        })

        it("opens with the previous copy, leaving the original and the other saves alone", () => {
            lock(path("progress"))
            const storage = open()
            expect([value(storage, "progress"), value(storage, "bench")]).toEqual(["first", "bench"])
            expect(report).toHaveBeenCalledWith(expect.stringMatching(/could not be read .*using the previous copy/))
            expect(existsSync(join(path("progress"), "original"))).toBe(true)
        })

        it("sets the original aside instead of overwriting it, and keeps saving", () => {
            lock(path("progress"))
            const storage = open()
            storage.set("progress", "third")
            expect(original("progress")).toBe("newer")
            storage.set("progress", "fourth")
            expect(original("progress")).toBe("newer")
            report.mockClear()
            expect(value(open(), "progress")).toBe("fourth")
            expect(report).not.toHaveBeenCalled()
        })

        it("sets the original aside when the game removes the save", () => {
            lock(path("progress"))
            open().remove("progress")
            expect(original("progress")).toBe("newer")
            expect(value(open(), "progress")).toBeUndefined()
        })

        it("opens without that save when the copy can't be read either", () => {
            lock(path("progress"))
            lock(path("progress") + ".bak")
            const storage = open()
            expect(storage.entries()).toEqual([["bench", "bench"]])
            storage.set("progress", "new")
            expect(original("progress")).toBe("newer")
            expect(value(open(), "progress")).toBe("new")
        })

        it("fails the write and touches nothing while the original can't be moved", () => {
            lock(path("progress"))
            const storage = open()
            denied.move.add(path("progress"))
            expect(() => storage.set("progress", "third")).toThrow()
            expect(() => storage.remove("progress")).toThrow()
            expect(existsSync(join(path("progress"), "original"))).toBe(true)
            expect(value(open(), "progress")).toBe("first")
        })

        it.each([
            ["writes", (storage: FileStorage) => storage.set("progress", "third")],
            ["removes", (storage: FileStorage) => storage.remove("progress")],
        ])("keeps every original when the game %s after more than one recovery", (_name, change) => {
            const originals = ["", "-2", "-3"].map((suffix) => {
                open().set("progress", "newest" + suffix)
                const saved = readFileSync(path("progress"), "utf8")
                denied.read.add(path("progress"))
                const storage = open()
                denied.read.clear()
                change(storage)
                return [path("progress") + ".unread" + suffix, saved]
            })
            expect(new Set(originals.map(([, saved]) => saved)).size).toBe(3)
            for (const [file, saved] of originals) expect(readFileSync(file, "utf8")).toBe(saved)
        })

        it("reads the original again once it is free", () => {
            const saved = readFileSync(path("progress"))
            lock(path("progress"))
            expect(value(open(), "progress")).toBe("first")
            rmSync(path("progress"), { recursive: true })
            writeFileSync(path("progress"), saved)
            expect(value(open(), "progress")).toBe("second")
        })
    })

    it("does not bring a removed save back", () => {
        const storage = open()
        storage.set("progress", "first")
        storage.set("progress", "second")
        storage.remove("progress")
        expect(readdirSync(join(root, "saves"))).toEqual([])
        expect(open().entries()).toEqual([])
    })

    it("fails loudly and keeps the last save when the disk refuses the write", () => {
        const storage = open()
        storage.set("progress", "first")
        // A directory in the way of the temporary file fails on every system, even as root.
        mkdirSync(path("progress") + ".tmp")
        expect(() => storage.set("progress", "second")).toThrow()
        expect(value(storage, "progress")).toBe("first")
        rmSync(path("progress") + ".tmp", { recursive: true })
        expect(value(open(), "progress")).toBe("first")
    })

    it("ignores and removes a write interrupted halfway", () => {
        open().set("progress", "first")
        writeFileSync(path("progress") + ".tmp", "half")
        expect(value(open(), "progress")).toBe("first")
        expect(existsSync(path("progress") + ".tmp")).toBe(false)
    })

    it("keeps only the latest backups and leaves the saves alone", () => {
        vi.useFakeTimers()
        try {
            const storage = open()
            storage.backup("empty")
            expect(existsSync(join(root, "backups"))).toBe(false)
            for (let i = 0; i < 5; i++) {
                vi.setSystemTime(new Date(2026, 0, 1 + i))
                storage.set("progress", String(i))
                storage.backup("v" + i)
            }
            const copies = readdirSync(join(root, "backups")).sort()
            expect(copies.map((name) => name.split("_")[1])).toEqual(["v2", "v3", "v4"])
            expect(readFileSync(join(root, "backups", copies[0], fileName("progress")), "utf8")).toMatch(/\n2$/)
            expect(value(open(), "progress")).toBe("4")
        } finally {
            vi.useRealTimers()
        }
    })
})
