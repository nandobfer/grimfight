import { readFile } from "node:fs/promises"
import { APP_ORIGIN } from "./channel.ts"
import type { ContentStore } from "./contentStore.ts"
import { isSignal } from "./signalProxy.ts"

/** Emotion injects styles; Phaser loads images from blobs; Pusher only opens the signaling socket. */
const POLICY = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "manifest-src 'self'",
    "connect-src 'self' data: blob: wss://*.nandoburgos.dev wss://*.grimfight.com.br",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
].join("; ")

/** Answers `app://grimfight/`: files of the current content inventory, the signaling route and nothing else. */
export function contentHandler(content: ContentStore, signal: (request: Request) => Promise<Response>, report: (message: string) => void) {
    return async (request: Request): Promise<Response> => {
        const url = new URL(request.url)
        if (`${url.protocol}//${url.host}` !== APP_ORIGIN) return new Response(null, { status: 404 })
        if (isSignal(request.method, url.pathname)) return signal(request)
        if (request.method !== "GET") return new Response(null, { status: 405 })
        const file = content.find(url.pathname === "/" ? "/index.html" : url.pathname + url.search)
        if (!file) return new Response(null, { status: 404 })
        try {
            return new Response(new Uint8Array(await readFile(content.path(file))), {
                headers: {
                    "Content-Type": file.type === "text/html" ? "text/html; charset=utf-8" : file.type,
                    // Another release may answer the same address after an update.
                    "Cache-Control": "no-cache",
                    "X-Content-Type-Options": "nosniff",
                    "Content-Security-Policy": POLICY,
                },
            })
        } catch (error) {
            report(`${file.file} could not be read: ${error}`)
            return new Response(null, { status: 500 })
        }
    }
}
