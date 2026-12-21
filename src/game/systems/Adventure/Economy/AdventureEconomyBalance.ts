export const economy = {
    potion: { count: 3, heal: 0.3, chance: { common: 0.01, strong: 0.03, chest: 0.05, treasure: 0.1 } },
    capacity: 20,
    columns: 5,
    commonChests: { small: 1, medium: 3, large: 5 },
    treasureChance: {small: .2, medium: .25, large: .3},
    common: { goldChance:.6, min: 1, max: 4, component: 0.08, complete: 0.01 },
    strong: { goldChance:.8, min: 3, max: 6, component: 0.15, complete: 0.02 },
    chest: { min: 9, max: 16, component: 0.6, complete: 0 },
    treasure: { min: 40, max: 56, count: 2, complete: 1 },
    king: { artifactChance: 0.1 },
    component: { count: 3, price: 12, sell: 5 },
    complete: { count: 1, price: 30, sell: 10 },
}
