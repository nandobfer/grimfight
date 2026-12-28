import { expect, it } from "vitest"
import { runInNewContext } from "node:vm"
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import sharp from "sharp"
import manifest from "../../public/manifest.json"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { appleMobile } from "../../src/pwa/PwaRegistration"

it("ships a root install with opaque safe icons and local resources", async () => {
    expect(manifest).toMatchObject({ id: "/", scope: "/", start_url: "/", orientation: "landscape", display: "fullscreen" })
    const html = readFileSync("index.html", "utf8")
    for (const url of ["/manifest.json", "/favicon.png", "/pwa/apple-touch-icon.png"]) expect(html).toContain(url)
    expect(readFileSync("public/style.css", "utf8")).not.toContain("googleapis")
    for (const icon of [...manifest.icons, { src: "/pwa/apple-touch-icon.png", sizes: "180x180" }]) {
        const size = Number(icon.sizes.split("x")[0])
        expect(await sharp("public" + icon.src).metadata()).toMatchObject({ width: size, height: size, hasAlpha: false })
    }
    expect(appleMobile("Macintosh", 5)).toBe(true)
    const pixels = await sharp("public/pwa/icon-maskable-512.png").removeAlpha().raw().toBuffer()
    let outerRed = 0
    for (let y = 0; y < 512; y++)
        for (let x = 0; x < 512; x++) {
            if (Math.hypot(x - 255.5, y - 255.5) > 512 * 0.4) outerRed = Math.max(outerRed, pixels[3 * (512 * y + x)])
        }
    expect(outerRed).toBeLessThan(65)
    expect(appleMobile("Macintosh", 0)).toBe(false)
    const paths = runtimePaths("a")
    for (const path of paths) {
        expect(readFileSync("public/" + path.split("?")[0]).length).toBeGreaterThan(0)
        if (path.endsWith(".json?v=a")) expect(paths.has(path.replace(".json?", ".png?"))).toBe(true)
    }
    expect(paths.has("assets/arenas/dark-dungeon-adventure.json?v=a")).toBe(true)
})

const origin = "https://game.test"
function entry(url: string, body: string) {
    return { url, body, group: "app", type: "text/html", hash: createHash("sha256").update(body).digest("hex"), size: body.length }
}
function worker(version: string, blobs = new Map<string, Response>(), quota = 999, music = false, optional = new Map<string,Response>(), locks?:object) {
    const files = [entry("/index.html", version), entry("/atlas?v=" + version, "fixed")]
    if (music) files.push(...["a","b"].map(k=>({...entry("/"+k,k.repeat(10)),group:"music"})))
    const requested: string[] = []
    const states: string[] = []
    const store = (blobs:Map<string,Response>) => ({
        match: (k: string) => blobs.get(k)?.clone(),
        put: (k: string, r: Response) => blobs.set(k, r),
        keys: () => [...blobs.keys()].map((k) => new Request(origin + k)),
        delete: (r: Request) => blobs.delete(new URL(r.url).pathname),
    })
    const cache=store(blobs), songs=store(optional)
    const usage=async()=>{
        let bytes=0
        for(const response of [...blobs.values(),...optional.values()]) bytes+=(await response.clone().arrayBuffer()).byteLength
        return bytes
    }
    const messages:{id:string;state:string;owner:boolean}[]=[]
    const clients=["first","second"].map(id=>({id,postMessage:({state,owner}:{state:string;owner:boolean})=>{
        if(id==="first" && state) states.push(state)
        messages.push({id,state,owner})
    }}))
    const listeners = new Map<string, (event: object) => void>()
    const environment = {
        release: { version, files },
        crypto,
        URL,
        AbortController,
        Response,
        DOMException,
        self: {
            navigator: { locks, storage: { estimate: async () => ({ quota, usage: await usage() }) } },
            registration: { installing: false },
            clients: { matchAll: async () => clients },
            location: { origin },
            addEventListener: (k: string, f: (event: object) => void) => listeners.set(k, f),
        },
        caches: {
            open: (name:string) => name==="grimfight-music-v1"?songs:cache,
            delete: (name:string)=>{
                if(name!=="grimfight-music-v1" || !optional.size) return false
                optional.clear()
                return true
            },
        },
        fetch: async (request: string | Request) => {
            const url=typeof request==="string"?request:new URL(request.url).pathname
            requested.push(url)
            return new Response(files.find((f) => f.url === url)?.body)
        },
    }
    runInNewContext(readFileSync("src/pwa/worker.js", "utf8"), environment)
    function fire(type: string, path = "/", method = "GET") {
        let result: Promise<Response> | undefined
        const accept = (value: Promise<Response>) => {
            result = value
        }
        const request = new Request(new URL(path, origin), { method })
        if (type === "navigate") Object.defineProperty(request, "mode", { value: "navigate" })
        listeners.get(type === "navigate" ? "fetch" : type)!({ request, clientId:"second", waitUntil: accept, respondWith: accept })
        return result
    }
    function command(action:string) {
        let result: Promise<void> | undefined
        const data=action==="verify"?action:{kind:"grim-music",version,action}
        listeners.get("message")!({source:clients[0],data,waitUntil:(p:Promise<void>)=>{result=p}})
        return result
    }
    return { blobs, optional, songs, files, requested, fire, cache, states, command, messages, environment }
}
function gate() {
    let open!:()=>void
    const wait=new Promise<void>(resolve=>{open=resolve})
    return {open,wait}
}
it("keeps offline music when B restores A's missing file before A checks quota",async()=>{
    const scanned=gate(),resume=gate()
    const locks={request:(_name:string,work:()=>Promise<void>,available?:(lock:object)=>unknown)=>available?available({}):work()}
    const a=worker("a",new Map(),27,true,new Map(),locks)
    await a.fire("install")
    await a.command("download")
    expect(a.optional.size).toBe(2)
    a.blobs.delete("/_grimfight/"+a.files[1].hash)
    a.requested.length=0
    const storage=a.environment.self.navigator.storage
    const estimate=storage.estimate
    storage.estimate=async()=>{
        scanned.open()
        await resume.wait
        return estimate()
    }
    const verifying=a.command("verify")
    await scanned.wait
    const b=worker("b",a.blobs,27,true,a.optional,locks)
    await b.fire("install")
    expect(b.requested).toContain("/atlas?v=b")
    expect(a.optional.size).toBe(2)
    resume.open()
    await verifying
    expect(a.states.at(-1)).toBe("ready")
    await a.command("status")
    expect(a.states.at(-1)).toBe("ready")
    expect(a.requested).toEqual([])
})
it("refreshes free space under the lock before evicting music for a missing file",async()=>{
    let held=false
    const locks={async request(_name:string,work:()=>Promise<void>,available?:(lock:object)=>unknown){
        if(available) return available({})
        held=true
        try {await work()} finally {held=false}
    }}
    const a=worker("a",new Map(),26,true,new Map(),locks)
    await a.fire("install")
    await a.command("download")
    expect(a.optional.size).toBe(2)
    a.blobs.delete("/_grimfight/"+a.files[1].hash)
    const storage=a.environment.self.navigator.storage
    const estimate=storage.estimate
    storage.estimate=async()=>held?estimate():{quota:26,usage:26}
    await a.command("verify")
    expect(a.states.at(-1)).toBe("ready")
    expect(a.optional.size).toBe(2)
})
it("installs B while A is still fetching a missing file during verify",async()=>{
    const loading=gate(), resume=gate(), blocked=gate()
    let held=false
    const locks={
        async request(_name:string,work:()=>Promise<void>){
            if(held) {
                blocked.open()
                await resume.wait
            }
            held=true
            try {await work()} finally {held=false}
        },
    }
    const a=worker("a",new Map(),999,false,new Map(),locks)
    await a.fire("install")
    await a.fire("activate")
    a.blobs.delete("/_grimfight/"+a.files[0].hash)
    const fetch=a.environment.fetch
    a.environment.fetch=async request=>{
        loading.open()
        await resume.wait
        return fetch(request)
    }
    const checking=a.command("verify")
    await loading.wait
    const b=worker("b",a.blobs,999,false,a.optional,locks)
    const installing=b.fire("install")!
    try {
        await Promise.race([installing,blocked.wait])
        expect(b.states.at(-1)).toBe("complete")
        expect(b.requested).toEqual(["/index.html"])
    } finally {
        resume.open()
        await Promise.all([checking,installing])
    }
    expect(a.states.at(-1)).toBe("ready")
})
it.each([true,false])("prevents A from refilling reclaimed quota while B awaits the base (locks=%s)",async useLocks=>{
    const held=new Set<string>()
    type Callback=(lock:object|null)=>unknown
    const locks=useLocks?{
        async request(name:string,options:Callback|{ifAvailable:true},callback?:Callback){
            if(held.has(name)) {
                expect(options).toEqual({ifAvailable:true})
                return callback!(null)
            }
            held.add(name)
            try {return await (typeof options==="function"?options:callback!)({name})}
            finally {held.delete(name)}
        },
    }:undefined
    const a=worker("a",new Map(),27,true,new Map(),locks)
    await a.fire("install")
    await a.command("download")
    expect(a.optional.size).toBe(2)
    const b=worker("bb",a.blobs,27,true,a.optional,locks)
    const loading=gate(), resume=gate()
    const fetch=b.environment.fetch
    b.environment.fetch=async request=>{
        loading.open()
        await resume.wait
        return fetch(request)
    }
    const put=b.cache.put
    b.cache.put=(key,response)=>{
        if(a.optional.size) throw new DOMException("full","QuotaExceededError")
        return put(key,response)
    }
    a.environment.self.registration.installing=!useLocks
    const installing=b.fire("install")
    await loading.wait
    expect(a.optional.size).toBe(0)
    await a.command("download")
    expect(a.states.at(-1)).toBe("paused")
    expect(a.optional.size).toBe(0)
    resume.open()
    await installing
    expect(b.states.at(-1)).toBe("complete")
    a.environment.self.registration.installing=false
    await b.fire("activate")
    await b.command("download")
    expect(b.states.at(-1)).toBe("ready")
})
it("checks priority again before storing a music request started before the update",async()=>{
    const a=worker("a",new Map(),26,true)
    await a.fire("install")
    const loading=gate(),resume=gate()
    const fetch=a.environment.fetch
    a.environment.fetch=async request=>{
        loading.open()
        await resume.wait
        return fetch(request)
    }
    const downloading=a.command("download")
    await loading.wait
    a.environment.self.registration.installing=true
    resume.open()
    await downloading
    expect(a.optional.size).toBe(0)
    expect(a.states.at(-1)).toBe("paused")
    a.environment.self.registration.installing=false
    await a.command("download")
    expect(a.states.at(-1)).toBe("ready")
})
it("invalidates A's last cached read and checks again after B evicts the package",async()=>{
    const a=worker("a",new Map(),26,true)
    await a.fire("install")
    await a.command("download")
    a.states.length=0
    const reading=gate(),resume=gate()
    const match=a.songs.match
    let reads=0
    a.songs.match=key=>{
        const response=match(key)
        if(++reads===2 && response){
            const bytes=response.arrayBuffer.bind(response)
            response.arrayBuffer=async()=>{
                const body=await bytes()
                reading.open()
                await resume.wait
                return body
            }
        }
        return response
    }
    const checking=a.command("status")
    await reading.wait
    const b=worker("bb",a.blobs,26,true,a.optional)
    await b.fire("install")
    expect(a.optional.size).toBe(0)
    const rechecked=a.command("evicted")
    resume.open()
    await Promise.all([checking,rechecked])
    expect(reads).toBe(4)
    expect(a.states).toEqual(["idle"])
})
it("reclaims optional storage to install B while keeping A navigable",async()=>{
    const a=worker("a",new Map(),26,true)
    await a.fire("install")
    await a.command("download")
    expect(a.states.at(-1)).toBe("ready")
    const b=worker("bb",a.blobs,26,true,a.optional)
    await b.fire("install")
    expect(b.states.at(-1)).toBe("complete")
    expect(a.optional.size).toBe(0)
    expect(await (await a.fire("navigate"))?.text()).toBe("a")
    await b.fire("activate")
    expect(await (await b.fire("navigate"))?.text()).toBe("bb")
})
it("retries the verified base response when quota fails only at write time",async()=>{
    const a=worker("a",new Map(),999,true)
    await a.fire("install")
    await a.command("download")
    const b=worker("b",a.blobs,999,true,a.optional)
    const put=b.cache.put
    let refused=0
    b.cache.put=(key,response)=>{
        if(a.optional.size){
            refused++
            throw new DOMException("full","QuotaExceededError")
        }
        return put(key,response)
    }
    await b.fire("install")
    expect(refused).toBe(1)
    expect(b.requested).toEqual(["/index.html"])
    expect(await (await b.fire("navigate"))?.text()).toBe("b")
})
it("keeps optional music out of install, resumes verified files and rejects corruption",async()=>{
    const w=worker("a",new Map(),999,true)
    await w.fire("install")
    expect(w.requested).toHaveLength(2)
    const put=w.songs.put
    w.songs.put=(key,response)=>{
        const result=put(key,response)
        w.command("pause")
        return result
    }
    await Promise.all([w.command("download"),w.command("download")])
    expect(w.states.at(-1)).toBe("paused")
    expect(w.requested).not.toContain("/b")
    w.songs.put=put
    await w.command("download")
    expect(w.states.at(-1)).toBe("ready")
    expect(w.requested.filter(k=>k==="/a")).toHaveLength(1)
    w.optional.set("/_grimfight/"+w.files[2].hash,new Response("bad"))
    expect(await (await w.fire("fetch","/a"))?.text()).toBe(w.files[2].body)
    expect(w.messages.filter(m=>m.state==="failed" && m.owner).map(m=>m.id)).toEqual(["second"])
    await w.command("status")
    expect(w.states.at(-1)).toBe("paused")
    await w.command("download")
    expect(w.requested.filter(k=>k==="/a")).toHaveLength(3)
    expect(w.states.at(-1)).toBe("ready")
})
it("music quota cannot fail base installation",async()=>{
    const w=worker("a",new Map(),10,true)
    await w.fire("install")
    await w.command("download")
    expect(w.states.at(-1)).toBe("quota")
    expect(w.messages.filter(m=>m.state==="quota")).toEqual([
        {id:"first",state:"quota",owner:true},{id:"second",state:"quota",owner:false},
    ])
    expect(await (await w.fire("navigate"))?.text()).toBe("a")
})
it("serves verified network responses on write refusal but requires storage to finish installation", async () => {
    const a = worker("a")
    await a.fire("install")
    await a.fire("activate")
    a.blobs.clear()
    a.states.length = 0
    a.cache.put = () => { throw new DOMException("full", "QuotaExceededError") }
    expect(await (await a.fire("navigate"))?.text()).toBe("a")
    expect(await (await a.fire("fetch", "/atlas?v=a"))?.text()).toBe("fixed")
    expect(a.states).toEqual(["quota", "quota", "quota"])
    await expect(a.fire("install")).rejects.toMatchObject({ name: "QuotaExceededError" })
    expect(a.states).not.toContain("complete")
    a.files[1].body = "wrong"
    expect((await a.fire("fetch", "/atlas?v=a"))?.type).toBe("error")
    expect(await (await a.fire("navigate"))?.text()).toContain("Tentar novamente")
})
it("leaves private traffic alone and keeps A intact through failed B, reuse and activation", async () => {
    const a = worker("a")
    await a.fire("install")
    await a.fire("activate")
    for (const path of ["/adventure/signal", "/preview", "https://external.test/index.html", "/atlas?v=b", "/index.html?invite=1"])
        expect(a.fire("fetch", path)).toBeUndefined()
    expect(a.fire("fetch", "/index.html", "POST")).toBeUndefined()
    const b = worker("b", a.blobs)
    b.files[0].body = "x"
    await expect(b.fire("install")).rejects.toThrow()
    expect(await (await a.fire("fetch", "/index.html"))?.text()).toBe("a")
    b.files[0].body = "b"
    await b.fire("install")
    for (const path of ["/?origem=link", "/index.html?origem=link#aventura=abc"]) {
        expect(await (await a.fire("navigate", path))?.text()).toBe("a")
    }
    for (const path of ["/preview?x=1", "/adventure/signal?x=1", "/other", "/atlas?v=a"]) expect(a.fire("navigate", path)).toBeUndefined()
    expect(b.requested).toEqual(["/index.html", "/index.html"])
    expect(b.blobs.size).toBe(3)
    await b.fire("activate")
    expect(await (await b.fire("navigate", "/?origem=link"))?.text()).toBe("b")
    expect(b.blobs.size).toBe(2)
    b.blobs.clear()
    expect(await (await b.fire("fetch", "/index.html"))?.text()).toBe("b")
    await expect(worker("c", undefined, 1).fire("install")).rejects.toMatchObject({ name: "QuotaExceededError" })
})
