/** Appends the build's asset version so a new deploy never serves a cached creature texture or atlas. */
export function versionRuntimeAsset(path: string): string {
    const version = typeof __ASSET_VERSION__ === "string" ? __ASSET_VERSION__ : "dev"
    const separator = path.includes("?") ? "&" : "?"

    return `${path}${separator}v=${encodeURIComponent(version)}`
}
