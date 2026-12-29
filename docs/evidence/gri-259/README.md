# GRI-259 · Música de mata e gelo

**Avaliação privada. Merge bloqueado por A1–A3.** O dono ainda não registrou escuta em jogo, parecer nem autorização. Nenhuma gravação S24 consta dos créditos ou pacotes públicos (web, PWA, desktop). `pnpm music:import s24` retornou `0 tracks, 0 verified blocks` (0 bytes). A verificação privada separada abrangeu 4 matrizes e 157 blocos, 31.529.729 bytes de MP3.

## Tomada e medições

Produção offline em `~/grimfight-maddox/gri-259-r2` com `UV_CACHE_DIR=/tmp/opencode/gri259-uv`. [Insumos e reprodução](../../../assets-src/audio/music/s24/README.md). O acervo V3 permaneceu intacto. O script verificou arquivo, tamanho e SHA-256 dos MP3 de referência contra `library.json`, além dos hashes WAV. O [manifesto gerado](../../../src/game/systems/Audio/ThemeBlocks.json) registra os hashes completos por original (`source.sha256`), matriz (`master`) e bloco (`hash`), cortes em quadros e marcadores.

| Faixa / revisão | Origem | Segundos | Blocos | Bytes MP3 | LUFS / LRA / dBTP | Salto no loop / máximo |
|---|---|---:|---:|---:|---|---|
| O Bosque dos Eternos r1 | V3-03 | 339,33 | 43 | 8.758.894 | −18,7 / 3,8 / −5,8 | 0,00494 / 0,02964 |
| Pegadas na Neve r1 | V3-27 | 348,41 | 45 | 9.005.365 | −18,7 / 4,1 / −5,4 | 0,02283 / 0,03504 |
| A Marcha do Rei das Geadas r1 | V3-29 | 293,60 | 38 | 7.590.069 | −18,7 / 3,8 / −5,8 | 0,00336 / 0,03201 |
| Wrath of the Ancients r2 | Astra | 238,82 | 31 | 6.175.401 | −18,7 / 4,8 / −6,3 | 0,00547 / 0,02241 |

Estéreo, 44,1 kHz. A medição usa o áudio decodificado sem margens. Duração em quadros preservada, sem janelas inteiramente nulas na divisão de aproximadamente 100 ms. Saltos são diferenças absolutas de amostra entre blocos, incluindo a volta ao início. Conferir especialmente a emenda de Pegadas na Neve; valores preservados para escuta. A medição não atesta a percepção das emendas.

SHA-256: VSCO 2 CE `aa94aaf77fadd5f893654eab905ac3df218c3037a6a2ab6f1b587d4d573bea38`; partitura privada r2 `999ee8e8329a52ea6b8f9cc18bae904608c84bff28b24e001bdc970de969f199`; manifesto `ae0d045051db5862134735b5837483626caeb5847c55bb984c7fc76180e52d69`. A segunda tomada da original mantém 72 compassos e ajusta o andamento para 3:59. Ouvir o despertar grave, a pulsação de Roots, os metais em Wrath, a lembrança de Oath em Memory, Judgment e a passagem de Understory ao início.

## Roteiro para o dono · pendente

Em HTTPS ou localhost, entre em cada partida e abra **Debug → Sons**. No seletor privado, escolha juntos os blocos locais da pasta `~/grimfight-maddox/gri-259-r2/music/` (`grove`, `snow`, `wrath`, `frostMarch`). O navegador precisa ter acesso local a esses arquivos. Ouça individualmente desde 0 s até a volta do loop. Compare com Grimfight, No Way Back e King of the Dead. Feche a prévia e teste a retomada. Ao voltar ao menu, anexe novamente na próxima partida.

| URL e modo | Tema | Tamanho, andar e seed | Entrada esperada |
|---|---|---|---|
| `/` · Torre Infinita | Floresta Esquecida | Clássico, 70, encontro 1337 | Bosque → Ent Ancestral (`wrath`) → resolução → Bosque |
| `/` · Torre Infinita | Catedral Congelada | Clássico, 70, encontro 1337 | Pegadas → Guardião Glacial (`frostMarch`) → resolução → Pegadas |
| `/?preview=expedition` · Aventura | Floresta Esquecida | Pequena, 1, seed 10 | Bosque → Ent Ancestral → Bosque reduzido |
| `/?preview=expedition` · Aventura | Catedral Congelada | Pequena, 1, seed 13 | Pegadas → Guardião Glacial → Pegadas reduzida |

Na Torre, começar uma partida nova com o tema escolhido, testar luta comum e usar **Debug → floor**. A seed de encontro independe da aparência. Repetir no andar 10 (zombie) e trocar rapidamente os temas na preparação. Conferir retorno no cursor anterior, prioridade do resultado e ausência de resíduos da outra arena. Sem S22, as faixas genéricas da Torre ficam indisponíveis.

Na Aventura, testar comércio, suspeita, combate sustentado, recuperação e **Grupo completo → Antessala → E → Enfrentar**. Repetir com seed 42 nos dois temas: há outro chefe. Confirmar que a votação não antecipa a espécie. Conferir pausa, perda de foco, mute e retorno. Registrar por cenário a espécie observada, faixa/revisão, segundo de entrada e retomada, identidade, contraste, fadiga, emendas, clareza dos avisos e parecer.

- **A1 pendente:** as três referências V3 estão com `approved: false` em `conferencia-completa.json`. Confirmar uso, adaptação, sincronização, créditos e redistribuição comercial, inclusive Steam, por gravação.
- **A2 pendente:** título definitivo, obra, gravação e termos de Wrath of the Ancients.
- **A3 pendente:** aprovação artística das quatro em ambas as modalidades, incluindo ressalvas de emenda. Cenários conferidos pelos planejadores de encontros; nenhuma escuta humana ou validação em navegador registrada.

## Telemetria · audio / musica-gelo-mata

`play_summary` agrega até 12 amostras de 5 s ativos e o saldo final. Prefixo `music_s24_` + `forest_explore`, `ice_explore`, `forest_boss` ou `ice_boss` + `_campo`. Uma intenção habilitada e distribuível gera `eligible`; início técnico correto gera `matched`, `transition_ms` e `transitions`. `selection_failed` sinaliza falha antes da confirmação; `interruptions`, perda após início. Pausas não acumulam latência. O identificador local não sai da memória. As gravações privadas não geram cobertura.

Calcular cobertura por Σ matched / Σ eligible e latência média por Σ transition_ms / Σ transitions entre janelas. Excluir denominadores nulos, sinalizar `music_s24_overflow`, comparar falhas por contexto, modalidade, deploy, FPS e tamanho da amostra. Há lacunas por DNT, debug, desktop, offline, bloqueadores e encerramento abrupto. Requisições ao nginx não comprovam início técnico ou percepção.

## Testes no servidor

### Revisão adversarial 2 · F4

`__tests__/game-audio/TowerThemeMusic.test.ts` foi o único arquivo executado nesta rodada. Antes da correção, limpar o snapshot antes do encerramento fez a partida restaurada herdar 2 s de Wrath. Depois, os 7 testes passaram: com ou sem snapshot no encerramento, a prévia retoma o Bosque em 4 s sem escrever no armazenamento. A partida real conserva o Bosque em 1 s e Wrath em 0 s. O controlador criado na arena de teste mantém a restrição de escrita até o descarte.

### Revisão adversarial 1

Os sete casos novos falharam antes das correções. Ao fechar Sons, a Torre e a Aventura duplicavam a entrada do Ent; a arena de teste retomava o Bosque em 0 s em vez de 3 s. Na réplica, a confirmação integral da expedição e o quadro de mundo recarregavam os blocos duas vezes (8 cargas acumuladas em vez de 4). Agora a prévia suspende a medição da mesma entrada, o cursor de teste fica em memória e a reconciliação conectada preserva a reprodução da batalha e da vitória.

Arquivos executados separadamente nesta rodada: `__tests__/game-audio/TowerThemeMusic.test.ts` (6), `__tests__/game-audio/AdventureThemeMusic.test.ts` (6) e `__tests__/game-audio/AdventureMusicReplication.test.ts` (7). As simulações usam áudio e rede locais de teste; as pendências de escuta e CI continuam abertas.

### Implementação inicial

Vitest individual via `pnpm --config.verify-deps-before-run=false exec ../../node_modules/.bin/vitest run <arquivo>` (dependências do repositório principal). 43 testes passaram. Para o catálogo S24, `MUSIC_PRIVATE_S24=$HOME/grimfight-maddox/gri-259-r2` ativou a conferência dos arquivos reais e a rejeição de corrupção.

| Arquivo | Passaram |
|---|---:|
| `__tests__/game-audio/ThemeMusicCatalog.test.ts` | 3 |
| `__tests__/game-audio/TowerThemeMusic.test.ts` | 3 |
| `__tests__/game-audio/AdventureThemeMusic.test.ts` | 4 |
| `__tests__/game-audio/ThemeMusicLifecycle.test.ts` | 6 |
| `__tests__/game-audio/AdventureMusicReplication.test.ts` | 5 |
| `__tests__/game-audio/AdventureMusicCatalog.test.ts` | 2 |
| `__tests__/game-audio/TowerMusic.test.ts` | 14 |
| `__tests__/game-audio/TowerMusicState.test.ts` | 1 |
| `__tests__/deployment/ThemeMusicAnalytics.test.ts` | 2 |
| `__tests__/pwa/MusicPackage.test.ts` | 3 |

Avisos: `stopFlightSound` duplicado em `Projectile.ts` na base e aviso do Node sobre `--localstorage-file`. Sem alterações nesses pontos. Suíte completa e build reservados ao GitHub Actions. TypeScript do projeto, `music:check`, `check:assets` e regressão ampla dos pacotes permanecem pendentes; não presumir cobertura pelo workflow de testes em shards.
