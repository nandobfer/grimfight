/** Asset identities shared by the browser and the offline exporter. Paths are relative to public/assets. */
export type RigKind = "character" | "monster"

function rig(name: string, kind: RigKind, file: string, forms: readonly string[] = [], formOf?: string) {
    const base = `spritesheets/${kind}s/${file}`
    return {
        name, kind, forms, formOf,
        texturePath: `${base}.png`,
        atlasPath: `${base}.json`,
        portraitPath: kind === "character" && !formOf ? `portraits/${name}-rig.webp` : undefined,
    }
}

export const CREATURE_RIG_CATALOG: readonly ReturnType<typeof rig>[] = [
    rig("dranho", "character", "dranho"),
    rig("iago", "character", "iago"),
    rig("neryssa", "character", "neryssa"),
    rig("jacrost", "character", "jacrost"),
    rig("jadis", "character", "jadis-rig"),
    rig("zombie", "monster", "zombie-rig"),
    rig("demonic", "monster", "demonic-rig"),
    rig("skeleton", "monster", "skeleton-rig"),
    rig("arthas", "character", "arthas-rig"),
    rig("lalatina", "character", "lalatina-rig"),
    rig("maximus", "character", "maximus-rig"),
    rig("mordred", "character", "mordred-rig"),
    rig("dracula", "character", "dracula-rig"),
    rig("laherce", "character", "laherce-rig"),
    rig("cassio", "character", "cassio-rig"),
    rig("vania", "character", "vania-rig"),
    rig("frank", "character", "frank-rig"),
    rig("megumin", "character", "megumin-rig"),
    rig("zairon", "character", "zairon-rig"),
    rig("lizwan", "character", "lizwan-rig"),
    rig("chichi", "character", "chichi-rig"),
    rig("reno", "character", "reno-rig"),
    rig("banguela", "character", "banguela-rig"),
    rig("rukia", "character", "rukia-rig"),
    rig("ymir", "character", "ymir-rig"),
    rig("luna", "character", "luna-rig", ["luna_warrior", "luna_huntress"]),
    rig("luna_warrior", "character", "luna_warrior-rig", [], "luna"),
    rig("luna_huntress", "character", "luna_huntress-rig", [], "luna"),
    rig("silvano", "character", "silvano-rig", ["pastor_bear", "pastor_wolf", "pastor_raven"]),
    rig("pastor_bear", "character", "pastor_bear-rig", [], "silvano"),
    rig("pastor_wolf", "character", "pastor_wolf-rig", [], "silvano"),
    rig("pastor_raven", "character", "pastor_raven-rig", [], "silvano"),
    rig("helyna", "character", "helyna-rig", ["druid_bear", "druid_cat"]),
    rig("druid_bear", "character", "druid_bear-rig", [], "helyna"),
    rig("druid_cat", "character", "druid_cat-rig", [], "helyna"),
    rig("rokmora", "character", "rokmora"),
    rig("yue", "character", "yue"),
    rig("melo", "character", "melo-rig"),
    rig("ragnaros", "character", "ragnaros"),
    rig("freud", "character", "freud-rig"),
    rig("fandral", "character", "fandral"),
    rig("statikk", "character", "statikk-rig"),
    rig("robilton", "character", "robilton"),
    rig("melisandre", "character", "melisandre"),
    rig("grok", "character", "grok-rig"),
    rig("remulo","character","remulo-rig"),
    rig("filomena", "character", "filomena-rig", ['filomena_huntress', 'filomena_predator', 'filomena_queen']),
    rig("filomena_huntress", "character", "filomena_huntress-rig", [], "filomena"),
    rig("filomena_predator", "character", "filomena_predator-rig", [], "filomena"),
    rig("filomena_queen", "character", "filomena_queen-rig", [], "filomena"),
    rig("kirido", "character", "kirido-rig", ["kirido_dual"]),
    rig("serginho", "character", "serginho-rig", ["serginho_assimilated"]),
    rig("kirido_dual", "character", "kirido_dual-rig", [], "kirido"),
    rig("serginho_assimilated", "character", "serginho_assimilated-rig", [], "serginho"),
    rig("godric", "character", "godric-rig", ["godric_fervor"]),
    rig("godric_fervor", "character", "godric_fervor-rig", [], "godric"),
    rig("clover", "character", "clover"),
    rig("saulo", "character", "saulo"),
    rig("silvia", "character", "silvia"),
    rig("nala", "character", "nala"),
    rig("maricuri", "character", "maricuri"),
    rig("uriel", "character", "uriel"),
    rig("edno", "character", "edno"),
    rig("lucio", "character", "lucio"),
    rig("abel", "character", "abel"),
    rig("bolor", "character", "bolor"),
    rig("antonio", "character", "antonio"),
    rig("sorita", "character", "sorita"),
    rig("rodolfo", "character", "rodolfo"),
    rig("slime", "monster", "slime-rig"),
    rig("skeleton_cryomancer", "monster", "skeleton_cryomancer-rig"),
    rig("skeleton_assassin", "monster", "skeleton_assassin-rig"),
    rig("skeleton_pyromancer", "monster", "skeleton_pyromancer-rig"),
    rig("ice_elemental", "monster", "ice_elemental-rig"),
    rig("glacial_guardian", "monster", "glacial_guardian-rig"),
    rig("forest_wolf", "monster", "forest_wolf-rig"),
    rig("forest_spider", "monster", "forest_spider-rig"),
    rig("infernal_brute", "monster", "infernal_brute-rig"),
    rig("wraith", "monster", "wraith-rig"),
    rig("archdemon", "monster", "archdemon-rig"),
    rig("lich", "monster", "lich-rig"),
    rig("celestial_sentinel", "monster", "celestial_sentinel-rig"),
    rig("solar_construct", "monster", "solar_construct-rig"),
    rig("abyssal_crawler", "monster", "abyssal_crawler-rig"),
    rig("void_watcher", "monster", "void_watcher-rig"),
    rig("seraph", "monster", "seraph-rig"),
    rig("devourer", "monster", "devourer-rig"),
    rig("kobold_raider", "monster", "kobold_raider-rig"),
    rig("drake", "monster", "drake-rig"),
    rig("kobold_bomber", "monster", "kobold_bomber-rig"),
    rig("elder_dragon", "monster", "elder_dragon-rig"),
    rig("ancient_ent", "monster", "ancient_ent-rig"),
    rig("skeleton_king", "monster", "skeleton_king-rig"),
    rig("armored_skeleton", "monster", "armored_skeleton-rig"),
    rig("skeleton_drainer", "monster", "skeleton_drainer-rig"),
    rig("skeleton_necromancer", "monster", "skeleton_necromancer-rig"),
    rig("skeleton_archer", "monster", "skeleton_archer-rig"),
]

/** Validate once, before the registries install any visuals. */
export function indexCreatureRigs(entries: typeof CREATURE_RIG_CATALOG) {
    const rigs = new Map(entries.map(entry => [entry.name, entry]))
    const textures = new Set<string>()
    for (const entry of entries) {
        const { name, kind, formOf, forms, portraitPath, texturePath, atlasPath } = entry
        if (rigs.get(name) !== entry || textures.has(texturePath)) throw new Error(`Duplicate creature rig: ${name}`)
        textures.add(texturePath)
        if (!texturePath.startsWith(`spritesheets/${kind}s/`) || !texturePath.endsWith(".png") || atlasPath !== texturePath.slice(0, -4) + ".json") {
            throw new Error(`Invalid atlas paths: ${name}`)
        }
        if (Boolean(portraitPath) !== (kind === "character" && !formOf)) throw new Error(`Invalid portrait: ${name}`)
        if (formOf && (!rigs.get(formOf)?.forms.includes(name) || forms.length)) throw new Error(`Invalid owner for ${name}: ${formOf}`)
        for (const form of forms) {
            const child = rigs.get(form)
            if (child?.formOf !== name || child.kind !== kind) throw new Error(`Invalid form for ${name}: ${form}`)
        }
    }
    return rigs
}

const byName = indexCreatureRigs(CREATURE_RIG_CATALOG)

export function creatureRig(name: string) {
    const entry = byName.get(name)
    if (!entry) throw new Error(`Creature rig not found: ${name}`)
    return entry
}

export function characterPortraitPath(name: string) {
    return byName.get(name)?.portraitPath
}
