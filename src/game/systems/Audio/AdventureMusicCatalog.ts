import type { DungeonTheme } from "../Adventure/Dungeon/DungeonThemeRegistry"
import { bossMusic, bossThemes, music, s25, themeTracks, type Track } from "./MusicCatalog"

export const exploration: Partial<Record<DungeonTheme,readonly Track[]>> = {
    "dark-dungeon":["steps"],"forgotten-forest":["grove"],"frozen-cathedral":["snow"],
    necropolis:["sepulchre","condemned"],"abyssal-void":["drowned"],
    "infernal-throne":["throne"],"celestial-temple":["mages"],"dragons-lair":["depths"],
}
export const privateTracks = (["steps",...themeTracks,...s25] as Track[]).filter(key=>!music[key].distributable)

export async function verifyMusicBlock(bytes:ArrayBuffer,hash:string) {
    if(!globalThis.crypto?.subtle) return false
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))
    return Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("")===hash
}

// A private audition reads local files selected by the owner. No URL or persistent cache.
export class AdventureMusicCatalog {
    private privatePaths = new Set(privateTracks.flatMap(k=>music[k].chunks.map(b=>b.file)))
    private files = new Map<string,File>()
    private generation=0
    private listeners=new Set<()=>void>()
    onAttach(listener:()=>void){
        this.listeners.add(listener)
        return ()=>{this.listeners.delete(listener)}
    }
    async verify(files:File[],signal:AbortSignal){
        const generation=this.generation
        if(globalThis.isSecureContext===false || !globalThis.crypto?.subtle || !files.length) return false
        const blocks=new Map(privateTracks.flatMap(key=>music[key].chunks.map(b=>[b.file.split("/").pop()!,b] as const)))
        try {
            for(const file of files){
                const block=blocks.get(file.name)
                if(!block || file.size!==block.bytes || signal.aborted) return false
                if(!await verifyMusicBlock(await file.arrayBuffer(),block.hash)) return false
            }
            return !signal.aborted && generation===this.generation && this.attach(files)
        }catch{return false}
    }
    attach(files:File[]) {
        const byName = new Map(files.map(f=>[f.name,f]))
        if(!files.length || byName.size!==files.length) return false
        const next = new Map(this.files)
        for(const key of privateTracks){
            const chunks=music[key].chunks
            if(!chunks.some(b=>byName.has(b.file.split("/").pop()!))) continue
            for (const block of chunks) {
                const name=block.file.split("/").pop()!
                const file = byName.get(name)
                if (!file || file.size !== block.bytes) return false
                next.set(block.file,file)
                byName.delete(name)
            }
        }
        if(byName.size) return false
        this.files = next
        for(const listener of this.listeners)listener()
        return true
    }
    clear() { this.generation++; this.files.clear() }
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
