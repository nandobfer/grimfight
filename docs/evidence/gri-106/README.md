# GRI-106 — Atlas definitivos

Referência: `8fcfd5eeeccd578be791d0b59ea73d4ddfdbcb0c`. As chaves de `unchangedClips` no [inventário](inventory.json) identificam os 41 personagens, os 11 monstros e as formas `druid_bear` e `druid_cat` de Helyna. Cada linha contém `[quadros, fps, impacto a partir de 1]` na ordem idle, walking, attacking1, attacking2, casting. A comparação cobre as quatro direções de cada ação (1.080 clipes).

| Diretório em `public/assets` | Excluídos | Bytes |
|---|---:|---:|
| portraits | 42 | 78.374 |
| spritesheets/characters | 56 | 8.407.851 |
| spritesheets/monsters | 11 | 2.281.059 |
| spritesheets/ragnarok | 31 | 6.916.565 |
| Total | 140 | 17.683.849 |

`preserved` guarda `[bytes, SHA-256]` antes e depois. Os 54 PNG e 41 WebP estão idênticos byte a byte. Nos 54 JSON a única diferença é a retirada de `meta.legacy`. Para reproduzir na raiz com a revisão de referência disponível:

```sh
pnpm exec node docs/evidence/gri-106/check-assets.mjs
```

Este verificador compara os artefatos e as capturas de rede desta entrega. Para mudanças futuras de arte, use `pnpm atlas:creatures --check` e o inventário corrente da GRI-36. Os roteiros antigos que exigiam a comparação de dois renderizadores foram arquivados como `.mjs.txt` e `.sh.txt` junto dos relatórios da época. Não integram o pipeline de exportação.

## Chromium, WebGL via SwiftShader, cache desabilitado

Para testar a aba FX vazia, copie [check-empty-fx.mjs](check-empty-fx.mjs) para o diretório com Playwright instalado e execute ali `GF_URL=http://localhost:5316 pnpm exec node check-empty-fx.mjs` com o Vite nessa porta. O teste cobre clique, recarga, histórico e retorno ao jogo.

- [Partida](new.jpg) e [retomada](resume.jpg): preferência antiga preenchida com os nomes de todo o catálogo, recarga e Continuar. [Debug](debug.jpg): velocidade ajustada para 2 e restaurada para 1. [Monitor ligado](monitor.jpg). [Ficha de Arthas](sheet.jpg): cinco ofertas, ficha e banco com [sete imagens carregadas de 64×64](avatars.json).
- [Combate](combat.jpg): em uma cena de teste, foram acionadas as habilidades do Slime, de Zairon e do Skeleton Necromancer. Dois Slimes da primeira geração e esqueletos dos dois lados. [Invocações](summons.jpg).
- [Alinhamento](alignment.json): com o time posicionado antes do combate, `checkRow(game.playerTeam.getChildren())` em [check-row.mjs](check-row.mjs) percorre cada quadro real da animação no Phaser, incluindo soltura e recuperação. Confere escala, linha dos pés, base e offset Arcade e profundidade da fileira. O corpo lógico de 64 px termina 8 px abaixo do pivô de chão desses rigs na escala 1. `mutation: true` indica que deslocar o corpo em 1 px no impacto foi detectado e que restaurar o offset recuperou o alinhamento.
- Prévia: [comparação de rigs](pilotos.jpg), [Helyna](helyna.jpg), [urso](druid_bear.jpg), [onça](druid_cat.jpg), [Arthas](arthas.jpg), [Lalatina](lalatina.jpg), [Freud](freud.jpg), [Statikk](statikk.jpg) e [portraits](Portraits.jpg). [FX](FX.jpg) não tem folhas SVG nesta revisão. Para provar a reprodução, o navegador interceptou o manifesto e serviu uma [folha sintética de dez quadros](fx-fixture.jpg) apenas nessa sessão.
- [Rede do jogo](network.json), [da ficha](sheet-network.json) e [da prévia](preview-network.json): todos os pares PNG/JSON presentes, nenhum dos 140 caminhos excluídos solicitado. O console do jogo registrou aviso React de prop desconhecida (`keepMounted`); sem erro de textura ou animação.
