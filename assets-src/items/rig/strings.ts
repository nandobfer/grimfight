export interface Draw {
    span: number // half distance between string anchors, at y=0
    draw: number // nock on the central axis
}

export function string({ span, draw }: Draw) {
    const line = `M-${span} 0L0 ${draw} ${span} 0`
    return `<g fill="none"><path d="${line}" stroke="#100f24" stroke-width="5"/>
        <path d="${line}" stroke="#fff5ce" stroke-width="2.6"/></g>`
}
