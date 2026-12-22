import type { ContentUpdate } from "../../src/platform/desktop.ts"
import { SHELL_VERSION } from "./channel.ts"
import type { ContentStore } from "./contentStore.ts"
import { matches, parseRelease, type GameFile, type Release } from "./release.ts"

const PARALLEL = 4
const FILE_TIMEOUT_MS = 60_000
const CHECK_EVERY_MS = 30 * 60_000
const RETRY_AFTER_MS = 5 * 60_000

type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** The server could not be reached or did not answer with the game (captive portal). Not worth a message. */
class Unreachable extends Error {}

/**
 * Downloads newer game content in the background. A release only becomes available when every file
 * matches the inventory; a deploy in the middle of the download fails the check and is retried later.
 */
export class ContentUpdater {
    private status: ContentUpdate = { state: "idle" }
    private timer?: ReturnType<typeof setTimeout>
    private running?: Promise<void>

    constructor(
        private readonly store: ContentStore,
        private readonly site: string,
        private readonly fetch: Fetch,
        private readonly notify: (status: ContentUpdate) => void,
        private readonly report: (message: string) => void,
    ) {}

    get current(): ContentUpdate {
        return this.status
    }

    /** Checks now and then periodically, for sessions that last hours. */
    start(): void {
        if (this.timer || this.running) return
        void this.check().then(() => {
            this.timer = setTimeout(
                () => {
                    this.timer = undefined
                    this.start()
                },
                this.status.state === "failed" ? RETRY_AFTER_MS : CHECK_EVERY_MS,
            )
        })
    }

    /** The waiting release is now the current one. */
    applied(): void {
        this.publish({ state: "idle" })
    }

    check(): Promise<void> {
        return (this.running ??= this.update().finally(() => (this.running = undefined)))
    }

    private async update(): Promise<void> {
        const before = this.status
        try {
            const release = await this.latest()
            if (!this.store.wants(release.version)) return
            if (release.shell > SHELL_VERSION) return this.publish({ state: "shell" })
            this.store.begin(release)
            await this.download(this.store.missing(release))
            this.store.stage(release)
            this.publish({ state: "ready" })
        } catch (error) {
            this.report(`Content update failed: ${error instanceof Error ? error.message : error}`)
            // An older update that is already waiting stays available.
            this.publish(before.state === "ready" ? before : { state: error instanceof Unreachable ? "idle" : "failed" })
        }
    }

    private async latest(): Promise<Release> {
        const response = await this.request("/offline.json", AbortSignal.timeout(FILE_TIMEOUT_MS))
        try {
            return parseRelease(await response.json())
        } catch (error) {
            throw new Unreachable(`unexpected answer from the server (${error instanceof Error ? error.message : error})`)
        }
    }

    private async download(files: GameFile[]): Promise<void> {
        const total = files.reduce((sum, file) => sum + file.size, 0)
        const failure = new AbortController()
        let done = 0
        this.publish({ state: "loading", done, total })
        const consume = async () => {
            for (let file = files.pop(); file; file = files.pop()) {
                const response = await this.request(file.url, AbortSignal.any([failure.signal, AbortSignal.timeout(FILE_TIMEOUT_MS)]))
                const data = await this.body(response)
                failure.signal.throwIfAborted()
                if (!matches(data, file)) throw Error(`${file.file} does not match the inventory`)
                this.store.save(file, data)
                done += file.size
                this.publish({ state: "loading", done, total })
            }
        }
        const workers = Array.from({ length: PARALLEL }, consume)
        try {
            await Promise.all(workers)
        } catch (error) {
            // Nothing may still be writing when the next attempt starts.
            failure.abort()
            await Promise.allSettled(workers)
            throw error
        }
    }

    private async body(response: Response): Promise<Uint8Array> {
        try {
            return new Uint8Array(await response.arrayBuffer())
        } catch (error) {
            throw new Unreachable(String(error))
        }
    }

    private async request(path: string, signal: AbortSignal): Promise<Response> {
        const response = await this.fetch(this.site + path, { cache: "no-store", credentials: "omit", redirect: "error", signal }).catch((error) => {
            throw new Unreachable(`${path}: ${error instanceof Error ? error.message : error}`)
        })
        if (!response.ok) throw path === "/offline.json" ? new Unreachable(`HTTP ${response.status}`) : Error(`${path}: HTTP ${response.status}`)
        return response
    }

    private publish(status: ContentUpdate): void {
        this.status = status
        this.notify(status)
    }
}
