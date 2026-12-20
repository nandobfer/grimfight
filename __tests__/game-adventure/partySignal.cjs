// Test-only SDP exchange for offline runs. Data channels and all game traffic stay on RTCPeerConnection.
module.exports = async (p, pages) => {
    pages.push(p)
    const guestId = (pages.length === 3 ? "b" : "a").repeat(24)
    await p.route("**/adventure/signal", (r) =>
        r.fulfill({ json: { id: r.request().postDataJSON().op === "create" ? "host" : guestId, iceServers: [], prefix: "local" } }),
    )
    await p.exposeFunction("relaySdp", (id, event, data) =>
        Promise.all(
            pages
                .filter((q) => q !== p && !q.isClosed())
                .map((q) =>
                    q
                        .evaluate(([id, event, data]) => window.dispatchEvent(new CustomEvent(id + event, { detail: data })), [id, event, data])
                        .catch(() => {}),
                ),
        ),
    )
    await p.route(/\/pusher-js\.js(?:\?|$)/, (r) =>
        r.fulfill({
            contentType: "application/javascript",
            body: `export default class Client {
        subscribe(id){const abort=new AbortController();return {name:id,subscribed:true,trigger:(event,data)=>window.relaySdp(id,event,data),bind(event,fn){
            if(event==='pusher:subscription_succeeded')queueMicrotask(fn)
            else window.addEventListener(id+event,e=>fn(e.detail),{signal:abort.signal})
        },unbind_all(){abort.abort()}}}
        unsubscribe(){} disconnect(){}
    }`,
        }),
    )
}
