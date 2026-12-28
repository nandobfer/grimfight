export const itemMaterials = {
    Metal: "sword vest shojin deathblade nightedge bloodthirster hextechgunblade infinityedge guinsoo titanresolve giantslayer nashor crownguard adaptivehelm protectorsvow strikersflail sunfire bramblevest gargoylestoneplate dragonclaw quicksilver goldcollector hullcrusher lichbane prowlersclaw rapidfirecannon seekersarmguard witsend titanichydra flickerblade",
    Wood: "bow rod krakenslayer lastwhisper archangelstaff",
    Leather: "cloak belt gloves sterak rabadon morello warmog evenshroud thiefsgloves",
    Glass: "tear healthpotion jeweledgauntlet bluebuff steadfastheart dawncore innervatinglocket",
    Magic: "voidstaff redbuff ionicspark handofjustice spiritvisage trinityforce ludenstempest manazane talismanofascension unendingdespair sinergizer",
}
type Material = keyof typeof itemMaterials
const materials = new Map<string, Material>()
for (const material of Object.keys(itemMaterials) as Material[]) {
    for (const key of itemMaterials[material].split(" ")) materials.set(key, material)
}
export function materialCue(action: "lift" | "land", key: string) {
    const material = materials.get(key)
    return material && `${action}${material}` as const
}
