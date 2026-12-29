# Produção privada · S24

`scripts/music-rig/s24.py` confere `library.json`, entregas MP3 e matrizes WAV de Sete Mundos V3. Os blocos saem das matrizes. O rig valida o ZIP do VSCO 2 CE (CC0), usa o conversor do `imageio-ffmpeg` e fixa as versões de `uv run --offline` em `scripts/music-rig/rig.ts`. É necessário ter o cache preparado. A partitura de Wrath of the Ancients permanece privada até autorização.

Em ambiente autorizado, com uma **pasta de saída inexistente** fora do repositório:

```sh
export PATH="$HOME/.local/bin:$PATH"
export MUSIC_V3="$HOME/dndicas-maddox/acervo-dnd-105-v3"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
export MUSIC_SCORE="$HOME/grimfight-maddox/gri-259-score/wrath-of-the-ancients.py"
export MUSIC_SOURCE="$HOME/grimfight-maddox/gri-259-nova-tomada"
pnpm music:generate s24
```

Compare `ThemeBlocks.json` da tomada com `src/game/systems/Audio/ThemeBlocks.json`. Para adotar outra tomada, use o manifesto gerado integralmente e revise metadados, revisões e escuta. Deixe WAV, banco, blocos privados e partitura pendente fora da árvore.

Após autorização específica, registre o documento de licença e o texto de atribuição em `clearances` de `MusicCatalog`, ajuste créditos e testes de distribuição e, para a original, versione a receita autorizada. `pnpm music:import s24` usa `MUSIC_SOURCE` e verifica matriz, metadados e blocos antes de copiar os MP3 liberados sem recodificação. `musicPaths` alimenta o inventário. [Evidência](../../../../docs/evidence/gri-259/README.md).
