import type { SoundDefinition } from "./AudioCatalog"

const pack = "navegacao-01"
function ui(slug: string, title: string, duration: number, priority = 4): SoundDefinition {
    return {
        pack, title, duration, priority, channel: "interface", spatial: false, mode: "instant",
        gain: priority === 3 ? 0.8 : 0.65, limit: 1, groupMs: 65, impact: 0,
        files: ["a","b","c"].map(letter => `audio/${pack}/${slug}-${letter}.mp3`),
    }
}
export const navigationSounds = {
    uiPress: ui("botao", "Botão · Jogar", .1),
    uiSelect: ui("opcao", "Seleção de opção", .13),
    uiMode: ui("modo", "Escolha de modo", .24),
    uiArena: ui("arena", "Escolha de arena", .29, 3.5),
    uiHero: ui("heroi", "Herói confirmado", .22, 3.5),
    uiOpen: ui("abrir", "Abrir painel", .2),
    uiClose: ui("fechar", "Fechar painel", .16),
    uiBack: ui("voltar", "Voltar", .19),
    uiConfirm: ui("confirmar", "Confirmar", .25, 3.5),
    uiCancel: ui("cancelar", "Cancelar", .2, 3.5),
    uiInvite: ui("convite", "Convite · autorização", .3, 3),
    uiJoin: ui("entrar", "Entrada no grupo", .35, 3.5),
    uiLeave: ui("sair", "Saída do grupo", .26, 3.5),
    uiReady: ui("pronto", "Prontidão", .22, 3.5),
    uiNotice: ui("aviso", "Aviso", .28, 3),
    uiReject: ui("recusa", "Recusa · erro", .27, 3),
}
export type NavigationCue = keyof typeof navigationSounds
