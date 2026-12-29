import type { DungeonTheme } from "../Adventure/Dungeon/DungeonThemeRegistry"
import { bossMusic, bossThemes, music, s25, type Track } from "./MusicCatalog"

const exploration: Partial<Record<DungeonTheme,readonly Track[]>> = {
    "dark-dungeon":["steps"],necropolis:["sepulchre","condemned"],"abyssal-void":["drowned"]
}
export const privateTracks = (["steps",...s25] as Track[]).filter(k=>!music[k].distributable)
const privateBlocks=privateTracks.flatMap(key=>music[key].chunks)
const byFilename=new Map(privateBlocks.map(b=>[b.file.slice(6),b]))

export async function verifyMusicBlock(bytes:ArrayBuffer,hash:string) {
    if(!globalThis.crypto?.subtle) return false
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))
    return Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("")===hash
}

// A private audition reads local files selected by the owner. No URL or persistent cache.
export class AdventureMusicCatalog {
    private privatePaths = new Set(privateBlocks.map(b=>b.file))
    private files = new Map<string,File>()
    async audition(files:File[],signal:AbortSignal) {
        try {
            for(const file of files){
                const b=byFilename.get(file.name)
                if(signal.aborted || !b || file.size!==b.bytes || !await verifyMusicBlock(await file.arrayBuffer(),b.hash)) return false
            }
            return !signal.aborted && this.attach(files)
        } catch { return false }
    }
    attach(files:File[]) {
        const byName = new Map(files.map(f=>[f.name,f]))
        if (!files.length || byName.size!==files.length) return false
        const next = new Map<string,File>()
        for (const key of privateTracks) {
            const blocks=music[key].chunks
            if (!blocks.some(b=>byName.has(b.file.slice(6)))) continue
            for (const block of blocks) {
                const file = byName.get(block.file.slice(6))
                if (!file || file.size !== block.bytes) return false
                next.set(block.file,file)
            }
        }
        if(next.size!==files.length) return false
        for(const [path,file] of next) this.files.set(path,file)
        return true
    }
    clear() { this.files.clear() }
    file(path:string) {
        const file=this.files.get(path)
        if (this.privatePaths.has(path) && !file) throw Error("cache")
        return file
    }
    available(key:Track) {
        return music[key].distributable || this.files.has(music[key].chunks[0].file)
    }
    explore(theme:DungeonTheme,preferred?:Track) {
        const options=exploration[theme]
        if(!options) return
        if(preferred && options.includes(preferred) && this.available(preferred)) return preferred
        for(const key of options) if(this.available(key)) return key
    }
    boss(species:string,fallback:Track="flight") {
        const key=bossMusic(species,bossThemes,fallback)
        return this.available(key)?key:fallback
    }
}
export const adventureCatalog = new AdventureMusicCatalog()
