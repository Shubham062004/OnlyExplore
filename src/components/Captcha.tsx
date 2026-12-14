"use client";

import { Turnstile } from "@marsidev/react-turnstile";

export function Captcha({ siteKey, onVerify }: { siteKey: string; onVerify: (token: string) => void }) {
  return <div className="flex justify-center">
    <Turnstile siteKey={siteKey} options={{ action: "register" }} onSuccess={onVerify}
      onExpire={() => onVerify("")} onError={() => onVerify("")} />
  </div>;
}
