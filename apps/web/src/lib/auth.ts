import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";

function getApiBaseUrl(): string {
  if (typeof window === "undefined") return "https://lucre.dev";
  return window.location.origin;
}

export const authClient = createAuthClient({
  baseURL: `${getApiBaseUrl()}/api/auth`,
  plugins: [passkeyClient()],
  sessionOptions: { refetchOnWindowFocus: false },
});

export async function signInWithPasskey() {
  return authClient.signIn.passkey({ autoFill: false });
}

export async function registerPasskey(email: string, setupCode: string) {
  return authClient.passkey.addPasskey({
    name: email,
    context: JSON.stringify({ email, setupCode }),
  });
}

export async function signOut() {
  return authClient.signOut();
}
