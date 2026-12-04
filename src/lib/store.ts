import { promises as fs } from "fs";
import path from "path";
import type { AppState } from "@/types/racing";
import { createDemoState } from "@/lib/default-data";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "picadas-store.json");

let writeQueue: Promise<void> = Promise.resolve();

async function ensureStoreFile(): Promise<AppState> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.pilots)) {
      throw new Error("Invalid store shape");
    }
    return parsed;
  } catch {
    const initial = createDemoState();
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
}

export async function readState(): Promise<AppState> {
  return ensureStoreFile();
}

export async function writeState(state: AppState): Promise<AppState> {
  const nextState: AppState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };

  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(nextState, null, 2), "utf-8");
    await fs.rename(tmpPath, STORE_PATH);
  });

  await writeQueue;
  return nextState;
}

export async function mutateState(
  updater: (current: AppState) => AppState
): Promise<AppState> {
  const current = await readState();
  const updated = updater(structuredClone(current));
  return writeState(updated);
}
