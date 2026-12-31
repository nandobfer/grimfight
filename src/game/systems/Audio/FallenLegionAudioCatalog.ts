import type { SoundDefinition } from "./AudioCatalog.ts"
export const legionPack = "legiao-maximus"
function cue(name: string, title: string, duration: number, priority = 3): SoundDefinition {
    return {
        pack: legionPack,
        title: `Maximus · Legião dos Caídos · ${title}`,
        duration,
        channel: "combat",
        priority,
        gain: 0.68,
        limit: 3,
        groupMs: 60,
        impact: 0,
        mode: "instant",
        spatial: true,
        files: ["a", "b", "c"].map((v) => `audio/${legionPack}/${name}-${v}.mp3`),
    }
}
export const legionSounds = {
    legionSteel: cue("aco", "Erguer escudos", 0.39),
    legionRise: cue("chamado", "Convocação", 0.56),
    legionRanks: cue("reforcos", "Reforços", 0.35),
    legionThrust: cue("lancas", "Estocada", 0.28),
    legionOrder: cue("ordem", "Escudos em uníssono", 0.4, 2),
    legionMarch: cue("marcha", "Avançar", 0.45),
    legionCrush: cue("pedra", "Esmagamento", 0.46),
    legionFade: cue("po", "Dissipação", 0.25),
}
