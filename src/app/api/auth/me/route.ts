import { getSessionFromRequest } from "@/lib/auth";

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return Response.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  return Response.json({
    user: {
      userId: session.userId,
      username: session.username,
      role: session.role,
    },
  });
}
