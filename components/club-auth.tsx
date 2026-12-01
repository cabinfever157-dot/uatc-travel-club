"use client";

import { AuthProvider, useAuthInfo, useLogoutFunction } from "@propelauth/react";
import type { ReactNode } from "react";

export const AUTH_URL = "https://auth.uatcgo.com";
export function ClubAuth({ children }: { children: ReactNode }) {
  return <AuthProvider authUrl={AUTH_URL}>{children}</AuthProvider>;
}

export function AccountLink({ className }: { className?: string }) {
  const { isLoggedIn } = useAuthInfo();
  const logout = useLogoutFunction();
  if (isLoggedIn) return <button type="button" className={className} onClick={() => void logout(true)}>Sign Out</button>;
  return <a className={className} href={AUTH_URL + "/login"}>Sign In</a>;
}
