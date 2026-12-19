import { glimmer, serpent } from '../parts/nala-serpent.ts'

export const serpentBody = serpent('body', [
    { id: 'belly', draw: (_, __, p) => `
        <rect x="-6" y="-3.6" width="12" height="7.2" rx="3.6" fill="url(#gel)" stroke="${p.shade}" stroke-width="1"/>
        <path d="M-5 1 Q0 4 5 1 Q2 5 -5 1" fill="${p.acid}"/>` },
    { id: 'scutes', draw: (t, _, p) => `
        <path d="M-4 -3 L0 0 L-4 3 L-2 0Z" fill="${p.shade}"/>
        <path d="M-2 -2 L3 0 L-2 2 L0 0Z" fill="${p.glint}" opacity="${glimmer(t)}"/>` },
])
