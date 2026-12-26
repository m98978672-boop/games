import { join } from "@/server/rooms";

export const dynamic = "force-dynamic";

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const r = await join({ token: str(b?.token), company: str(b?.company), room: str(b?.room), lang: str(b?.lang), save: b?.save });
  return Response.json(r, { status: "error" in r ? 409 : 200 });
}
