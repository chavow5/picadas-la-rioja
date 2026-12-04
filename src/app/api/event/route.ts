import { NextResponse } from "next/server";
import { mutateState } from "@/lib/store";
import type { EventInfo } from "@/types/racing";

export async function PATCH(request: Request) {
  try {
    const patch = (await request.json()) as Partial<EventInfo>;
    const saved = await mutateState((state) => {
      state.event = {
        ...state.event,
        ...patch,
      };
      return state;
    });
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Error actualizando los datos del evento" },
      { status: 400 }
    );
  }
}
