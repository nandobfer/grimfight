import type {Creature} from "../../Creature"
import type {Character} from "../../character/Character"

export const passive = ["grok","statikk","vania","frank","reno","freud","rokmora","ragnaros","dranho","iago","remulo"]
// These abilities depend on a separate royal guard or a persistent evolution state.
export const attributesOnly = ["serginho","filomena"]
export const active = [
    "laherce","megumin","jadis","banguela","clover","lucio","nala","maricuri","ymir","uriel",
    "mordred","dracula","rukia","fandral","cassio","arthas","silvia","melo","jacrost","melisandre",
    "saulo","yue","robilton","neryssa","maximus","edno","luna","helyna","lalatina","chichi","zairon",
    "silvano","abel","godric","kirido","lizwan","antonio","bolor","rodolfo","sorita",
]
export const fraction=(roll:number)=>roll===20?1:roll>=16?.5:roll>=11?.3:roll>=6?.2:.1
export type Memory={
    id:string; name:string; visual:string; placement:ReturnType<Creature["getPlacement"]>
    roll:number; hp:number; ad:number; ap:number; casts:number
    armed?:boolean; dual?:number
    form?:{remaining:number;ad:number;hp:number;crit:number}
    spores?:{target:string;count:number}[]
}
export function hasActive(m:Pick<Memory,"name"|"placement">){
    return active.includes(m.name)&&!(m.name==="luna"&&m.placement==="middle")
}
export const replayFields:Record<string,readonly string[]>={
    jadis:["storms"],rodolfo:["nukes"],luna:["lunarShield","eclipseShields"],
    cassio:["ranged"],nala:["ranged"],robilton:["ranged"],maricuri:["ranged"],
    silvia:["chains"],neryssa:["tides"],jacrost:["storm"],uriel:["solar"],
    antonio:["brood"],chichi:["orbs"],banguela:["orbs"],edno:["aegis"],saulo:["gas"],
    ymir:["waves","novaCast"],yue:["ray"],maximus:["legion"],fandral:["slash","step"],
    dracula:["empowered","step"],rukia:["step"],arthas:["frost","follow","casts"],
}
export class GeneticMemory{
    entries:Memory[]=[]
    cursor=0
    limit=0
    wait=0
    get busy(){return this.limit>0}
    phase(executing:boolean){
        if(!this.busy)return "Inativa"
        if(executing)return "Executando"
        if(!this.cursor)return this.wait?"Preparação":"Pronta"
        if(!this.entries.slice(this.cursor,this.limit).some(hasActive))return "Finalização"
        return this.wait?"Intervalo":"Pronta"
    }
    get current(){return this.busy?this.entries[this.cursor-1]:undefined}
    remember(owner:Pick<Character,"rollDestiny">,m:Memory){
        if(this.entries.some(e=>e.id===m.id))return false
        m.roll=owner.rollDestiny(20)
        const ratio=fraction(m.roll)
        m.hp*=ratio;m.ad*=ratio;m.ap*=ratio
        this.entries.push(m)
        return true
    }
    begin(){
        if(this.busy)return false
        this.cursor=0
        this.limit=this.entries.some(hasActive)?this.entries.length:0
        this.wait=350
        return true
    }
    advance(dt:number,blocked:boolean){
        if(!this.busy)return
        this.wait=Math.max(0,this.wait-dt)
        if(this.wait || blocked)return
        while(this.cursor<this.limit){
            const m=this.entries[this.cursor++]
            if(hasActive(m)){this.wait=600;return m}
        }
        this.stop()
    }
    stop(){this.cursor=this.limit=this.wait=0}
    snapshot(){
        return {entries:structuredClone(this.entries),cursor:this.cursor,limit:this.limit,wait:this.wait}
    }
}
export function validMemory(s:ReturnType<GeneticMemory["snapshot"]>){
    return !!s && Array.isArray(s.entries) && Number.isInteger(s.cursor)&&Number.isInteger(s.limit)&&
        s.cursor>=0&&s.cursor<=s.limit&&s.limit<=s.entries.length&&Number.isFinite(s.wait)&&s.wait>=0&&s.wait<=600&&
        s.entries.every(m=>m && typeof m.id==="string"&&typeof m.visual==="string"&&[...active,...passive,...attributesOnly].includes(m.name)&&
            (m.placement===null||["front","middle","back"].includes(m.placement))&&
            (m.armed===undefined||(["abel","dracula"].includes(m.name)&&typeof m.armed==="boolean"))&&
            (m.dual===undefined||m.name==="kirido")&&
            (m.form===undefined||(m.name==="helyna"&&m.form&&[m.form.remaining,m.form.ad,m.form.hp,m.form.crit].every(n=>Number.isFinite(n)&&n>=0)))&&
            (m.spores===undefined||(m.name==="bolor"&&Array.isArray(m.spores)&&m.spores.every(e=>e&&typeof e.target==="string"&&Number.isInteger(e.count)&&e.count>0)))&&
            Number.isInteger(m.roll)&&m.roll>=1&&m.roll<=20&&[m.hp,m.ad,m.ap,m.casts,m.dual??0].every(n=>Number.isFinite(n)&&n>=0))&&
        new Set(s.entries.map(m=>m.id)).size===s.entries.length
}
