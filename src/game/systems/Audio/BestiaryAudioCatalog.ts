import type { SoundDefinition } from "./AudioCatalog.ts"

export const bestiaryPack = "bestiario-04"
function sound(key: string, title: string, duration: number, priority = 3): SoundDefinition {
    return {
        pack: bestiaryPack, title, duration, priority, channel: "combat", spatial: true,
        mode: "instant", impact: 0, limit: priority === 4 ? 2 : 3,
        groupMs: priority === 4 ? 155 : 74, gain: priority === 4 ? .32 : .72,
        files: ["a", "b", "c"].map(v => `audio/${bestiaryPack}/${key}-${v}.mp3`),
    }
}

export const bestiarySounds = {
    stepBone: sound("stepBone", "Passo · osso seco", .23, 4),
    stepPlate: sound("stepPlate", "Passo · armadura", .32, 4),
    stepWood: sound("stepWood", "Passo · madeira e osso", .23, 4),
    stepShade: sound("stepShade", "Passo · couro", .19, 4),
    stepIce: sound("stepIce", "Passo · cristal", .28, 4),
    stepFlesh: sound("stepFlesh", "Arrasto · carne", .35, 4),
    stepGel: sound("stepGel", "Salto · fluido", .27, 4),
    stepAsh: sound("stepAsh", "Passo · brasa", .33, 4),
    boneSlam: sound("boneSlam", "Slam · pancada óssea", .48, 2),
    plateWard: sound("plateWard", "Escudo · placas encantadas", .69, 2),
    boneBow: sound("boneBow", "Arco · madeira e corda", .33),
    piercingShot: sound("piercingShot", "Piercing Shot · disparo", .43, 2),
    piercingHit: sound("piercingHit", "Piercing Shot · perfuração", .32),
    shadeDash: sound("shadeDash", "Shadow Strike · investida", .19),
    shadeHit: sound("shadeHit", "Shadow Strike · corte", .41, 2),
    darkBolt: sound("darkBolt", "Deathbolt · lançamento", .45),
    raiseBones: sound("raiseBones", "Invocação · círculo e ossos", .83, 2),
    soulLink: sound("soulLink", "Life Drain · vínculo", .37, 2),
    soulSip: sound("soulSip", "Life Drain · extração", .25, 4),
    soulReturn: sound("soulReturn", "Life Drain · retorno", .32, 4),
    emberBolt: sound("emberBolt", "Fireball · fogo", .41),
    pumpkinFuse: sound("pumpkinFuse", "Explosive Pumpkin · pavio", .69, 2),
    pumpkinBlast: sound("pumpkinBlast", "Explosive Pumpkin · detonação", .82, 2),
    iceCast: sound("iceCast", "IceShard · lançamento", .37),
    snowWarning: sound("snowWarning", "Nevasca · aviso", .83, 2),
    snowBlast: sound("snowBlast", "Nevasca · ruptura", .86, 2),
    rotBite: sound("rotBite", "Mordida venenosa · carne", .42, 2),
    gelStrike: sound("gelStrike", "Ataque · chicote viscoso", .28),
    gelHit: sound("gelHit", "Reação · fluido", .24),
    gelCrit: sound("gelCrit", "Reação · fluido crítico", .37),
    gelBloom: sound("gelBloom", "Ooze Bloom · expansão", .43, 2),
    gelSplit: sound("gelSplit", "Divisão · separação líquida", .64, 2),
    hellBolt: sound("hellBolt", "Fireball · fogo infernal", .47),
    hellVolley: sound("hellVolley", "Rajada · fogo infernal", .29, 2),
    ashHit: sound("ashHit", "Reação · carne infernal", .25),
    fallPlate: sound("fallPlate", "Morte · armadura e ossos", .83),
    fallSpirit: sound("fallSpirit", "Morte · ossos e alma", .8),
    fallFlesh: sound("fallFlesh", "Morte · carne", .69),
    fallGel: sound("fallGel", "Morte · dissolução", .76),
    fallAsh: sound("fallAsh", "Morte · extinção infernal", .86),
}
export type BestiaryCue = keyof typeof bestiarySounds
