const PATH = "/adventure/signal"
const MAX_BODY = 2048
const TIMEOUT_MS = 15_000

type Fetch = (url: string, init: RequestInit) => Promise<Response>

export const isSignal = (method: string, path: string) => method === "POST" && path === PATH

/**
 * Hands the cooperative signaling request to the website, which only answers its own origin.
 * Room requests only: game packets go straight between the players.
 */
export async function forwardSignal(request: Request, site: string, fetch: Fetch): Promise<Response> {
    const body = await request.text()
    if (body.length > MAX_BODY) return new Response(null, { status: 413 })
    try {
        const response = await fetch(site + PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: site },
            body,
            credentials: "omit",
            redirect: "error",
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        const empty = response.status === 204
        return new Response(empty ? null : await response.text(), { status: response.status, headers: { "Content-Type": "application/json" } })
    } catch {
        // Same outcome as the website being down: the lobby already explains it.
        return new Response(null, { status: 502 })
    }
}
