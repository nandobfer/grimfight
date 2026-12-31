import type { SoundDefinition } from "./AudioCatalog.ts"

export const poisonPack = "veneno-alquimia-07"
export const poisonCoverage = {
    bolor: ["Colheita Macabra", "marreta; implantação; eclosão coletiva; cura"],
    lizwan: ["Deadly Poison · Veneno Catalisador", "faca S02; aplicação; catálise instantânea; pulsos silenciosos"],
    saulo: ["Poison Gas · Rastro venenoso · Toxic Overdrive", "sem ataque; escape; rastro até a última nuvem; pressão na ativação"],
    lucio: ["Poison Bubble · Bolha · Poison Nova · Nova venenosa", "preparo S02; lançamento e voo; expansão coletiva; ruptura; expiração silenciosa"],
    nala: ["Serpent Volley · Salva de serpentes", "arco S02; soltura; perseguição até a última serpente; mordida; pulsos silenciosos"],
    maricuri: ["Acid Flask · Frasco ácido · Alchemical Detonation · Detonação alquímica", "preparo S02; lançamento e voo; armamento até ruptura ou cancelamento; gás"],
    antonio: ["Enxame Devorador", "mordida S02; implantação; incubação silenciosa; eclosão; marcha suspensa na morte"],
}
function cue(owner:keyof typeof poisonCoverage, key:string, label:string, duration:number, gain:number, role:"cast"|"detail"|"loop"|"contact"="detail") {
    const pack=owner==="bolor"?"bolor-263":poisonPack
    const loop=role==="loop"
    return {
        owner, role, pack, channel:"combat", spatial:true, duration, gain,
        title:`${owner[0].toUpperCase()+owner.slice(1)} · ${poisonCoverage[owner][0]} · ${label}`,
        priority:loop?5:role==="cast"?2:3, groupMs:role==="cast"?0:85, limit:loop?3:2,
        impact:0, mode:loop?"persistent":"instant",
        files:["a","b","c"].map(v=>`audio/${pack}/${key}-${v}.mp3`),
    } satisfies SoundDefinition & {owner:string;role:string}
}
export const poisonSounds = {
    sporePlant:cue("bolor","sporePlant","Esporo",.24,.29),
    sporeHarvest:cue("bolor","sporeHarvest","Eclosão",.85,.82,"cast"),
    sporeHeal:cue("bolor","sporeHeal","Micélio",.52,.44),
    venom:cue("lizwan","venom","Aplicação",.35,.36),
    catalysis:cue("lizwan","catalysis","Catálise",.78,.78,"cast"),
    escapeGas:cue("saulo","escapeGas","Escape",.44,.42),
    trailGas:cue("saulo","trailGas","Rastro",2.8,.24,"loop"),
    overdrive:cue("saulo","overdrive","Pressurização",.92,.72,"cast"),
    bubbleShot:cue("lucio","bubbleShot","Lançamento",.58,.57),
    bubblePop:cue("lucio","bubblePop","Ruptura",.44,.56,"contact"),
    novaCast:cue("lucio","novaCast","Expansão",.88,.74,"cast"),
    novaFlow:cue("lucio","novaFlow","Voo",2.4,.22,"loop"),
    snakeCast:cue("nala","snakeCast","Soltura",.69,.74,"cast"),
    snakeFlow:cue("nala","snakeFlow","Perseguição",2.2,.23,"loop"),
    snakeBite:cue("nala","snakeBite","Mordida",.46,.62,"contact"),
    flaskShot:cue("maricuri","flaskShot","Pequeno · lançamento",.47,.6),
    flaskPrime:cue("maricuri","flaskPrime","Pequeno · armamento",.36,.4),
    flaskBurst:cue("maricuri","flaskBurst","Pequeno · detonação",.69,.61),
    alchemyShot:cue("maricuri","alchemyShot","Grande · lançamento",.59,.78,"cast"),
    alchemyPrime:cue("maricuri","alchemyPrime","Grande · armamento",.48,.54),
    alchemyBurst:cue("maricuri","alchemyBurst","Grande · detonação",1.02,.82),
    acidGas:cue("maricuri","acidGas","Efervescência",2.6,.22,"loop"),
    eggPlant:cue("antonio","eggPlant","Implantação",.31,.37),
    hatch:cue("antonio","hatch","Eclosão",.72,.74,"cast"),
    swarm:cue("antonio","swarm","Marcha",2.4,.29,"loop"),
}
export type PoisonCue=keyof typeof poisonSounds
export const isPoison=(key:string):key is PoisonCue=>Object.prototype.hasOwnProperty.call(poisonSounds,key)
