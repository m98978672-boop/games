import { act } from "@/server/rooms";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (typeof b?.token !== "string" || typeof b?.action?.type !== "string") return Response.json({ error: "Неверный запрос" }, { status: 400 });
  const r = await act(b.token, b.action);
  return r ? Response.json(r) : Response.json({ error: "Игрок не найден" }, { status: 401 });
}
