import type { SoundDefinition } from "./AudioCatalog.ts"

export const firePack = "fogo-lava-01"
export const fireHeroes = {
    banguela: ["Banguela · Orbes flamejantes · Flaming Orbs", "ready-bite", "fireball", "fireHit"],
    fandral: ["Fandral · Corte flamejante · Flame Slash", "ready-claw", "release-claw", "ready-bite", "release-bite"],
    ragnaros: ["Ragnaros · Magmaros · Retaliação de Lava · Lava Retaliation", "ready-hammer", "release-hammer"],
    yue: ["Yue · Raio de fogo · Fire Ray", "ready-staff", "fireball", "fireHit"],
    melisandre: ["Melisandre · Fortalecimento de fogo · Fire Empowerment", "ready-staff", "fireball", "fireHit"],
} as const

function fire(owner:keyof typeof fireHeroes, slug:string, phase:string, duration:number, gain:number,
              groupMs=80, loop=false):SoundDefinition & {owner:string} {
    return {owner, title:`${fireHeroes[owner][0]} · ${phase}`, duration, gain, groupMs,
        pack:firePack, channel:"combat", spatial:true, impact:0,
        priority:slug==="lavaBody"?4:groupMs?3:2, limit:slug==="lavaBody"?2:3,
        mode:loop?"persistent":"instant",
        ...(loop && {loopMargin:.1}),
        files:["a","b","c"].map(v=>`audio/${firePack}/${slug}-${v}.mp3`)}
}
export const fireSounds = {
    orbIgnite:fire("banguela","orbIgnite","Ignição da órbita",.67,.64,0),
    orbLaunch:fire("banguela","orbLaunch","Soltura e viagem",.32,.45,125),
    orbHit:fire("banguela","orbHit","Impacto",.37,.52,130),
    flameSlashLeap:fire("fandral","flameSlashLeap","Salto",.22,.48),
    flameSlashDraw:fire("fandral","flameSlashDraw","Preparação e varredura",.35,.73,0),
    flameSlashHit:fire("fandral","flameSlashHit","Corte e combustão",.6,.72),
    lavaBody:fire("ragnaros","lavaBody","Magma em combate",3.8,.22,0,true),
    lavaRetaliation:fire("ragnaros","lavaRetaliation","Erupção do cone",.82,.81,0),
    lavaHit:fire("ragnaros","lavaHit","Impacto de magma",.52,.55),
    fireRayFlow:fire("yue","fireRayFlow","Canalização",.9,.68,0,true),
    fireRayHit:fire("yue","fireRayHit","Descarga",.49,.72),
    empowerCast:fire("melisandre","empowerCast","Encantamento coletivo",1.32,.67,0),
    empowerHit:fire("melisandre","empowerHit","Ataque fortalecido",.38,.4,165),
}
export type FireCue = keyof typeof fireSounds
export const fireKeys = Object.keys(fireSounds) as FireCue[]
export const signature = (key:string)=>["orbIgnite","flameSlashDraw","lavaRetaliation","fireRayFlow","empowerCast"].includes(key)
