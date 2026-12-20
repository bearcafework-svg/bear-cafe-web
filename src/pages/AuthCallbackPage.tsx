import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LoadingPage } from "@/components/bear-cafe/LoadingBear";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BearLogo } from "@/components/bear-cafe/BearLogo";
import { Doodle } from "@/components/ui/Doodle";

const DISCORD_INVITE_LINK =
  import.meta.env.VITE_DISCORD_INVITE_LINK || "https://discord.gg/bearcafe";
const SUPPORT_LINK = "https://discord.com/channels/1144251788493602848/1148595919785300070";

const SUCCESS_REDIRECT_DELAY_MS = 2000;
const CALLBACK_TIMEOUT_MS = 15000;

type Status = "loading" | "success" | "error";

type ErrorType =
  | "not_member"
  | "banned_admin"
  | "banned_role"
  | "oauth_invalid_code"
  | "oauth_exchange_failed"
  | "internal_error"
  | "unknown";

type ActionType = "link" | "navigate" | "retry";

type UIAction = {
  label: string;
  type: ActionType;
  href?: string;
  to?: string;
};

type ErrorUI = {
  title: string;
  desc: string;
  actions: UIAction[];
};

const DEFAULT_ERROR_MESSAGE = "ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";

type AuthSessionPayload = {
  access_token?: string;
  refresh_token?: string;
  accessToken?: string;
  refreshToken?: string;
};

const extractSessionTokens = (payload: any): { accessToken: string | null; refreshToken: string | null } => {
  const nested = (payload?.session ?? payload) as AuthSessionPayload | undefined;

  const accessToken = nested?.access_token ?? nested?.accessToken ?? null;
  const refreshToken = nested?.refresh_token ?? nested?.refreshToken ?? null;

  return { accessToken, refreshToken };
};

const mapErrorToUI = (errorType: ErrorType, fallbackMessage?: string): ErrorUI => {
  const commonRetryAction: UIAction = { label: "ลองใหม่", type: "retry" };
  const homeAction: UIAction = { label: "กลับหน้าแรก", type: "navigate", to: "/" };

  switch (errorType) {
    case "not_member":
      return {
        title: "ยังไม่ได้เข้าร่วมเซิร์ฟเวอร์",
        desc: "ต้องเข้าร่วมเซิร์ฟเวอร์ก่อนจึงจะใช้งานได้",
        actions: [
          { label: "เข้าร่วมเซิร์ฟเวอร์", type: "link", href: DISCORD_INVITE_LINK },
          { label: "ลองใหม่", type: "retry" },
        ],
      };
    case "banned_admin":
      return {
        title: "บัญชีถูกระงับโดยผู้ดูแล",
        desc: "หากคิดว่าเป็นความผิดพลาด สามารถติดต่อทีมงานได้",
        actions: [
          { label: "สอบถาม-แจ้งปัญหา", type: "link", href: SUPPORT_LINK },
          homeAction,
        ],
      };
    case "banned_role":
      return {
        title: "ไม่สามารถยืนยันตัวตนได้",
        desc: "ระบบตรวจพบ role ที่ถูกตั้งเป็น banrole ตามกฎของเซิร์ฟเวอร์",
        actions: [
          { label: "สอบถาม-แจ้งปัญหา", type: "link", href: SUPPORT_LINK },
          homeAction,
        ],
      };
    case "oauth_invalid_code":
    case "oauth_exchange_failed":
      return {
        title: "ลิงก์ยืนยันหมดอายุหรือไม่ถูกต้อง",
        desc: "กรุณาลองยืนยันตัวตนใหม่อีกครั้ง",
        actions: [commonRetryAction, homeAction],
      };
    case "internal_error":
    case "unknown":
    default:
      return {
        title: "ยืนยันตัวตนไม่สำเร็จ",
        desc: fallbackMessage || "กรุณาลองใหม่อีกครั้ง หรือกลับมาภายหลัง",
        actions: [commonRetryAction, homeAction],
      };
  }
};

const getErrorType = (rawType?: string): ErrorType => {
  const normalized = rawType?.toLowerCase();
  switch (normalized) {
    case "not_member":
      return "not_member";
    case "banned_admin":
      return "banned_admin";
    case "banned_role":
      return "banned_role";
    case "oauth_invalid_code":
      return "oauth_invalid_code";
    case "oauth_exchange_failed":
      return "oauth_exchange_failed";
    case "internal_error":
      return "internal_error";
    default:
      return "unknown";
  }
};

export default function AuthCallbackPage() {
  const [status, setStatus] = useState<Status>("loading");
  const [errorType, setErrorType] = useState<ErrorType | undefined>();
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [debugId, setDebugId] = useState<string | undefined>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const timeoutRef = useRef<number | null>(null);
  const lastCallbackKeyRef = useRef<string | null>(null);
  const activeRequestRef = useRef(0);

  const callbackParams = useMemo(
    () => ({
      code: searchParams.get("code"),
      state: searchParams.get("state"),
      errorParam: searchParams.get("error"),
    }),
    [searchParams],
  );

  const clearRedirectTimeout = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const goToLogin = useCallback(() => {
    clearRedirectTimeout();
    const params = errorType === "not_member" ? "?login=1&error=not_member" : "?login=1";
    navigate(`/${params}`, { replace: true });
  }, [errorType, navigate]);

  const handleError = useCallback(
    ({ type, message, debug }: { type: ErrorType; message?: string; debug?: string }) => {
      setStatus("error");
      setErrorType(type);
      setErrorMessage(message);
      setDebugId(debug);
      if (debug) console.info("[AuthCallback] debugId:", debug);
    },
    [],
  );

  const handleCallback = useCallback(async () => {
    clearRedirectTimeout();
    setStatus("loading");
    setErrorType(undefined);
    setErrorMessage(undefined);
    setDebugId(undefined);

    const { code, state, errorParam } = callbackParams;
    const callbackKey = `${code ?? "no-code"}:${state ?? "no-state"}:${errorParam ?? "no-error"}`;
    if (lastCallbackKeyRef.current === callbackKey) return;

    lastCallbackKeyRef.current = callbackKey;
    activeRequestRef.current += 1;
    const requestId = activeRequestRef.current;

    if (errorParam || !code) {
      handleError({ type: "oauth_invalid_code" });
      return;
    }

    // Verify OAuth2 state to prevent Login CSRF
    try {
      const expectedState =
        sessionStorage.getItem("bear_oauth_state") ||
        localStorage.getItem("bear_oauth_state");
      sessionStorage.removeItem("bear_oauth_state");
      localStorage.removeItem("bear_oauth_state");

      if (expectedState && (!state || state !== expectedState)) {
        handleError({
          type: "oauth_invalid_code",
          message: "สถานะการยืนยันตัวตนไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่อีกครั้ง",
        });
        return;
      }
    } catch {
      // ignore storage errors in restricted contexts
    }

    const callbackUrl = `${window.location.origin}/auth/callback`;

    try {
      const response = await Promise.race([
        supabase.functions.invoke("discord-auth", {
          body: {
            code,
            redirectUrl: callbackUrl,
            redirectUri: callbackUrl,
          },
        }),
        new Promise<any>((resolve) =>
          window.setTimeout(() => resolve({ timedOut: true }), CALLBACK_TIMEOUT_MS),
        ),
      ]);

      if (requestId !== activeRequestRef.current) return;

      if (response.timedOut) {
        handleError({
          type: "internal_error",
          message: "การยืนยันตัวตนใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง",
        });
        return;
      }

      if (response.error || response.data?.ok === false) {
        console.error("[AuthCallback] Callback error:", response.data || response.error);
        const errType = getErrorType(response.data?.error_type);
        handleError({
          type: errType,
          message: errType === "unknown" ? DEFAULT_ERROR_MESSAGE : response.data?.message,
          debug: response.data?.debug_id || response.data?.debugId,
        });
        return;
      }

      const profileData = response.data?.profile;
      const { accessToken, refreshToken } = extractSessionTokens(response.data);

      if (!accessToken || !refreshToken) {
        console.error("[AuthCallback] Missing session tokens in response:", response.data);
        handleError({ type: "internal_error", message: "ไม่พบ session token ที่ถูกต้อง" });
        return;
      }

      const { error: setSessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (setSessionError) {
        console.error("[AuthCallback] Failed to set session:", setSessionError);
        handleError({ type: "internal_error", message: "ไม่สามารถสร้าง session ได้" });
        return;
      }

      // Optional: if your profile table has is_banned
      if (profileData?.is_banned) {
        await supabase.auth.signOut();
        handleError({ type: "banned_admin" });
        return;
      }

      setStatus("success");
      timeoutRef.current = window.setTimeout(() => {
        const nextUrl = localStorage.getItem('redirect_after_login') || "/";
        localStorage.removeItem('redirect_after_login');
        navigate(nextUrl, { replace: true });
      }, SUCCESS_REDIRECT_DELAY_MS);
    } catch (err) {
      console.error("[AuthCallback] Callback processing error:", err);
      handleError({ type: "internal_error" });
    }
  }, [callbackParams, handleError, navigate]);

  useEffect(() => {
    handleCallback();
    return () => clearRedirectTimeout();
  }, [handleCallback]);

  const errorUI = useMemo(() => {
    if (status !== "error" || !errorType) return null;
    return mapErrorToUI(errorType, errorMessage);
  }, [errorType, errorMessage, status]);

  if (status === "loading") {
    return <LoadingPage message={"กำลังยืนยันตัวตนกับ Discord..."} />;
  }

  if (status === "success") {
    return (
      <div className="min-h-screen cafe-paper-bg flex items-center justify-center p-4">
        <Card className="w-full max-w-md rounded-3xl cafe-doodle-card animate-fade-in">
          <CardHeader className="text-center pb-2 pt-7">
            <div className="mx-auto mb-3 w-16 h-16 rounded-2xl cafe-note-surface flex items-center justify-center">
              <Doodle name="status-success-circle" className="w-10 h-10 text-emerald-600 dark:text-emerald-400" />
            </div>
            <CardTitle className="font-display text-xl sm:text-2xl font-bold text-foreground">
              ยืนยันตัวตนสำเร็จ
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-4 pb-7">
            <p className="text-sm text-muted-foreground">กำลังพาไปต่อ...</p>
            <Button
              onClick={() => navigate("/", { replace: true })}
              className="w-full h-11 rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
            >
              ไปต่อ
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen cafe-paper-bg flex items-center justify-center p-4">
      <Card className="w-full max-w-md rounded-3xl cafe-doodle-card animate-fade-in">
        <CardHeader className="text-center pb-2 pt-7">
          <div className="mx-auto mb-3">
            {errorType === "not_member" ? (
              <div className="w-16 h-16 rounded-2xl cafe-note-surface flex items-center justify-center mx-auto">
                <Doodle name="warning-triangle" className="w-10 h-10 text-amber-600 dark:text-amber-400" />
              </div>
            ) : errorType === "banned_admin" || errorType === "banned_role" ? (
              <div className="w-16 h-16 rounded-2xl bg-destructive/10 border-[1.5px] border-destructive/30 flex items-center justify-center mx-auto">
                <Doodle name="status-error-circle" className="w-10 h-10 text-destructive" />
              </div>
            ) : (
              <BearLogo size="lg" noFloat />
            )}
          </div>
          <CardTitle className="font-display text-xl font-bold text-foreground">{errorUI?.title}</CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4 pb-7">
          <p className="text-sm text-muted-foreground leading-relaxed">{errorUI?.desc}</p>
          {debugId ? <p className="text-xs font-mono text-muted-foreground">debugId: {debugId}</p> : null}
          <div className="space-y-2.5 pt-1">
            {errorUI?.actions.map((action) => {
              if (action.type === "link" && action.href) {
                return (
                  <Button
                    key={action.label}
                    asChild
                    className="w-full h-11 rounded-full cafe-sticker-btn text-sm font-semibold bg-[#5865F2] hover:bg-[#4752C4] text-white"
                  >
                    <a href={action.href} target="_blank" rel="noopener noreferrer">
                      {action.label} <ExternalLink className="w-4 h-4 ml-2" />
                    </a>
                  </Button>
                );
              }
              if (action.type === "navigate" && action.to) {
                return (
                  <Button
                    key={action.label}
                    variant="outline"
                    onClick={() => navigate(action.to!, { replace: true })}
                    className="w-full h-10 rounded-full cafe-sticker-btn bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))]"
                  >
                    {action.label}
                  </Button>
                );
              }
              return (
                <Button
                  key={action.label}
                  variant="outline"
                  onClick={goToLogin}
                  className="w-full h-10 rounded-full cafe-sticker-btn bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))]"
                >
                  {action.label}
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
