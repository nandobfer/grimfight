import { desktop } from "../platform/desktop"

type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
type Status = "checking" | "loading" | "complete" | "ready" | "failed" | "quota" | "waiting"
type Message = { kind: "grim-offline"; state: Status; done: number; total: number; version: string }
type MusicMessage = {kind:"grim-music"; state:"idle"|"paused"|"loading"|"ready"|"failed"|"quota"; done:number; total:number; version:string; bytes:number; owner:boolean; rechecked?:boolean}
type Snapshot = { prompt?: Prompt; installed: boolean; status?: Status; done?: number; total?: number; updating?: boolean; music?:MusicMessage }
export function musicPackage(action:"download"|"pause"|"remove"|"status"|"evicted") {
    registration?.active?.postMessage({kind:"grim-music", version:__ASSET_VERSION__, action})
}
const events = new EventTarget()
let snapshot: Snapshot = { installed: false }
let registration: ServiceWorkerRegistration | undefined
let pending: ServiceWorker | undefined
export const readPwa = () => snapshot
export function subscribePwa(refresh: () => void) {
    events.addEventListener("change", refresh)
    return () => events.removeEventListener("change", refresh)
}
function publish(change: Partial<Snapshot>) {
    snapshot = { ...snapshot, ...change }
    events.dispatchEvent(new Event("change"))
}
export function appleMobile(ua: string, touch: number) {
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)
}
export async function installGame() {
    const prompt = snapshot.prompt
    if (!prompt) return
    publish({ prompt: undefined })
    try {
        await prompt.prompt()
        const outcome = (await prompt.userChoice).outcome
        if (outcome === "accepted") publish({ installed: true })
        return outcome
    } catch {
        return "failed"
    }
}
export function pauseDownload() {
    const worker = pending ?? registration?.installing ?? registration?.active
    worker?.postMessage("pause")
}
export function startPwa() {
    if (desktop() || !import.meta.env.PROD || !window.isSecureContext || location.pathname.startsWith("/preview")) return
    const abort = new AbortController(),
        { signal } = abort
    const mode = matchMedia("(display-mode: standalone), (display-mode: fullscreen)")
    const detect = () => publish({ installed: mode.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone })
    detect()
    if (snapshot.installed && screen.orientation && "lock" in screen.orientation) {
        const orientation = screen.orientation as ScreenOrientation & { lock(mode: "landscape"): Promise<void> }
        void orientation.lock("landscape").catch(() => {})
    }
    mode.addEventListener("change", detect, { signal })
    window.addEventListener(
        "beforeinstallprompt",
        (event) => {
            event.preventDefault()
            publish({ prompt: event as Prompt })
        },
        { signal },
    )
    window.addEventListener("appinstalled", () => publish({ installed: true, prompt: undefined }), { signal })
    window.addEventListener(
        "pagehide",
        (e) => {
            if (!e.persisted) abort.abort()
        },
        { signal },
    )
    if (!("serviceWorker" in navigator && "caches" in window && crypto.subtle)) return
    const sw = navigator.serviceWorker
    let rechecking: ServiceWorker | undefined
    sw.addEventListener(
        "message",
        ({ data, source }: MessageEvent<Message | MusicMessage | {kind:"grim-music-evicted"}>) => {
            if (data?.kind === "grim-music-evicted") {
                rechecking = registration?.active ?? undefined
                if (snapshot.music) publish({music:{...snapshot.music,state:"idle",done:0,bytes:0}})
                musicPackage("evicted")
                return
            }
            if (data?.kind === "grim-music") {
                if (source === registration?.active && data.version === __ASSET_VERSION__) {
                    if (source === rechecking && !data.rechecked) return
                    rechecking = undefined
                    publish({music:data})
                    if (data.owner) events.dispatchEvent(new CustomEvent("music",{detail:data}))
                }
                return
            }
            if (data?.kind !== "grim-offline") return
            const { state, done, total, version } = data
            const updating = version !== __ASSET_VERSION__
            if (source === registration?.active && (registration.installing || registration.waiting)) return
            pending = state === "loading" && source instanceof ServiceWorker ? source : undefined
            publish({ status: state === "complete" ? (updating ? "waiting" : "ready") : state, done, total, updating })
        },
        { signal },
    )
    async function register() {
        publish({ status: "checking" })
        try {
            const reg = await sw.register("/sw.js", { scope: "/", updateViaCache: "none" })
            if (signal.aborted) return
            if (registration !== reg) {
                registration = reg
                reg.addEventListener("updatefound", () => reg.installing?.postMessage("status"), { signal })
            }
            if (reg.waiting) publish({ status: "waiting" })
            else if (reg.installing) reg.installing.postMessage("status")
            else reg.active?.postMessage("verify")
            void sw.ready.then((r) => {
                if (!signal.aborted) musicPackage("status")
                if (!signal.aborted && !sw.controller) r.active?.postMessage({ claim: __ASSET_VERSION__ })
            })
        } catch {
            if (snapshot.status !== "quota") publish({ status: "failed" })
        }
    }
    const refresh = () => {
        if (document.hidden || registration?.installing || registration?.waiting) return
        if (!registration?.active) return void register()
        registration.active.postMessage("verify")
        musicPackage("status")
        void registration.update().catch(() => {})
    }
    retry = () => {
        const installing = registration?.installing
        if (installing) {
            installing.addEventListener(
                "statechange",
                () => {
                    if (installing.state === "redundant") retry()
                },
                { signal, once: true },
            )
            return
        }
        if (snapshot.updating && registration?.active) void registration.update().catch(() => publish({ status: "failed" }))
        else void register()
    }
    document.addEventListener("visibilitychange", refresh, { signal })
    window.addEventListener("online", refresh, { signal })
    void register()
}
export let retry = () => {}
export function observeMusicPackage(listener:(message:MusicMessage)=>void) {
    const receive = (event:Event) => listener((event as CustomEvent<MusicMessage>).detail)
    events.addEventListener("music",receive)
    return () => events.removeEventListener("music",receive)
}
