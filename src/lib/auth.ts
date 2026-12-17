import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE_NAME = "kim_session";
export const SESSION_DURATION_SECONDS = 8 * 60 * 60;

export type AdminSession = {
  userId: string;
  username: string;
  role: "ADMIN_HSSE";
  expiresAt: number;
};

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 characters.");
  }
  return secret;
}

function signPayload(payload: string) {
  return createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
}

export function createSessionToken(user: {
  id: string;
  username: string;
  role: string;
}) {
  if (user.role !== "ADMIN_HSSE") {
    throw new Error("Only ADMIN_HSSE users can create an admin session.");
  }

  const session: AdminSession = {
    userId: user.id,
    username: user.username,
    role: "ADMIN_HSSE",
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${signPayload(payload)}`;
}

function isAdminSession(value: unknown): value is AdminSession {
  return (
    typeof value === "object" &&
    value !== null &&
    "userId" in value &&
    typeof value.userId === "string" &&
    "username" in value &&
    typeof value.username === "string" &&
    "role" in value &&
    value.role === "ADMIN_HSSE" &&
    "expiresAt" in value &&
    typeof value.expiresAt === "number" &&
    value.expiresAt > Math.floor(Date.now() / 1000)
  );
}

export function verifySessionToken(token: string | undefined) {
  if (!token) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const expectedSignature = Buffer.from(signPayload(parts[0]), "base64url");
  const suppliedSignature = Buffer.from(parts[1], "base64url");
  if (
    expectedSignature.length !== suppliedSignature.length ||
    !timingSafeEqual(expectedSignature, suppliedSignature)
  ) {
    return null;
  }

  try {
    const payload: unknown = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    );
    return isAdminSession(payload) ? payload : null;
  } catch {
    return null;
  }
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

export function getSessionFromRequest(request: Request) {
  const cookieHeader = request.headers.get("cookie");
  const cookie = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));

  return verifySessionToken(cookie?.slice(SESSION_COOKIE_NAME.length + 1));
}

export function isAdminRequest(request: Request) {
  return getSessionFromRequest(request)?.role === "ADMIN_HSSE";
}

export function requireAdminApi(request: Request) {
  return isAdminRequest(request)
    ? null
    : Response.json({ error: "Autentikasi admin diperlukan." }, { status: 401 });
}

export async function requireAdmin() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
