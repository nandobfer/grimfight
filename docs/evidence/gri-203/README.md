# GRI-203 · Poções e equipamentos na Aventura

## Cenários reproduzíveis

Execute `pnpm dev-nolog --port 18203 --host 127.0.0.1 --strictPort` e, em outro terminal com Chromium do Playwright disponível:

```sh
PREVIEW_URL=http://127.0.0.1:18203 LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/AdventurePartyInventory*.browser.test.cjs __tests__/game-adventure/AdventureCompanionGear.browser.test.cjs
```

Defina `ADVENTURE_SHOTS` com uma pasta de saída para obter os PNG e as gravações WebM. Nesta execução, os navegadores rodaram na imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, com `CHROME_PATH=/ms-playwright/chromium-1255/chrome-linux64/chrome`, rede do host e o worktree montado em `/app`. Os vídeos aqui foram compactados em MP4 a 12 quadros/s. As imagens foram capturadas com Canvas no preset baixo. O toque foi emulado via CDP.

### Solo · Dark Dungeon média · seed 44 · andar 1

O cenário de saque e cura também passou com `WEBGL=1` (SwiftShader). As regressões `AdventureEconomy`, `AdventureEconomyTouch` e `AdventureEconomyReconnect` passaram com Canvas. A reconexão foi exercitada na suíte de comércio; a descida e a retomada com as novas cópias foram medidas em solo.

- [Baú de tesouro 17](saque0.png), posição (2400, 2784), e [baú comum 6](saque1.png), posição (1312, 1248): sorteios naturais com poção adicional, coleta por clique e por E. O teste aproxima o herói por teleporte e congela inimigos para isolar os gestos.
- [Comerciante](comerciante.png): saldo de teste de 100, três unidades a 30. Uma compra por botão e outra por arraste deixam uma unidade e saldo de 40. Com Grok #2 selecionado, **Usar em você** cura Maximus. Arrastar até Grok #1 cheio conserva o frasco; Grok #2 ferido recebe a próxima cura. [Mochila](mochila.png) · [Gravação](potion.mp4).
- [Retrato em 390×844](toque-390.png) e [mapa em 844×390](toque-844.png): o teste prepara os frascos e a vida parcial, verifica a estimativa no gesto e exige aumento de vida e consumo unitário após soltar. [Gravação](touch-potion.mp4).
- [Dois Groks](gemeos.png): o cinto mantém a fração de vida ao equipar e retirar. `npc:1` passa de 25 para 27,5 de ataque com `i2` (espada); `npc:2` chega a 687,5 de vida máxima com `i1` (cinto). A mochila contém `p1`. O teste invoca a descida da cena diretamente para isolar o checkpoint. No andar seguinte e após recarregar e escolher **Continuar sozinho**, as cópias continuam nos mesmos lugares; os máximos observados são 948,75 e 1031,25. [Retomada](retomada.png) · [Gravação](checkpoint-potion.mp4).

### Efeito da espada · seed 44

`AdventureCompanionGear.browser.test.cjs` posiciona um esqueleto e controla variação e crítico. Cada impacto passa por `onAttackLand` de Grok em combate, com leitura das duas camadas do número e das novas partículas visíveis sobre o alvo em (561,94; 1985,94). O teste controla o instante do contato; não mede a cadência da IA.

| Relógio da simulação (ms) | Espada | Vida do esqueleto | Número | Partículas novas |
| --- | --- | --- | --- | --- |
| 300 | Antes | 150 → 125 | 25 | 1 |
| 850 | Equipada | 125 → 97,5 | 28 | 1 |
| 2498,21 | Retirada | 97,5 → 72,5 | 25 | 1 |

Com a mochila cheia, a substituição de Grok #1 por Arthas #2 deixa a mesma `i301` coletável. [Captura](devolucao.png) · [Gravação](gear.mp4).

### Cooperativo · Dark Dungeon média · seed 182

Dois processos Chromium, sinalização local de teste e canais WebRTC reais. A prévia adiciona Grok ao grupo do anfitrião, entrega a espada `i900` ao convidado, prepara 100 de ouro por pessoa e reduz a vida do anfitrião à metade. Para reproduzir cada disputa o teste retém o envio do convidado até o anfitrião executar a mesma operação e então entrega a mensagem original.

Após a disputa da última poção há três cópias compradas no total. O convidado arrasta a poção até Maximus (367 → 587 PV exibidos), equipa Grok e observa o aumento de ataque nas duas fichas. O anfitrião retira e reequipa a espada; após a disputa de retirada existe uma única `i900` nas carteiras. Saldos finais: 40 e 70.

| Cliente | Captura | Gravação simultânea |
| --- | --- | --- |
| Maximus | [Anfitrião](anfitriao.png) | [Vídeo](potion-coop.mp4) |
| Laherce | [Convidado](convidado.png) | [Vídeo](potion-coop-j2.mp4) |
