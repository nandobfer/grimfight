# GRI-254 · Gelo e mata · revisão 01

S03 presente na base (`f6ba01a937da8a8846a7a92ff6103283152340f5`). [Mapa de eventos](../../audio-rig.md), [telemetria e replicação](../../../aicontext/game-audio.md), [receita e créditos CC0](../../../assets-src/audio/packages/gelo-mata-13/guia.txt).

## Produção

O cache padrão não continha NumPy. Foi usada uma cópia local de `/tmp/opencode/gri245-uv`, sem instalação online. O rig executou `uv run --offline --no-project` com NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2. O parâmetro do pnpm evita reinstalar as dependências compartilhadas.

```sh
export PATH="$HOME/.local/bin:$PATH" TMPDIR=/tmp/opencode UV_CACHE_DIR=/tmp/opencode/gri254-uv
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm --config.verify-deps-before-run=false audio:generate gelo-mata-13
# Use como SFX_FOREST o diretório impresso na geração.
SFX_FOREST=/tmp/opencode/grim-gelo-mata-13-xKy3Bt pnpm --config.verify-deps-before-run=false audio:import gelo-mata-13
```

As saídas `grim-gelo-mata-13-1UhZJz` e `grim-gelo-mata-13-xKy3Bt` tiveram SHA-256 iguais nos dois manifestos:

- `sources.json` (228 WAV e 228 MP3): `9eadfe3bbc453d778dd5d08dab5c1779076ed0b5711e2424999847e9983e74d8`.
- `conferencia.json` (fontes, sementes, picos, início, cauda e emendas): `f8f9b2641638195fed42a9f38e48432a945130c17790d92f9caaaee956d13403`.
- Acervo anterior, SHA-256 da listagem de hashes dos MP3 por caminho: `cf819b1635e1efe7ecd0f54d3b08e7d3521dea6b0995490d643eb2ac452200f3`. O teste do pacote piloto confere os 45 MP3, incluindo ouro e raio.

Na primeira receita o decodificador devolveu 29 amostras excedentes nos passos. A duração de autoria passou para 350 ms. As duas gerações finais e a importação passaram pela medição de duração, emendas e pico. Preservadas duas bordas sinalizadas para escuta: `hurt-forest_spider-c` (0,012168) e `step-forest_spider-c` (0,010708). Importação por cópia direta. Distribuição: 5.489.370 bytes e 258,9 s; cerca de 87,1 MiB se tudo fosse decodificado simultaneamente em estéreo float32 a 44,1 kHz. Carga sob demanda, cache de 24 MiB, 16 vozes totais e até três ambientais. O consumo real no navegador ainda precisa ser observado.

## Testes individuais

Executados com `pnpm --config.verify-deps-before-run=false exec vitest run <arquivo>`:

| Arquivo | Aprovados |
|---|---:|
| `__tests__/game-audio/FrostForestRig.test.ts` | 2 |
| `__tests__/game-audio/DungeonAudio.test.ts` | 6 |
| `__tests__/game-audio/FrostForestAudio.test.ts` | 11 |
| `__tests__/game-audio/BossStrikeAudio.test.ts` | 12 |
| `__tests__/game-audio/FrostForestBindings.test.ts` | 2 |
| `__tests__/game-audio/FrostForestReplication.test.ts` | 3 |
| `__tests__/game-audio/FrostForestLifecycle.test.ts` | 12 |
| `__tests__/deployment/FrostForestAudioAnalytics.test.ts` | 1 |

A réplica recebeu a vítima do ataque do lobo e rejeitou duplicata, atraso, espécie incorreta e ataque sem alvo. Com as vagas de combate ocupadas, o ataque contra o herói local entrou com prioridade 1. Os testes usam Web Audio e rede simulados.

Suíte completa e build pendentes no GitHub Actions (`ci-cd.yml`: testes em quatro partes e build Docker). Não encontrei etapas explícitas para TypeScript do jogo, `audio:check` ou `check:assets`; continuam pendentes. O typecheck do desktop cobre a casca.

## Revisão 1

Os testes de Ruptura confirmam que apenas o aliado exposto recebe dano e aparece como vítima e destinatário no aviso e na resolução. O som permanece no Elemental. A saída em pausa preserva o saldo de saídas e residuais. Com dois minutos em silêncio e início do fundo sete milissegundos após habilitar o canal, a carga registrada é de sete milissegundos. A simulação remove a teia e deixa uma raiz após o descarte: a métrica acusa uma fonte. Na rotação, a falha de decodificação de B e a recusa de C pelo mixer após ouvir A mantêm A fora da próxima reprodução.

## Revisão 2

Com relógio controlado, a decodificação do fundo termina durante uma pausa de dois minutos da cena ou do jogo. A retomada imediata pelo cache mede 0 ms nos dois casos. Na rotação de `wood-detail`, B volta a tocar após o prazo de nova tentativa do cache. A sequência de reproduções confirmadas é A, C, A, B.

## Revisão 3

Com ocorrências de `wood-detail` espaçadas em dez segundos, B falhou três vezes na decodificação. Antes da correção, a primeira falha deixou a ocorrência em silêncio. Depois, a sequência ouvida na simulação foi A, C, A, C, A, C, A, B. Cada alternativa usou a mesma voz e o prazo original. Em teste separado, a alternativa que terminou de decodificar após o prazo ficou em cache e não tocou.

## Revisão 4

Com C em cache e uma falha registrada de B, o teste espaçou os eventos de `wood-detail` em dez segundos. Cada uma das três novas tentativas de B falhou após 120 ms. C começou imediatamente nas três ocasiões, alternando com A. Quando a recuperação de B tem sucesso, o arquivo fica disponível para a próxima vez na rotação, sem iniciar uma segunda voz no evento atual.

## Revisão 5

Com A como última reprodução, B em recuperação e C fora do cache, o teste reproduziu o silêncio aos 20 ms antes da correção. Após a correção, B tocou aos 20 ms e C entrou apenas no cache aos 120 ms. Na ordem inversa, C tocou aos 20 ms e B ficou disponível aos 40 ms. O mixer iniciou uma única voz em cada cenário.

## Integração da base antes do PR

A `origin/main` com S07 a S10, S22 e S23 foi integrada por merge. Os conflitos foram resolvidos mantendo os dois lados: magia arcana e música da Aventura da base, gelo e mata desta entrega. Os oito arquivos de teste acima foram executados de novo, um a um, com 49 testes aprovados.

## Escuta do dono antes da integração

Na prévia da expedição, use tamanho pequeno e andar 1. As seeds foram conferidas por `bossPlan`:

| Tema | Seed | Portador e golpes para ouvir |
|---|---:|---|
| Catedral | 13 | Guardião: Martelo Glacial e Prisão Cristalina |
| Catedral | 47 | Guardião: Prisão Cristalina e Sentença Invernal |
| Floresta | 8 | Ent: Martelo Glacial, Galerias de Gelo e Emaranhado |
| Floresta | 10 | Ent: Esmagamento e Ira da Floresta |
| Floresta | 146 | Ent: Raízes Rastejantes e Esmagamento |

1. Em Debug → Sons, busque `gelo-mata-13`, compare A/B/C, principalmente os dois arquivos da aranha, repita os fundos e ouça as sequências dos chefes.
2. Na Torre, alterne Catedral e Floresta durante uma carga fria. Confira silêncio dos passos no arraste, deslocamento em combate, pressão e retorno do fundo. Volte à Dark Dungeon para comparar.
3. Na Aventura, aproxime-se das fontes, afaste-se e compare os avisos com as áreas de risco. Confira o pouso do Bote, a Ruptura e a Teia. Interrompa um aviso, varie velocidade e pause; procure impactos atrasados.
4. Remova teias e raízes antes do fim, deixe expirar e repita com morte do conjurador. Em cooperativo, confira perda de visão, retorno e reconexão, sem repetição da aplicação. Avalie a clareza do perigo local em grupo.

Pendentes: escuta em jogo, teste cooperativo real e aprovação artística do dono.
