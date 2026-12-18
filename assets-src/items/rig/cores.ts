export function core(color: string, r: number) {
    return `<g transform="scale(${r / 10})"><circle r="12" fill="#120b21"/><circle r="10" fill="${color}"/><circle r="14" fill="${color}" filter="url(#blur)" opacity=".6"/><path d="M0 -9L6 0 0 8 -6 0Z" fill="white"/></g>`
}
