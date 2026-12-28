import { LICENSE_TEXTS, type LicenseId } from "./licenseTexts"

export interface ThirdPartyCredit {
    /** Packages covered by this notice, as published on npm. */
    packages: readonly string[]
    license: LicenseId | "MIT AND ISC"
    copyright: string
    note?: string
    /** The package's own license text, verbatim, when it differs from the standard text of its license. */
    text?: string
}

const HOIST_NON_REACT_STATICS_LICENSE = `Software License Agreement (BSD License)
========================================

Copyright (c) 2015, Yahoo! Inc. All rights reserved.
----------------------------------------------------

Redistribution and use of this software in source and binary forms, with or
without modification, are permitted provided that the following conditions are
met:

  * Redistributions of source code must retain the above copyright notice, this
    list of conditions and the following disclaimer.
  * Redistributions in binary form must reproduce the above copyright notice,
    this list of conditions and the following disclaimer in the documentation
    and/or other materials provided with the distribution.
  * Neither the name of Yahoo! Inc. nor the names of YUI's contributors may be
    used to endorse or promote products derived from this software without
    specific prior written permission of Yahoo! Inc.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`

export const CREDITS_AUTHOR = "Fernando Burgos - nandoburgos.dev"
export const CREDITS_AUTHOR_URL = "https://nandoburgos.dev"

export const CREDITS_AI_NOTICE =
    "Toda a arte do jogo (personagens, monstros, retratos, arenas, ícones de itens, interface, efeitos visuais e logo) foi gerada com inteligência artificial. Parte dos textos (descrições de habilidades, itens, augments e traits) foi escrita com apoio de IA e revisada pelo autor. O jogo não gera conteúdo com IA durante a partida."

export const GAME_LICENSE = {
    name: "GNU Affero General Public License v3.0 (AGPL-3.0-only)",
    copyright: "Copyright (C) 2025-2026 Fernando Burgos",
    scope: "Vale para o código-fonte e para os assets do jogo, exceto a trilha musical (CC BY 4.0).",
    source: "https://github.com/nandobfer/grimfight",
} as const

/**
 * Notices of the third-party code and font that ship in the production bundle. The list mirrors
 * the packages the production build actually includes (see docs/steam/ip-audit.md); packages that
 * are only declared or only used at build time are not shipped and are not listed.
 */
export const THIRD_PARTY_CREDITS: readonly ThirdPartyCredit[] = [
    { packages: ["phaser"], license: "MIT", copyright: "Copyright (c) 2024 Richard Davey, Phaser Studio Inc." },
    {
        packages: ["react", "react-dom", "react-is", "scheduler", "use-sync-external-store"],
        license: "MIT",
        copyright: "Copyright (c) Meta Platforms, Inc. and affiliates.",
    },
    { packages: ["prop-types"], license: "MIT", copyright: "Copyright (c) 2013-present, Facebook, Inc." },
    {
        packages: ["@mui/material", "@mui/icons-material", "@mui/system", "@mui/utils", "@mui/private-theming", "@mui/styled-engine"],
        license: "MIT",
        copyright: "Copyright (c) 2014 Call-Em-All",
    },
    {
        packages: [
            "@emotion/react",
            "@emotion/styled",
            "@emotion/cache",
            "@emotion/hash",
            "@emotion/is-prop-valid",
            "@emotion/memoize",
            "@emotion/serialize",
            "@emotion/sheet",
            "@emotion/unitless",
            "@emotion/use-insertion-effect-with-fallbacks",
            "@emotion/utils",
            "@emotion/weak-memoize",
        ],
        license: "MIT",
        copyright: "Copyright (c) Emotion team and other contributors",
    },
    { packages: ["stylis"], license: "MIT", copyright: "Copyright (c) 2016-present Sultan Tarimo" },
    { packages: ["@babel/runtime"], license: "MIT", copyright: "Copyright (c) 2014-present Sebastian McKenzie and other contributors" },
    { packages: ["@popperjs/core"], license: "MIT", copyright: "Copyright (c) 2019 Federico Zivolo" },
    { packages: ["clsx"], license: "MIT", copyright: "Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)" },
    { packages: ["dom-helpers"], license: "MIT", copyright: "Copyright (c) 2015 Jason Quense" },
    {
        packages: ["react-transition-group"],
        license: "BSD-3-Clause",
        copyright: "Copyright (c) 2018, React Community. Forked from React (https://github.com/facebook/react) Copyright 2013-present, Facebook, Inc.",
    },
    {
        packages: ["hoist-non-react-statics"],
        license: "BSD-3-Clause",
        copyright: "Copyright (c) 2015, Yahoo! Inc. All rights reserved.",
        text: HOIST_NON_REACT_STATICS_LICENSE,
    },
    { packages: ["recharts"], license: "MIT", copyright: "Copyright (c) 2015-present recharts" },
    {
        packages: ["victory-vendor"],
        license: "MIT AND ISC",
        copyright: "Copyright (c) Formidable",
        note: "Reexporta bibliotecas d3 (ISC), listadas abaixo.",
    },
    { packages: ["d3-array"], license: "ISC", copyright: "Copyright 2010-2023 Mike Bostock" },
    { packages: ["d3-color", "d3-shape", "d3-time"], license: "ISC", copyright: "Copyright 2010-2022 Mike Bostock" },
    { packages: ["d3-path"], license: "ISC", copyright: "Copyright 2015-2022 Mike Bostock" },
    { packages: ["d3-format"], license: "ISC", copyright: "Copyright 2010-2026 Mike Bostock" },
    { packages: ["d3-interpolate", "d3-scale", "d3-time-format"], license: "ISC", copyright: "Copyright 2010-2021 Mike Bostock" },
    { packages: ["internmap"], license: "ISC", copyright: "Copyright 2021 Mike Bostock" },
    { packages: ["@reduxjs/toolkit"], license: "MIT", copyright: "Copyright (c) 2018 Mark Erikson" },
    { packages: ["redux", "redux-thunk", "react-redux"], license: "MIT", copyright: "Copyright (c) 2015-present Dan Abramov" },
    { packages: ["reselect"], license: "MIT", copyright: "Copyright (c) 2015-2018 Reselect Contributors" },
    { packages: ["immer"], license: "MIT", copyright: "Copyright (c) 2017 Michel Weststrate" },
    { packages: ["es-toolkit"], license: "MIT", copyright: "Copyright (c) 2024 Viva Republica, Inc; Copyright OpenJS Foundation and other contributors" },
    { packages: ["eventemitter3"], license: "MIT", copyright: "Copyright (c) 2014 Arnout Kazemier" },
    { packages: ["decimal.js-light"], license: "MIT", copyright: "Copyright (c) 2020 Michael Mclaughlin" },
    { packages: ["tiny-invariant"], license: "MIT", copyright: "Copyright (c) 2019 Alexander Reardon" },
    {
        packages: ["pusher-js"],
        license: "MIT",
        copyright: "Copyright (c) 2020 Pusher, Ltd (https://pusher.com)",
        note: "Inclui código de @stablelib (Copyright (C) 2016 Dmitry Chestnykh, MIT).",
    },
    {
        packages: ["@fontsource/poppins"],
        license: "OFL-1.1",
        copyright: "Fonte Poppins. Copyright 2020 The Poppins Project Authors (https://github.com/itfoundry/Poppins)",
    },
]

/**
 * Full license texts the credits show: the standard text of every cited license once, plus the
 * package's own text wherever it differs from the standard one.
 */
export function licenseBlocks(credits: readonly ThirdPartyCredit[] = THIRD_PARTY_CREDITS): { title: string; text: string }[] {
    return [
        ...citedLicenses(credits).map((id) => ({ title: id, text: LICENSE_TEXTS[id] })),
        ...credits.flatMap((c) => (c.text ? [{ title: `${c.packages.join(", ")} (${c.license})`, text: c.text }] : [])),
    ]
}

/** Licenses whose standard text the credits show: every license some notice without its own text cites. */
export function citedLicenses(credits: readonly ThirdPartyCredit[] = THIRD_PARTY_CREDITS): LicenseId[] {
    const ids = credits.filter((c) => !c.text).flatMap((c) => (c.license === "MIT AND ISC" ? (["MIT", "ISC"] as const) : [c.license]))
    return [...new Set<LicenseId>(ids)]
}
