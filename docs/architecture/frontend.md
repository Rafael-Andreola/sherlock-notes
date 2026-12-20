# Arquitetura do frontend

O frontend utiliza TypeScript sem framework e Vite para compilação.

## Estrutura

- `src/main.ts`: bootstrap da aplicação.
- `src/models/domain.ts`: tipos compartilhados do domínio.
- `src/services/api.ts`: chamadas HTTP centralizadas.
- `src/services/auth.ts`: persistência da autenticação no navegador.
- `src/pages/entry.ts`: criação e entrada em sessões.
- `src/pages/session.ts`: shell da sessão e gerenciamento visual.
- `src/board/board.ts`: integração Konva, ferramentas e gestos.
- `src/board/text-editor.ts`: editor inline de texto.
- `src/styles.css`: estilos compartilhados e responsivos.

## Responsabilidades

`main.ts` decide entre tela de entrada e sessão. Páginas renderizam HTML e conectam eventos. Serviços fazem comunicação HTTP e armazenamento. O módulo de quadro concentra Konva e não contém regras de persistência do backend.

A implementação mantém o frontend compilado e servido pelo FastAPI.
