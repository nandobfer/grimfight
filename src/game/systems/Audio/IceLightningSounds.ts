import type { SoundDefinition } from "./AudioCatalog.ts"

export const icePack = "gelo-eletricidade-05"
export const skillMetrics = ["skill_played","skill_dropped","skill_jump_duplicate","skill_break_duplicate","skill_jump_blocked","skill_break_blocked"] as const
function sound(key: string, title: string, duration: number, gain: number, loop = false, priority = 2): SoundDefinition {
    return {
        pack: icePack, title, duration, gain, priority, channel: "combat", spatial: true,
        mode: loop ? "persistent" : "instant", impact: 0, limit: loop ? 2 : 3, groupMs: 65,
        files: ["a","b","c"].map(v => `audio/${icePack}/${key}-${v}.mp3`),
    }
}
export const iceSounds = {
    iceShell: sound("shell","Gelo · prisão sustentada",1.6,.095,true,4),
    jadisShard: sound("shard","Jadis · IceShard · voo",.41,.46),
    blizzardStart: sound("storm","Jadis · Blizzard · formação",.69,.65),
    blizzardWind: sound("wind","Jadis · Blizzard · vento",2.2,.31,true,3),
    thawWind: sound("thaw","Jadis · Blizzard · dissipação",.55,.31,false,4),
    sparkJump: sound("jump","Statikk · Gnu's Rage · salto",.22,.47,false,3),
    renoShot: sound("bow","Reno · arco de gelo",.38,.48),
    renoDraw: sound("draw","Reno · Frozen Fingers · preparação",.47,.48),
    renoHold: sound("hold","Reno · Frozen Fingers · carga",1.2,.14,true,4),
    renoLance: sound("lance","Reno · Frozen Fingers · lança",.69,.78),
    pierceIce: sound("pierce","Reno · perfuração",.35,.49),
    frostCut: sound("cut","Arthas · Frost Strike · corte",.41,.65),
    frostReady: sound("ready","Arthas · preparação do retorno",.52,.19,true,4),
    frostWide: sound("wide","Arthas · Frost Strike · varredura",.73,.74),
    frostContact: sound("steel","Arthas · contato congelado",.29,.38,false,3),
    icePillar: sound("pillar","Arthas · Frost Strike · pilar",.75,.65),
    frostDrain: sound("drain","Arthas · roubo de vida",.42,.3,false,4),
    novaStart: sound("pressure","Ymir · Freezing Nova · compressão",.23,.76),
    novaWave: sound("wave","Ymir · Freezing Nova · expansão",.64,.53,true),
    novaGuard: sound("guard","Ymir · escudo pessoal",.48,.4),
    snowThrow: sound("throw","Jacrost · voo da bola de neve",.35,.46),
    snowHit: sound("snow","Jacrost · contato de neve",.29,.45),
    frostCall: sound("call","Jacrost · Geada Protetora · abertura",.67,.55),
    frostVeil: sound("veil","Jacrost · Geada Protetora · corrente",1.45,.26,true,3),
    frostShield: sound("shield","Jacrost · Geada Protetora · escudo",1.14,.8),
}
export const signature = new Set<string>(["blizzardStart","lightning","renoLance","frostCut","frostWide","icePillar","novaStart","frostCall"])
export const iceOwners: Record<string,string> = {
    jadisShard:"jadis", blizzardStart:"jadis", blizzardWind:"jadis", thawWind:"jadis",
    lightning:"statikk", sparkJump:"statikk", renoShot:"reno", renoDraw:"reno", renoHold:"reno", renoLance:"reno", pierceIce:"reno",
    frostCut:"arthas", frostReady:"arthas", frostWide:"arthas", frostContact:"arthas", icePillar:"arthas", frostDrain:"arthas",
    novaStart:"ymir", novaWave:"ymir", novaGuard:"ymir", snowThrow:"jacrost", snowHit:"jacrost",
    frostCall:"jacrost", frostVeil:"jacrost", frostShield:"jacrost",
}
