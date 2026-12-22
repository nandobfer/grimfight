import { monsterNames } from "../../../creature/monsters/MonsterRoster"
import { bossEntry, type BossAttackId } from "./AdventureBossCatalog"

/** Portuguese presentation of every species that may become a floor boss. */
export const bossSpeciesNames: Readonly<Record<(typeof monsterNames)[number], string>> = {
    celestial_sentinel: "Sentinela Celestial",
    solar_construct: "Construto Solar",
    abyssal_crawler: "Rastejante Abissal",
    void_watcher: "Observador do Vazio",
    kobold_raider: 'Kobold Saqueador',
    drake: 'Dragonete',
    kobold_bomber: 'Kobold Bombardeiro',
    elder_dragon: 'Dragão Ancião',
    seraph: "Serafim",
    devourer: "Devorador",
    skeleton: "Esqueleto",
    slime: "Slime",
    zombie: "Zumbi",
    demonic: "Demoníaco",
    ice_elemental: "Elemental de Gelo",
    glacial_guardian: "Guardião Glacial",
    forest_wolf: "Lobo",
    forest_spider: "Aranha",
    infernal_brute: "Bruto Infernal",
    archdemon: "Arquidemônio",
    wraith: "Espectro",
    lich: "Lich",
    ancient_ent: "Ent Ancestral",
    skeleton_king: "Rei Esqueleto",
    armored_skeleton: "Esqueleto Blindado",
    skeleton_archer: "Arqueiro",
    skeleton_assassin: "Assassino",
    skeleton_necromancer: "Necromante",
    skeleton_drainer: "Drenador",
    skeleton_pyromancer: "Piromante",
    skeleton_cryomancer: "Criomante",
}

export const speciesName = (monster: string) => (bossSpeciesNames as Record<string, string | undefined>)[monster]

/** "Necromante da Sentença Invernal": the species followed by its primary strike's epithet. */
export function bossTitle(monster: string, primary: BossAttackId) {
    const species = speciesName(monster)
    if (!species) throw Error(`Espécie sem nome: ${monster}`)
    return `${species} ${bossEntry(primary).epithet}`
}
