# GRI-205 · Rei Esqueleto

Na prévia `/?preview=expedition`, abra **Jogar → Aventura**, escolha **Maximus**, seed `42`, inicie e clique em **Grupo completo → Antessala**. Pressione **E** e confirme **Enfrentar**. Observe o estado **Esquivando** e a retomada do combate na lista do grupo. Para o andar avançado, clique em **10** antes de preencher o grupo. Para testar com itens, use **Equipamentos** antes da antessala.

## Comparação de dano

Perda de vida por impacto, com rolagem central, sem crítico, sem cura ou escudo. Antes e depois medidos em `AdventureBossCombat.test.ts` usando o perfil do Rei, `scaleEnemy`, `calculateDamage` e `takeDamage`. A coluna sem armadura corresponde a Laherce, Vania e Arthas. As duas últimas colunas mostram Maximus com Grok (Colossi), na prévia sem equipamentos.

| Golpe | Aviso (ms) | Multiplicador | Sem armadura, 1 | Sem armadura, 10 | Colossi, 1 | Colossi, 10 |
|---|---:|---:|---:|---:|---:|---:|
| Golpe real | 600 → 850 | 240% AD | 35 → 84 | 66,5 → 159,6 | 63 | 119,7 |
| Decreto do Rei | 1100 | 200% AP | 55 → 110 | 104,5 → 209 | 82,5 | 156,75 |
| Sepultura profana | 1500 | 240% AP | 55 → 132 | 104,5 → 250,8 | 99 | 188,1 |
| Execução real | 950 | 220% AP | 55 → 121 | 104,5 → 229,9 | 90,75 | 172,425 |

Sem Colossi, a sequência em Maximus passa de 180 para 402,3 no primeiro andar e de 342 para 764,37 no décimo. O teto bruto após crítico é 180 e 342 respectivamente. As comparações restauram a vida entre golpes. Não representam a duração de uma luta.

## Evidência no navegador

| Partida | Vídeo e dados | Resultado |
|---|---|---|
| Solo · seed 42 | [Vídeo](Solo.webm) · [Medições](Solo.json) | Arthas escapou dos quatro formatos e pela lateral junto à parede. Maximus parado recebeu os quatro impactos. Com movimento manual, evitou todos na fase enfurecida. |
| Cooperativo · seed 182 | [Anfitrião](Coop.webm) · [Convidado](Coop-j2.webm) · [Medições](Coop.json) | Chromium e Firefox, WebRTC com sinalização local. O convidado recebeu os quatro avisos e o encerramento de cada um. A vida do anfitrião e a de Arthas coincidiram nos dois clientes após os impactos. As gravações começam na abertura de cada navegador; use o nome do golpe para alinhar as cenas. |
| Andar 10 · seed 42 | [Vídeo](Andar10.webm) · [Medições](Andar10.json) | Os quatro valores com Colossi conferem com a tabela. |

Nos 15 impactos registrados, o roteiro leu as duas camadas visíveis do número arredondado e verificou partículas novas na posição da vítima no evento de dano. Nos sete quadros de aviso, contou de 406 a 3.210 pixels da borda na região da arena. Para preservar o quadro em renderização lenta, a captura solo suspende o laço do navegador após o desenho e o retoma logo após a captura. A simulação continua pelo relógio de combate.

- [Golpe real](0-stay.png) · [Decreto do Rei](1-stay.png) · [Sepultura profana](2-stay.png) · [Execução real](3-stay.png)
- [Parede](0-wall.png) · [Impacto de 63 no humano](impacto.png) · [Círculos sobrepostos com Arthas congelado](2-ice.png) · [Instante anterior ao cancelamento](1-cancel.png)

Arthas congelado permaneceu em (4177, 1186) e perdeu 132 de vida uma única vez. O cancelamento do cone por congelamento do chefe não produziu dano. No ensaio de progressão com equipamentos, Maximus, Laherce e Megumin completaram dois andares em solo e retomaram o terceiro com os cinco companheiros e 60 de ouro. O teste também confere as chaves da Torre antes e depois.

## Reprodução automatizada

Com os navegadores Playwright disponíveis e a prévia Vite em execução:

```sh
pnpm dev-nolog --host 127.0.0.1 --port 19205 --strictPort
```

Em outro terminal:

```sh
export PREVIEW_URL=http://127.0.0.1:19205 LOCAL_SIGNAL=1
WIDTH=1024 HEIGHT=640 ADVENTURE_SHOTS=docs/evidence/gri-205 pnpm exec node --test __tests__/game-adventure/expeditionEvasion.cjs
pnpm exec node __tests__/game-adventure/expeditionPixels.cjs
pnpm exec node --test --test-name-pattern='Maximus|Laherce|Megumin' __tests__/game-adventure/expeditionBrowser.cjs
CHROMIUM_GUEST=1 pnpm exec node --test --test-name-pattern=Coop __tests__/game-adventure/expeditionBrowser.cjs
```

`LOCAL_SIGNAL=1` troca as descrições de sessão localmente. Os dados do jogo trafegam pelos canais WebRTC. Soketi e TURN externos ficam fora deste ensaio. Para o teste mais longo de progressão cooperativa, o Firefox excedeu o prazo de entrada. Repetimos com `CHROMIUM_GUEST=1` (dois processos Chromium independentes). O grupo de dois humanos e quatro NPCs chegou ao terceiro andar com 60 de ouro, retomou a partida e reanimou o anfitrião. A gravação dos quatro golpes usou Chromium e Firefox.

`expeditionEvasion.cjs` prepara posições, sequência, vida, congelamento e rolagem. O relógio da cena, a física, as decisões e o dano rodam no jogo. O humano fica parado em `stay` e usa **S** em `dodge`, na fase enfurecida. O vídeo solo reúne as duas sequências, a parede (`wall`), os círculos sobrepostos com Arthas congelado (`ice`) e o cancelamento por congelamento do chefe (`cancel`). Os arquivos PNG mostram o aviso antes do impacto. `expeditionPixels.cjs` conta pixels da borda laranja no recorte da arena.

Nos JSON, `start` e `end` usam milissegundos de combate. `frames` contém tempo, preparação restante, X, Y e estado do primeiro Arthas. `before` e `after` registram posição, velocidade, vida, escudo e pertencimento à área. `hits` registra os impactos. Os intervalos observados podem exceder a duração nominal pelo passo em que se esgotou a preparação.

`AdventureStrike.test.ts` cobre `hit`, `clearance`, `crosses` e `exits`. `AdventureCompanionEvasion.test.ts` cobre navegação, margem e reutilização. Mutações via transformação temporária do Vitest fizeram falhar os casos correspondentes ao abrir a borda, ignorar paredes, retirar a prioridade da fuga, repetir a vítima e remover o teto crítico. A transformação não integra o jogo.

Medição local em Node com módulos Vite: cinco chamadas de `escapeRoute` por amostra, seis círculos sobrepostos em uma sala aberta, 50 amostras de aquecimento e 500 medidas. Mediana de 0,17 ms e percentil 95 de 1,34 ms por grupo de cinco rotas. A medição cobre o planejamento inicial sem renderização. O teste de corredor verifica que a reutilização da rota direta dispensa novas buscas no mapa.
