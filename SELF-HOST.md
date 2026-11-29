# Instalação pessoal do Ordkort

Site: https://kumbuka.pages.dev/

Servidor MCP: https://kumbuka.pages.dev/mcp

Endereços anteriores, mantidos acessíveis para compatibilidade e transferência dos estudos: https://missanga.pages.dev/ e https://ordkort.humbertocljunior.workers.dev/ .

Código original: https://github.com/silicq/ordkort . A licença AGPL-3.0 e os créditos originais permanecem no repositório. Este fork contém os pequenos ajustes de origem necessários para a instalação pessoal.

## Arquitetura

- Um Worker serve os arquivos estáticos e as APIs originais do projeto.
- O Pages `kumbuka` encaminha as requisições por um Service Binding para esse mesmo Worker. O Pages anterior, `missanga`, mantém a mesma ligação. Não mantêm outra cópia do app, dos Secrets ou do D1. Uma atualização normal do Worker aparece também nos endereços Pages; não é necessário republicar o Pages a cada atualização do app.
- O binding `DB` aponta exclusivamente para o D1 `ordkort`. O schema original é inicializado pela primeira chamada à API, sem migração dos bancos EdgeEver/Kody.
- Cartões, progresso e preferências ficam no IndexedDB do navegador. A sincronização opcional entre dispositivos guarda conteúdo cifrado no D1.
- A geração textual usa uma chave Groq ou Gemini nos Secrets do Worker. O binding Workers AI é usado para voz sintética; não gera os cartões de texto neste projeto. Esta instalação usa Aura-2 em inglês, em vez do MeloTTS retirado de serviço em 20/11/2026. Outros idiomas continuam podendo usar gravações de dicionário ou a voz do dispositivo.
- O MCP original é público, sem OAuth. Ele cria links para importar baralhos e aparências, e não lê o progresso ou os cartões privados de um dispositivo. Não oferece interface MCP Apps embutida.

## Configuração pessoal

`wrangler.personal.jsonc` é a configuração desta instalação. `wrangler.jsonc` permanece com os defaults upstream para facilitar revisão e atualização. O banco de preview do autor não é utilizado.

- `SITE_URL` determina a origem dos links MCP, previews, CORS e imagens.
- `GEMINI_API_KEY` está cadastrado como Secret criptografado no Worker; `AI_MODELS=gemini:gemini-3.5-flash-lite` fixa o modelo textual desta instalação.
- Cada chamada ao provedor tem limite de 45 segundos e a operação inteira, de 60 segundos, incluindo tentativas. Um provedor que excede esse prazo não é repetido na mesma operação. `AI_DEBUG_TIMING=1` habilita temporariamente logs de fase/status/duração, sem prompts, respostas ou chaves; fica desligado no uso normal.
- O navegador usa sua própria origem e não envia consultas ao servidor alternativo do autor.
- `WARM_PER_DAY=0` desativa geração automática de listas sem uso.
- `PAID_DAILY_TOKENS=0` desativa fallback pago. Não cadastrar chave DeepInfra nesta instalação sem decisão explícita posterior.
- `TTS_MODEL=@cf/deepgram/aura-2-en` e `TTS_LANG=en` selecionam a voz compatível; o orçamento positivo de 1.000 caracteres/dia limita o uso dessa instalação, sujeito à cota Workers AI compartilhada da conta.
- Xitsonga (`ts`) e chichewa/nyanja (`ny`) podem usar Giggy com o Secret `GIGGY_API_KEY` e as vozes públicas `GIGGY_TS_VOICE` (Musa Dlamini) e `GIGGY_NY_VOICE` (Chibambo Luyikula). A chave dedicada e o Worker têm limite mensal de 2.000 créditos compartilhado entre os dois idiomas; não há plano pago contratado. O limite do Worker é uma estimativa conservadora pelas regras Fast: mínimo de 10 créditos ou 4 por bloco iniciado de 50 caracteres, incluindo espaços. A cota real e o saldo continuam sendo controlados pelo Giggy.
- `GIGGY_TTS_MONTHLY_CREDITS=0` interrompe novas gerações. Áudios já gerados continuam disponíveis no cache D1 por um ano, entre regiões e dispositivos. Gravações nativas disponíveis têm prioridade. Cada pedido tem prazo de 12 segundos, sem repetição automática, com chave de idempotência para evitar cobranças duplicadas pelo mesmo pedido. A voz ainda precisa de avaliação de pronúncia, especialmente para xichangana de Moçambique.
- Limites de armazenamento, voz e solicitações são menores que os defaults públicos. Cotas de provedores externos continuam valendo.
- Os crons originais continuam configurados: limpeza diária e chamada de aquecimento que retorna sem gerar conteúdo quando seu limite é zero. Horários de cron são UTC.

## Implantação

Requisitos: Node.js >=22, npm e acesso à conta Cloudflare correta.

```sh
npm ci
npm test
npx wrangler deploy --config wrangler.personal.jsonc
```

Secrets são cadastrados separadamente, pelo dashboard ou `wrangler secret put --config wrangler.personal.jsonc`. Não incluir chaves em arquivos versionados. Uma chave `GEMINI_API_KEY` ou `GROQ_API_KEY` válida basta para a geração textual; `IP_SALT` e `ADMIN_TOKEN` são dedicados à instalação.

O encaminhamento do endereço Pages fica em `deploy/pages/`. Só precisa ser publicado novamente se sua configuração ou seu pequeno Worker mudar:

```sh
cd deploy/pages
npx wrangler pages deploy --branch main
```

O Service Binding `ORDKORT` aponta para o serviço `ordkort`. Ele atende o site, arquivos estáticos, `/api/*`, `/mcp`, `/s/*` e `/look/*`, sem redirecionar a barra de endereço. `SITE_URL` do Worker é `https://kumbuka.pages.dev`, inclusive para links criados pelo MCP. Os endpoints anteriores continuam funcionando e geram links novos no endereço principal. O Pages `missanga` não precisa de outro deploy: já encaminha para o mesmo serviço.

## Transferir estudos do endereço antigo

O armazenamento do navegador é separado por origem. Abrir `kumbuka.pages.dev` não transfere automaticamente os dados locais de `missanga.pages.dev` ou do endereço Workers. Nenhum redirecionamento foi instalado nos endereços anteriores, para preservar o acesso a esses dados. Usar como origem da transferência o endereço em que os estudos foram feitos por último.

1. No endereço antigo, exportar um backup nas Definições e conferir que a sincronização terminou.
2. Usar a opção de vincular dispositivos no endereço antigo para gerar um código. No endereço novo, inserir esse código manualmente na opção de vinculação; o QR/link gerado no endereço antigo continuaria abrindo o endereço antigo.
3. Conferir os baralhos, cartões, agendamentos, estatísticas diárias e mídias no endereço novo. Uma chave de recuperação existente também permite entrar na mesma cópia sincronizada.
4. Instalar o app pelo novo endereço, caso desejado; o ícone instalado anteriormente continua ligado ao endereço antigo. Atualizar os clientes MCP para o novo endpoint quando conveniente.

Como alternativa, importar o backup JSON no endereço novo ainda vazio. Essa importação substitui os dados locais e não inclui a chave da sincronização; não deve ser feita por cima de estudos novos sem conferência.

Limitação do mecanismo original: o histórico detalhado de respostas da store IndexedDB `log` não entra na sincronização nem no backup JSON. Os cartões mantêm seu progresso/agendamento e as estatísticas diárias são transferidas. O endereço antigo continua disponível para consultar seu histórico local detalhado. Não foi acrescentado um mecanismo novo de migração nesta mudança de endereço.

## Idiomas em destaque

`public/js/config.js → featuredLanguages` contém os códigos em destaque, nesta ordem: `ny` (chichewa/nyanja), `ts` (xitsonga/xichangana). A tela inicial oferece atalhos que pedem confirmação do idioma de base antes de continuar; a troca de idioma mostra os mesmos atalhos para quem ainda não estuda esses idiomas. Seletores de idioma de destino mostram os destaques primeiro. Idioma de base, escolhas já salvas, baralhos e progresso permanecem como estavam.

Todos os demais idiomas, incluindo polonês, continuam disponíveis. A busca também reconhece “xichangana”, “changana”, “nyanja” e “chinyanja”. Para destacar outro idioma do catálogo, acrescentar seu código a `featuredLanguages` e publicar normalmente o Worker; não há cadastro ou banco novo. Essa preferência controla somente a apresentação: não acrescenta um provedor de voz nem garante qualidade regional de geração para outro idioma.

`preferredNativeLanguages: ['pt', 'en', 'es']` coloca português, inglês e espanhol primeiro na escolha do idioma conhecido, tanto na configuração inicial quanto nas Definições. A ordem é independente dos idiomas de estudo em destaque e não muda o idioma já escolhido.

Na primeira visita, a interface segue as preferências de idioma do navegador, normalizando variantes como `pt-BR`, `pt-MZ`, `en-US` e `es-ES`. `defaultUiLanguage: 'pt'` é usado quando nenhuma tradução inicial está disponível entre essas preferências. O idioma da interface inicial é separado do idioma conhecido, que a pessoa ainda precisa confirmar. Preferências já salvas continuam prevalecendo.

`public/js/i18n/welcome.js` inclui textos estáticos em português e espanhol para a tela inicial, os passos de configuração e a entrada de código de vinculação. Não há chamada à IA para apresentar essas boas-vindas. As tabelas parciais ficam em `i18nWelcome`, separadas de `i18nData`; assim não bloqueiam a tradução completa do aplicativo nem o uso de traduções já salvas depois da configuração.

## Identidade Kumbuka

`SITE_NAME=Kumbuka` personaliza o nome de apresentação do MCP e das prévias de compartilhamento. No navegador, `brandName`, `brandId` e `logoSrc` em `public/js/config.js` controlam o cabeçalho, o título, textos da interface e nomes dos arquivos exportados. A marca original permanece como crédito na tela Sobre e na referência do código-fonte. O e-mail de suporte do autor original não é apresentado como suporte desta instalação.

O logo fornecido pelo usuário originou o símbolo transparente `public/brand/kumbuka-symbol.png`, preparado com edição de imagem. Os arquivos menores, ícones do app e imagem de compartilhamento estão na mesma pasta; a imagem de compartilhamento preserva o logo completo fornecido. A licença original AGPL-3.0 e os links para o código-fonte permanecem.

Identificadores técnicos existentes (`ordkort` no Worker, D1, IndexedDB, chaves locais, sincronização e nomes das ferramentas MCP) foram preservados. Não renomear esses identificadores para aplicar uma marca: isso separaria dados existentes ou quebraria clientes. A atualização do nome/ícone de uma PWA já instalada depende do navegador; reinstalar o atalho pode ser necessário depois de conferir backup/sincronização.

## Verificação após deploy

1. Abrir o site e conferir a resposta de `/api/limits`.
2. Fazer `initialize` e `tools/list` em `/mcp` usando JSON-RPC Streamable HTTP.
3. Criar um baralho pequeno pelo MCP e abrir o link retornado; ele deve pertencer a esta instalação.
4. Validar uma geração textual pequena e sua resposta em cache após cadastrar a chave.
5. Testar exportação e sincronização em dispositivos separados antes de usá-las como única cópia dos estudos.

A presença do servidor MCP não conecta automaticamente um cliente ChatGPT/Codex/Kody. Adicionar o endpoint no cliente desejado é uma etapa separada.

Em 29/11/2026, a geração real de cinco palavras em polonês com base em português respondeu HTTP 200 em 3,8 segundos; a repetição respondeu HTTP 200 com `X-Cache: hit` em 178 ms. Uma explicação gramatical também respondeu HTTP 200. Esses tempos são medições pontuais, não garantia de latência. A suíte local passou em 274 testes.

O áudio Giggy foi validado no mesmo dia: “Avuxeni” e “Avuxeni, naswona mi amukelekile.” produziram MP3 mono de 24 kHz. As duas gerações custaram 20 créditos gratuitos no painel Giggy; repetições responderam em cerca de 60 ms, sem novas gerações. O botão Ouvir entrou no estado de reprodução no Chrome. Para usar a integração, selecionar **Definições → Voz → Gravações e voz do site** em cada dispositivo; “Voz do dispositivo” força o motor local. A suíte completa passou em 288 testes. Usar `redirect: 'manual'` no pedido autenticado, rejeitando redirecionamentos sem encaminhar credenciais.

Chichewa/Nyanja foi validado em seguida com “Moni” e “Moni, ndipo takulandirani.”: geração real HTTP 200 e repetição em cache sem nova reserva de créditos. O MP3 anterior de “Avuxeni” manteve o mesmo hash, sem regeneração. A suíte completa passou em 291 testes. Cartão de exemplo: https://ordkort.humbertocljunior.workers.dev/s/NDWFTCC0 . A voz é catalogada como Standard, sem variante moçambicana comprovada.

## Melhorias pessoais planejadas — ainda não ativadas

Objetivos: polonês com português como base (`pl → pt`) e xichangana de Moçambique (`ts → pt`, com variedade explícita nas fontes e orientações).

1. **Importar no baralho existente.** O link criado pelo MCP hoje sempre oferece criar outro baralho. Acrescentar uma escolha de destino na prévia, reutilizando `addCards`, permitirá manter um baralho principal por idioma. Mostrar quantos cartões serão acrescentados e quantos já existem; preservar o progresso dos anteriores.
2. **Pequenos lotes noturnos.** Reaproveitar a manutenção na nuvem para preparar poucas palavras úteis. Começar com até três candidatos poloneses por noite e até dois candidatos em xichangana, somente quando houver uma fonte moçambicana adequada. Não criar conteúdo apenas para cumprir uma cota. Guardar referências e traduções propostas no EdgeEver, separadas das palavras pessoais.
3. **Entrega simples.** Oferecer lotes revisados de cinco a dez cartões, por um link de importação. Evitar termos já propostos pela rotina e reutilizar o lote existente em novas tentativas. Limitar a fila de lotes pendentes para não acumular trabalho de revisão.
4. **Ajustar conforme o uso.** Só depois avaliar geração por tema, áudio dos idiomas desejados ou uma integração explícita de progresso. O MCP atual não conhece o desempenho pessoal nem altera cartões já importados no aparelho.

O aquecimento original continua desligado. Seu plano começa por outros pares de idiomas e não inclui `ts`; `WARM_PER_DAY` controla somente a quantidade de gerações, não escolhe nossos idiomas. Para polonês, uma tarefa pode chamar `/api/words` com par e tema explícitos para preparar o banco. Para xichangana moçambicano, usar extração de fontes escolhidas e revisão antes do MCP; o gerador genérico não impõe essa origem regional.

Esses itens são um plano. Não foi criada uma nova rotina de palavras nem alterada a manutenção Kody/EdgeEver existente nesta etapa.
