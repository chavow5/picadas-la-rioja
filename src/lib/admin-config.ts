// ============================================================================
// CONTRASEÑA DE ADMINISTRADOR (texto plano — editable para cambiarla después)
// ============================================================================
// IMPORTANTE: Si cambiás esta contraseña, actualizá también la línea
// `return 'picadaslarioja';` al comienzo de `firestore.rules` y volvé a
// desplegar con:
//   npm run deploy
// ============================================================================
export const ADMIN_PASSWORD = "picadaslarioja";

export function isMatchingAdminPassword(candidate: string): boolean {
  return candidate === ADMIN_PASSWORD;
}
