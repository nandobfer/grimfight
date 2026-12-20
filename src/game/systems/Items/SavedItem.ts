export type SavedItem = string | { readonly key: "sinergizer"; readonly trait: string }

export function itemKey(item: SavedItem): string {
    return typeof item === "string" ? item : item.key
}

export function saveItem(item: { key: string; grantedTrait?: string }): SavedItem {
    if (item.key !== "sinergizer") return item.key
    if (!item.grantedTrait) throw new Error("Sinergizer missing its trait")
    return { key: item.key, trait: item.grantedTrait }
}

export function isSavedItem(value: unknown): value is SavedItem {
    if (typeof value === "string") return value !== "sinergizer"
    return !!value && typeof value === "object" && "key" in value && value.key === "sinergizer"
        && "trait" in value && typeof value.trait === "string" && !!value.trait.trim()
}
