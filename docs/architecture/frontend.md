# Arquitetura do frontend

O frontend utiliza TypeScript, Vue 3, Konva.js e Vite para compilação.

## Estrutura

- `src/main.ts` e `src/App.vue`: bootstrap e escolha entre lista de casos, caso e entrada do modo de mesa.
- `src/views/`: lista de casos, caso, entrada do modo de mesa e editor de texto.
- `src/components/`: mesa de pistas e barra de contexto dos objetos.
- `src/models/domain.ts`: tipos compartilhados do domínio.
- `src/services/`: HTTP, detecção do app desktop, autenticação no navegador e markdown.
- `src/board/`: integração Konva do quadro, das evidências e do editor de texto.
- `src/services/fonts.ts`: fontes incluídas no app: Inter na interface, demais no quadro.
- `src/styles.css`: estilos compartilhados e responsivos.

## Responsabilidades

`App.vue` abre a lista de casos no app desktop e a tela de entrada no navegador (modo de mesa). Os serviços fazem comunicação HTTP e armazenamento. Os arquivos em `src/pages/` e `legacy-main.ts` são da versão anterior ao Vue.

A implementação mantém o frontend compilado e servido pelo FastAPI.
