import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AdventurePersistence } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { messages, playerMessage } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { loadGraphicsPreset, saveGraphicsPreset } from "../../src/game/systems/Graphics/GraphicsQuality"
import { RunPersistence } from "../../src/game/systems/Run/RunPersistence"
import { DESKTOP_GLOBAL, MIGRATED_KEY, MOVING_KEY, publicAddress } from "../../src/platform/desktop"
import { gameStorage, migrateLocalStorage } from "../../src/platform/gameStorage"

function memory(initial: Record<string, string> = {}) {
    const values = new Map(Object.entries(initial))
    return {
        values,
        get length() {
            return values.size
        },
        key: (i: number) => [...values.keys()][i] ?? null,
        keys: () => [...values.keys()],
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
    }
}
let browser: ReturnType<typeof memory>
let files: ReturnType<typeof memory>
const onDesktop = () => vi.stubGlobal(DESKTOP_GLOBAL, { site: "https://grimfight.com.br", storage: files })

beforeEach(() => {
    browser = memory()
    files = memory()
    vi.stubGlobal("localStorage", browser)
    vi.stubGlobal("location", { origin: "https://exemplo.test", pathname: "/", search: "", href: "https://exemplo.test/" })
})
afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

const runGame = () => {
    new RunPersistence().request("progress", () => '{"floor":3}')
    saveGraphicsPreset("high")
}

describe("game storage", () => {
    it("keeps the website on localStorage", () => {
        runGame()
        expect(browser.keys().sort()).toEqual(["graphics-preset", "progress"])
        expect(gameStorage()).toBe(browser)
        expect(publicAddress()).toBe("https://exemplo.test/")
        expect(playerMessage(messages.version)).toBe(messages.version)
    })

    it("sends every save to the files on desktop", () => {
        onDesktop()
        runGame()
        expect(files.keys().sort()).toEqual(["graphics-preset", "progress"])
        expect(browser.keys()).toEqual([])
        expect(new RunPersistence().read("progress")).toEqual({ status: "ok", value: { floor: 3 } })
        expect(loadGraphicsPreset()).toBe("high")
        files.setItem("grimfight:adventure:expedition", '{"ended":true}')
        const read = vi.spyOn(files, "getItem")
        expect(new AdventurePersistence({} as never).read()).toBeUndefined()
        expect(read).toHaveBeenCalledWith("grimfight:adventure:expedition")
    })

    it("tells the game when a file could not be written", () => {
        onDesktop()
        vi.spyOn(console, "error").mockImplementation(() => {})
        vi.spyOn(files, "setItem").mockImplementation(() => {
            throw Error("disk full")
        })
        expect(saveGraphicsPreset("low")).toBe(false)
        const run = new RunPersistence()
        expect(run.persist(() => run.request("progress", () => "{}"))).toBe(false)
    })

    it("shares links and warnings that make sense outside the browser", () => {
        onDesktop()
        expect(publicAddress()).toBe("https://grimfight.com.br/")
        expect(playerMessage(messages.version)).toContain("Reabra o jogo")
        expect(playerMessage(messages.full)).toBe(messages.full)
        // Peers compare the original text: it must never change with the platform.
        expect(messages.version).toContain("Atualize a página")
    })

    it("is the only module that touches localStorage", () => {
        const sources = (readdirSync("src", { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file))
        const direct = sources.filter((file) => /\b(localStorage|sessionStorage)\b/.test(readFileSync(join("src", file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")))
        expect(direct).toEqual([join("platform", "gameStorage.ts")])
    })
})

describe("moving saves to files", () => {
    const saved = { progress: "p", gamerecords: "[]", "graphics-preset": "low", "grimfight:adventure:expedition": "e", other: "x" }

    it("does nothing on the website", () => {
        browser = memory(saved)
        vi.stubGlobal("localStorage", browser)
        migrateLocalStorage()
        expect(Object.fromEntries(browser.values)).toEqual(saved)
    })

    it("moves only the game keys, once", () => {
        browser = memory(saved)
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        migrateLocalStorage()
        const { other, ...game } = saved
        expect(Object.fromEntries(files.values)).toEqual({ ...game, [MIGRATED_KEY]: "1" })
        expect(Object.fromEntries(browser.values)).toEqual({ other })
        browser.setItem("progress", "stale")
        migrateLocalStorage()
        expect(files.getItem("progress")).toBe("p")
        expect(Object.fromEntries(browser.values)).toEqual({ other })
    })

    it.each([0, 1, 2, 3, 4])("finishes a move whose process ended after %i files", (copied) => {
        const { other, ...game } = saved
        browser = memory(saved)
        files = memory(Object.fromEntries(Object.entries(game).slice(0, copied)))
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        migrateLocalStorage()
        expect(Object.fromEntries(files.values)).toEqual({ ...game, [MIGRATED_KEY]: "1" })
        expect(Object.fromEntries(browser.values)).toEqual({ other })
    })

    it("removes the originals only after every copy and the record of the move", () => {
        browser = memory(saved)
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        const remove = vi.spyOn(browser, "removeItem")
        const write = vi.spyOn(files, "setItem").mockImplementation((key, value) => {
            expect(remove).not.toHaveBeenCalled()
            files.values.set(key, value)
        })
        migrateLocalStorage()
        expect(files.keys().at(-1)).toBe(MIGRATED_KEY)
        expect(write.mock.calls[0][0]).toBe(MOVING_KEY)
        expect(remove).toHaveBeenCalledTimes(4)
    })

    it("keeps saves already in files when there is nothing to move", () => {
        files = memory({ progress: "p" })
        onDesktop()
        migrateLocalStorage()
        expect(files.getItem("progress")).toBe("p")
        expect(gameStorage()).toBe(files)
    })

    it("plays on the originals and retries later when the disk refuses a file", () => {
        browser = memory(saved)
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        vi.spyOn(console, "error").mockImplementation(() => {})
        const write = vi.spyOn(files, "setItem").mockImplementation((key, value) => {
            if (key === "gamerecords") throw Error("disk full")
            files.values.set(key, value)
        })
        migrateLocalStorage()
        expect(Object.fromEntries(browser.values)).toEqual(saved)
        // The session goes on with the whole progress, not with the part that was copied.
        expect(gameStorage()).toBe(browser)
        gameStorage().setItem("graphics-preset", "high")
        // Already copied when the disk refused the next one.
        gameStorage().removeItem("progress")
        write.mockRestore()
        migrateLocalStorage()
        expect(gameStorage()).toBe(files)
        expect(Object.fromEntries(files.values)).toEqual({ "graphics-preset": "high", gamerecords: "[]", "grimfight:adventure:expedition": "e", [MIGRATED_KEY]: "1" })
    })
})

describe("a move that failed and left copies behind", () => {
    const refuse = (key: string) => (name: string) => {
        if (name === key) throw Error("disk")
    }
    /** Copies `progress`, stops at `gamerecords`, and `progress` can't be erased from files. */
    const failedMove = () => {
        browser = memory({ progress: "p", gamerecords: "[]" })
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        vi.spyOn(console, "error").mockImplementation(() => {})
        const { setItem, removeItem } = files
        const set = vi.spyOn(files, "setItem").mockImplementation((key, value) => (refuse("gamerecords")(key), setItem(key, value)))
        const remove = vi.spyOn(files, "removeItem").mockImplementation((key) => (refuse("progress")(key), removeItem(key)))
        migrateLocalStorage()
        expect(files.getItem("progress")).toBe("p")
        expect(gameStorage()).toBe(browser)
        return { set, remove }
    }

    it("does not bring back a run erased in that session", () => {
        const { set, remove } = failedMove()
        gameStorage().removeItem("progress")
        set.mockRestore()
        remove.mockRestore()
        migrateLocalStorage()
        expect(gameStorage()).toBe(files)
        expect(Object.fromEntries(files.values)).toEqual({ gamerecords: "[]", [MIGRATED_KEY]: "1" })
        expect(browser.keys()).toEqual([])
    })

    it("stays on the originals while the old copy can't be erased, even with no original left", () => {
        const { set, remove } = failedMove()
        gameStorage().removeItem("progress")
        gameStorage().removeItem("gamerecords")
        set.mockRestore()
        for (let launch = 0; launch < 2; launch++) {
            migrateLocalStorage()
            expect(files.getItem(MIGRATED_KEY)).toBeNull()
            expect(gameStorage().getItem("progress")).toBeNull()
        }
        remove.mockRestore()
        migrateLocalStorage()
        expect(Object.fromEntries(files.values)).toEqual({ [MIGRATED_KEY]: "1" })
        expect(browser.keys()).toEqual([])
    })

    it("copies nothing before recording what is being moved", () => {
        browser = memory({ progress: "p" })
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        vi.spyOn(console, "error").mockImplementation(() => {})
        const { setItem } = files
        vi.spyOn(files, "setItem").mockImplementation((key, value) => (refuse(MOVING_KEY)(key), setItem(key, value)))
        migrateLocalStorage()
        expect(files.keys()).toEqual([])
        expect(gameStorage()).toBe(browser)
    })

    it("counts as moved even if the record of the move can't be erased yet", () => {
        browser = memory({ progress: "p" })
        vi.stubGlobal("localStorage", browser)
        onDesktop()
        vi.spyOn(console, "error").mockImplementation(() => {})
        const remove = vi.spyOn(files, "removeItem").mockImplementation(refuse(MOVING_KEY))
        migrateLocalStorage()
        expect(gameStorage()).toBe(files)
        expect(browser.keys()).toEqual([])
        gameStorage().setItem("progress", "p2")
        remove.mockRestore()
        migrateLocalStorage()
        expect(Object.fromEntries(files.values)).toEqual({ progress: "p2", [MIGRATED_KEY]: "1" })
    })

    describe("with localStorage full", () => {
        const full = () =>
            vi.spyOn(browser, "setItem").mockImplementation(() => {
                throw Error("quota")
            })

        it("moves everything", () => {
            browser = memory({ progress: "p", gamerecords: "[]" })
            vi.stubGlobal("localStorage", browser)
            onDesktop()
            full()
            migrateLocalStorage()
            expect(gameStorage()).toBe(files)
            expect(Object.fromEntries(files.values)).toEqual({ progress: "p", gamerecords: "[]", [MIGRATED_KEY]: "1" })
            expect(browser.keys()).toEqual([])
        })

        it("still does not bring back a run erased after a failed move", () => {
            const { set, remove } = failedMove()
            full()
            gameStorage().removeItem("progress")
            set.mockRestore()
            remove.mockRestore()
            migrateLocalStorage()
            expect(Object.fromEntries(files.values)).toEqual({ gamerecords: "[]", [MIGRATED_KEY]: "1" })
        })
    })
})

describe("service worker", () => {
    it.each([
        ["website", false, 1],
        ["desktop app", true, 0],
    ])("on the %s", async (_name, desktop, registrations) => {
        const register = vi.fn(() => new Promise(() => {}))
        vi.resetModules()
        vi.stubEnv("PROD", true)
        const target = new EventTarget()
        vi.stubGlobal("window", Object.assign(target, { isSecureContext: true, caches: {} }))
        vi.stubGlobal("document", new EventTarget())
        vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
        vi.stubGlobal("navigator", { serviceWorker: Object.assign(new EventTarget(), { register }) })
        if (desktop) onDesktop()
        try {
            const { startPwa } = await import("../../src/pwa/PwaRegistration")
            startPwa()
            expect(register).toHaveBeenCalledTimes(registrations)
        } finally {
            vi.unstubAllEnvs()
        }
    })
})
