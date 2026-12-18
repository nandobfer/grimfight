export const lighting = `<filter id="blur" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
<radialGradient id="star"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>`
export const gleam = (x: number, y: number, r: number) =>
    `<g transform="translate(${x} ${y}) scale(${r})"><circle r="1" fill="url(#star)"/><path d="M-1.6 0L-.12 -.11 0 -1.1 .12 -.11 1.6 0 .12 .11 0 1.1 -.12 .11Z" fill="white"/></g>`
