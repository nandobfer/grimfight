import { sanctuary } from '../shared/sanctuary.ts'

export const templeDungeon = (base: Record<string, Buffer>) => sanctuary(base, false, {
    light: '#ffe696', mid: '#bbcbe0', shadow: '#273969',
    doorLeaf: (width, phase) => `<rect x="1" y="4" width="${width-2}" height="56" fill="#bbcbe0" stroke="#23385f" stroke-width="3"/>
        <path d="M5 10H${width-4}L6 51Z" fill="#edf6ff"/>
        <path d="M0 32H${width}" stroke="#253767" stroke-width="13"/>
        <path d="M0 8H${width}M0 56H${width}M0 32H${width}" stroke="#edac39" stroke-width="3"/>
        <g transform="translate(${width-24} 32) rotate(${phase*18})">
            <circle r="21" fill="#243568" stroke="#c78329" stroke-width="3"/>
            ${Array.from({length:8},(_,i)=>`<path transform="rotate(${i*45})" d="M-4 -9L0 -20L4 -9Z" fill="#ffdf7a"/>`).join('')}
            <circle r="9" fill="#f8af27" stroke="#fff8b0" stroke-width="2"/><circle r="5" fill="#ffffdf"/>
        </g>`,
    motif: `<path d="M0 -26L5 -7L14 -12L9 0L14 12L5 7L0 26L-5 7L-14 12L-9 0L-14 -12L-5 -7Z" fill="#df973e" stroke="#fff1b5"/><circle r="9" fill="#3455a1" stroke="#ffdf86" stroke-width="2"/><circle r="5" fill="#fff6ce"/>`,
})
