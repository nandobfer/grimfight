import { gameStorage } from "../../../platform/gameStorage"
import { music, type Track } from "./MusicCatalog"
import { adventureCatalog } from "./AdventureMusicCatalog"
import { ThematicMusicState } from "./ThematicMusicState"

const storageKey = "grimfight:tower-music:v1"
type Position = { seconds:number; master:string }

export class TowerMusicState {
    readonly region=new ThematicMusicState()
    private positions:Partial<Record<Track,Position>> = {}
    private next:"tower"|"steel" = "tower"
    constructor(readonly runId:string) {
        try {
            const data = JSON.parse(gameStorage().getItem(storageKey) ?? "null")
            if (!runId || data?.runId !== runId) return
            if (data.next==="steel") this.next="steel"
            this.region.restore(data.region)
            for (const key of Object.keys(music) as Track[]) {
                const entry = data.positions?.[key]
                if (entry?.master === music[key].master) this.remember(key,entry.seconds)
            }
        } catch { /* Storage is optional. */ }
    }
    combat(boss?:string):Track { return boss ? adventureCatalog.boss(boss,"lastStand") : this.next }
    played(key:Track) {
        if (key===this.next) this.next=key==="tower"?"steel":"tower"
    }
    cursor(key:Track) { return this.positions[key]?.seconds ?? 0 }
    remember(key:Track,seconds:number) {
        const score=music[key]
        if (key==="ascent" || key==="breath" || !Number.isFinite(seconds) ||
            seconds<0 || seconds>=score.frames/score.rate) return
        this.positions[key]={seconds,master:score.master}
    }
    save() {
        try {
            gameStorage().setItem(storageKey,JSON.stringify({runId:this.runId,next:this.next,positions:this.positions,region:this.region.snapshot()}))
        } catch { /* Preserve the in-memory cursors on quota errors. */ }
    }
}
