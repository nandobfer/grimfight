// release is injected by vite/pwaInventory.mjs. A worker owns exactly one URL map.
const byUrl = new Map(release.files.map((file) => [file.url, file]))
const unique = new Map(release.files.map((file) => [file.hash, file]))
const total = [...unique.values()].reduce((sum, file) => sum + file.size, 0)
const storage = () => caches.open("grimfight-content-v1")
const key = (file) => "/_grimfight/" + file.hash
let controller, progress, job

async function report(state, done = 0) {
    progress = { kind: "grim-offline", version: release.version, state, done, total }
    for (const client of await self.clients.matchAll({ includeUncontrolled: true, type: "window" })) client.postMessage(progress)
}

async function valid(response, file) {
    if (!response || response.status !== 200 || response.redirected) return false
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength !== file.size) return false
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
    return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") === file.hash
}

async function download(file, signal) {
    const response = await fetch(file.url, { cache: "no-store", credentials: "omit", redirect: "error", signal })
    if (!(await valid(response.clone(), file))) throw Error(file.url)
    // Store decoded bytes without HTTP compression, cookies or Vary metadata.
    return new Response(response.body, { headers: { "Content-Type": file.type } })
}

// A live request can use verified bytes even if offline storage is full.
async function repair(cache, file) {
    const clean = await download(file)
    try {
        await cache.put(key(file), clean.clone())
    } catch (error) {
        await report(error.name === "QuotaExceededError" ? "quota" : "failed")
    }
    return clean
}

async function prepare() {
    controller = new AbortController()
    const { signal } = controller
    let done = 0
    try {
        await report("checking")
        const cache = await storage(),
            missing = []
        for (const file of unique.values()) {
            if (signal.aborted) throw new DOMException("Paused", "AbortError")
            if (await valid(await cache.match(key(file)), file)) done += file.size
            else missing.push(file)
        }
        const estimate = await self.navigator.storage?.estimate?.().catch(() => null)
        if (estimate && total - done > estimate.quota - estimate.usage) throw new DOMException("Storage", "QuotaExceededError")
        let last = 0
        async function consume() {
            while (missing.length) {
                if (signal.aborted) throw new DOMException("Paused", "AbortError")
                const file = missing.pop()
                await cache.put(key(file), await download(file, signal))
                if (signal.aborted) return
                done += file.size
                if (Date.now() - last > 120) {
                    last = Date.now()
                    await report("loading", done)
                }
            }
        }
        await Promise.all([consume(), consume(), consume()])
        if (signal.aborted) throw new DOMException("Paused", "AbortError")
        const present = new Set((await cache.keys()).map((r) => new URL(r.url).pathname))
        for (const file of unique.values()) if (!present.has(key(file))) throw Error(file.url)
        if (signal.aborted) throw new DOMException("Paused", "AbortError")
        await report("complete", total)
    } catch (error) {
        controller.abort()
        await report(error.name === "QuotaExceededError" ? "quota" : "failed", done)
        throw error
    } finally {
        controller = undefined
    }
}

function run() {
    return (job ??= prepare().finally(() => {
        job = undefined
    }))
}
// Failed installs leave the active worker in place. Verified blobs survive retries.
self.addEventListener("install", (event) => event.waitUntil(run()))
self.addEventListener("activate", (event) =>
    event.waitUntil(
        (async () => {
            const cache = await storage()
            for (const request of await cache.keys()) {
                if (!unique.has(new URL(request.url).pathname.split("/").pop())) await cache.delete(request)
            }
            await report("ready", total)
        })(),
    ),
)
self.addEventListener("message", (event) => {
    if (event.data === "pause") controller?.abort()
    if (event.data === "status" && progress) event.source.postMessage(progress)
    if (event.data === "verify")
        event.waitUntil(
            run()
                .then(() => report("ready", total))
                .catch(() => {}),
        )
    // Only take control of first-load clients running this exact publication.
    if (event.data?.claim === release.version && !event.source?.url.includes("/preview")) {
        event.waitUntil(
            (async () => {
                const windows = await self.clients.matchAll({ includeUncontrolled: true, type: "window" })
                if (windows.every((c) => c.id === event.source.id)) await self.clients.claim()
            })(),
        )
    }
})

const recovery = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Grim Fight</title><body style="background:#0b0712;color:#ffda92;text-align:center;font:18px system-ui;padding:12vh 1em"><h1>Grim Fight</h1>Alguns arquivos precisam ser baixados novamente. Reconecte-se para continuar.<p><a style="color:white" href="/">Tentar novamente</a></p></body></html>`
async function serve(file, navigation) {
    try {
        const cache = await storage()
        if (navigation)
            for (const asset of unique.values()) {
                if (asset.group !== "app" || asset === file) continue
                if (!(await valid(await cache.match(key(asset)), asset))) await repair(cache, asset)
            }
        const hit = await cache.match(key(file))
        if (hit && (await valid(hit.clone(), file))) return hit
        return await repair(cache, file)
    } catch {
        await report("failed")
        return navigation ? new Response(recovery, { headers: { "Content-Type": "text/html; charset=utf-8" } }) : Response.error()
    }
}
self.addEventListener("fetch", (event) => {
    const request = event.request,
        url = new URL(request.url)
    if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("authorization")) return
    const navigation = request.mode === "navigate"
    if (navigation && url.pathname !== "/" && url.pathname !== "/index.html") return
    const file = byUrl.get(navigation ? "/index.html" : url.pathname + url.search)
    if (file) event.respondWith(serve(file, navigation))
})
