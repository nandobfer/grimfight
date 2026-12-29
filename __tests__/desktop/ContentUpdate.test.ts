import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SHELL_VERSION } from "../../desktop/src/channel"
import { ContentStore } from "../../desktop/src/contentStore"
import { ContentUpdater } from "../../desktop/src/contentUpdater"
import type { Release } from "../../desktop/src/release"
import { REQUIRED_SHELL, type ContentUpdate } from "../../src/platform/desktop"
import { pack, release, type Files } from "./release"
import { music } from "../../src/game/systems/Audio/MusicCatalog"
import themes from "../../src/game/systems/Audio/S26Blocks.json"

const site = "https://site.test"
const old: Files = { "index.html": "page A", "assets/app.js": "code A", "assets/hero.png": "hero" }
const next: Files = { ...old, "index.html": "page B", "assets/app.js": "code B" }

let root: string
const report = vi.fn()
const launch = (updates = true) => {
    const store = new ContentStore(join(root, "game"), join(root, "content"), updates, report)
    store.launch()
    return store
}
/** Reads what the game would receive for an address. */
const served = (store: ContentStore, url: string) => {
    const file = store.find(url)
    return file && readFileSync(store.path(file), "utf8")
}

/** The website, publishing one release. `answers` replaces what a path returns. */
class Site {
    requests: string[] = []
    answers = new Map<string, () => Response | Promise<Response>>()
    constructor(
        public published: Release,
        public files: Files,
    ) {}
    publish(published: Release, files: Files) {
        Object.assign(this, { published, files })
    }
    fetch = async (url: string, init: RequestInit) => {
        init.signal?.throwIfAborted()
        expect(url.startsWith(site + "/")).toBe(true)
        expect(init).toMatchObject({ credentials: "omit", redirect: "error", cache: "no-store" })
        const path = url.slice(site.length)
        this.requests.push(path)
        const answer = this.answers.get(path)
        if (answer) return answer()
        if (path === "/offline.json") return Response.json(this.published)
        const file = this.published.files.find((entry) => entry.url === path)
        return file ? new Response(this.files[file.file]) : new Response("", { status: 404 })
    }
}

const updater = (store: ContentStore, server: Site) => {
    const states: ContentUpdate[] = []
    const instance = new ContentUpdater(store, site, server.fetch, (status) => states.push(status), report)
    return { check: () => instance.check(), instance, states, last: () => states.at(-1)?.state ?? "idle" }
}

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "grim-content-"))
    pack(join(root, "game"), "a1", old)
    report.mockClear()
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("desktop content update", () => {
    it("serves packaged music offline and reuses verified blocks across versions", async () => {
        const file = `assets/${music.king.chunks[0].file}`
        pack(join(root,"game"),"a1",{...old,[file]:"audio"})
        const store = launch()
        expect(served(store,`/${file}?v=a1`)).toBe("audio")
        expect(store.find(`/assets/${music.steps.chunks[0].file}?v=a1`)).toBeUndefined()
        for(const track of Object.values(themes))
            expect(store.find(`/assets/${track.chunks[0].file}?v=a1`)).toBeUndefined()
        const files = {...next,[file]:"audio"}
        const server = new Site(release("a2",files),files)
        await updater(store, server).check()
        expect(server.requests.some(url => url.includes(file))).toBe(false)
        expect(served(launch(),`/${file}?v=a2`)).toBe("audio")
    })
    it("runs the packaged game and serves only its inventory", () => {
        const store = launch()
        expect(store.version).toBe("a1")
        expect(served(store, "/index.html")).toBe("page A")
        expect(served(store, "/assets/hero.png?v=a1")).toBe("hero")
        expect(served(store, "/assets/hero.png")).toBe("hero")
        for (const url of ["/offline.json", "/../channel.json", "/assets/%2e%2e/index.html", "/sw.js"]) expect(store.find(url)).toBeUndefined()
    })

    it("downloads only what changed and uses it on the next launch", async () => {
        const store = launch()
        const server = new Site(release("a2", next), next)
        const run = updater(store, server)
        await run.check()
        expect(server.requests.sort()).toEqual(["/assets/app.js", "/index.html", "/offline.json"])
        expect(run.last()).toBe("ready")
        // The running game keeps its files until the restart.
        expect(served(store, "/index.html")).toBe("page A")
        const updated = launch()
        expect(updated.version).toBe("a2")
        expect(served(updated, "/index.html")).toBe("page B")
        expect(served(updated, "/assets/hero.png?v=a2")).toBe("hero")
        // The installation never changes.
        expect(readFileSync(join(root, "game/index.html"), "utf8")).toBe("page A")
    })

    it("switches to the downloaded release without closing the app", async () => {
        const store = launch()
        await updater(store, new Site(release("a2", next), next)).check()
        store.choose()
        expect(store).toMatchObject({ version: "a2", onTrial: true, replaced: "a1" })
        store.launch()
        store.confirm()
        expect(store).toMatchObject({ onTrial: false, replaced: undefined })
        expect(launch()).toMatchObject({ version: "a2", onTrial: false })
    })

    it.each(["a1", "a0", "9z"])("ignores the release %s, not newer than the package", async (version) => {
        const server = new Site(release(version, next), next)
        const run = updater(launch(), server)
        await run.check()
        expect(server.requests).toEqual(["/offline.json"])
        expect(run.states).toEqual([])
    })

    it("does not download the same release twice", async () => {
        const store = launch()
        const server = new Site(release("a2", next), next)
        const run = updater(store, server)
        await run.check()
        server.requests = []
        await run.check()
        expect(server.requests).toEqual(["/offline.json"])
    })

    it("refuses a file that does not match and finishes later without repeating the good ones", async () => {
        const store = launch()
        const server = new Site(release("a2", next), next)
        const run = updater(store, server)
        server.answers.set("/index.html", () => new Response("page C from a deploy in between"))
        await run.check()
        expect(run.last()).toBe("failed")
        expect(launch().version).toBe("a1")
        server.answers.clear()
        server.requests = []
        const again = updater(launch(), server)
        await again.check()
        expect(again.last()).toBe("ready")
        expect(server.requests).not.toContain("/assets/app.js")
        expect(launch().version).toBe("a2")
    })

    it("survives losing the connection in the middle of a file", async () => {
        const store = launch()
        const server = new Site(release("a2", next), next)
        const cut = () => new Response(new ReadableStream({ start: (stream) => stream.error(Error("connection reset")) }))
        server.answers.set("/index.html", cut)
        const run = updater(store, server)
        await run.check()
        // Losing the network is not something the player has to fix.
        expect(run.last()).toBe("idle")
        expect(launch().version).toBe("a1")
        server.answers.clear()
        await run.check()
        expect(run.last()).toBe("ready")
    })

    it.each<[string, () => Response | Promise<Response>]>([
        ["is unreachable", () => Promise.reject(Error("offline"))],
        ["answers with a sign-in page", () => new Response("<html>Wi-Fi</html>")],
        ["is failing", () => new Response("", { status: 503 })],
        ["has a build older than the desktop app", () => Response.json({ ...release("a2", next), shell: undefined })],
        ["lists an address outside the site", () => Response.json({ ...release("a2", next), files: [{ ...release("a2", next).files[0], url: "//evil.test/x" }] })],
    ])("stays quiet when the site %s", async (_name, answer) => {
        const store = launch()
        const server = new Site(release("a2", next), next)
        server.answers.set("/offline.json", answer)
        const run = updater(store, server)
        await run.check()
        expect(server.requests).toEqual(["/offline.json"])
        expect(run.last()).toBe("idle")
        expect(report).toHaveBeenCalledTimes(1)
        expect(launch().version).toBe("a1")
    })

    it("waits for a new package when the content needs a newer shell", async () => {
        const server = new Site(release("a2", next, SHELL_VERSION + 1), next)
        const run = updater(launch(), server)
        await run.check()
        expect(run.last()).toBe("shell")
        expect(server.requests).toEqual(["/offline.json"])
        expect(launch().version).toBe("a1")
    })

    it("goes back when the new release never reached the menu, and does not try it again", async () => {
        const server = new Site(release("a2", next), next)
        await updater(launch(), server).check()
        expect(launch()).toMatchObject({ version: "a2", onTrial: true })
        // Closed without `confirm`: the next launch is on the previous release.
        const store = launch()
        expect(store).toMatchObject({ version: "a1", onTrial: false })
        server.requests = []
        await updater(store, server).check()
        expect(server.requests).toEqual(["/offline.json"])
        // The fix, published later, is accepted.
        const fixed = { ...next, "index.html": "page C" }
        server.publish(release("a3", fixed), fixed)
        await updater(store, server).check()
        expect(served(launch(), "/index.html")).toBe("page C")
    })

    it("goes back to the last downloaded release that worked, not to the package", async () => {
        const server = new Site(release("a2", next), next)
        await updater(launch(), server).check()
        const good = launch()
        good.confirm()
        const broken = { ...next, "index.html": "broken" }
        server.publish(release("a3", broken), broken)
        await updater(good, server).check()
        const bad = launch()
        expect(bad.version).toBe("a3")
        bad.fail()
        expect(bad).toMatchObject({ version: "a2", onTrial: false })
        expect(served(bad, "/index.html")).toBe("page B")
    })

    it("ignores a downloaded release with a damaged file and downloads it again", async () => {
        const server = new Site(release("a2", next), next)
        await updater(launch(), server).check()
        const damaged = release("a2", next).files.find((file) => file.file === "index.html")!
        writeFileSync(join(root, "content/files", damaged.hash), "page X")
        const store = launch()
        expect(store.version).toBe("a1")
        const run = updater(store, server)
        await run.check()
        expect(run.last()).toBe("ready")
        expect(served(launch(), "/index.html")).toBe("page B")
    })

    it("prefers a newer package and drops the older download", async () => {
        await updater(launch(), new Site(release("a2", next), next)).check()
        pack(join(root, "game"), "a5", { ...old, "index.html": "page of the package" })
        const store = launch()
        expect(store.version).toBe("a5")
        expect(readdirSync(join(root, "content/files"))).toEqual([])
        expect(readdirSync(join(root, "content/releases"))).toEqual([])
    })

    it("never runs downloaded content in a channel with updates off", async () => {
        await updater(launch(), new Site(release("a2", next), next)).check()
        expect(launch(false).version).toBe("a1")
    })

    it("reports progress in bytes", async () => {
        const run = updater(launch(), new Site(release("a2", next), next))
        await run.check()
        const total = next["index.html"].length + next["assets/app.js"].length
        expect(run.states[0]).toEqual({ state: "loading", done: 0, total })
        expect(run.states.at(-2)).toEqual({ state: "loading", done: total, total })
    })

    it("ships a shell able to run the content of the same commit", () => expect(SHELL_VERSION).toBeGreaterThanOrEqual(REQUIRED_SHELL))
})
