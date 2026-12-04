import { NextResponse } from "next/server";
import crypto from "crypto";
import { mutateState } from "@/lib/store";
import type { Discipline } from "@/types/racing";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name: string;
      discipline: Discipline;
      minTime?: number | null;
      description?: string;
    };

    const trimmed = body.name?.trim();
    if (!trimmed || (body.discipline !== "motos" && body.discipline !== "autos")) {
      return NextResponse.json(
        { error: "Nombre y disciplina son obligatorios" },
        { status: 400 }
      );
    }

    const parsedMinTime =
      typeof body.minTime === "number" && Number.isFinite(body.minTime) && body.minTime > 0
        ? body.minTime
        : null;

    const saved = await mutateState((state) => {
      const sameDiscipline = state.categories.filter(
        (c) => c.discipline === body.discipline
      );
      const maxOrder = sameDiscipline.reduce((max, c) => Math.max(max, c.order), 0);
      const slug = trimmed
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      const id = `${body.discipline}-${slug}-${crypto.randomBytes(2).toString("hex")}`;

      state.categories.push({
        id,
        name: trimmed,
        discipline: body.discipline,
        order: maxOrder + 1,
        active: true,
        minTime: parsedMinTime,
        description: body.description?.trim() || undefined,
      });
      return state;
    });

    return NextResponse.json(saved, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Error creando categoría" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id: string;
      name?: string;
      active?: boolean;
      minTime?: number | null;
      description?: string;
    };

    if (!body.id) {
      return NextResponse.json({ error: "ID requerido" }, { status: 400 });
    }

    const saved = await mutateState((state) => {
      const cat = state.categories.find((c) => c.id === body.id);
      if (cat) {
        if (body.name !== undefined && body.name.trim()) {
          cat.name = body.name.trim();
        }
        if (body.active !== undefined) {
          cat.active = body.active;
        }
        if (body.minTime !== undefined) {
          cat.minTime =
            typeof body.minTime === "number" &&
            Number.isFinite(body.minTime) &&
            body.minTime > 0
              ? body.minTime
              : null;
        }
        if (body.description !== undefined) {
          cat.description = body.description.trim() || undefined;
        }
      }
      return state;
    });

    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Error actualizando categoría" },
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
      state.categories = state.categories.filter((c) => c.id !== id);
      state.pilots = state.pilots.filter((p) => p.categoryId !== id);
      delete state.brackets[id];
      return state;
    });

    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Error eliminando categoría" },
      { status: 400 }
    );
  }
}
