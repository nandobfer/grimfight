import { versionRuntimeAsset } from "../../creature/visual/runtimeAssetUrl"
import type { Block } from "./MusicCatalog"
import { adventureCatalog, verifyMusicBlock } from "./AdventureMusicCatalog"

export class MusicLoader {
    private readonly entries = new Map<string, { buffer:AudioBuffer; offset:number }>()
    private preparing = new Map<string,{job:AbortController;done:Promise<void>}>()
    prepare(block:Block) {
        if (this.entries.has(block.file) || this.preparing.has(block.file)) return
        const job = new AbortController()
        const done=this.load(block,job.signal).then(entry=>{
            if (!job.signal.aborted) this.entries.set(block.file,entry)
        }).catch(()=>{}).finally(()=>{
            if (this.preparing.get(block.file)?.job===job) this.preparing.delete(block.file)
        })
        this.preparing.set(block.file,{job,done})
    }
    discard(block:Block) {
        this.preparing.get(block.file)?.job.abort()
        this.preparing.delete(block.file)
        this.entries.delete(block.file)
    }
    ready(block:Block) { return this.entries.get(block.file) }
    dispose() {
        this.clear()
        for (const {job} of this.preparing.values()) job.abort()
        this.preparing.clear()
        this.entries.clear()
    }
    private warm?: {file:string; job:Promise<ArrayBuffer | undefined>; cancel:AbortController}
    constructor(private ctx: AudioContext) {}

    anticipate(block: Block) {
        if (this.warm?.file === block.file) return
        this.clear()
        const cancel = new AbortController()
        this.warm = {file:block.file,cancel,job:this.read(block,cancel.signal).catch(()=>undefined)}
    }
    clear() {
        this.warm?.cancel.abort()
        this.warm = undefined
    }
    private async read(block: Block, signal: AbortSignal) {
        const local = adventureCatalog.file(block.file)
        if (local && !globalThis.crypto?.subtle) throw Error("cache")
        const response = local ? new Response(local) : await fetch(versionRuntimeAsset(`assets/${block.file}`), { signal })
        if (!response.ok) throw Error("load")
        const bytes = await response.arrayBuffer()
        if (bytes.byteLength !== block.bytes) throw Error("cache")
        if (globalThis.crypto?.subtle && !await verifyMusicBlock(bytes,block.hash)) throw Error("cache")
        return bytes
    }
    async load(block: Block, signal: AbortSignal) {
        const pending=this.preparing.get(block.file)
        if(pending){
            await pending.done
            signal.throwIfAborted()
            const prepared=this.ready(block)
            if(prepared) return prepared
        }
        const warm = this.warm?.file === block.file ? this.warm : undefined
        let bytes: ArrayBuffer | undefined
        if (warm) {
            this.warm = undefined
            const cancel = () => warm.cancel.abort()
            signal.addEventListener("abort",cancel,{once:true})
            try { bytes = await warm.job } finally { signal.removeEventListener("abort",cancel) }
        }
        signal.throwIfAborted()
        bytes ??= await this.read(block,signal)
        signal.throwIfAborted()
        const buffer = await this.ctx.decodeAudioData(bytes).catch(() => { throw Error("decode") })
        signal.throwIfAborted()
        // Some decoders retain whole MPEG frames instead of applying the LAME
        // gapless tag. Account for encoder delay + synthesis filter latency.
        const frames = block.frames + 2 * block.pad
        const decoded = buffer.duration * 44100
        const delay = 576 + 529
        const raw = Math.ceil((frames + delay) / 1152) * 1152
        if (Math.abs(decoded - frames) < 4) return { buffer, offset: block.pad / 44100 }
        for (const header of [0, 1152]) {
            if (Math.abs(decoded - raw - header) < 4)
                return { buffer, offset: (block.pad + delay + header) / 44100 }
        }
        throw Error("decode")
    }
}
