# Arquitetura do frontend

O frontend utiliza TypeScript, Vue 3, Konva.js e Vite para compilação.

## Estrutura

- `src/main.ts` e `src/App.vue`: bootstrap e escolha entre lista de casos e caso.
- `src/views/`: lista de casos, caso e editor de texto.
- `src/components/`: barras de ferramentas, menus e painéis.
- `src/models/domain.ts`: tipos compartilhados do domínio.
- `src/services/`: HTTP, diálogos, integração com o app desktop e markdown.
- `src/board/`: integração Konva do quadro e do editor de texto.
- `src/services/fonts.ts`: fontes incluídas no app: Inter na interface, demais no quadro.
- `src/styles.css`: estilos compartilhados e responsivos.

## Responsabilidades

`App.vue` abre a lista de casos e, a partir dela, o caso. Os serviços fazem comunicação HTTP e armazenamento.

A implementação mantém o frontend compilado e servido pelo FastAPI.
