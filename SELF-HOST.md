# Instalação pessoal do Ordkort

Site: https://ordkort.humbertocljunior.workers.dev/

Servidor MCP: https://ordkort.humbertocljunior.workers.dev/mcp

Código original: https://github.com/silicq/ordkort . A licença AGPL-3.0 e os créditos originais permanecem no repositório. Este fork contém os pequenos ajustes de origem necessários para a instalação pessoal.

## Arquitetura

- Um Worker serve os arquivos estáticos e as APIs originais do projeto.
- O binding `DB` aponta exclusivamente para o D1 `ordkort`. O schema original é inicializado pela primeira chamada à API, sem migração dos bancos EdgeEver/Kody.
- Cartões, progresso e preferências ficam no IndexedDB do navegador. A sincronização opcional entre dispositivos guarda conteúdo cifrado no D1.
- A geração textual usa uma chave Groq ou Gemini nos Secrets do Worker. O binding Workers AI é usado para voz sintética; não gera os cartões de texto neste projeto. Esta instalação usa Aura-2 em inglês, em vez do MeloTTS retirado de serviço em 20/11/2026. Outros idiomas continuam podendo usar gravações de dicionário ou a voz do dispositivo.
- O MCP original é público, sem OAuth. Ele cria links para importar baralhos e aparências, e não lê o progresso ou os cartões privados de um dispositivo. Não oferece interface MCP Apps embutida.

## Configuração pessoal

`wrangler.personal.jsonc` é a configuração desta instalação. `wrangler.jsonc` permanece com os defaults upstream para facilitar revisão e atualização. O banco de preview do autor não é utilizado.

- `SITE_URL` determina a origem dos links MCP, previews, CORS e imagens.
- O navegador usa sua própria origem e não envia consultas ao servidor alternativo do autor.
- `WARM_PER_DAY=0` desativa geração automática de listas sem uso.
- `PAID_DAILY_TOKENS=0` desativa fallback pago. Não cadastrar chave DeepInfra nesta instalação sem decisão explícita posterior.
- `TTS_MODEL=@cf/deepgram/aura-2-en` e `TTS_LANG=en` selecionam a voz compatível; o orçamento positivo de 1.000 caracteres/dia limita o uso dessa instalação, sujeito à cota Workers AI compartilhada da conta.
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

## Verificação após deploy

1. Abrir o site e conferir a resposta de `/api/limits`.
2. Fazer `initialize` e `tools/list` em `/mcp` usando JSON-RPC Streamable HTTP.
3. Criar um baralho pequeno pelo MCP e abrir o link retornado; ele deve pertencer a esta instalação.
4. Validar uma geração textual pequena e sua resposta em cache após cadastrar a chave.
5. Testar exportação e sincronização em dispositivos separados antes de usá-las como única cópia dos estudos.

A presença do servidor MCP não conecta automaticamente um cliente ChatGPT/Codex/Kody. Adicionar o endpoint no cliente desejado é uma etapa separada.
