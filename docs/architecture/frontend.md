# Arquitetura do frontend

O frontend utiliza TypeScript, Vue 3, Konva.js e Vite para compilação.

## Estrutura

- `src/main.ts` e `src/App.vue`: bootstrap e escolha entre entrada e sessão.
- `src/views/`: telas de entrada, sessão e editor de texto.
- `src/components/`: mesa de evidências e barra de contexto dos objetos.
- `src/models/domain.ts`: tipos compartilhados do domínio.
- `src/services/`: HTTP, autenticação no navegador e markdown.
- `src/board/`: integração Konva do quadro, das evidências e do editor de texto.
- `src/styles.css`: estilos compartilhados e responsivos.

## Responsabilidades

`App.vue` decide entre tela de entrada e sessão. Os serviços fazem comunicação HTTP e armazenamento. Os arquivos em `src/pages/` e `legacy-main.ts` são da versão anterior ao Vue.

A implementação mantém o frontend compilado e servido pelo FastAPI.
