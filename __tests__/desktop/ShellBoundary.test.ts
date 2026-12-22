import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { parseChannel } from "../../desktop/src/channel"
import { ContentStore } from "../../desktop/src/contentStore"
import { contentHandler } from "../../desktop/src/protocol"
import { forwardSignal } from "../../desktop/src/signalProxy"
import { DEFAULT_SIZE, pageZoom, parseWindowState } from "../../desktop/src/windowState"
import { pack } from "./release"

const site = "https://site.test"

describe("app:// protocol", () => {
    let root: string
    let handle: (request: Request) => Promise<Response>
    const signal = vi.fn(async () => new Response("signal"))
    const get = (url: string, init?: RequestInit) => handle(new Request(url, init))

    beforeAll(() => {
        root = mkdtempSync(join(tmpdir(), "grim-protocol-"))
        pack(join(root, "game"), "a1", { "index.html": "page", "assets/hero.png": "hero" })
        handle = contentHandler(new ContentStore(join(root, "game"), join(root, "content"), true, () => {}), signal, () => {})
    })
    afterAll(() => rmSync(root, { recursive: true, force: true }))

    it("opens the page with a policy that keeps scripts inside the package", async () => {
        for (const url of ["app://grimfight/", "app://grimfight/index.html", "app://grimfight/?x=1#aventura=1"]) {
            const response = await get(url)
            expect(await response.text()).toBe("page")
            expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8")
            const policy = response.headers.get("Content-Security-Policy")!
            expect(policy).toContain("default-src 'none'")
            expect(policy).toMatch(/script-src 'self';/)
        }
    })

    it("answers assets with their type", async () => {
        const response = await get("app://grimfight/assets/hero.png?v=a1")
        expect([await response.text(), response.headers.get("Content-Type")]).toEqual(["hero", "image/png"])
    })

    it.each(["offline.json", "sw.js", "channel.json", "../channel.json", "..%2fchannel.json", "%2e%2e/%2e%2e/etc/passwd", "assets/", "adventure/signal"])(
        "refuses %s, outside the inventory",
        async (path) => expect((await get("app://grimfight/" + path)).status).toBe(404),
    )

    it("refuses another host and other methods", async () => {
        expect((await get("app://other/index.html")).status).toBe(404)
        expect((await get("app://grimfight/index.html", { method: "POST", body: "x" })).status).toBe(405)
        expect((await get("app://grimfight/adventure/signal/x", { method: "POST", body: "x" })).status).toBe(405)
        expect(signal).not.toHaveBeenCalled()
    })

    it("hands only the signaling request to the network", async () => {
        expect(await (await get("app://grimfight/adventure/signal", { method: "POST", body: "{}" })).text()).toBe("signal")
        expect(signal).toHaveBeenCalledTimes(1)
    })
})

describe("signaling proxy", () => {
    const request = (body: string) =>
        new Request("app://grimfight/adventure/signal", { method: "POST", body, headers: { Cookie: "a=1", "X-Other": "1", "Content-Type": "application/json" } })

    it("asks the site with its own origin and nothing else from the page", async () => {
        const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"id":"host"}', { status: 200, headers: { "Set-Cookie": "a=1" } }))
        const response = await forwardSignal(request('{"op":"create"}'), site, fetch)
        const [url, init] = fetch.mock.calls[0]
        expect(url).toBe(site + "/adventure/signal")
        expect(init).toMatchObject({ method: "POST", body: '{"op":"create"}', credentials: "omit", redirect: "error" })
        expect(init.headers).toEqual({ "Content-Type": "application/json", Origin: site })
        expect(await response.json()).toEqual({ id: "host" })
        expect(response.headers.has("Set-Cookie")).toBe(false)
    })

    it.each([204, 403, 404, 409])("passes the status %i through", async (status) => {
        const body = status === 204 ? null : "no"
        expect((await forwardSignal(request("{}"), site, async () => new Response(body, { status }))).status).toBe(status)
    })

    it("answers as a site out of reach when offline", async () => {
        expect((await forwardSignal(request("{}"), site, () => Promise.reject(Error("offline")))).status).toBe(502)
    })

    it("does not send oversized bodies", async () => {
        const fetch = vi.fn()
        expect((await forwardSignal(request("x".repeat(2049)), site, fetch)).status).toBe(413)
        expect(fetch).not.toHaveBeenCalled()
    })
})

describe("channel", () => {
    const channels = JSON.parse(readFileSync("desktop/channels.json", "utf8")) as Record<string, object>

    it("reads every declared channel, all updating from the official address", () => {
        expect(Object.keys(channels)).toEqual(["direct", "steam"])
        for (const [name, channel] of Object.entries(channels)) expect(parseChannel({ name, ...channel })).toMatchObject({ updates: true, site: "https://grimfight.com.br" })
    })

    it.each([undefined, {}, { name: "x", updates: "yes", site }, { name: "x", updates: true, site: "http://site.test" }, { name: "x", updates: true, site: "nope" }])(
        "refuses an unsafe or incomplete channel",
        (channel) => expect(() => parseChannel(channel)).toThrow(),
    )
})

describe("window placement", () => {
    const screens = [
        { x: 0, y: 0, width: 1920, height: 1080 },
        { x: 1920, y: 0, width: 1280, height: 800 },
    ]
    const bounds = { x: 2000, y: 50, ...DEFAULT_SIZE }

    it("starts in full screen the first time or when the file is not usable", () => {
        for (const data of [undefined, null, 3, {}, { fullscreen: "no" }]) expect(parseWindowState(data, screens)).toEqual({ fullscreen: true, maximized: false, bounds: undefined })
    })

    it("restores the window on any connected screen", () =>
        expect(parseWindowState({ fullscreen: false, maximized: true, bounds }, screens)).toEqual({ fullscreen: false, maximized: true, bounds }))

    it("forgets a place that is no longer on a screen", () => {
        expect(parseWindowState({ fullscreen: false, bounds }, screens.slice(0, 1)).bounds).toBeUndefined()
        for (const lost of [{ ...bounds, y: -500 }, { ...bounds, x: 1.5 }, { ...bounds, width: null }])
            expect(parseWindowState({ bounds: lost }, screens).bounds).toBeUndefined()
    })

    it("enlarges the page only when the window is bigger than the full layout in both directions", () => {
        for (const [width, height] of [[1280, 800], [800, 600], [1920, 1080], [3440, 1080]]) expect(pageZoom(width, height)).toBe(1)
        expect(pageZoom(3840, 2160)).toBe(2)
        for (const [width, height] of [[2560, 1440], [3440, 1440], [2560, 1600]]) {
            const zoom = pageZoom(width, height)
            expect(zoom).toBeGreaterThan(1)
            expect(Math.min(width / zoom / 1920, height / zoom / 1080)).toBeCloseTo(1)
        }
    })
})
