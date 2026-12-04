import { NextResponse } from "next/server";
import crypto from "crypto";
import { mutateState } from "@/lib/store";
import type { Pilot } from "@/types/racing";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      number: string;
      name: string;
      vehicle?: string;
      city?: string;
      categoryId: string;
      checkedIn?: boolean;
      notes?: string;
    };

    const number = body.number?.trim();
    const name = body.name?.trim();
    if (!number || !name || !body.categoryId) {
      return NextResponse.json(
        { error: "Número, nombre y categoría son obligatorios" },
        { status: 400 }
      );
    }

    const saved = await mutateState((state) => {
      const category = state.categories.find((c) => c.id === body.categoryId);
      if (!category) {
        throw new Error("Categoría inexistente");
      }

      const newPilot: Pilot = {
        id: `p-${crypto.randomBytes(4).toString("hex")}`,
        number,
        name,
        vehicle: body.vehicle?.trim() || "Sin especificar",
        city: body.city?.trim() || "La Rioja",
        categoryId: category.id,
        discipline: category.discipline,
        checkedIn: body.checkedIn !== undefined ? Boolean(body.checkedIn) : true,
        notes: body.notes?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      state.pilots.push(newPilot);
      return state;
    });

    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error creando piloto" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as Partial<Pilot> & { id: string };
    if (!body.id) {
      return NextResponse.json({ error: "ID de piloto requerido" }, { status: 400 });
    }

    const saved = await mutateState((state) => {
      const pilot = state.pilots.find((p) => p.id === body.id);
      if (!pilot) return state;

      if (body.number !== undefined) pilot.number = body.number.trim();
      if (body.name !== undefined) pilot.name = body.name.trim();
      if (body.vehicle !== undefined) pilot.vehicle = body.vehicle.trim();
      if (body.city !== undefined) pilot.city = body.city.trim();
      if (body.checkedIn !== undefined) pilot.checkedIn = Boolean(body.checkedIn);
      if (body.notes !== undefined) pilot.notes = body.notes.trim() || undefined;

      if (body.categoryId !== undefined && body.categoryId !== pilot.categoryId) {
        const cat = state.categories.find((c) => c.id === body.categoryId);
        if (cat) {
          pilot.categoryId = cat.id;
          pilot.discipline = cat.discipline;
        }
      }

      return state;
    });

    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Error actualizando piloto" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID requerido" }, { status: 400 });
    }

    const saved = await mutateState((state) => {
      state.pilots = state.pilots.filter((p) => p.id !== id);

      // Clean pilot references if they were inside any bracket
      for (const bracket of Object.values(state.brackets)) {
        for (const round of bracket.rounds) {
          for (const match of round.matches) {
            if (match.pilot1Id === id) match.pilot1Id = null;
            if (match.pilot2Id === id) match.pilot2Id = null;
            if (match.winnerId === id) {
              match.winnerId = null;
              match.status = "pending";
            }
          }
        }
      }

      return state;
    });

    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Error eliminando piloto" },
      { status: 400 }
    );
  }
}
