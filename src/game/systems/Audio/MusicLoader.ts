import { versionRuntimeAsset } from "../../creature/visual/runtimeAssetUrl"
import type { Block } from "./MusicCatalog"

export class MusicLoader {
    constructor(private ctx: AudioContext) {}

    async load(block: Block, signal: AbortSignal) {
        const response = await fetch(versionRuntimeAsset(`assets/${block.file}`), { signal })
        if (!response.ok) throw Error("load")
        const bytes = await response.arrayBuffer()
        if (bytes.byteLength !== block.bytes) throw Error("cache")
        if (globalThis.crypto?.subtle) {
            const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
            if (Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") !== block.hash) throw Error("cache")
        }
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
