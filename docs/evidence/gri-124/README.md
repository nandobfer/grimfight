# GRI-124 · Lalatina

À esquerda, `859272c6`; à direita, os quatro atlas desta entrega. O recorte mantém o tamanho de jogo. [Canvas](canvas.webp) · [WebGL](webgl.webp) · [retângulo Arcade em verde](bounds.png) · [duas voltas em câmera lenta](spin.webp).

| Ordem | Perfil | Anúncio | Combate |
| --- | --- | --- | --- |
| Frente | Normal | Escudo | Três contatos, incluindo dois ricochetes. Lalatina e o aliado próximo ganham proteção. |
| Meio | Econômico | Espadas | Mudança de 1× para 2× no voo, dois críticos com Smite. |
| Trás | Alto | Cruz | Um único inimigo; o escudo termina no contato. Cura e proteção do aliado ferido, com Maximus e Megumin em ação. |

Folhas do exportador (escala lógica; os anúncios recebem ainda a escala do construtor no jogo):

| Atlas | Inspeção |
| --- | --- |
| `holy-shield` | [1×](holy-shield-1.png) · [4×](holy-shield-4.png) |
| `holy-shield-aura` | [1×](holy-shield-aura-1.png) · [4×](holy-shield-aura-4.png) |
| `holy-swords` | [1×](holy-swords-1.png) · [4×](holy-swords-4.png) |
| `holy-cross` | [1×](holy-cross-1.png) · [4×](holy-cross-4.png) |

## Como ler as medições

O [relatório](measurements.json) registra `paths` (passo, x/y do sprite, x/y do retângulo, largura, altura, meia largura inteira, velocidade x/y), `maxDeviation` por coluna, `hits` (passo, índice da vítima, entrada de dano, elemento, crítico, fonte), `vows` (passo, índice, método, valor), `announcements` (fileira e posições) e `resources`/`legacyResources` (passo, projéteis, anúncios ativos, luz do escudo). Índices: Lalatina, Melo, Maximus, Megumin e três esqueletos, a partir de zero. A comparação usa os valores originais antes do arredondamento do relatório.

Antes de cada combate, `PlayerTeam.placeAt` confirma o centro da célula em `idle`. Lalatina resolve a fileira pela grade e ativa a aura. `launches` e `legacyLaunches` registram a célula (índices a partir de zero), o centro confirmado e a origem do projétil logo após `castAbility`, antes do primeiro passo físico. O comparador exige três alturas distintas, origens coincidentes com os centros e anúncios nos deslocamentos esperados.

| Fileira | Coluna, linha | Lançamento (x; y) | Anúncio (x; y) |
| --- | --- | --- | --- |
| Frente | 2, 2 | 383; 403 | 415; 339 |
| Meio | 2, 3 | 383; 469,48 | 415; 405,48 |
| Trás | 2, 4 | 383; 535,96 | 415; 471,96 |

O cenário fixa as rolagens comuns e o passo de física e desliga a IA. `calculateDamage`, `takeDamage`, `burn`, `gainShield` e `heal` continuam no fluxo de combate. Compara contatos, críticos, entradas de dano, cura, escudos e posições dos anúncios. A aplicação da queimadura é verificada separadamente em Vitest; a captura não acompanha todos os pulsos do Dot. A troca por arraste, a interceptação e a revogação de luz não são encenadas nos vídeos. `PaladinAnnouncementLifecycle.test.ts` cobre a troca de Protection para Smite durante o primeiro clipe, incluindo a remoção de `perRoundFx` e a liberação das luzes.

No primeiro passo de voo da frente, a placa está em (382,32692; 397,20563) e o corpo começa em (379,60692; 394,48563), com 5,44 px de lado. O teste de mutação de `HolyShieldArcade` trocou `postupdate` por `update`: nas três densidades a luz ficou em x=100 enquanto o sprite foi para x=105,83333. Restaurado o evento, as três passaram.

`pnpm atlas:fx --check` conferiu o inventário e os 33 atlas. Os quatro novos somam 1.609.256 bytes RGBA. Total com a tocha: 30.951.172 bytes, 506.108 abaixo de 30 MiB. Nenhum atlas anterior mudou. `FxContracts.test.ts` passou com pré-carga única, reutilização de clipes e rejeição de assinaturas incompatíveis.

## Reprodução

As seis seleções de testes do plano passaram em conjunto (552 testes, 69 arquivos). Em execução concorrente, a rasterização de `freezing-nova` ultrapassou o timeout padrão; a repetição usou `--maxWorkers=2 --testTimeout=30000` sem alterar a configuração do projeto.

Sirva uma cópia de `859272c6` na porta 7315 e esta versão na 7314, com `pnpm install --frozen-lockfile` e `pnpm dev-nolog --port PORTA --strictPort` em cada raiz. Use um diretório externo para Playwright 1.65.1 e Chromium, com SwiftShader para WebGL. Na raiz desta entrega:

```sh
OUT="$PWD/docs/evidence/gri-124"
PW=/tmp/opencode/gri124pw
mkdir -p "$PW"
pnpm --dir "$PW" add playwright@1.65.1
pnpm --dir "$PW" exec playwright install chromium
pnpm --dir "$PW" exec node --input-type=module - before < "$OUT/combat-check.mjs"
pnpm --dir "$PW" exec node --input-type=module - after < "$OUT/combat-check.mjs"
pnpm exec node "$OUT/compare.mjs" "$PW"
```

Para regenerar as folhas, execute `pnpm atlas:fx --sheet /tmp/opencode/gri124sheets` e copie as duas escalas dos quatro nomes acima. O Chromium desta captura rodou em `mcr.microsoft.com/playwright:v1.65.1-noble` com rede do host e IPC compartilhado. O Canvas amostra a cada quatro passos e o WebGL a cada doze. O comparador falha se houver divergência de eventos ou de trajetória acima de 1e-8.
