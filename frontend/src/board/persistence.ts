import { t } from "../services/i18n";
import type { BoardElement } from "../models/domain";
import { apiRequest } from "../services/api";
import { adoptStoredImage } from "./nodes";
import { alertDialog } from "../services/dialog";
import { type BoardContext, cloneElement } from "./context";

/** Saves the changes of each element, one request at a time. */
export function createPersistence(board: BoardContext) {
  const { auth, headers } = board;

  const persistenceQueues = new Map<string, Promise<void>>();

  const pendingPersistence = new Map<string, BoardElement>();

  async function persistElement(element: BoardElement): Promise<void> {
    pendingPersistence.set(element.id, cloneElement(element));

    const existingQueue = persistenceQueues.get(element.id) ?? Promise.resolve();
    const queue = existingQueue.catch(() => undefined).then(async () => {
      try {
        const latest = pendingPersistence.get(element.id);
        if (!latest) return;

        const updated = await apiRequest<BoardElement>(
          `/api/board/elements/${latest.id}?session_id=${auth.session.id}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              version: Math.max(latest.version, element.version),
              x: latest.x,
              y: latest.y,
              width: latest.width,
              height: latest.height,
              rotation: latest.rotation,
              z_index: latest.z_index,
              content: latest.content,
            }),
          },
        );
        adoptStoredImage(element, updated);
        adoptStoredImage(latest, updated);
        latest.version = updated.version;
        latest.updated_at = updated.updated_at;
        element.version = updated.version;
        element.updated_at = updated.updated_at;
        if (pendingPersistence.get(element.id) === latest) {
          pendingPersistence.delete(element.id);
        }
      } catch (error) {
        await new Promise((resolve) => window.setTimeout(resolve, 80));
        const latest = pendingPersistence.get(element.id);
        if (latest) {
          try {
            const refreshed = await apiRequest<BoardElement>(`/api/board/elements/${latest.id}?session_id=${auth.session.id}`, {
              headers,
            });
            latest.version = refreshed.version;
            latest.updated_at = refreshed.updated_at;
            const retried = await apiRequest<BoardElement>(
              `/api/board/elements/${latest.id}?session_id=${auth.session.id}`,
              {
                method: "PATCH",
                headers,
                body: JSON.stringify({
                  version: latest.version,
                  x: latest.x,
                  y: latest.y,
                  width: latest.width,
                  height: latest.height,
                  rotation: latest.rotation,
                  z_index: latest.z_index,
                  content: latest.content,
                }),
              },
            );
            adoptStoredImage(element, retried);
            element.version = retried.version;
            element.updated_at = retried.updated_at;
            pendingPersistence.delete(element.id);
          } catch (retryError) {
            void alertDialog(retryError instanceof Error ? retryError.message : t("errors.saveConflict"));
          }
        }
      }
    });

    persistenceQueues.set(element.id, queue);
  }

  /** Drops the queued save of an element that is being removed. */
  const forget = (id: string): void => { pendingPersistence.delete(id); };

  return { persistElement, forget };
}
