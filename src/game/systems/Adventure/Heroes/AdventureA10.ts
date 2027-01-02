export const a10 = {
    remulo: "Belzebu e Memória Genética",
    zairon: "Invocação de esqueletos",
    luna: "Sacerdotisa da Lua · três aspectos",
    helyna: "Cura e transformação",
    chichi: "Clone de ki",
    melo: "Cura em grupo",
    jacrost: "Escudos e gelo",
    melisandre: "Fortalecimento de fogo",
    dranho: "Canalização arcana",
    silvia: "Correntes e provocação",
    saulo: "Rastro venenoso",
    antonio: "Enxame devorador",
    rodolfo: "Magia do destino",
    silvano: "O Pastor Selvagem",
    sorita: "Dados e saque",
    neryssa: "Marés, escudos e gelo",
} as const
export const specialists = Object.keys(a10) as (keyof typeof a10)[]
export function initialStance(name: string) {
    if (name === "luna" || name === "helyna") return "back"
    if (name === "silvano" || name === "chichi" || name === "lalatina") return "front"
}
export function stanceNames(name: string) {
    if(name === "silvano") return {front:"Ursos",middle:"Lobos",back:"Corvos"}
    if (name === "luna") return {front:"Lua Crescente", middle:"Lua Cheia", back:"Lua Minguante"}
    if (name === "helyna") return { front: "Urso", middle: "Gato", back: "Humana" }
    if (name === "chichi") return { front: "Proteção", middle: "Ofensiva", back: "Cura" }
    return { front: "Proteção", middle: "Smite", back: "Guardian" }
}
