/**
 * Client-side authentication and role inspection helpers.
 */

export interface DecodedAdminToken {
  id?: number;
  role?: "SUPER_ADMIN" | "ADMIN" | string;
  exp?: number;
  iat?: number;
}

export function getAdminToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("admin_token") || null;
}

export function getDecodedAdminToken(): DecodedAdminToken | null {
  const token = getAdminToken();
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const jsonStr = atob(parts[1]);
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export function getAdminRole(): string | null {
  if (typeof window === "undefined") return null;
  const directRole = localStorage.getItem("admin_role");
  if (directRole) return directRole;
  const decoded = getDecodedAdminToken();
  return decoded?.role || null;
}

export function isSuperAdminUser(): boolean {
  return getAdminRole() === "SUPER_ADMIN";
}
