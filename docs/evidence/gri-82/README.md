# GRI-82 — Maricuri

[Comparação a 1×](preview-maricuri-1x.webp) · [Impactos](preview-maricuri-impact.webp) · [Conjuração](preview-maricuri-casting.webp) · [Retratos](maricuri-portrait-sizes.png) · [Medições](maricuri-check.json)

## Arte e movimento

O SVG e o retrato legados orientaram a paleta e o equipamento. Maricuri é uma alquimista adulta de expressão concentrada. O rig proporcional estreita os ombros, expõe o pescoço e alonga os braços. Cabelo verde, óculos de latão na testa, jaleco comprido, roupa escura, botas e cinto com frascos acompanham repouso, caminhada, ataques e conjuração. A correia aparece por trás; nas laterais o braço pode encobrir o cinto. Compare [repouso e caminhada ampliados](preview-maricuri-4x.webp), [folha 1×](maricuri-sheet-1x.png) e [folha 4×](maricuri-sheet-4x.png).

| Ação | Ticks por direção | Gesto e equipamento transitório |
| --- | ---: | --- |
| Repouso / caminhada | 2 / 9 | Mãos livres, respiração e passada leve. |
| Ataque amplo | 8 | Recuo com frasco pequeno, clarão no 5º tick e acompanhamento. |
| Ataque curto | 6 | Preparação baixa com frasco pequeno, clarão no 4º tick e recuperação. |
| Conjuração | 7 | Frasco grande só no primeiro tick; depois, brilho e respingos presos à mão. |

Quadro lógico 64×64, pés (32, 56), origem (0,5; 0,75), corpo Arcade 64×64 sem deslocamento. Frascos do cinto a 1×, de ataque a 1,3× e de conjuração a 2×, sem margem extra. A pelve desce 0,65 px no arremesso lateral para compensar a flexão das pernas: no repouso e na conjuração a última linha opaca é sempre 55. [Limites por tick](bounds.json) incluem contorno e efeitos a partir de `OPAQUE_ALPHA`, sem a sombra translúcida. Nos ataques, x vai de 8 a 52 e y de 11 a 55, inclusive. Nenhuma borda tocada.

## Navegador

- `/preview/creature-maricuri`: 20 clipes de cada visual, oito impactos coincidentes. Guias, alinhamento, avanço, retorno, escala real e ampliações. `/preview/creature-pilotos`: 820 sprites, 20 de Maricuri, após integrar a migração de Nala. A [captura dos pilotos](preview-pilotos-impact.webp) usa a coluna da textura identificada pelos metadados, pois a grade ultrapassa o limite do canvas.
- [Arena mista](battle-atlas.webp): duas Maricuris, Iago e Rodolfo contra Zombie, Skeleton e Slime. A segunda cópia mantém uma textura e 20 animações. Vitest exercita a escolha herdada com semente e compara os próximos sorteios e os disparos nos dois visuais.
- **Origem (F1):** na [soltura da conjuração](casting-release-atlas.webp), o primeiro `translateCanvas` do frasco é comparado ao centro do efeito em `handL`, calculado pelo esqueleto da pose. Em combate para cima, a diferença foi inferior a 0,01 px na conjuração, no recast e nos dois ataques. O [SVG](casting-release-legacy.webp) mantém (x, y − 14). `MaricuriRig.test.ts` confere os doze pontos de soltura nas quatro direções pelos nomes de quadro efetivamente exportados. As capturas de soltura renderizam o quadro sem avanço do relógio.
- **Ataques (F2):** em `fighting`, `startAttack()` aciona o `landAttack()` real, com variante e mira controladas. Um único inimigo fica no raio e cada nuvem e seu veneno expiram antes do próximo ataque. No [quadro 5](attacking1-release-atlas.webp) e no [quadro 4](attacking2-release-atlas.webp) nasce um único frasco. Cada detonação produz `Acid Flask` no alvo. O primeiro pulso de veneno reduz a vida e seu valor arredondado coincide com o texto visível sobre o alvo ([ataque amplo](attacking1-atlas.webp), [ataque curto](attacking2-atlas.webp)). Ver `atlasFight.attacks` e `legacyFight.attacks` no JSON para tempos, posição, vida anterior/posterior e texto.
- [Frascos](flasks-atlas.webp) e [nuvens](clouds-atlas.webp): só depois dos ataques isolados a classe inicia a conjuração e Sorcerer a repete. Em passos de 1/60 s, os dois visuais completaram os sete quadros a 14 FPS em 500 ms; o recast terminou aos 1.000 ms. Disparos em 0 e 500 ms. A primeira detonação precedeu a morte; a segunda ocorreu depois. Houve dano de veneno e nenhum efeito pendente ao expirar. Vitest também encerra a rodada durante o voo.
- Menu de debug com recarga: [atlas](reversal-atlas.webp) → [SVG](reversal-legacy.webp) → atlas. Mesmos DTOs do time (incluindo posição e itens), banco, loja, andar, ouro e vidas. A remoção da entrada em um catálogo isolado inicializa o registro e solicita somente o SVG de Maricuri, preservando os demais personagens migrados.
- [Retrato 4×](maricuri-portrait-4x.png): primeiro `idle_0` frontal, recorte de 22 px em (21, 10), WebP sem perdas com cantos transparentes. A folha de retratos mostra 64/48/35/30/20 px e círculo. Histórico real: [novo](portrait-history-atlas.webp) e [legado](portrait-history-legacy.webp). O `img` completo mede 48×48, com 64×64 naturais. Os SHA-256 servidos conferem com os arquivos locais; ao restaurar, volta o hash do rig.

### Ataque que completa a mana (F3)

`atlasFight.manaHit` e `legacyFight.manaHit` registram uma rodada adicional do cenário de combate, com o recast isolado. No quarto quadro de `attacking2` para a esquerda, o ganho de mana dispara `Alchemical Detonation` antes de `Acid Flask` no mesmo passo. O roteiro observa a pose antes do `onHit` e compara a primeira posição desenhada de cada frasco com a mão da pose correspondente. O SVG conserva a origem comum.

## Custo

| Métrica | SVG | Rig |
| --- | ---: | ---: |
| Página | 576×1280 | 665×203 |
| RGBA (KiB) | 2.880 | 527,3 |
| Download (bytes) | 46.804 | 202.794 (155.327 PNG + 47.467 JSON) |
| Quadros | 180 células, 128 usadas | 128 reproduzidos, 116 nomes, 80 regiões únicas |
| Retrato (bytes) | 1.792 | 4.080 |
| Mediana de carga (ms) | 1.784 | 1.292 |

Sete amostras por visual no Chromium 159 headless com SwiftShader, pelo carregador do jogo em cenas temporárias e URLs sem reaproveitamento de cache. O atlas fica abaixo de 300 KB e usa 18,3% da memória RGBA anterior. Os tempos refletem a carga do servidor compartilhado. **Pendente:** critério 7 da GRI-36, desempenho em desktop com GPU física.

## Reprodução

1. `pnpm atlas:creatures --sheet /tmp/opencode/maricuri`, `pnpm atlas:creatures --check` e `pnpm exec node docs/evidence/gri-82/bounds.mjs`.
2. `pnpm test` para a suíte. Em mutações temporárias em memória, omitir os óculos, fixar a variante ou suprimir a chamada de animação da conjuração fez os testes correspondentes falharem.
3. Usar o comando de `run-in-docker.sh` com Playwright 1.65.1 e diretório de saída vazio. Alternativamente, iniciar `pnpm dev-nolog --port 7182` e executar uma cópia de `maricuri-check.mjs` junto ao Playwright com `GF_OUT` apontando para a saída. O script grava PNGs (aqui comprimidos em WebP) e o JSON bruto. Para repetir só o combate após medir, `GF_COMBAT_ONLY=1` exige os mesmos hashes; `GF_PREVIEW_ONLY=1` repete só as prévias e grava `preview-check.json`.
