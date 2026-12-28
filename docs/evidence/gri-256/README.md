# GRI-256 · Templo Celestial e Vazio Abissal

Base `68572bae5032c41320c7cc74a694a5e18e92ca8b`. `git merge-base --is-ancestor f6ba01a9 HEAD` confirmou o merge da S03 (PR #552). O pacote S15 ocupa 6.058.338 bytes: 88 famílias, três MP3 por família. Não há alterações de música, regras de dano, RNG, progressão ou formato de save.

## Mapa de escuta

Cada chave abaixo corresponde a `public/assets/audio/templo-abismo-15/<chave>-{a,b,c}.mp3`. O catálogo `TempleAbyssAudioCatalog.ts` define títulos, canais, duração, ganho, prioridade e agrupamento.

| Chaves | Origem, destino e ciclo |
|---|---|
| `{temple,abyss}-{air,near,fight}` | Ambiente, prioridade 3. Fundo estéreo; fonte próxima visível nas salas e margens dos canais ou deslocada do centro na Torre. A pressão da luta substitui a fonte e recua ao fim do confronto. |
| `{temple,abyss}-{echo,dust,approach}` | Ambiente, 4. Ecos e fragmentos nos trajetos e portas; presença somente de inimigo próximo audível. |
| `{temple,abyss}-walk` | Combate, 4 ou 3 para o herói. Passo pela distância percorrida; pausa e sincronização reiniciam a referência. |
| `{step,attack,react,fall}-<espécie>` | Combate, 4/3/3/2. Deslocamento do monstro, execução contra a vítima, contato na vítima e morte na própria criatura. Bloqueio e escudo precedem a reação. Crítico mantém a resposta universal. |
| `<golpe>-{warning,build,burst,tail}` | Combate. Aviso na origem, prioridade 1 sob ameaça ou 2; preparação 2 pelo tempo restante; impacto 2 na resolução, dissipação 3 após início do impacto. O herói ameaçado tem preferência. A área inteira compartilha uma sequência. |
| `seraphRage`, `devourerRage` | Combate, 2. Transição de fúria do portador visível na Aventura. A Torre usa a rotação própria, sem criar fase de fúria. |

| Espécie | Prefixos de golpe e localização |
|---|---|
| `celestial_sentinel` | `celestial_sentinel` · Golpe do Zênite, origem do cone |
| `solar_construct` | `solar_construct` · Raio de Aurora, ponta visível ou origem |
| `abyssal_crawler` | `abyssal_crawler` · Salto da Fenda, destino validado |
| `void_watcher` | `void_watcher` · Olhar da Ruína, ponto anunciado |
| `seraph` | `solar-blade`, `sky-aegis`, `light-judgment`, `wings` · origem da rotação solar |
| `devourer` | `void-jaws`, `gravity`, `void-waves`, `devouring-rift` · origem da rotação abissal |

O golpe procedural acompanha o ID sorteado mesmo em outra espécie. Congelamento, morte e interrupção do aviso invalidam a preparação. A réplica usa idade do pacote, relógio local, visibilidade e confirmação da autoridade. Um aviso que desaparece não confirma impacto. A troca de tema encerra o ambiente anterior. O Slime preserva a assinatura S04.

## Produção e medições

Astra, revisão 01. Síntese modal, ruído filtrado, impulsos e reflexões estéreo com 12 amostras CC0 da V1 de Kenney e Versilian Studios. Créditos em `assets-src/audio/packages/templo-abismo-15/guia.txt`; arquivos, autores, licença, SHA-256, sementes e medições em `conferencia.json`. `sources.json` relaciona cada WAV PCM 24 bits ao MP3 estéreo 160 kbit/s. Sem insumos das revisões 02/03.

O cache padrão não tinha NumPy. A produção usou uma cópia local do cache da GRI-255, sem downloads. O rig executa `uv run --offline --no-project` com NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e ImageIO-FFmpeg 0.8.2.

```sh
export PATH="$HOME/.local/bin:$PATH" UV_CACHE_DIR=/tmp/opencode/gri256-uv TMPDIR=/tmp/opencode
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate templo-abismo-15
pnpm audio:generate templo-abismo-15
# Na reprodução, substitua pelo segundo diretório impresso.
SFX_TEMPLE=/tmp/opencode/grim-templo-abismo-15-IsO7MM pnpm audio:import templo-abismo-15
```

As saídas `8DY1xZ` e `IsO7MM` tiveram os mesmos dois manifestos. O teste do rig conferiu as matrizes da primeira execução contra os hashes importados da segunda. O import copiou os MP3 sem recodificar. WAVs e bancos permanecem fora do pacote.

| SHA-256 | Arquivo |
|---|---|
| `d242180e8e80688c45ae745ff2c8eced410f1309224cf6f03e5d2c794f919889` | S15 sources.json |
| `1bac6c220b6e77a7d065f778d20ecd93f9ab251ba1084b3afcc77bea7ac31dea` | S15 conferencia.json |
| `3bbdb8da3773b735eb6df8d4a82276013918de3ea06af9f75d63ca1e2d5e5579` | V1 sources.json |
| `7a68617cc09fe62d6c22fff0d44c5ae770e19d0f2976b528b19ea3ce275350cd` | V1 conferencia.json |
| `b6373bc036f8319a4e2982f8fd20d0d6c30c55d4e4e849f24ebbfe6f546c0d4c` | `sha256sum public/assets/audio/piloto-01/*.mp3 \| sha256sum` · 45 preservados, incluindo ouro e raio |

Decodificação offline dos 264 MP3 a 44,1 kHz: duração de 0,29 a 8 s, início até 5,94 ms, cauda abaixo do limiar até 51,72 ms. Pico interpolado de −6,66 a −4,60 dBTP; zero amostras saturadas, máximo absoluto 0,55649 e máximo nas extremidades 0,00970. Diferença absoluta na emenda de 0,001385 a 0,025659. Conferir as emendas em repetição na escuta. Em Float32 estéreo o conjunto inteiro ocuparia 100.526.832 bytes; maior arquivo 2.822.400 bytes. O cache compartilhado limita a retenção a 24 MiB com carregamento seletivo, 16 vozes totais e três ambientais. O pico real do processo no navegador não foi medido.

## Validação local

Cada linha passou separadamente com `pnpm exec vitest run <arquivo>`. Para o primeiro teste foi usado `SFX_TEMPLE=/tmp/opencode/grim-templo-abismo-15-8DY1xZ`.

| Arquivo | Casos | Evidência |
|---|---:|---|
| `__tests__/game-audio/TempleAbyssRig.test.ts` | 1 | Créditos, pares, inventário versionado, V1, níveis e loops |
| `__tests__/game-audio/TempleAbyssEnvironment.test.ts` | 2 | Mapas, fontes, passos, presença, confronto, retorno e Masmorra |
| `__tests__/game-audio/TempleAbyssBestiary.test.ts` | 16 | Espécies, defesas, Slime, fúria, salto interrompido e convidado com host sem mixer |
| `__tests__/game-audio/TempleAbyssStrikes.test.ts` | 9 | Seeds, oito golpes, faixas sobrepostas, dois portadores, aceleração, cancelamento e impacto único |
| `__tests__/game-audio/TempleAbyssReplication.test.ts` | 6 | Quatro habilidades, visibilidade, sincronização, atraso e duplicação |
| `__tests__/game-audio/TempleAbyssLifecycle.test.ts` | 5 | Canal cheio, concorrência, falha e recuperação, pausa, debug, troca de tema e shutdown |
| `__tests__/deployment/TempleAbyssAudioAnalytics.test.ts` | 1 | Filtros, janela completa e parcial, saturação e isolamento |

Sem execução remota nesta etapa. Suíte completa, TypeScript, build, `pnpm audio:check` e `pnpm check:assets` ficam para o GitHub Actions; conferir os logs porque o workflow não explicita todas essas etapas. Rede e Web Audio simulados. Sem partida multijogador real.

### Revisão 1

Na rodada de correção, `TempleAbyssReplication.test.ts` passou com 13 casos, `TempleAbyssLifecycle.test.ts` com 6 e `TempleAbyssAudioAnalytics.test.ts` com 1. Execuções individuais, com rede e relógio simulados.

- A visão é compartilhada pelo grupo. O anfitrião exige visibilidade no impacto e após a revelação do quadro. Uma confirmação descartada não reaparece com a criatura.
- A confirmação da sequência 4 antes da observação ou entre observação e revelação produz apenas impacto e cauda, uma vez. A janela de 150 ms inclui trânsito e espera local. A troca de andar, a sincronização integral e o vencimento descartam pendências. Após omissão temporária do aviso, a mesma sequência retoma só a preparação restante.
- A entrada com Ambiente em zero conta uma vez. Após 30 s em silêncio e 42 ms de decodificação, `load_ms` registra 42 ms. A medição começa na solicitação elegível da camada que iniciou.
- Quatro intervalos de cinco segundos com DNT ativo e 5 FPS ficaram fora da janela. O resumo fechou após 12 amostras permitidas a 56 FPS, na faixa 50–59.

### Revisão 2

`TempleAbyssReplication.test.ts`: 15 casos aprovados na execução individual. Com relógio e rede simulados, o pacote confiável do Observador traz apenas `position: {x, y}` além dos identificadores e do instante. O teste aplica a confirmação, aceita o quadro 11 sem aviso e rejeita o quadro 10 com aviso pela sequência de `AdventureReplication`. O impacto e a cauda já tocaram uma vez no ponto anunciado antes da chegada do quadro 10. A confirmação duplicada não reinicia a sequência. O ponto oculto do Olhar não é enviado.

### Revisão 3

O anfitrião registra as vítimas em `afterHit` da resolução real e envia `heroHit` individualmente pelo canal confiável. No teste do Olhar da Ruína, dois heróis ocupam o mesmo ponto, mas um está sem linha de visão. Só o destinatário atingido recebe `true`. Nenhuma lista de vítimas ou geometria adicional circula. O convidado confere o participante local e a identidade do herói do diretor antes de priorizar a ruptura sem aviso.

Com o canal de combate cheio de vozes de prioridade 1, o impacto no herói local também recebe prioridade 1 e substitui uma voz comum; o outro impacto não desloca nenhuma voz. A cauda mantém sua prioridade própria. Execuções individuais: `TempleAbyssReplication.test.ts` e `TempleAbyssLifecycle.test.ts`.

### Revisão 4

`TempleAbyssReplication.test.ts` agora executa o anúncio e a resolução do Olhar da Ruína por `AdventureSpeciesAbility.step`, com o ouvinte de `common-impact` registrado pelo construtor de `ExpeditionRuntime`. O envio só ocorre em `afterReveal`: `heroHit: true` para o atingido e `false` para o outro convidado. Remover `victims` da emissão e, separadamente, do encaminhamento a `queueImpact` fez o teste falhar nas duas execuções: o atingido recebeu `false`. Com ambos os repasses restaurados, os 15 testes passaram.

## Telemetria · audio / templo-abismo

No `play_summary` somar `audio_temple_*` e `audio_abyss_*` separadamente por deploy, modo e composição. Janelas de até 12 amostras de cinco segundos ativos e fechamento parcial. Calcular `active/entries`, `load_ms/loads`, `timely/announced`, `missed/announced` e `residual/exits` após somar os campos e apenas com denominador positivo. Cancelamentos não entram em `missed`. `samples` e `fps` dão cobertura e faixa de desempenho. `overflow` aponta saturação; não interpretar o total saturado como exato. Sem nomes, arquivos, posições, seeds ou eventos por golpe. Desktop, offline, DNT, debug, prévia, bloqueios e encerramentos incompletos limitam a amostra.

## Aceite artístico pendente

Em `/?preview=expedition`, Aventura Pequena, andar 1, usar **Grupo completo → Antessala → E → Enfrentar**. Composições conferidas pelo gerador:

- Templo `1483`: Serafim, Égide Celestial, Lâmina Solar e Juízo da Luz. Complemento `1`: Demoníaco com Asas do Julgamento.
- Vazio `1327`: Devorador, Colapso Gravitacional, Mandíbula do Vazio e Ondas do Abismo. Complemento `3`: Assassino Esqueleto com Ruptura Devoradora.
- Explorar Templo `6910` e Vazio `4788`. Na Torre, alternar preparação, luta e aceleração em ambas as arenas.

Comparar A/B/C e fases em **Debug → Sons**. Em jogo, conferir reconhecimento dos ambientes e das seis espécies, aviso antes do impacto, selos, pulsos, fúria, repetição, estalos, resíduos e conforto com música, interface e combate em grupo. A integração depende do parecer do dono após a escuta.
