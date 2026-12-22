# GRI-189 · Covil do Dragão

Base de comparação: `8c36d04a`. Linux, Chromium headless da imagem Playwright v1.65.1-noble, 1366 × 768, preset baixo. Os MP4 são capturas a 4×, com a resolução original. Use os tempos medidos pelo navegador para avaliar desempenho. As gravações de desenvolvimento antecedem o último ajuste de faíscas e dissipação dos FX.

## Reproduzir

`pnpm dev-nolog`, abrir `/?preview=expedition` → Jogar → Aventura → Expedição → Covil do Dragão, pequena, andar inicial. Escolher Maximus, usar Grupo completo → Antessala → E → Enfrentar. Os atalhos servem para observar os ataques. A espécie e a ordem são sorteadas por andar:

* [108](bosses/108.mp4): Dragão Ancião com `dragon-bite`, `tail-sweep`, `elder-breath`. Flanquear o setor e atravessar a lateral da faixa. [Retomada durante o sopro](resume/108-2.mp4).
* [133](bosses/133.mp4): Dragão Ancião com `ember-rain`, `void-waves`, `death-touch`. Procurar intervalos entre círculos. [Retomada durante a chuva](resume/133-0.mp4).
* [42 na Masmorra](bosses/42.mp4): controle com o mesmo tamanho e grupo.

O teste de retomada pausa no instante da gravação e compara espécie, plano, golpe, preparação, guardas, pontos, ângulo e tempo restante com a cena restaurada. Os índices identificam a posição na rotação sorteada.

## Percursos

Dracula solo e Dracula com Frank em dois Chromium independentes, sinalização local. O piloto usa teclado, mira e interface de inventário. O teste exige tesouro, venda, compra, equipamento, recrutamento, vitória, recompensa, escada e recuperação do NPC e do tema no andar seguinte. Sem atalhos de preparação ou alteração de atributos.

| Covil | Solo | Dupla: estado na vitória | Retomada em dupla |
|---|---|---|---|
| 186 | [vídeo](solo/186.mp4) | nível 2, XP total 217, vida 550,55/550,55 | andar 2 confirmado |
| 191 | [vídeo](solo/191.mp4) | nível 2, XP total 218, vida 500,5/500,5 | andar 2 confirmado |

As primeiras repetições com gravação excederam o prazo, inclusive uma recarga quando o servidor local encerrou. As duas jornadas completas em dupla passaram sem gravador, com servidor contínuo. O teste separado de disputa e reconexão foi gravado nas duas pontas: [anfitrião](coop/Covil%20do%20Dragão.mp4) e [convidado](coop/Covil%20do%20Dragão-j2.mp4).

Para executar, defina `PREVIEW_URL` com a origem do Vite e `CHROME_PATH` com o Chromium. Use `pnpm exec node --test --test-timeout=720000 __tests__/game-adventure/AdventureA14Journey.browser.test.cjs` com `ROUTE=186,191` e `CHROMIUM_GUEST=1`. Adicione `LOCAL_SIGNAL=1` para dupla. `ADVENTURE_SHOTS` habilita gravação. Os arquivos `AdventureA14{Boss,Coop,Metrics,Soak,Tower}.browser.test.cjs` usam a mesma infraestrutura. Para Boss, `STRIKE=2` seleciona o sopro. Para Metrics, `WEBGL=1` ativa SwiftShader.

### Percursos nos temas anteriores

Seeds com vitória, descida e retomada em execuções individuais. XP total do anfitrião na vitória quando registrado abaixo. O tempo é o relógio de combate desde a entrada até a vitória, em segundos. A lista reúne tentativas bem-sucedidas em diferentes rodadas de teste; não representa a taxa de sucesso de uma bateria única.

| Tema | Solo | Dupla | XP em dupla | Tempo em dupla |
|---|---|---|---:|---:|
| Masmorra | 334 | 1332 | 176 | 99,6 |
| Catedral Congelada | 64 | 622 | 257 | 206,2 |
| Floresta Esquecida | 80 | 1097 | 181 | 113,8 |
| Trono Infernal | 39 | 342 | 194 | 116,0 |
| Necrópole | 423, 902 | 423 | 165 | 122,2 |
| Templo Celestial | 6910, 617 | 6910, 617 | 216 (6910) | 158,2 (6910) |
| Vazio Abissal | 4788, 1373 | 4788, 772 | 259 (772) | 109,7 (772) |

Em Masmorra, Catedral, Trono e Vazio, Frank acompanha o anfitrião durante a exploração por comandos de teclado. Nos demais temas, o convidado responde às convocações e luta na câmara. As seeds 1332 da Masmorra e 772 do Vazio tiveram derrota com o segundo cliente parado e vitória com acompanhamento. Houve derrotas também nas aproximações ao tesouro (Masmorra 334, 1212 e 1514; Catedral 64 e 349; Trono 521), à loja (Vazio 246) e ao recrutamento (Trono 39 e 302, Necrópole 902 em dupla, Vazio 772 e 1326 solo). Na loja, o piloto passou a vender componentes primeiro, priorizar equipamentos completos, respeitar as Luvas do Ladrão e confirmar fusão quando a interface pede. O tempo de resposta dos clientes e a ordem de coleta interferem no resultado.

Os vídeos de jornada são do Covil. Nos demais temas registramos os percursos por tabela. Não há gravação isolada de cada espécie nem telemetria por golpe de todas as formações. As jornadas de navegador cobrem o tamanho pequeno e o primeiro avanço; os outros tamanhos e andares entram nas simulações.

## Economia e progressão simuladas

`GRI214_OUT=/tmp/opencode pnpm test DungeonTreasure.test --testTimeout=180000` exporta por tema e tamanho. [Antes](balance/before.csv) e [depois](balance/after.csv) usam as mesmas amostras, 3.000 por combinação. `g4` e `buy4` são o ouro por carteira e a fração com poder de compra de componente em quatro humanos. O bônus do baú comum pequeno entra uma vez, antes da divisão: 12 para três humanos, 28 para quatro. Os demais tamanhos, duplas e solo permanecem iguais. A compra ainda depende de explorar; a Masmorra tem o menor índice final.

| Pequena, quatro humanos | Antes | Depois |
|---|---:|---:|
| Masmorra | 18,13% | 35,00% |
| Catedral | 18,30% | 74,97% |
| Floresta | 18,87% | 78,53% |
| Trono | 19,33% | 71,40% |
| Necrópole | 17,90% | 52,00% |
| Templo | 18,03% | 78,00% |
| Vazio | 18,53% | 82,40% |
| Covil | 18,27% | 82,07% |

`A14=1 pnpm test AdventureA14Progression` gera [progressão](balance/progression.csv) e [formações](balance/formations.csv). Seeds 42, 108, 133 e 182, oito temas, três tamanhos, vinte andares consecutivos; amostras nos andares 1, 2, 5, 10, 15 e 20. Caminho mínimo pelo grafo, união com o caminho da loja ou todas as salas. Cada rota credita mortes projetadas e o chefe uma vez. A matriz cruza 18 composições de humanos/NPCs e quatro estilos em 124.416 observações. Vida base escalada e soma do CR dos grupos multiplicada pelo fator de poder são indicadores teóricos. A matriz presume conclusão e não estima taxa de vitória, cura ou sobrevivência. Mantivemos as curvas de combate e XP.

### Revisão 1 — combate por formação

[Resultados individuais](balance/combat.csv): 36 pares, quatro formações por cenário, oito temas e dois extremos do Covil. Um herói conduzido pelo piloto e dois ou cinco NPCs, rota direta sem compras. O primeiro nome de `party` é o líder. Cada execução recria a cena; o nível inicial estima apenas os andares anteriores (chefe e metade do orçamento comum por andar). No andar medido, IA, física, dano e XP rodam na cena em passos de 1/30 s, sem desenho. `xp` é o ganho efetivo. `fallen` encerra a travessia quando o líder cai, mesmo com NPCs vivos. `lost` é derrota na câmara. `falls` conta quedas individuais, inclusive de quem voltou.

Com as prévias de `8c36d04a` e da revisão nas portas 18192 e 18189, respectivamente, executar em Chromium:

```sh
export BASELINE_URL=http://127.0.0.1:18192 CURRENT_URL=http://127.0.0.1:18189 WIDTH=960 HEIGHT=540
BEFORE=1 pnpm exec node --test __tests__/game-adventure/AdventureA14CombatMatrix.browser.test.cjs
pnpm exec node --test __tests__/game-adventure/AdventureA14CombatMatrix.browser.test.cjs
```

Cada linha `MEASURE` registra a combinação efetiva depois da preparação da prévia. O Covil não existia na base: seu controle usa a revisão com o adicional do baú desligado. Como a rota dispensa compras e tem um único humano, esse par mede a variação entre execuções. Seeds, chefes e equipes coincidem nos 36 pares; o combate pode variar. Médias antes → depois em segundos e dano recebido pelo grupo. Travessia inclui quedas; médias do chefe incluem apenas quem entrou na câmara.

| Formação | Vitórias / 9 | Quedas do líder na rota | Derrotas no chefe | Tempo rota | Tempo chefe | Dano rota | Dano chefe |
|---|---:|---:|---:|---:|---:|---:|---:|
| Corpo a corpo | 9 → 9 | 0 → 0 | 0 → 0 | 52,3 → 53,6 | 35,2 → 32,6 | 1943 → 1936 | 903 → 799 |
| Distância | 3 → 5 | 4 → 4 | 2 → 0 | 49,3 → 47,2 | 15,4 → 17,4 | 816 → 676 | 520 → 334 |
| Suporte | 5 → 6 | 3 → 3 | 1 → 0 | 65,1 → 63,3 | 53,7 → 55,8 | 2237 → 2021 | 2318 → 2222 |
| Mista | 7 → 5 | 1 → 2 | 1 → 2 | 54,6 → 52,3 | 38,1 → 36,3 | 1967 → 2178 | 1098 → 1304 |

Mantivemos as curvas globais. Corpo a corpo venceu todos os cenários. Distância e suporte perderam o líder na travessia da Catedral, do Trono e do Vazio nas duas séries, inclusive em andares iniciais. No Covil 20, distância caiu antes do portão e os outros três grupos venceram em ambas as séries. Reduzir a escala de todos os chefes não resolveria essas quedas. A rota sem loja e o piloto que avança à frente dos NPCs limitam a interpretação: uma execução por lado não permite atribuir a mudança de vitórias da formação mista ao ajuste econômico nem generalizar as taxas para jogadores humanos.

### Revisão 3 — composição do grupo e mira dos convidados

[54 execuções de combate](balance/groups.csv), uma por combinação. `AdventureA14CombatMatrix.browser.test.cjs` com `GROUPS_MATRIX=1`, `CURRENT_URL` apontando para a prévia e `CASE='Covil do Dragão1,Covil do Dragão20'` para os quatro estilos; controle com `CASE='Catedral Congelada2' STYLES=melee`. Em cada cenário repetimos seed, andar, tamanho, nível de entrada, rota ao portão e ordem dos heróis. Os primeiros `humans` assentos usam controle humano e os demais usam IA de companheiro. Comparamos 1+2, 2+1, 1+5, 2+4, 3+3 e 4+2. Assim é possível comparar a troca de controle com elenco fixo e o acréscimo de três NPCs aos mesmos humanos.

A cena do anfitrião roda localmente em Chromium. Os convidados automatizados seguem o líder e enviam pela replicação a direção normalizada até o inimigo visível mais próximo com linha de visão. A mira anterior ficava zerada e impedia a seleção manual; repetimos as 54 execuções. O teste confere a composição usada pela dificuldade e a confirmação dos comandos. Não mede latência ou habilidade de jogadores reais. `fallen` encerra a rota na queda do líder; `ally-fallen` indica chegada sem todos os humanos vivos. O piloto não reanima aliados na travessia. Tempos em ms; zero na câmara significa que o grupo não entrou. Os resultados podem variar entre execuções mesmo com a planta fixa.

`rangedGuestHP` registra por convidado de perfil à distância a vida retirada de inimigos do andar, incluindo golpes letais e excluindo dano excedente. Contamos a redução de vida no `takeDamage` atribuído ao convidado ativo, com partida em andamento e alvo local, vivo e alcançável pela linha de visão. Campo vazio indica ausência desses convidados. Os zeros permanecem na amostra. Em cada grupo cooperativo do estilo à distância exigimos dano positivo de Jadis. Controle negativo no andar 20, seed 133, 2+1: zerando a mira e desativando só a verificação de normalização em memória, o teste falhou por `jadis:0.00` mesmo com comandos processados.

No Covil foram 22/24 vitórias na abertura e 19/24 no andar 20. Jadis retirou vida dos inimigos nas oito execuções como convidada. No andar 20, com 1+5 à distância o líder caiu em 53,1 s; com 2+4 o grupo chegou ao portão em 74,3 s e venceu, com 6.606,26 de dano confirmado de Jadis. A formação à distância também venceu com 4+2, perdeu na câmara com 2+1 e parou na travessia com 1+2 e 3+3. Corpo a corpo e mista venceram todas no Covil. Suporte perdeu com 2+1 no andar 20. Jacrost registrou zero nessa derrota e em duas vitórias na abertura (3+3 e 4+2). Na Catedral houve quatro vitórias e duas derrotas (2+1 e 4+2). Uma execução por combinação não permite estimar taxas de vitória ou isolar o efeito do escalonamento.

## Recursos e verificações

[Torre: Masmorra e Covil](tower/torre.webm), seed visual 42, em velocidade normal. [Canvas](balance/performance.csv): 120 intervalos de `requestAnimationFrame` após dez de aquecimento por fase. Combate com seis integrantes: 20,88 e 16,62 FPS no Covil e 15,52 na Masmorra. O host compartilhado executava outras jornadas. A meta de 60 FPS não foi alcançada. As amostras não isolam o custo das mudanças e não permitem estimar o desempenho em GPU física.

WebGL por software (SwiftShader) ficou abaixo de um quadro por segundo nos três casos. A primeira coleta excedeu os prazos. Na repetição com limite de 600 s por caso, a janela de amostragem encerrou após 20 s e um mínimo de 12 intervalos válidos. Nesse tamanho de amostra p95 e p99 coincidem com o máximo. A cena chegou ao combate nos três casos, mas o ambiente não permite jogar com fluidez nesse renderizador.

`pnpm test --maxWorkers=4 --testTimeout=180000 --reporter=dot`: 8.626 testes aprovados, 79 ignorados. As jornadas Playwright são executadas separadamente.

### Revisão 1 — descidas consecutivas

`WIDTH=960 HEIGHT=540 PRESET=low pnpm exec node --test __tests__/game-adventure/AdventureA14Soak.browser.test.cjs`, Chromium headless, Canvas por software, sem gravador, seed 108. A prévia prepara o grupo e os equipamentos uma vez e aproxima o herói do portão a cada andar. Após cada uma das três vitórias o piloto caminha até a escada, interage e confirma Descer na mesma partida. Cada janela começa na câmara em combate com seis integrantes; dez quadros de aquecimento e 90 intervalos de `requestAnimationFrame` por amostra. Os recursos são contados no fim da janela.

| Andar | Chefe | FPS | Média ms | p95 ms | p99 ms | Objetos | Texturas | Listeners update | Timers |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | elder_dragon | 60,00 | 16,67 | 16,8 | 16,8 | 407 | 423 | 5 | 0 |
| 2 | demonic | 56,84 | 17,59 | 33,3 | 33,4 | 417 | 421 | 5 | 0 |
| 3 | drake | 57,45 | 17,41 | 16,8 | 49,9 | 409 | 421 | 5 | 0 |
| 4 | zombie | 60,00 | 16,67 | 16,8 | 16,8 | 395 | 430 | 5 | 0 |

O pico de 49,9 ms no terceiro andar não persistiu no quarto. Não apareceu crescimento contínuo de recursos nessas três descidas. A resolução reduzida e a carga do servidor impedem comparar diretamente com a série anterior ou afirmar 60 FPS sustentados.

### Revisão 2 — patrulhas e câmara na mesma partida

`AdventureA14Soak.browser.test.cjs`, Canvas 960×540, seed 108, seis integrantes. Em cada andar o piloto caminha até a maior patrulha e segue ao portão. Na travessia selecionamos a janela de 90 quadros consecutivos com maior soma de inimigos vivos, visíveis e em perseguição ou combate. A coluna densos conta quadros com pelo menos dois deles. Na câmara mantivemos a amostra de 90 quadros. As três descidas foram pela escada. Houve outras simulações no servidor durante parte da coleta.

|Andar|Sala|Pico|Densos|Travessia FPS|Média/p95/p99 ms|Chefe FPS|Média/p95/p99 ms|Objetos travessia/chefe|Texturas travessia/chefe|
|---|---|---|---|---|---|---|---|---|---|
|1|10|3|90|59,97|16,67/19,6/27|60,00|16,67/16,7/16,8|382/412|426/432|
|2|0|3|90|59,97|16,67/19,3/20,2|60,00|16,67/16,8/16,8|396/439|439/439|
|3|11|3|90|59,43|16,83/20,1/38,1|60,00|16,67/16,7/16,8|423/434|441/441|
|4|11|3|90|60,07|16,65/20,8/23|60,00|16,67/16,7/16,8|387/415|443/443|

Cinco ouvintes de update em todas as amostras; zero ou um timer ativo. A rota direta inicial só encontrou um inimigo simultâneo no quarto andar e foi rejeitada. As médias em resolução reduzida não comprovam 60 FPS sustentados em resolução maior.

### Revisão 2 — ordem de entrega do sopro

`AdventureA14CommonImpact.browser.test.cjs`, dois Chromium, seed 186. O primeiro aviso foi cancelado. Após o segundo aviso, retivemos a visibilidade replicada do Dragonete até dois quadros após a confirmação confiável, entregue em duplicata. O convidado recebeu o impacto oculto, apresentou zero rupturas na névoa e exibiu a sequência 2 ao revelar o ator, com a geometria do anfitrião. Uma confirmação sintética posterior expirou sob névoa e a retransmissão não a reativou.

### Revisão 1 — rupturas no navegador

`AdventureA14CommonImpact.browser.test.cjs`, Chromium em dois processos, sinalização local, seed 186: Dragonete `enemy:10:1`, origem (546,416), destino (416,416), raio 32. Nos dois clientes, dois avisos, cancelamento por congelamento na sequência 1 e uma única ruptura na sequência 2. O ensaio isola o lançador na entrada e observa as imagens no render de cada cliente.

`STRIKE=2 pnpm exec node --test __tests__/game-adventure/AdventureA14Boss.browser.test.cjs`: após recarregar o save e comparar o aviso, o teste posiciona um NPC parado dentro da área e o herói junto à borda interna. O herói sai pelo teclado. No quadro do impacto, o NPC perdeu 233,14 de vida no sopro (108) e 182,03 na chuva (133); o herói já estava fora e perdeu zero nos dois casos. Ambos os testes exigem o número de dano do NPC e uma imagem de ruptura visível com máscara na área anunciada. Esses posicionamentos são exclusivos do diagnóstico.

`sha256sum --check docs/evidence/gri-189/arenas.sha256`: 44 arquivos anteriores idênticos. Novos `dragons-lair-adventure.png` e `.json`, `dragons-lair-normal.png` e `dragons-lair-adventure-normal.png`. Passaram `pnpm atlas:arenas --check`, `pnpm atlas:creatures --check`, `pnpm atlas:fx --check`, verificação de miniaturas em Chromium, `pnpm exec tsc --noEmit`, `pnpm build-nolog` e `pnpm check:assets` tanto em public quanto com `--dist` (151 FX, 61 itens, 74 criaturas).
