import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/password";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  if (
    !isRecord(body) ||
    typeof body.username !== "string" ||
    typeof body.password !== "string"
  ) {
    return Response.json(
      { error: "Username dan password wajib diisi." },
      { status: 400 },
    );
  }

  const username = body.username.trim().toLowerCase();
  const password = body.password;
  if (!username || username.length > 100 || !password || password.length > 256) {
    return Response.json(
      { error: "Username atau password tidak valid." },
      { status: 400 },
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true, username: true, password: true, role: true },
    });

    if (
      !user ||
      user.role !== "ADMIN_HSSE" ||
      !verifyPassword(password, user.password)
    ) {
      return Response.json(
        { error: "Username atau password salah." },
        { status: 401 },
      );
    }

    const token = createSessionToken(user);
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_SECONDS,
    });

    return Response.json({
      user: { username: user.username, role: "ADMIN_HSSE" },
    });
  } catch (error) {
    console.error("POST /api/auth/login failed:", error);
    return Response.json(
      { error: "Login gagal diproses. Periksa konfigurasi autentikasi." },
      { status: 500 },
    );
  }
}
