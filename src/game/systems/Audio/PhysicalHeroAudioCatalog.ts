import type { SoundDefinition } from "./AudioCatalog.ts"

export const physicalPack = "tecnicas-fisicas-08"
// The basic attack supplies the wind-up unless the technique has its own.
export const techniques = {
    mordred: ["Shadow Step · Teletransporte", "knife"],
    grok: ["Berserker · Fúria", "axe"],
    rukia: ["Frozen Blades · Investidas", "knife"],
    clover: ["Dark Cleave · Lâmina perfurante", "sword"],
    iago: ["Steel Tempest · Tornado", "katana"],
    vania: ["Silver Bolt · Disparo prateado", "crossbow"],
    chichi: ["Ki Clone · Clone de ki", "fist"],
} as const
type Hero = keyof typeof techniques
type Phase = "signature" | "arrival" | "contact" | "wall" | "motion" | "sustain" | "prepare" | "release" | "end"
const chart = {
    shadowOut:["mordred","signature","Desaparecimento",.37],
    shadowIn:["mordred","arrival","Chegada",.42],
    shadowCut:["mordred","contact","Punhal",.31],
    rageStart:["grok","signature","Madeira sob tensão",.67],
    rageHeart:["grok","sustain","Pulsação",1.8],
    frostChain:["rukia","signature","Lâminas gêmeas",.43],
    frostRush:["rukia","motion","Investida",.46],
    frostReturn:["rukia","motion","Retorno",.5],
    rukiaCut:["rukia","contact","Corte gelado",.28],
    cleaveCast:["clover","signature","Espadão",.59],
    cleaveWave:["clover","motion","Onda",1.1],
    cleaveCut:["clover","contact","Perfuração",.36],
    cleaveBreak:["clover","wall","Ruptura na parede",.6],
    tempestCast:["iago","signature","Aço e vento",.48],
    tempestWind:["iago","motion","Vórtice",1.8],
    tempestCut:["iago","contact","Rajada",.33],
    silverShot:["vania","signature","Besta de prata",.52],
    silverFlight:["vania","motion","Voo do virote",.8],
    silverHit:["vania","contact","Prata no alvo",.48],
    silverWall:["vania","wall","Prata na pedra",.52],
    kiSpawn:["chichi","signature","Folhas · chegada",.61],
    kiGuard:["chichi","release","Proteção",.48],
    kiDash:["chichi","motion","Ofensiva · avanço",.58],
    kiGather:["chichi","prepare","Ofensiva · preparar orbe",.82],
    kiLaunch:["chichi","release","Ki Orb · soltura",.37],
    kiFlight:["chichi","motion","Ki Orb · viagem",.71],
    kiHit:["chichi","contact","Ki Orb · impacto",.43],
    kiMist:["chichi","sustain","Cura · Renewing Mist",2.2],
    kiLeaves:["chichi","end","Folhas · dissolução",.75],
} as const satisfies Record<string,readonly [Hero,Phase,string,number]>
export type PhysicalCue = keyof typeof chart
export const physicalKeys = Object.keys(chart) as PhysicalCue[]
const modes=["Torre","Aventura solo","companheiro","cooperativo"] as const
const phases:readonly Phase[]=["prepare","signature","release","motion","arrival","contact","wall","sustain","end"]
export const physicalCoverage=(Object.keys(techniques) as Hero[]).map(hero=>{
    const [ability,weapon]=techniques[hero]
    const keys=physicalKeys.filter(key=>chart[key][0]===hero)
    return {hero,ability,weapon,modes,interruption:"cancelamento silencioso",
        phases:phases.map(phase=>{
            const cues=keys.filter(key=>chart[key][1]===phase)
            return {phase,cues,description:cues.length?cues.join(", "):phase==="prepare"?"sem preparo próprio · S02":"sem sinal próprio"}
        })}
})
export function technique(key:string) {
    if (!Object.prototype.hasOwnProperty.call(chart,key)) return
    const [hero,phase] = chart[key as PhysicalCue]
    return {hero,phase}
}
export const physicalSounds = Object.fromEntries(physicalKeys.map(key=>{
    const [hero,phase,name,duration]=chart[key]
    const loop=phase==="motion" || phase==="sustain" || phase==="prepare"
    return [key,{
        pack:physicalPack,title:`${hero} · ${techniques[hero][0]} · ${name}`,duration,
        ...(loop && {loopMargin:.1}),
        spatial:true,channel:"combat",impact:0,priority:loop?4:phase==="signature"?2:3,limit:loop?2:3,
        groupMs:phase==="contact"?75:45,gain:loop?.29:.72,mode:loop?"persistent":"instant",
        files:["a","b","c"].map(v=>`audio/${physicalPack}/${key}-${v}.mp3`),
    } satisfies SoundDefinition]
})) as Record<PhysicalCue,SoundDefinition>
