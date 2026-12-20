# GRI-178 · Exploração da Dark Dungeon

Em **Jogar → Aventura**, escolha Laherce, tamanho médio, andar inicial e seed `42`. Aponte para um adversário para atacar ou desvie a mira para passar correndo. Abra a saída com **E**. Ao voltar, observe o trecho já explorado no minimapa e a pedra sob a névoa. A inspeção da pausa exibe a planta completa para testes.

| Vídeo | O que observar |
| --- | --- |
| [Exploração](exploracao.mp4) | A saída da sala inicial, a porta e a descoberta do corredor. |
| [Patrulha](patrulha.mp4) | Aproximação de Maximus na planta pequena. |
| [Perseguição](perseguicao.mp4) | Recuo de Laherce na planta média. |
| [Combate](combate.mp4) | Trechos dos três pilotos e confronto com arqueiro. |
| [Grande](grande.mp4) | Travessia com Megumin. |
| [Torre](torre.mp4) | Troca de modo e continuação da rodada na Catedral Congelada. |

As travessias usam teclado e mouse do Playwright. O teste consulta a planta para escolher o caminho e observa os estados; não muda vida, velocidade ou atividade dos monstros. Para evitar ultrapassar o destino por latência, o roteiro de vídeo solta a tecla no quadro em que chega ao ponto. O cenário complementar do arqueiro usa **Inspecionar planta → Ir para área**. O teste da Torre compara os dados persistidos antes e depois da Aventura e exige que a próxima rodada grave o progresso. Os arquivos MP4 são recortes de gravações do navegador.

O trecho final do [combate](combate.mp4) com Laherce e o arqueiro foi acelerado em 5× por causa do custo do SwiftShader. As capturas WebGL em 1920 × 1080 mostram a mesma entrada nos presets [Econômico](low.jpg), [Normal](normal.jpg) e [Alto](high.jpg), além da [sala do arqueiro](archer.jpg). O teste compara a descoberta nos três presets e verifica a posição da luz depois da física. As travessias foram gravadas em Canvas a 1366 × 768, inclusive o [combate de Megumin](grande-2592-480.jpg).

## Continuidade e reinício

O roteiro de geometria da A02 congela inimigos para isolar a travessia até o portão. Com seed `42`, as três escalas atingiram o limite de 16 regiões sem ultrapassá-lo. A entrada já tinha saído do cache ao alcançar o chefe e ainda figurava entre as células exploradas. Ao reaplicar a seed, o teste comparou a composição e as posições iniciais, a descoberta, as texturas da Aventura, as luzes, o ouvinte de sincronização e a quantidade de objetos com a primeira carga. Depois aplicou `43` e confirmou a troca da planta.

| Escala | Monstros | Objetos na entrada e após reiniciar | Ouvintes de sincronização | Texturas de névoa e minimapa |
| --- | ---: | ---: | ---: | ---: |
| Pequena | 3 | 193 | 1 | 2 |
| Média | 11 | 353 | 1 | 2 |
| Grande | 18 | 533 | 1 | 2 |

## Medição separada da gravação

Chromium headless em Linux, Canvas por software (`--disable-webgl`), 1366 × 768, qualidade padrão. Servidores Vite locais. Laherce, grande, seed `42`, duas primeiras ligações em direção ao chefe. Intervalos entre eventos `postupdate` medidos com `performance.now()`. Uma passagem por versão, sem gravação, no mesmo host compartilhado. A variação do host e a composição diferente dos encontros impedem interpretar a diferença como ganho garantido.

| Versão | Tempo | FPS médio | p95 | p99 | Pico de regiões | Texturas finais | Objetos finais | Luzes | Ouvintes postupdate¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A02 `06b337f4` | 13,03 s | 37,1 | 65,1 ms | 79,5 ms | 16 | 294 | 453 | 0 | 3 |
| A03 antes das correções `453af8ba` | 12,61 s | 40,4 | 61,6 ms | 73,9 ms | 16 | 294 | 551 | 0 | 3 |
| A03 com descoberta parcial `01641c90` | 11,54 s | 59,5 | 17,9 ms | 28,7 ms | 16 | 294 | 551 | 0 | 3 |

¹ Inclui o observador do teste. A contagem global de texturas também varia com as regiões carregadas. A névoa usa uma textura de 19 × 12 blocos de 32 px nesse viewport; com o minimapa de 180 × 150 px são cerca de 1 MiB de RGBA. A superfície auxiliar de terreno da planta grande ocupa cerca de 0,95 MiB no Canvas. São estimativas de pixels, sem custos internos do navegador ou do driver.

Na revisão `01641c9015cfbd8e97a7e8210f2ac3256bb1abdb`, a travessia terminou com 3 dos 18 monstros próximos, nenhum intermediário e 15 distantes. O roteiro registrou patrulha, perseguição, combate e busca. Foram 43 buscas de caminho (3,73/s) e 1,6 ms acumulados em `route`.

`DungeonVisibility.update` acumulou **227,2 ms** na travessia final, incluindo `discoverFloor`. O desenho das máscaras na névoa e no minimapa entra nos tempos de quadro e fica fora desse contador. As duas máscaras de piso em memória ocupam juntas 1,69 MiB na planta grande (96 × 72 lajes, 32 inteiros de 4 bytes por laje em cada máscara). A meta de 60 FPS sustentados em desktop com aceleração de hardware permanece sem confirmação.

## Reprodução

Com as dependências do Chromium instaladas, use `pnpm dev-nolog --port 6198` e, em outro terminal:

```sh
pnpm test game-adventure --maxWorkers 2
export PREVIEW_URL=http://localhost:6198
PERF=1 pnpm exec node --test __tests__/game-adventure/Exploration.browser.test.cjs
ADVENTURE_SHOTS=/tmp/opencode/gri178 pnpm exec node --test __tests__/game-adventure/Exploration.browser.test.cjs
pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/*.browser.test.cjs
```

Para comparar a A02, mantenha o roteiro da A03 e aponte `PREVIEW_URL` para o servidor da base. Neste servidor o Chromium local não encontrou `libnspr4.so`; as execuções usaram a imagem Playwright `v1.65.1-noble` com as dependências e o navegador do projeto montados para leitura.
