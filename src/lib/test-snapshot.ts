// ============================================================================
// TODO (RECORDATORIO TEMPORAL):
// Este archivo guarda los datos de prueba exactos que tenías antes de limpiar
// la base para publicar. Cuando termines de probar en Firebase, acordate de
// limpiar la fecha desde /admin ("Limpiar Fecha") y eliminar este archivo +
// `src/lib/test-snapshot.json` y el botón de carga temporal.
// ============================================================================
import type { AppState } from "@/types/racing";
import rawSnapshot from "@/lib/test-snapshot.json";

export function createSavedTestSnapshot(): AppState {
  const cloned = structuredClone(rawSnapshot) as unknown as AppState;
  return {
    ...cloned,
    event: {
      ...cloned.event,
      adminPin: "",
    },
    freeRuns: Array.isArray(cloned.freeRuns) ? cloned.freeRuns : [],
    updatedAt: new Date().toISOString(),
  };
}
