import type { SoundDefinition } from "./AudioCatalog"

function sound(slug: string, title: string, duration: number, spatial = false, detail = false): SoundDefinition {
    const pack = "comercio-18"
    return {
        pack, title, duration, spatial, channel: "interface", mode: "instant", impact: 0,
        priority: detail ? 5 : 3, limit: 2, groupMs: detail ? 48 : 0, gain: detail ? 0.52 : 0.84,
        files: ["a", "b", "c"].map(v => `audio/${pack}/${slug}-${v}.mp3`),
    }
}

export const commerceSounds = {
    buy: sound("buy", "Compra · Comerciante", .49),
    buyBoard: sound("board", "Compra · tabuleiro", .58, true),
    buyBench: sound("bench", "Compra · taverna", .54),
    sell: sound("sell", "Venda", .56),
    refreshOffers: sound("bell", "Atualizar loja", .85),
    deploy: sound("deploy", "Invocar da reserva", .52, true),
    reserve: sound("reserve", "Enviar à taverna", .39),
    fusion: sound("fusion", "Fusão de personagens", 1.14, true),
    equip: sound("equip", "Equipar", .35, true),
    remove: sound("remove", "Remover equipamento", .35, true),
    combine: sound("forge", "Combinar itens", .92, true),
    refused: sound("deny", "Operação recusada", .26),
    shopOpen: sound("shop-in", "Abrir loja", .45),
    shopClose: sound("shop-out", "Recolher loja", .38),
    tavernOpen: sound("inn-in", "Abrir taverna", .51),
    tavernClose: sound("inn-out", "Recolher taverna", .43),
    merchant: sound("merchant", "Atendimento · Comerciante", .65),
    liftMetal: sound("up-metal", "Pegar · metal", .22, true, true),
    landMetal: sound("down-metal", "Soltar · metal", .28, true, true),
    liftWood: sound("up-wood", "Pegar · madeira", .22, true, true),
    landWood: sound("down-wood", "Soltar · madeira", .28, true, true),
    liftLeather: sound("up-leather", "Pegar · couro e tecido", .22, true, true),
    landLeather: sound("down-leather", "Soltar · couro e tecido", .28, true, true),
    liftGlass: sound("up-glass", "Pegar · vidro e cristal", .22, true, true),
    landGlass: sound("down-glass", "Soltar · vidro e cristal", .28, true, true),
    liftMagic: sound("up-magic", "Pegar · arcano", .22, true, true),
    landMagic: sound("down-magic", "Soltar · arcano", .28, true, true),
    liftHero: sound("up-hero", "Pegar · personagem", .22, true, true),
    landHero: sound("down-hero", "Soltar · personagem", .28, true, true),
}
