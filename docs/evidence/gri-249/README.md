# GRI-249 · Magia arcana e destino

Base `0ef25619`, com S02 e S05. Torre e Aventura usam o mesmo catálogo e mixer. O protocolo da Aventura inclui os sons por ocorrência, os cancelamentos e o alvo do fluxo no quadro de efeitos contínuos. As réplicas exigem confirmação do anfitrião; os retratos podem recuperar sustentação. O save mantém as fases existentes e aceita o tempo restante opcional de Water Orb.

## Produção local

42 sons com três execuções cada. Os 126 MP3 ocupam 1.839.273 bytes. O maior pico interpolado foi −4,25 dBTP; os máximos de silêncio inicial e final foram 16,33 e 188,28 ms. Nas nove variantes contínuas a maior diferença absoluta de amplitude na junção foi 0,00478. A escuta deve conferir as emendas de Dranho e a evolução do grave de Robilton.

```sh
export PATH="$HOME/.local/bin:$PATH"
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
export UV_CACHE_DIR=/tmp/opencode/gri249-uv TMPDIR=/tmp/opencode
pnpm audio:import arcano-10
pnpm audio:generate arcano-10
```

O cache padrão não continha NumPy. Usei uma cópia local do cache do `uv` com as versões fixadas pelo rig, offline, e o conversor de `imageio-ffmpeg`. Importação e reprodução: 126/126 em cada execução. [Receita, créditos, hashes SHA-256 de WAV e MP3 e medições](../../../assets-src/audio/packages/arcano-10/). Os WAV ficam fora da distribuição. As gravações CC0 de Kenney e Versilian Studios são conferidas contra a V1. Os 45 MP3 do piloto foram preservados, inclusive ouro e raio; revisões 02/03 não participaram. `AudioCatalog.audioPaths` alimenta o inventário de execução.

## Escuta na prévia — pendente de avaliação do dono

Em **Debug → Sons**, buscar `arcano-10`, ouvir fases e comparar A/B/C. Depois fechar o debug e repetir em combate individual e de grupo na Torre e na Aventura, inclusive com companheiro, aliado remoto e câmera acompanhando aliado.

| Herói | O que distinguir | Interrupção ou retomada |
|---|---|---|
| Freud | Preparo de arremesso S02, lâmina, cravamento, crítico com escudo | Contato ou parede corta o voo; bloqueio substitui o impacto |
| Rokmora | Ataque pesado S02, transições, estrela, proteção e onda de cura | Estrela pendente não repete a formação; conferir uma onda por grupo |
| Robilton | Flecha, marca, tensão crescente, lançamento, colapso, orbes e sucção | Congelar durante a carga; comparar colisão, parede e expiração; restaurar durante a sucção |
| Dranho | Entrada, cristais sustentados, pulsos e corte | Mover, congelar, perder alcance, morrer, pausar e retomar sem repetir a entrada |
| Rodolfo | Orbe básico, água ampliada, perfuração, corrente única, ignição e explosão | Restaurar antes e depois do dano nuclear e no meio da perfuração |
| Sorita | Adaga S02, seis assentamentos do dado, destaque do seis e três categorias de saque | Confirmar silêncio sem prêmio e ausência de repetição ao coletar ou recarregar |

Avaliar timbre, intensidade, legibilidade e duração antes de integrar. Os testes simulam relógio, rede, combate e Web Audio; não medem a percepção artística.

## Telemetria e validação

Integração com a S07: o protocolo cooperativo passou a `actions-9` (a base chegou a `actions-8`). Em `AudioDirector.emit`, `valid` é o 9º argumento e a confirmação da S10 passou para o 10º. Depois do merge, os nove arquivos de teste desta tarefa passaram (126 testes); os testes próprios da S07 ficam para o GitHub Actions.

Integração com a `main` (S06 e S09): o protocolo cooperativo passou a `actions-8`, porque a base já usava `actions-7` com outro contrato. Em `AudioDirector.emit`, os destinatários continuam no 8º argumento e a confirmação da S10 passou para o 9º. Depois do merge, os nove arquivos de teste desta tarefa passaram (125 testes); os testes próprios da S06 e da S09 ficam para o GitHub Actions.

Rodada 2: a detonação confirma a ocorrência da própria estrela ao encerrar o voo. Com amostras em cache e relógio controlado, o pedido em voo incrementou `skill_early_blocked` sem voz; o contato iniciou um colapso sem `skill_early`. Na réplica, um D6 visível entregue com 230 ms de atraso apresentou um único seis, sem áudio, inclusive após reenvio e reconciliação.

Rodada 1: `audio_skill_early_blocked` conta pedidos sem decisão correspondente rejeitados pelo diretor. O mixer verifica a ocorrência, o som e a hora da decisão após `source.start` e contabiliza inícios irregulares em `audio_skill_early`. Os testes exercitam o agregado com uma tentativa bloqueada seguida de confirmação e simulam separadamente um início direto pelo mixer. Na rede simulada, as sondagens de 110/110, 40/180 e 180/40 ms admitem o colapso atual e descartam o anterior à reconciliação. Para Sorita, conferir também um prêmio enfileirado: salvar, retomar e liberar espaço. A categoria deve soar uma vez na posição liberada se o drop estiver visível.

`play_summary` soma `audio_skill_eligible` a partir de `played`, `grouped` e `dropped`. A assinatura de canal conta uma vez; pulsos e sucção não aumentam a cobertura. `early` e `duplicate` são verificações defensivas no início da voz; `suppressed` registra rejeições pelo diretor. Os contadores não detectam uma decisão de gameplay incorreta que já venha marcada como confirmada. A família agrega S05 e S10. Comparar implantação, modo, composição, faixa de FPS e amostra (até doze intervalos ativos de cinco segundos). Valem a retenção e os filtros da coleta web existente, incluindo DNT e debug. Desktop, offline, bloqueadores e sessões sem coleta deixam lacunas. Nenhum dado de áudio, face, identificador de ocorrência ou posição é enviado à análise.

Validação local por caminhos explícitos: `game-audio/{ArcaneAudio,ArcaneDestiny,ArcaneLifecycle,ArcaneResume,AdventureArcaneAudio,AudioRig,IceLightningAudio,PilotCombatAudio}.test.ts` e `deployment/analytics.test.ts` em `__tests__`. Suíte completa, TypeScript, `audio:check` e `check:assets` ficam para o GitHub Actions.
