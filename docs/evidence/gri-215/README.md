# GRI-215 · Chefes da Aventura

## Como reproduzir

Em `pnpm dev-nolog`, abrir `/?preview=expedition`, Jogar → Aventura. Selecionar Maximus, tamanho Pequena, andar inicial, seed 42 em solo ou 182 no cooperativo. No cooperativo o convidado escolhe Laherce. Usar **Grupo completo → Antessala → E → Enfrentar** (confirmar a prontidão nos dois navegadores). Não equipar itens nem dar comandos de movimento durante a comparação. O grupo solo inclui Arthas, Vania, Yue, Grok e Mordred.

`__tests__/game-adventure/AdventureBoss.browser.test.cjs` usa Playwright, com `PREVIEW_URL`, `CHROME_PATH` e `ADVENTURE_SHOTS` apontando para o servidor, Chromium e diretório de saída. Executar com `pnpm exec node __tests__/game-adventure/AdventureBoss.browser.test.cjs`. Para duas páginas usar `LOCAL_SIGNAL=1 CHROMIUM_GUEST=1`: sinalização local e canais de dados WebRTC reais. O ambiente de captura foi Linux, imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, Chromium, Canvas Econômico, 1366 × 768, velocidade de jogo 1×. Os MP4 são transcodificações dos WebM, mantendo resolução, sequência e tempo de reprodução.

## Partidas completas

| Chefe | Referência 0ba39b77 | Solo | Anfitrião | Convidado |
| --- | --- | --- | --- | --- |
| Rei Esqueleto | [antes](before/king-solo.mp4) | [solo](king-solo.mp4) | [J1](king-coop.mp4) | [J2](king-coop-j2.mp4) |
| Guardião Glacial | [antes](before/ice-solo.mp4) | [solo](ice-solo.mp4) | [J1](ice-coop.mp4) | [J2](ice-coop-j2.mp4) |
| Ent Ancestral | [antes](before/forest-solo.mp4) | [solo](forest-solo.mp4) | [J1](forest-coop.mp4) | [J2](forest-coop-j2.mp4) |

Todos os chefes são corpo a corpo. Cada JSON traz o relógio de combate em ms, `basic` (início), `contact` (afterAttack e vítima), nome do especial (raio, número de faixas, PV do chefe e de Maximus), `end` (fim do aviso) e, em caso de vitória, `win` (PV e escudo antes da recuperação). Os vídeos incluem menus e carregamento; o relógio de simulação pode avançar mais lentamente que o vídeo sob carga. `end` sozinho não distingue cancelamento e impacto. A última marca em uma derrota é o último evento observado.

Para pular os menus, procure a barra vermelha no topo. Primeira detecção aproximada em segundos de vídeo (solo / J1 / J2): Rei **37,5 / 51 / 35,5**; Guardião **32,5 / 60 / 41,5**; Ent **37 / 35,5 / 23**.

| Ensaio | Última marca (s) | Básicos iniciados / contatos | Avisos | Resultado |
| --- | ---: | ---: | ---: | --- |
| Rei antes | 38,56 | 0 / 0 | 19 | Vitória, Maximus 136,66 PV |
| Rei solo | 26,56 | 10 / 10 | 11 | Derrota |
| Rei cooperativo | 20,96 | 7 / 7 | 8 | Derrota |
| Guardião antes | 22,13 | 0 / 0 | 10 | Vitória, Maximus 297,10 PV |
| Guardião solo | 16,90 | 7 / 7 | 7 | Derrota |
| Guardião cooperativo | 11,34 | 5 / 4 | 4 | Derrota |
| Ent antes | 28,63 | 0 / 0 | 13 | Vitória, Maximus 306,72 PV |
| Ent solo | 29,53 | 13 / 12 | 12 | Vitória, Maximus 10,05 PV, Grok 358,79 PV |
| Ent cooperativo | 26,25 | 12 / 11 | 11 | Derrota |

Primeira sequência solo em segundos de simulação:

- Rei: Golpe real 2,05; Decreto do Rei 4,21; Sepultura profana 6,44; Execução real 9,11.
- Guardião: Martelo Glacial 1,86; Galerias de Gelo 3,93; Prisão Cristalina 6,23; Sentença Invernal 8,74.
- Ent: Esmagamento 1,65; Raízes Rastejantes 3,74; Emaranhado 6,10; Ira da Floresta 8,76.

A escala observada ao final era 1 na referência, embora o construtor aplicasse 1,65 antes da atualização de atributos. Agora é 2,64 nas seis partidas. Os multiplicadores de área dobraram e o aviso dura 80% do anterior. A espera configurada é menor, mas terminar o básico pode prolongar o intervalo efetivo. A perda de vida aumentou; esta amostra de jogadores parados não mede a taxa de vitória de grupos que se movimentam.

## Validações complementares

As gravações da tabela antecedem a correção do recorte composto em Canvas: cada `beginPath` reiniciava a máscara, deixando o material animado apenas no último segmento. Os contornos já apareciam em todas as faixas. O teste `AdventureBossEffects` verifica o caminho composto e o descarte das imagens. A camada de perigo fica acima da névoa; o [aviso retomado](resume/rei-retomado.png) mostra o progresso da preparação.

- [HUD em retrato](touch/boss-mobile.png): preset Alto, controle por toque. O ensaio de layout isola o dano com escudo para manter a mochila acessível. A suíte de retomada usa o preset Normal e força a conclusão para verificar a gravação do próximo andar. Esses ensaios não entram na tabela.
- [WebGL por software](webgl/ice.png): Chromium SwiftShader, Econômico, 1366 × 768. O quadro mostra a dissipação no cone. A partida excedeu o prazo de 240 s nesse ambiente e também em 720 × 420.
- Inventário RGBA: 75.793.496 → 77.870.984 bytes (+1,98 MiB). Três texturas novas, uma pré-carga por chave via `EffectVisualRegistry`. O inventário global já superava 30 MiB na referência. Nenhum atlas anterior mudou; nenhum arquivo legado foi removido.

## Grupos reduzidos e recorte após a correção

As gravações abaixo correspondem à primeira versão de `AdventureBossPressure.browser.test.cjs`, com breve movimentação lateral, depois da correção da máscara e antes de acrescentar a variação de faíscas na preparação. Em todas as páginas, a razão entre a largura física e a largura original do corpo foi 2,64. As três faixas de Galerias de Gelo exibiram 27 imagens já na abertura. Naquela versão, o encerramento da luta descartava a apresentação do golpe letal no mesmo quadro.

Na revisão, o teste passou a verificar a renderização da ruptura antes do descarte, em solo e em três páginas WebRTC. É um ensaio visual controlado: mantém os humanos próximos e com escudo até a última preparação, quando os deixa com um ponto de vida. O próprio golpe encerra a partida. As sequências exigidas são Martelo Glacial → Galerias de Gelo → Prisão Cristalina e Golpe real → Decreto do Rei → Sepultura profana → Execução real. As medições de balanceamento da tabela permanecem as originais.

| Ensaio | Ataque direto | Martelo | Galerias | Prisão | Dano efetivo total |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Vania, Alto](extra/fragile.mp4) · [dados](extra/fragile.json) | 69,25 | 127,87 | 0 | 2,88 | 200 |
| [Maximus](extra/trio.mp4), [Laherce](extra/trio-j2.mp4), [Megumin](extra/trio-j3.mp4), Normal · [dados](extra/trio.json) | 74,75 | 535,30 | 15,92 | 219,03 | 845 |

Os três clientes observaram a mesma sequência. Só o anfitrião registrou dano. Vania escapou das Galerias: houve ruptura sem vítima. Os dois grupos perderam para Prisão Cristalina.
