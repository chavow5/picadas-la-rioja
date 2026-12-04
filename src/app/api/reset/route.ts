import { NextResponse } from "next/server";
import { writeState } from "@/lib/store";
import { createCleanState, createDemoState } from "@/lib/default-data";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { mode: "demo" | "clean" };
    const nextState = body.mode === "clean" ? createCleanState() : createDemoState();
    const saved = await writeState(nextState);
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "No se pudo reiniciar los datos" },
      { status: 400 }
    );
  }
}
