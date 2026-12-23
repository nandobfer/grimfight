import { afterEach, expect, it, vi } from "vitest"
import metrics from "../../nginx/metrics.js"

afterEach(() => vi.unstubAllGlobals())

function scrape(responseText: string) {
    const rooms = new Map([["private-room", "secret-ticket"]])
    vi.stubGlobal("ngx", { shared: { rooms: { size: () => rooms.size } } })
    return {
        headersOut: {},
        subrequest: vi.fn(async () => ({ status: 200, responseText })),
        return: vi.fn(),
    }
}

it("exporta apenas contadores e estados fixos do nginx e a quantidade de salas", async () => {
    const r = scrape("Active connections: 5\nserver accepts handled requests\n 23 22 98\nReading: 1 Writing: 2 Waiting: 2\n")
    await metrics.serve(r)
    expect(r.subrequest).toHaveBeenCalledWith("/_status", { method: "GET", body: "" })
    expect(r.headersOut).toMatchObject({ "Content-Type": "text/plain; version=0.0.4; charset=utf-8" })
    const [status, body] = r.return.mock.calls[0]
    expect(status).toBe(200)
    expect(body).not.toMatch(/private-room|secret-ticket/)
    expect(body.split("\n").filter((line: string) => line && !line.startsWith("#"))).toEqual([
        'grimfight_nginx_connections{state="reading"} 1',
        'grimfight_nginx_connections{state="writing"} 2',
        'grimfight_nginx_connections{state="waiting"} 2',
        "grimfight_nginx_active_connections 5",
        "grimfight_nginx_connections_accepted_total 23",
        "grimfight_nginx_connections_handled_total 22",
        "grimfight_nginx_http_requests_total 98",
        "grimfight_signaling_rooms 1",
    ])
})

it("falha sem expor o corpo se o status interno for inválido", async () => {
    const r = scrape("internal error")
    await metrics.serve(r)
    expect(r.return).toHaveBeenCalledWith(503)
})
