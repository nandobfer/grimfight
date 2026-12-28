// release is injected by vite/pwaInventory.mjs. A worker owns exactly one URL map.
const byUrl = new Map(release.files.map((file) => [file.url, file]))
const unique = new Map(release.files.filter(f => f.group !== "music").map((file) => [file.hash, file]))
const songs = new Map(release.files.filter(f => f.group === "music").map(f => [f.hash, f]))
const songSize = [...songs.values()].reduce((sum, file) => sum + file.size, 0)
const musicCache = "grimfight-music-v1"
const musicStorage = () => caches.open(musicCache)
let musicJob, musicAbort
let musicEpoch = 0
const quotaLock = "grimfight-offline-quota"

async function musicReport(state, done, bytes = 0, source, epoch = musicEpoch, rechecked = false) {
    const message = { kind: "grim-music", version: release.version, state, done, total: songSize, rechecked }
    const clients = await self.clients.matchAll({includeUncontrolled:true, type:"window"})
    if (epoch !== musicEpoch) return
    for (const client of clients)
        client.postMessage({...message, owner: !!source?.id && client.id === source.id, bytes: client.id === source?.id ? bytes : 0})
}

// Do not hold the lock over optional network requests. The installer can
// take priority between blocks, including while a request is in flight.
function musicWrite(write) {
    if (job || self.registration?.installing) return false
    if (!self.navigator.locks) return write()
    return self.navigator.locks.request(quotaLock, {ifAvailable:true}, lock => lock ? write() : false)
}

async function prepareMusic(action, signal, source, epoch) {
    if (epoch !== musicEpoch) return
    let done = 0, bytes = 0
    const reportMusic = (state, count = done, transferred = 0) =>
        musicReport(state, count, transferred, source, epoch, action === "evicted")
    try {
        if (action === "remove") {
            await caches.delete(musicCache)
            return await reportMusic("idle", 0)
        }
        if (action === "download" && !await musicWrite(() => true)) return reportMusic("paused")
        const cache = await musicStorage(), missing = []
        for (const file of songs.values()) {
            signal.throwIfAborted()
            if (await valid(await cache.match(key(file)), file)) done += file.size
            else missing.push(file)
        }
        if (action === "status" || action === "evicted") return await reportMusic(!missing.length ? "ready" : done ? "paused" : "idle")
        await reportMusic("loading")
        const estimate = await self.navigator.storage?.estimate?.().catch(() => null)
        if (estimate && songSize - done > estimate.quota - estimate.usage) throw new DOMException("Storage","QuotaExceededError")
        for (const file of missing) {
            signal.throwIfAborted()
            const response = await download(file, signal)
            const stored = await musicWrite(async () => {
                signal.throwIfAborted()
                await cache.put(key(file), response)
                return true
            })
            if (!stored) return reportMusic("paused", done, bytes)
            done += file.size
            bytes += file.size
            await reportMusic("loading")
        }
        done = 0
        for (const file of songs.values()) {
            signal.throwIfAborted()
            if (!(await valid(await cache.match(key(file)), file))) throw Error("cache")
            done += file.size
        }
        signal.throwIfAborted()
        // Only a verified replacement may evict previous content.
        for (const request of await cache.keys())
            if (!songs.has(new URL(request.url).pathname.split("/").pop())) await cache.delete(request)
        await reportMusic("ready", done, bytes)
    } catch (error) {
        await reportMusic(signal.aborted ? "paused" : error.name === "QuotaExceededError" ? "quota" : "failed", done, bytes)
    }
}

async function serveMusic(file, request, clientId) {
    try {
        const cache = await musicStorage()
        const hit = await cache.match(key(file))
        if (hit && await valid(hit.clone(), file)) return hit
        if (hit) await musicReport("failed", 0, 0, {id:clientId})
    } catch { /* Online playback remains independent of optional storage. */ }
    return fetch(request)
}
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

// An installing worker shares the origin quota with the active release.
// Reclaim only optional storage, once, even if several writes fail together.
async function prepare(installing) {
    controller = new AbortController()
    const { signal } = controller
    // Install already owns the reservation. Active verification must never
    // hold it while waiting on the network for an older release.
    function mutateCache(work) {
        const locks = self.navigator.locks
        return installing || !locks ? work() : locks.request(quotaLock, () => {
            signal.throwIfAborted()
            return work()
        })
    }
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
        let recovery
        async function releaseMusic() {
            if (!await caches.delete(musicCache)) return false
            await musicReport("idle", 0)
            for (const client of await self.clients.matchAll({includeUncontrolled:true, type:"window"}))
                client.postMessage({kind:"grim-music-evicted"})
            return true
        }
        if (missing.length && estimate && total - done > estimate.quota - estimate.usage) {
            await mutateCache(async () => {
                // Another release may have restored shared hashes during the scan.
                let pending = 0
                for (const file of missing) {
                    signal.throwIfAborted()
                    if (await valid(await cache.match(key(file)), file)) done += file.size
                    else missing[pending++] = file
                }
                missing.length = pending
                if (!pending) return
                const current = await self.navigator.storage.estimate().catch(() => null)
                if (!current || total - done <= current.quota - current.usage) return
                signal.throwIfAborted()
                recovery = releaseMusic()
                if (!await recovery) throw new DOMException("Storage", "QuotaExceededError")
                const after = await self.navigator.storage.estimate().catch(() => null)
                if (after && total - done > after.quota - after.usage) throw new DOMException("Storage", "QuotaExceededError")
            })
        }
        let last = 0
        async function consume() {
            while (missing.length) {
                if (signal.aborted) throw new DOMException("Paused", "AbortError")
                const file = missing.pop()
                const response = await download(file, signal)
                await mutateCache(async () => {
                    if (!installing && await valid(await cache.match(key(file)), file)) return
                    try {
                        await cache.put(key(file), response.clone())
                    } catch (error) {
                        if (error.name !== "QuotaExceededError" || !await (recovery ??= releaseMusic())) throw error
                        signal.throwIfAborted()
                        await cache.put(key(file), response)
                    }
                })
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

function run(installing = false) {
    const locks = self.navigator.locks
    return (job ??= (installing && locks ? locks.request(quotaLock, () => prepare(true)) : prepare(installing)).finally(() => {
        job = undefined
    }))
}
// Failed installs leave the active worker in place. Verified blobs survive retries.
self.addEventListener("install", (event) => event.waitUntil(run(true)))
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
    if (event.data?.kind === "grim-music" && event.data.version === release.version) {
        const {action} = event.data
        if (action === "pause") musicAbort?.abort()
        else if (["status","download","remove","evicted"].includes(action)) {
            if (action === "evicted") {
                musicEpoch++
                musicAbort?.abort()
            }
            if (musicJob && action === "status") return
            if (action === "download" && musicAbort && !musicAbort.signal.aborted) {
                event.waitUntil(musicJob)
                return
            }
            if (action === "remove") musicAbort?.abort()
            const cancel = new AbortController()
            if (action === "download") musicAbort = cancel
            const epoch = musicEpoch
            const next = (musicJob ?? Promise.resolve()).then(() => prepareMusic(action, cancel.signal, event.source, epoch))
            musicJob = next
            event.waitUntil(next.finally(() => {
                if (musicJob === next) musicJob = undefined
                if (musicAbort === cancel) musicAbort = undefined
            }))
        }
        return
    }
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
    if (file) event.respondWith(file.group === "music" ? serveMusic(file, request, event.clientId) : serve(file, navigation))
})
