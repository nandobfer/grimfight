export const economy = {
    potion: { count: 3, heal: 0.3, chance: { common: 0.005, strong: 0.015, chest: 0.025, treasure: 0.1 } },
    capacity: 20,
    columns: 5,
    commonChests: { small: 1, medium: 3, large: 5 },
    treasureChance: {small: .2, medium: .25, large: .3},
    common: { goldChance:.35, min: 1, max: 3, component: 0.04, complete: 0.005 },
    strong: { goldChance:.5, min: 2, max: 5, component: 0.08, complete: 0.01 },
    chest: { min: 6, max: 12, component: 0.4, complete: 0 },
    smallChestExtra: [0, 0, 0, 12, 28],
    treasure: { min: 40, max: 56, count: 2, complete: 1 },
    king: { artifactChance: 0.1 },
    component: { count: 3, price: 12, sell: 5 },
    complete: { count: 1, price: 30, sell: 10 },
}

/** Only at materialisation: a saved stack is already sized for the group. */
export function chestBonus(size: string, humans: number) {
    return size === 'small' ? economy.smallChestExtra[humans] ?? 0 : 0
}
