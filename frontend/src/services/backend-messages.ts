import { msg, type MessageKey } from "./i18n";

/**
 * The backend answers errors in Portuguese. This is the one place that ties each of those texts to
 * a translation; `npm run build:frontend` fails when the backend has one that is missing here.
 */
export const BACKEND_MESSAGES: Record<string, MessageKey> = {
  "Arquivo não encontrado": msg("backend.fileNotFound"),
  "Rota da API não encontrada": msg("backend.routeNotFound"),
  "A sessão não está ativa": msg("backend.sessionInactive"),
  "Elemento não encontrado": msg("backend.elementNotFound"),
  "Elemento já existe": msg("backend.elementExists"),
  "Elemento foi atualizado por outra operação": msg("backend.elementChanged"),
  "Tipo de elemento inválido": msg("backend.elementType"),
  "Este arquivo não é um backup de caso válido": msg("backend.badBackup"),
  "Acesso exclusivo do aplicativo desktop": msg("backend.desktopOnly"),
  "Informe o nome do caso": msg("backend.caseName"),
  "Caso não encontrado": msg("backend.caseNotFound"),
  "O caso está arquivado": msg("backend.caseArchived"),
  "Caso sem perfil local": msg("backend.noProfile"),
  "Token de acesso obrigatório": msg("backend.tokenRequired"),
  "Token inválido ou expirado": msg("backend.tokenInvalid"),
  "Sessão não encontrada": msg("backend.sessionNotFound"),
};
