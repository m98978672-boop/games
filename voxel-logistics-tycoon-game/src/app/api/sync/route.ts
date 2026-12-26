import { sync } from "@/server/rooms";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (typeof b?.token !== "string") return Response.json({ error: "Нет входа" }, { status: 401 });
  const r = await sync(b.token, b);
  return r ? Response.json(r) : Response.json({ error: "Игрок не найден" }, { status: 401 });
}
