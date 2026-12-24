import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

type TurnstileInstance = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  execute: (widgetId: string) => void;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

export type TurnstileHandle = {
  execute: () => Promise<string>;
  reset: () => void;
  isReady: () => boolean;
};

interface TurnstileWidgetProps {
  siteKey: string;
  action?: string;
  onError?: (error: Error) => void;
  onReady?: () => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileInstance;
  }
}

const scriptSrc = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function ensureTurnstileScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve();
      return;
    }

    const existingScript = document.querySelector(`script[src="${scriptSrc}"]`);
    if (existingScript) {
      // Script exists, wait for it to load
      const checkInterval = setInterval(() => {
        if (window.turnstile) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
      
      // Timeout after 10 seconds
      setTimeout(() => {
        clearInterval(checkInterval);
        if (!window.turnstile) {
          reject(new Error('Turnstile script load timeout'));
        }
      }, 10000);
      return;
    }

    const script = document.createElement('script');
    script.src = scriptSrc;
    script.async = true;
    script.defer = true;
    
    script.onload = () => {
      const checkInterval = setInterval(() => {
        if (window.turnstile) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
      
      setTimeout(() => {
        clearInterval(checkInterval);
        if (!window.turnstile) {
          reject(new Error('Turnstile not available after script load'));
        }
      }, 5000);
    };
    
    script.onerror = () => reject(new Error('Failed to load Turnstile script'));
    document.head.appendChild(script);
  });
}

export const TurnstileWidget = forwardRef<TurnstileHandle, TurnstileWidgetProps>(
  ({ siteKey, action, onError, onReady }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const widgetIdRef = useRef<string | null>(null);
    const resolveRef = useRef<((token: string) => void) | null>(null);
    const rejectRef = useRef<((error: Error) => void) | null>(null);
    const tokenRef = useRef<string | null>(null);
    const isExecutingRef = useRef(false);
    const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isWidgetReady, setIsWidgetReady] = useState(false);
    const initAttemptedRef = useRef(false);
    const errorCountRef = useRef(0);
    const lastErrorCodeRef = useRef<string | null>(null);
    const FALLBACK_THRESHOLD = 2;
    const isDevBypassAllowed =
      import.meta.env.DEV || import.meta.env.VITE_DISABLE_TURNSTILE === 'true';
    const isDisabled = import.meta.env.VITE_DISABLE_TURNSTILE === 'true';

    const clearPendingTimeout = () => {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
    };

    useEffect(() => {
      if (initAttemptedRef.current) return;
      initAttemptedRef.current = true;

      // Skip Turnstile entirely in dev if disabled
      if (isDisabled) {
        console.log('[Turnstile] Disabled in development mode');
        setIsWidgetReady(true);
        onReady?.();
        return;
      }

      let mounted = true;

      const initWidget = async () => {
        try {
          await ensureTurnstileScript();
          
          if (!mounted || !containerRef.current || !window.turnstile) return;

          // Clean up any existing widget
          if (widgetIdRef.current) {
            try {
              window.turnstile.remove(widgetIdRef.current);
            } catch (e) {
              // Ignore removal errors
            }
          }

          isExecutingRef.current = true;
          widgetIdRef.current = window.turnstile.render(containerRef.current, {
            sitekey: siteKey,
            size: 'invisible',
            action,
            callback: (token: string) => {
              clearPendingTimeout();
              isExecutingRef.current = false;
              tokenRef.current = token;
              errorCountRef.current = 0;
              resolveRef.current?.(token);
              resolveRef.current = null;
              rejectRef.current = null;
            },
            'error-callback': (errorCode?: string) => {
              clearPendingTimeout();
              isExecutingRef.current = false;
              const codeStr = errorCode ? String(errorCode) : 'unknown';
              console.warn('[Turnstile] Widget error:', codeStr);
              errorCountRef.current++;
              lastErrorCodeRef.current = codeStr;
              tokenRef.current = null;

              if (isDevBypassAllowed && errorCountRef.current >= FALLBACK_THRESHOLD) {
                console.log('[Turnstile] Dev bypass enabled after widget error');
                setIsWidgetReady(true);
                onReady?.();
                resolveRef.current?.('TURNSTILE_BYPASS_DEV');
              } else {
                setIsWidgetReady(true);
                onReady?.();
                rejectRef.current?.(new Error(`Turnstile error: ${codeStr}`));
              }
              resolveRef.current = null;
              rejectRef.current = null;
            },
            'expired-callback': () => {
              clearPendingTimeout();
              isExecutingRef.current = false;
              tokenRef.current = null;
              rejectRef.current?.(new Error('Turnstile expired'));
              resolveRef.current = null;
              rejectRef.current = null;
            },
          });

          if (mounted) {
            setIsWidgetReady(true);
            onReady?.();
          }
        } catch (error) {
          isExecutingRef.current = false;
          console.error('[Turnstile] Init error:', error);
          if (mounted) {
            onError?.(error instanceof Error ? error : new Error('Turnstile init failed'));
            // Mark as ready anyway to allow fallback flow
            setIsWidgetReady(true);
            onReady?.();
          }
        }
      };

      initWidget();

      return () => {
        mounted = false;
        clearPendingTimeout();
        isExecutingRef.current = false;
        resolveRef.current = null;
        rejectRef.current = null;
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // Ignore removal errors on unmount
          }
          widgetIdRef.current = null;
        }
        initAttemptedRef.current = false;
      };
    }, [siteKey, action, onError, onReady, isDisabled, isDevBypassAllowed]);

    useImperativeHandle(ref, () => ({
      execute: () =>
        new Promise((resolve, reject) => {
          // If Turnstile is disabled in dev, immediately return bypass token
          if (isDisabled) {
            resolve('TURNSTILE_BYPASS_DEV');
            return;
          }

          // If token was already obtained from initial invisible render, return immediately
          if (tokenRef.current) {
            const cachedToken = tokenRef.current;
            tokenRef.current = null; // Turnstile tokens are single-use
            resolve(cachedToken);
            return;
          }

          // Only use dev bypass token in development mode
          if (isDevBypassAllowed && errorCountRef.current >= FALLBACK_THRESHOLD) {
            console.log('[Turnstile] Using dev bypass token due to widget errors');
            resolve('TURNSTILE_BYPASS_DEV');
            return;
          }

          if (!window.turnstile || !widgetIdRef.current) {
            if (isDevBypassAllowed) {
              console.log('[Turnstile] Widget not available, using dev bypass');
              resolve('TURNSTILE_BYPASS_DEV');
              return;
            }
            reject(new Error('Turnstile widget not ready'));
            return;
          }

          resolveRef.current = resolve;
          rejectRef.current = (error: Error) => {
            console.error('[Turnstile] Execute error:', error);
            if (isDevBypassAllowed) {
              resolve('TURNSTILE_BYPASS_DEV');
            } else {
              reject(error);
            }
          };

          // Always reset and re-execute if not currently executing (allows recovery after transient error)
          if (!isExecutingRef.current) {
            try {
              isExecutingRef.current = true;
              window.turnstile.reset(widgetIdRef.current);
              window.turnstile.execute(widgetIdRef.current);
            } catch (error) {
              isExecutingRef.current = false;
              console.error('[Turnstile] Execute error:', error);
              resolveRef.current = null;
              rejectRef.current = null;
              if (isDevBypassAllowed) {
                resolve('TURNSTILE_BYPASS_DEV');
              } else {
                reject(error instanceof Error ? error : new Error('Turnstile execute failed'));
              }
              return;
            }
          }

          // Wait up to 10 seconds for Turnstile challenge to finish
          clearPendingTimeout();
          timeoutIdRef.current = setTimeout(() => {
            if (resolveRef.current || rejectRef.current) {
              isExecutingRef.current = false;
              const lastCode = lastErrorCodeRef.current;
              const pendingResolve = resolveRef.current;
              const pendingReject = rejectRef.current;
              resolveRef.current = null;
              rejectRef.current = null;
              if (isDevBypassAllowed) {
                console.log('[Turnstile] Execution timeout, using dev bypass');
                pendingResolve?.('TURNSTILE_BYPASS_DEV');
              } else {
                console.warn('[Turnstile] Execution timeout');
                pendingReject?.(new Error(lastCode ? `Turnstile error: ${lastCode}` : 'Turnstile timeout'));
              }
            }
          }, 10000);
        }),
      reset: () => {
        clearPendingTimeout();
        isExecutingRef.current = false;
        tokenRef.current = null;
        if (window.turnstile && widgetIdRef.current) {
          try {
            window.turnstile.reset(widgetIdRef.current);
          } catch (e) {
            console.warn('[Turnstile] Reset error:', e);
          }
        }
      },
      isReady: () => isWidgetReady,
    }));

    return <div ref={containerRef} className="sr-only" aria-hidden="true" />;
  }
);

TurnstileWidget.displayName = 'TurnstileWidget';
