import { useEffect, useRef } from 'react';

let loaderPromise = null;

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve();
  if (!loaderPromise) {
    loaderPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('No se pudo cargar el captcha.'));
      document.head.appendChild(script);
    });
  }
  return loaderPromise;
}

// Widget de Cloudflare Turnstile. Llama onVerify(token) al resolverse y
// onExpire() cuando el token caduca o falla. Expone reset() por ref.
export function Turnstile({ siteKey, onVerify, onExpire, onError, widgetRef, theme = 'light', appearance = 'interaction-only' }) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    loadTurnstileScript().then(() => {
      if (cancelled || !containerRef.current || widgetIdRef.current != null) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme,
        appearance,
        callback: (token) => onVerify?.(token),
        'expired-callback': () => onExpire?.(),
        'error-callback': (code) => { console.warn('turnstile error', code); onExpire?.(); onError?.(code); },
      });
      if (widgetRef) widgetRef.current = widgetIdRef.current;
    }).catch(() => { onExpire?.(); onError?.(); });
    return () => {
      cancelled = true;
      if (widgetIdRef.current != null) {
        window.turnstile?.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, theme, appearance]);

  return <div ref={containerRef} />;
}
