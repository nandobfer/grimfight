import { randomBytes } from "node:crypto"
import { it, expect } from "vitest"

const origin = process.env.ADVENTURE_SIGNER_URL
const offline = process.env.ADVENTURE_STATIC_URL
const room = randomBytes(8).toString("hex").toUpperCase()
function request(op: string, fields: object = {}, url = origin, source = url) {
    return fetch(url + "/adventure/signal", {
        method: "POST",
        headers: { Origin: source!, "Content-Type": "application/json" },
        body: JSON.stringify({ op, room, ...fields }),
    })
}

it.skipIf(!origin)("D7 signs only the room and own pair; expires on close", async () => {
    expect((await request("create", {}, origin, "https://unrelated.invalid")).status).toBe(403)
    expect((await request("join")).status).toBe(404)
    const create = await request("create")
    expect(create.status).toBe(200)
    expect(create.headers.get("cache-control")).toBe("no-store")
    const host = await create.json(),
        guest = await (await request("join")).json()
    expect(host.id).toBe("host")
    expect(guest.id).toMatch(/^[a-f0-9]{24}$/)
    expect(host.prefix).toBe(guest.prefix)
    expect(host.prefix).toMatch(/^private-grim-/)
    const args = { socket: "123.456", id: guest.id, token: guest.token, channel: guest.prefix + "-" + guest.id }
    expect((await request("auth", args)).status).toBe(200)
    expect((await request("ice", args)).status).toBe(200)
    expect((await request("ice", { ...args, id: "host" })).status).toBe(403)
    expect((await request("ice", { ...args, token: "" })).status).toBe(403)
    for (const bad of [
        { id: "host" },
        { channel: "private-other" },
        { channel: guest.prefix + "-" + "0".repeat(24) },
        { token: "" },
        { socket: "1.2:other" },
    ])
        expect((await request("auth", { ...args, ...bad })).ok).toBe(false)
    expect((await request("close", args)).status).toBe(400)
    expect((await request("close", { id: host.id, token: host.token })).status).toBe(204)
    expect((await request("auth", args)).status).toBe(404)
    expect((await request("ice", args)).status).toBe(404)
})
it.skipIf(!offline)("D7 serves the game without credentials", async () => {
    expect((await fetch(offline!)).status).toBe(200)
    expect((await request("create", {}, offline)).status).toBe(503)
})
