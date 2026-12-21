# GRI-186 · Catedral Congelada e Floresta Esquecida

Abra `/?preview=expedition`, selecione Jogar → Aventura, escolha a miniatura, o tamanho Pequena e a seed. A prévia usa sua própria chave de armazenamento. Para acessar a câmara, use Grupo completo → Antessala → E → Enfrentar. Em dupla, confirme nos dois clientes.

## Reprodução

Com `pnpm dev-nolog --port 5186`, Chromium e FFmpeg do Playwright disponíveis:

```sh
PREVIEW_URL=http://127.0.0.1:5186 CHROMIUM_GUEST=1 ADVENTURE_SHOTS=docs/evidence/gri-186/solo pnpm exec node --test __tests__/game-adventure/AdventureA11.browser.test.cjs
PREVIEW_URL=http://127.0.0.1:5186 CHROMIUM_GUEST=1 LOCAL_SIGNAL=1 DUNGEON_SEED=186 ADVENTURE_SHOTS=docs/evidence/gri-186/dupla pnpm exec node --test __tests__/game-adventure/AdventureA11.browser.test.cjs
pnpm exec vitest run __tests__/game-adventure/DungeonThemes.test.ts
```

O roteiro assistido usa Maximus, Canvas, preset Econômico, seed 42 em solo e 186 em dupla. Os clientes usam WebRTC e sinalização de teste local. `-j2` identifica a perspectiva do convidado. O teste desloca o herói para a loja e o baú, reúne o grupo pela prévia e provoca a morte do chefe após o aviso de faixas para verificar vitória e descida. No solo, recarrega o jogo e retoma o segundo andar. Esses atalhos não medem dificuldade nem tempo de uma partida natural.

## Geração e arte

`DungeonThemes.test.ts` exercita mil seeds por tamanho e tema, mais contingências. A cobertura inclui desvios, selamento, acesso, patrulhas, reserva de tesouro, máscaras e portas. A primeira execução em navegador encontrou uma colisão entre um integrante da formação horizontal e o pilar de gelo. Os pilares da sala final passaram para as diagonais externas e o teste cobre o espaço da formação nos dois eixos.

Normais adicionais em `public/assets/arenas`: `frozen-cathedral-normal.png`, `frozen-cathedral-adventure-normal.png`, `forgotten-forest-normal.png` e `forgotten-forest-adventure-normal.png`. Os atlas difusos preexistentes foram preservados. As peças novas usam o atlas complementar de cada tema e o material original da Torre.

`sha256sum --check docs/evidence/gri-186/arenas.sha256` confirmou os 20 arquivos anteriores. Os novos PNG e JSON somam 4.092.960 bytes. A soma das dimensões de todos os PNG novos a quatro bytes por pixel é 51.152.848 bytes. É o custo agregado dos dois temas, sem estimar a memória de vídeo efetivamente ocupada em uma partida.

## Percurso por comandos · seed 73

Use os mesmos comandos de navegador com `AdventureA11Route.browser.test.cjs`, `DUNGEON_SEED=73` e outro diretório de saída. O piloto usa Laherce, percorre a planta com comandos de movimento, abre portas e tenta esquivar. Em dupla o convidado aguarda na entrada até a convocação. O percurso termina na resolução da batalha. Os vídeos estão em VP9 a 10 quadros por segundo; as medições usam o delta do jogo antes da compactação.

| Catedral Congelada | FPS médio | p95 do quadro | Resultado |
|---|---:|---:|---|
| [Solo](frozen-cathedral-route-73.webm) | 10,34 | 143 ms | Vitória |
| [Anfitrião](frozen-cathedral-route-73-coop.webm) | 8,66 | 162 ms | Vitória |
| [Convidado](frozen-cathedral-route-73-coop-j2.webm) | 8,71 | 153 ms | Vitória |

Os três clientes registraram Martelo Glacial, Galerias de Gelo, Prisão Cristalina e Sentença Invernal. A planta da Catedral inclui tesouro especial na sala 0. O ambiente Chromium headless em Canvas, com gravação e outras verificações concorrentes, ficou abaixo da meta de 60 FPS. Não há comparação controlada com a Dark Dungeon nesta medição.

## Floresta Esquecida · seed 73

O piloto de exploração inicialmente travou na curva da porta. O roteiro agora usa as células abertas e considera o deslocamento do pivô em relação ao corpo. Na [tentativa solo](derrota-forgotten-forest-route-73.webm) a arqueira passou pela porta e morreu no encontro com os lobos. Para isolar a batalha final, `A11_CHAMBER=1` em `AdventureA11Route.browser.test.cjs` usa Grupo completo e Antessala. Todo o combate a partir daí acontece com os comandos do piloto, sem alterar a vida do chefe.

| Floresta Esquecida | FPS médio | p95 do quadro | Resultado |
|---|---:|---:|---|
| [Solo](forgotten-forest-chamber-73.webm) | 9,71 | 173 ms | Vitória |
| [Anfitrião](forgotten-forest-chamber-73-coop.webm) | 8,58 | 168 ms | Vitória |
| [Convidado](forgotten-forest-chamber-73-coop-j2.webm) | 7,89 | 167 ms | Vitória |

As três perspectivas registraram Esmagamento, Raízes Rastejantes, Emaranhado e Ira da Floresta. Para comparar a geometria em Pequena, primeiro andar, a seed 39 tem tesouro na sala 11 e portão vertical; a 41 tem portão horizontal.

## Floresta Esquecida · percurso da seed 39

Com `WIDTH=1024 HEIGHT=640 DUNGEON_SEED=39` e `--test-name-pattern=Floresta`, o piloto passou pelas portas e curvas, evitou os encontros laterais e derrotou o Ent sem teletransporte ou alteração de vida. Os dois testes terminaram em `won`. No cooperativo, o convidado caiu durante o combate e recebeu a vitória do grupo. O último valor de vida do Ent observado pelo convidado ainda era positivo quando a vitória chegou; a captura não confirma a ordem de atualização do último quadro.

| Perspectiva | FPS médio | p95 do quadro |
|---|---:|---:|
| [Solo](forgotten-forest-route-39.webm) | 22,02 | 92 ms |
| [Anfitrião](forgotten-forest-route-39-coop.webm) | 13,56 | 145 ms |
| [Convidado](forgotten-forest-route-39-coop-j2.webm) | 13,22 | 145 ms |

## Verificações

- Na exploração da seed 39, uma curva exigiu alinhamento exato. A escavação agora preserva duas células de passagem entre seções. O teste de regressão percorre as interseções livres de quatro células e exige acesso a todas as salas da Floresta. As gravações da seed 73 antecedem esse ajuste.
- `pnpm exec vitest run __tests__/game-adventure --maxWorkers=3 --testTimeout=120000`: 390 casos passaram em 43 arquivos após o ajuste, incluindo as 6.000 plantas, as contingências, os oito ataques e a retomada nos três temas.
- `pnpm test --maxWorkers=4 --testTimeout=180000`: 6.725 passaram, 64 ignorados, um timeout na exportação de retratos. `VIPS_CONCURRENCY=2 RAYON_NUM_THREADS=2 pnpm exec vitest run __tests__/creature-rig/RigPortraitExporter.test.ts` passou com o catálogo completo em 478 segundos. A execução global precedeu o ajuste das curvas.
- Build e inventários de `public` e `dist` aprovados: 139 FX, 61 itens, 60 visuais de criaturas. As 24 miniaturas foram verificadas.
- `pnpm exec tsc --noEmit` reportou 23 declarações sem uso (TS6133) em arquivos fora da alteração.
- Faltam medições comparativas da Torre e da Dark Dungeon, ciclos prolongados de memória, WebGL nos diferentes presets e a matriz de desconexão, disputas de interação, reanimação e retomada em dupla para os novos temas.
