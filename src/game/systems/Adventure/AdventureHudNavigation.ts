export type Layer = "world" | "bag" | "shop" | "character" | "map" | "menu" | "confirm" | "recruit" | "debug" | "waiting" | "ready"
export function command(layer: Layer, key: string) {
    if (layer === "debug" || layer === "waiting") return "ignore"
    if (key === "Escape") return layer === "character" || layer === "map" || layer === "confirm" || layer === "ready" ? layer : "toggle"
    if (key === "KeyC" && ["world", "character", "bag", "shop"].includes(layer)) return "character"
    if ((key === "KeyM" || key === "Tab") && (layer === "world" || layer === "map")) return "map"
    if (key === "KeyI" && ["world", "bag", "shop"].includes(layer)) return "bag"
    return "ignore"
}
