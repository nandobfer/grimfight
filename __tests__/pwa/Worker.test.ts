import { expect, it } from "vitest"
import { runInNewContext } from "node:vm"
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import sharp from "sharp"
import manifest from "../../public/manifest.json"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { appleMobile } from "../../src/pwa/PwaRegistration"

it("ships a root install with opaque safe icons and local resources", async () => {
    expect(manifest).toMatchObject({ id: "/", scope: "/", start_url: "/", orientation: "landscape", display: "fullscreen" })
    const html = readFileSync("index.html", "utf8")
    for (const url of ["/manifest.json", "/favicon.png", "/pwa/apple-touch-icon.png"]) expect(html).toContain(url)
    expect(readFileSync("public/style.css", "utf8")).not.toContain("googleapis")
    for (const icon of [...manifest.icons, { src: "/pwa/apple-touch-icon.png", sizes: "180x180" }]) {
        const size = Number(icon.sizes.split("x")[0])
        expect(await sharp("public" + icon.src).metadata()).toMatchObject({ width: size, height: size, hasAlpha: false })
    }
    expect(appleMobile("Macintosh", 5)).toBe(true)
    const pixels = await sharp("public/pwa/icon-maskable-512.png").removeAlpha().raw().toBuffer()
    let outerRed = 0
    for (let y = 0; y < 512; y++)
        for (let x = 0; x < 512; x++) {
            if (Math.hypot(x - 255.5, y - 255.5) > 512 * 0.4) outerRed = Math.max(outerRed, pixels[3 * (512 * y + x)])
        }
    expect(outerRed).toBeLessThan(65)
    expect(appleMobile("Macintosh", 0)).toBe(false)
    const paths = runtimePaths("a")
    for (const path of paths) {
        expect(readFileSync("public/" + path.split("?")[0]).length).toBeGreaterThan(0)
        if (path.endsWith(".json?v=a")) expect(paths.has(path.replace(".json?", ".png?"))).toBe(true)
    }
    expect(paths.has("assets/arenas/dark-dungeon-adventure.json?v=a")).toBe(true)
})

const origin = "https://game.test"
function entry(url: string, body: string) {
    return { url, body, group: "app", type: "text/html", hash: createHash("sha256").update(body).digest("hex"), size: body.length }
}
function worker(version: string, blobs = new Map<string, Response>(), quota = 999, music = false) {
    const files = [entry("/index.html", version), entry("/atlas?v=" + version, "fixed")]
    if (music) files.push(...["a","b"].map(k=>({...entry("/"+k,k.repeat(10)),group:"music"})))
    const requested: string[] = []
    const states: string[] = []
    const cache = {
        match: (k: string) => blobs.get(k)?.clone(),
        put: (k: string, r: Response) => blobs.set(k, r),
        keys: () => [...blobs.keys()].map((k) => new Request(origin + k)),
        delete: (r: Request) => blobs.delete(new URL(r.url).pathname),
    }
    const listeners = new Map<string, (event: object) => void>()
    const environment = {
        release: { version, files },
        crypto,
        URL,
        AbortController,
        Response,
        DOMException,
        self: {
            navigator: { storage: { estimate: async () => ({ quota, usage: 0 }) } },
            clients: { matchAll: async () => [{ postMessage: ({ state }: { state: string }) => states.push(state) }] },
            location: { origin },
            addEventListener: (k: string, f: (event: object) => void) => listeners.set(k, f),
        },
        caches: { open: () => cache },
        fetch: async (url: string) => {
            requested.push(url)
            return new Response(files.find((f) => f.url === url)?.body)
        },
    }
    runInNewContext(readFileSync("src/pwa/worker.js", "utf8"), environment)
    function fire(type: string, path = "/", method = "GET") {
        let result: Promise<Response> | undefined
        const accept = (value: Promise<Response>) => {
            result = value
        }
        const request = new Request(new URL(path, origin), { method })
        if (type === "navigate") Object.defineProperty(request, "mode", { value: "navigate" })
        listeners.get(type === "navigate" ? "fetch" : type)!({ request, waitUntil: accept, respondWith: accept })
        return result
    }
    function command(action:string) {
        let result: Promise<void> | undefined
        listeners.get("message")!({data:{kind:"grim-music",version,action},waitUntil:(p:Promise<void>)=>{result=p}})
        return result
    }
    return { blobs, files, requested, fire, cache, states, command }
}
it("keeps optional music out of install, resumes verified files and rejects corruption",async()=>{
    const w=worker("a",new Map(),999,true)
    await w.fire("install")
    expect(w.requested).toHaveLength(2)
    const put=w.cache.put
    w.cache.put=(key,response)=>{
        const result=put(key,response)
        w.command("pause")
        return result
    }
    await w.command("download")
    expect(w.states.at(-1)).toBe("paused")
    w.cache.put=put
    await w.command("download")
    expect(w.states.at(-1)).toBe("ready")
    expect(w.requested.filter(k=>k==="/a")).toHaveLength(1)
    w.blobs.set("/_grimfight/"+w.files[2].hash,new Response("bad"))
    await w.command("status")
    expect(w.states.at(-1)).toBe("paused")
    await w.command("download")
    expect(w.requested.filter(k=>k==="/a")).toHaveLength(2)
    expect(w.states.at(-1)).toBe("ready")
})
it("music quota cannot fail base installation",async()=>{
    const w=worker("a",new Map(),10,true)
    await w.fire("install")
    await w.command("download")
    expect(w.states.at(-1)).toBe("quota")
    expect(await (await w.fire("navigate"))?.text()).toBe("a")
})
it("serves verified network responses on write refusal but requires storage to finish installation", async () => {
    const a = worker("a")
    await a.fire("install")
    await a.fire("activate")
    a.blobs.clear()
    a.states.length = 0
    a.cache.put = () => { throw new DOMException("full", "QuotaExceededError") }
    expect(await (await a.fire("navigate"))?.text()).toBe("a")
    expect(await (await a.fire("fetch", "/atlas?v=a"))?.text()).toBe("fixed")
    expect(a.states).toEqual(["quota", "quota", "quota"])
    await expect(a.fire("install")).rejects.toMatchObject({ name: "QuotaExceededError" })
    expect(a.states).not.toContain("complete")
    a.files[1].body = "wrong"
    expect((await a.fire("fetch", "/atlas?v=a"))?.type).toBe("error")
    expect(await (await a.fire("navigate"))?.text()).toContain("Tentar novamente")
})
it("leaves private traffic alone and keeps A intact through failed B, reuse and activation", async () => {
    const a = worker("a")
    await a.fire("install")
    await a.fire("activate")
    for (const path of ["/adventure/signal", "/preview", "https://external.test/index.html", "/atlas?v=b", "/index.html?invite=1"])
        expect(a.fire("fetch", path)).toBeUndefined()
    expect(a.fire("fetch", "/index.html", "POST")).toBeUndefined()
    const b = worker("b", a.blobs)
    b.files[0].body = "x"
    await expect(b.fire("install")).rejects.toThrow()
    expect(await (await a.fire("fetch", "/index.html"))?.text()).toBe("a")
    b.files[0].body = "b"
    await b.fire("install")
    for (const path of ["/?origem=link", "/index.html?origem=link#aventura=abc"]) {
        expect(await (await a.fire("navigate", path))?.text()).toBe("a")
    }
    for (const path of ["/preview?x=1", "/adventure/signal?x=1", "/other", "/atlas?v=a"]) expect(a.fire("navigate", path)).toBeUndefined()
    expect(b.requested).toEqual(["/index.html", "/index.html"])
    expect(b.blobs.size).toBe(3)
    await b.fire("activate")
    expect(await (await b.fire("navigate", "/?origem=link"))?.text()).toBe("b")
    expect(b.blobs.size).toBe(2)
    b.blobs.clear()
    expect(await (await b.fire("fetch", "/index.html"))?.text()).toBe("b")
    await expect(worker("c", undefined, 1).fire("install")).rejects.toMatchObject({ name: "QuotaExceededError" })
})
