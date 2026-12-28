import type { DungeonTheme } from "../Adventure/Dungeon/DungeonThemeRegistry"
import { bossMusic, bossThemes, music, type Track } from "./MusicCatalog"

const exploration: Partial<Record<DungeonTheme,Track>> = {"dark-dungeon":"steps"}

// A private audition reads local files selected by the owner. No URL or persistent cache.
export class AdventureMusicCatalog {
    private privatePaths = new Set(music.steps.chunks.map(b=>b.file))
    private files = new Map<string,File>()
    attach(files:File[]) {
        const byName = new Map(files.map(f=>[f.name,f]))
        const next = new Map<string,File>()
        for (const block of music.steps.chunks) {
            const file = byName.get(block.file.split("/").pop()!)
            if (!file || file.size !== block.bytes) return false
            next.set(block.file,file)
        }
        this.files = next
        return true
    }
    clear() { this.files.clear() }
    file(path:string) {
        const file=this.files.get(path)
        if (!music.steps.distributable && this.privatePaths.has(path) && !file) throw Error("cache")
        return file
    }
    explore(theme:DungeonTheme) {
        const track = exploration[theme]
        return track && (music[track].distributable || this.files.size) ? track : undefined
    }
    boss(species:string) { return bossMusic(species,bossThemes,"flight") }
}
export const adventureCatalog = new AdventureMusicCatalog()
