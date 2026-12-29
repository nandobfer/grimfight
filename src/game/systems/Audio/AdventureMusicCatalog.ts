import type { DungeonTheme } from "../Adventure/Dungeon/DungeonThemeRegistry"
import { bossMusic, bossThemes, localTracks, music, thematicAreas, type Track } from "./MusicCatalog"

const exploration: Partial<Record<DungeonTheme,Track>> = {"dark-dungeon":"steps"}

// A private audition reads local files selected by the owner. No URL or persistent cache.
export class AdventureMusicCatalog {
    private privatePaths = new Set(localTracks.flatMap(k=>music[k].chunks.map(b=>b.file)))
    private files = new Map<string,File>()
    private epoch=0
    private listeners=new Set<()=>void>()
    onAttach(listener:()=>void){
        this.listeners.add(listener)
        return ()=>{this.listeners.delete(listener)}
    }
    async attach(files:File[]) {
        const epoch=++this.epoch
        const byName = new Map(files.map(f=>[f.name,f]))
        if(!files.length || files.length!==byName.size) return false
        const next = new Map<string,File>()
        for(const key of localTracks){
            const chunks=music[key].chunks
            if(!chunks.some(b=>byName.has(b.file.split("/").pop()!))) continue
            for (const block of chunks) {
                const file = byName.get(block.file.split("/").pop()!)
                if (!file || file.size !== block.bytes) return false
                try {
                    const bytes=await file.arrayBuffer()
                    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))
                    if(epoch!==this.epoch || Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==block.hash)return false
                } catch { return false }
                next.set(block.file,file)
            }
        }
        if(next.size!==files.length) return false
        for(const [path,file] of next) this.files.set(path,file)
        for(const listener of this.listeners)listener()
        return true
    }
    available(key:Track) {
        return music[key].distributable || this.files.has(music[key].chunks[0].file)
    }
    clear() { this.epoch++; this.files.clear() }
    file(path:string) {
        const file=this.files.get(path)
        if (this.privatePaths.has(path) && !file) throw Error("cache")
        return file
    }
    explore(theme:DungeonTheme) {
        const track = thematicAreas.get(theme) ?? exploration[theme]
        return track && this.available(track) ? track : undefined
    }
    boss(species:string):Track {
        const track=bossMusic(species,bossThemes,"flight")
        return this.available(track)?track:"flight"
    }
}
export const adventureCatalog = new AdventureMusicCatalog()
