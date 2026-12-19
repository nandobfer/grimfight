export function energyArc(path: string, color: string, width: number) {
    return `<g fill="none" stroke="${color}">
        <path d="${path}" stroke-width="${width * 2}" filter="url(#blur)"/>
        <path d="${path}" stroke-width="${width}"/>
        <path d="${path}" stroke="#cfffff" stroke-width="${width / 3}"/></g>`
}

export const lighting = `<filter id="blur" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
<radialGradient id="star"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>`
export const gleam = (x: number, y: number, r: number) =>
    `<g transform="translate(${x} ${y}) scale(${r})"><circle r="1" fill="url(#star)"/><path d="M-1.6 0L-.12 -.11 0 -1.1 .12 -.11 1.6 0 .12 .11 0 1.1 -.12 .11Z" fill="white"/></g>`
