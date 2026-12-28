import type { Game } from "../../scenes/Game"
import type { Creature } from "../../creature/Creature"
import type { Point } from "./AudioCatalog"
import { iceOwners } from "./IceLightningSounds"
import { occurrenceId } from "./CombatAudio"

export type IceLoop = "iceShell"|"blizzardWind"|"renoHold"|"frostReady"|"novaWave"|"frostVeil"
export type IceFrame = { key: IceLoop; id: number; actor: number; x: number; y: number; progress: number }
type Source = { key: IceLoop; actor: Creature; point: Point; progress: () => number }
const active = new WeakMap<Game,Map<number,Source>>()

/** Effects can be restored before the director is installed. Their own lifetime releases them. */
export function sustain(actor: Creature, key: IceLoop, point: Point = actor, progress = () => 0) {
    const scene = actor.scene
    if(!scene) return () => {}
    const id = occurrenceId({})
    const sources = active.get(scene) ?? new Map<number,Source>()
    active.set(scene,sources)
    sources.set(id,{key,actor,point,progress})
    scene.audioDirector?.ice?.sync()
    return () => {
        sources.delete(id)
        scene.audioDirector?.ice?.remove(id)
    }
}

export class IceLightningAudio {
    private remote = new Map<number,Source>()
    private live = new Set<number>()
    constructor(private scene: Game) {}

    capture(actors: Creature[]) {
        const result: IceFrame[] = []
        active.get(this.scene)?.forEach(({actor,key,point,progress},id) => {
            const index = actors.indexOf(actor)
            if(index >= 0 && actor.visible && this.scene.audioDirector?.canHear(actor,point))
                result.push({key,id,actor:index,x:point.x,y:point.y,progress:progress()})
        })
        return result
    }
    apply(frames: IceFrame[], actors: Creature[], observed: ReadonlySet<Creature>) {
        const previousFrame=this.remote
        this.remote=new Map()
        if(Array.isArray(frames)) for(const f of frames){
            if(!f || !Number.isSafeInteger(f.id) || f.id<=0 || !Number.isSafeInteger(f.actor) ||
                ![f.x,f.y,f.progress].every(Number.isFinite) || Math.max(Math.abs(f.x),Math.abs(f.y))>1e5 ||
                f.progress<0 || f.progress>1 || !["iceShell","blizzardWind","renoHold","frostReady","novaWave","frostVeil"].includes(f.key)) continue
            const actor=actors[f.actor]
            if(!actor?.visible || !observed.has(actor) || (f.key!=="iceShell" && iceOwners[f.key]!==actor.name)) continue
            const previous=previousFrame.get(f.id)??this.remote.get(f.id)
            if(previous && (previous.actor!==actor || previous.key!==f.key)) continue
            const point=previous?.point??{x:f.x,y:f.y}
            point.x=f.x
            point.y=f.y
            this.remote.set(f.id,{key:f.key,actor,point,progress:()=>f.progress})
        }
        this.sync()
    }
    remove(id:number) {
        if(this.live.delete(id)) this.scene.audioDirector?.stopPersistent(`ice:${id}`)
    }
    clear() {
        for(const id of this.live) this.remove(id)
        this.remote.clear()
        active.delete(this.scene)
    }
    sync() {
        const d=this.scene.audioDirector
        if(!d) return
        const sources=this.scene.isAdventureReplica ? this.remote : active.get(this.scene)
        for(const id of this.live) if(!sources?.has(id)) this.remove(id)
        sources?.forEach(({actor,key,point,progress},id)=>{
            if(!d.canHear(actor,point) || (this.scene.isAdventureReplica && !actor.visible)) return this.remove(id)
            const token=`ice:${id}`
            if(!this.live.has(id)){
                this.live.add(id)
                d.startPersistent(token,key,point)
            }
            const p=progress()
            const gain=key==="novaWave" ? .45+Math.sin(p*Math.PI)*.65 :
                key==="frostVeil" ? Math.min(1,(1-p)*4) : key==="frostReady" ? .25+.75*p : 1
            d.movePersistent(token,point,gain)
        })
    }
}
