import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { AppState } from "@/types/racing";
import { createDemoState } from "@/lib/default-data";

function getStorePath(): string {
  return (
    process.env.PICADAS_STORE_PATH ||
    path.join(process.cwd(), "data", "picadas-store.json")
  );
}

// shortcut: in-process JSON file lock; swap for a DB if running multiple server instances
let storeQueue: Promise<void> = Promise.resolve();

function runSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const result = storeQueue.then(fn, fn);
  // Keep the queue alive even if one operation rejects
  storeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

async function writeFileAtomic(filePath: string, data: AppState): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  try {
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

async function readStoreUnlocked(): Promise<AppState> {
  const storePath = getStorePath();
  let raw: string;
  try {
    raw = await fs.readFile(/*turbopackIgnore: true*/ storePath, "utf-8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      const initial = createDemoState();
      await writeFileAtomic(storePath, initial);
      return initial;
    }
    throw err;
  }

  const parsed = JSON.parse(raw) as AppState;
  if (
    !parsed ||
    !parsed.event ||
    !Array.isArray(parsed.categories) ||
    !Array.isArray(parsed.pilots) ||
    !parsed.brackets ||
    typeof parsed.brackets !== "object" ||
    Array.isArray(parsed.brackets)
  ) {
    throw new Error("Invalid store shape");
  }
  parsed.freeRuns = Array.isArray(parsed.freeRuns) ? parsed.freeRuns : [];
  return parsed;
}

function stripTransientFields(state: AppState): AppState {
  const { hasAdminPin: _ignored, ...persisted } = state;
  void _ignored;
  return persisted;
}

export async function readState(): Promise<AppState> {
  return runSerialized(readStoreUnlocked);
}

export async function writeState(state: AppState): Promise<AppState> {
  return runSerialized(async () => {
    const nextState: AppState = {
      ...stripTransientFields(state),
      updatedAt: new Date().toISOString(),
    };
    await writeFileAtomic(getStorePath(), nextState);
    return nextState;
  });
}

export async function mutateState(
  updater: (current: AppState) => AppState
): Promise<AppState> {
  return runSerialized(async () => {
    const current = await readStoreUnlocked();
    const updated = updater(current);
    const nextState: AppState = {
      ...stripTransientFields(updated),
      updatedAt: new Date().toISOString(),
    };
    await writeFileAtomic(getStorePath(), nextState);
    return nextState;
  });
}

export class UnauthorizedError extends Error {
  constructor(message = "PIN de administrador inválido o requerido") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "Recurso no encontrado") {
    super(message);
    this.name = "NotFoundError";
  }
}

export function getErrorStatus(err: unknown): number {
  if (err instanceof UnauthorizedError) return 401;
  if (err instanceof NotFoundError) return 404;
  return 400;
}

export function isValidEventStatus(
  value: unknown
): value is AppState["event"]["status"] {
  return value === "inscripciones" || value === "en_vivo" || value === "finalizado";
}

export function verifyAdminPin(
  providedPin: string | null | undefined,
  savedPin: string
): boolean {
  if (!savedPin) return true;
  if (!providedPin) return false;
  const a = crypto.createHash("sha256").update(providedPin).digest();
  const b = crypto.createHash("sha256").update(savedPin).digest();
  return crypto.timingSafeEqual(a, b);
}

export function assertAdminPin(request: Request, state: AppState): void {
  const provided = request.headers.get("x-admin-pin");
  if (!verifyAdminPin(provided, state.event.adminPin)) {
    throw new UnauthorizedError();
  }
}

export function formatStateForClient(
  state: AppState,
  includeSecret: boolean
): AppState {
  const hasAdminPin = Boolean(state.event.adminPin);
  if (includeSecret || !hasAdminPin) {
    return { ...state, hasAdminPin };
  }
  return {
    ...state,
    event: { ...state.event, adminPin: "" },
    hasAdminPin,
  };
}
