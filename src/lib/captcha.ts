export type RegistrationCaptcha = "off" | "enabled" | "misconfigured";

export function registrationCaptcha(): RegistrationCaptcha {
  const hasSecret = Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
  const hasSite = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());
  if (hasSecret !== hasSite) return "misconfigured";
  return hasSecret ? "enabled" : "off";
}

export async function verifyCaptcha(token: unknown, hostname: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data.success === true && data.action === "register" && data.hostname === hostname;
  } catch {
    console.warn("Turnstile verification request failed");
    return false;
  }
}
