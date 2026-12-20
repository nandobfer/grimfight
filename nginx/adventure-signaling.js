// D2/D7 (19/12/2026): only room capabilities, never game state or arbitrary channel names.
import crypto from "crypto"
const env = process.env
function mac(secret, data, algorithm) {
    return crypto
        .createHmac(algorithm || "sha256", secret)
        .update(data)
        .digest(algorithm ? "base64" : "hex")
}
function handle(r) {
    const secret = env.ADVENTURE_SESSION_SECRET
    if (!secret || !env.PUSHER_APP_KEY || !env.PUSHER_APP_SECRET) return r.return(503)
    if (
        r.method !== "POST" ||
        !["https://" + r.variables.http_host, "http://" + r.variables.http_host].includes(r.headersIn.Origin) ||
        r.headersIn["Content-Type"] !== "application/json"
    )
        return r.return(403)
    let b
    try {
        b = JSON.parse(r.requestText)
    } catch (_) {
        return r.return(400)
    }
    if (!b || typeof b.room !== "string" || !/^[A-F0-9]{16}$/.test(b.room)) return r.return(400)
    const rooms = ngx.shared.rooms
    const prefix = "private-grim-" + mac(secret, env.ADVENTURE_SIGNALING_NAMESPACE || "local").slice(0, 16) + "-" + b.room
    const now = Math.floor(Date.now() / 1000)
    if (b.op === "create") {
        if (!rooms.add(b.room, String(now + 21600))) return r.return(409)
    }
    const expiry = rooms.get(b.room)
    if (!expiry || Number(expiry) <= now) return r.return(404)
    const ticket = (id) => mac(secret, prefix + ":" + id + ":" + expiry)
    const issuing = b.op === "create" || b.op === "join"
    if (!issuing && (typeof b.id !== "string" || !/^(host|[a-f0-9]{24})$/.test(b.id) || b.token !== ticket(b.id))) return r.return(403)
    if (issuing || b.op === "ice") {
        const id = !issuing ? b.id : b.op === "create" ? "host" : mac(secret, r.variables.request_id).slice(0, 24)
        const iceServers = []
        if (env.ADVENTURE_STUN_URLS) iceServers.push({ urls: env.ADVENTURE_STUN_URLS.split(",") })
        if (env.ADVENTURE_TURN_SECRET && env.ADVENTURE_TURN_URLS) {
            const username = Math.min(now + 3600, Number(expiry)) + ":" + b.room + ":" + id
            iceServers.push({ urls: env.ADVENTURE_TURN_URLS.split(","), username, credential: mac(env.ADVENTURE_TURN_SECRET, username, "sha1") })
        }
        if (!issuing) return r.return(200, JSON.stringify({ iceServers }))
        return r.return(
            200,
            JSON.stringify({
                id,
                prefix,
                token: ticket(id),
                key: env.PUSHER_APP_KEY,
                host: env.PUSHER_HOST || "pusher.nandoburgos.dev",
                iceServers,
            }),
        )
    }
    if (b.op === "close" && b.id === "host") {
        rooms.delete(b.room)
        return r.return(204)
    }
    if (b.op !== "auth" || typeof b.socket !== "string" || !/^\d{1,16}\.\d{1,16}$/.test(b.socket)) return r.return(400)
    if (
        b.channel !== prefix &&
        !(
            typeof b.channel === "string" &&
            b.channel.startsWith(prefix + "-") &&
            (b.id === "host" ? /^[a-f0-9]{24}$/.test(b.channel.slice(prefix.length + 1)) : b.channel === prefix + "-" + b.id)
        )
    )
        return r.return(403)
    return r.return(200, JSON.stringify({ auth: env.PUSHER_APP_KEY + ":" + mac(env.PUSHER_APP_SECRET, b.socket + ":" + b.channel) }))
}
export default { handle }
