import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { readState, writeState } from "@/lib/store";
import type { AppState } from "@/types/racing";

export async function GET() {
  await headers();
  const state = await readState();
  return NextResponse.json(state, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as AppState;
    if (
      !body ||
      !body.event ||
      !Array.isArray(body.categories) ||
      !Array.isArray(body.pilots) ||
      typeof body.brackets !== "object"
    ) {
      return NextResponse.json(
        { error: "Formato de archivo inválido" },
        { status: 400 }
      );
    }
    const saved = await writeState(body);
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "No se pudo importar el estado" },
      { status: 400 }
    );
  }
}
