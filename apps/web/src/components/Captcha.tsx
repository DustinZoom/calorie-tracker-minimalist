import { useEffect, useEffectEvent, useRef } from "react";

interface HCaptcha {
  render(
    container: HTMLElement,
    options: { sitekey: string; callback: (token: string) => void; "error-callback": () => void },
  ): string;
}

declare global {
  interface Window {
    hcaptcha?: HCaptcha;
    onHCaptchaLoad?: () => void;
  }
}

let hCaptcha: Promise<HCaptcha> | undefined;

/** Only loads hCaptcha's script when it's needed. */
function loadHCaptcha(): Promise<HCaptcha> {
  hCaptcha ??= new Promise<HCaptcha>((resolve, reject) => {
    window.onHCaptchaLoad = () => {
      if (window.hcaptcha) resolve(window.hcaptcha);
      else reject(new Error("hCaptcha didn't load"));
    };

    const script = document.createElement("script");
    script.src = "https://js.hcaptcha.com/1/api.js?onload=onHCaptchaLoad&render=explicit";
    script.async = true;
    script.onerror = () => {
      script.remove();
      reject(new Error("Couldn't load hCaptcha"));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    // Lets the user try again.
    hCaptcha = undefined;
    throw error;
  });
  return hCaptcha;
}

interface Props {
  siteKey: string;
  /** Each token only works once. */
  onToken: (token: string) => void;
  onError: () => void;
}

export function Captcha({ siteKey, onToken, onError }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const handleToken = useEffectEvent(onToken);
  const handleError = useEffectEvent(onError);

  useEffect(() => {
    const widget = document.createElement("div");
    container.current?.append(widget);
    let active = true;

    loadHCaptcha()
      .then((loaded) => {
        if (!active) return;
        loaded.render(widget, {
          sitekey: siteKey,
          callback: (token) => active && handleToken(token),
          "error-callback": () => active && handleError(),
        });
      })
      .catch(() => active && handleError());

    return () => {
      active = false;
      widget.remove();
    };
  }, [siteKey]);

  return <div ref={container} />;
}
