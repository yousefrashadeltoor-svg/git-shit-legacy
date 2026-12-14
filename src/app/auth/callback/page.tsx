"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ShieldCheck, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuth, SUPABASE_PENDING_KEY } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/utils";
import { Spinner } from "@/components/ui";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { t } = useI18n();
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const tRef = useRef(t);
  tRef.current = t;
  const ranRef = useRef(false);
  const [status, setStatus] = useState<"working" | "error">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const run = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const oauthError = params.get("error") ?? hash.get("error");
        const oauthErrorDescription = params.get("error_description") ?? hash.get("error_description");
        const code = params.get("code");
        const state = params.get("state");
        let supabasePending = false;
        try {
          supabasePending = window.sessionStorage.getItem(SUPABASE_PENDING_KEY) === "1";
        } catch {
          supabasePending = false;
        }

        if (oauthError) throw new Error(oauthErrorDescription || oauthError);

        if (supabasePending) {
          await authRef.current.completeSupabaseCallback();
        } else {
          if (!code) throw new Error("auth.oauth.state");
          await authRef.current.completeOAuthCallback(code, state ?? "");
        }

        toast.success(tRef.current("auth.connected"));
        window.history.replaceState(null, "", window.location.pathname);
        router.replace("/");
      } catch (error) {
        const raw = errorMessage(error);
        setMessage(tRef.current(raw));
        setStatus("error");
      }
    };

    void run();
  }, [router]);

  return (
    <div className="mx-auto mt-10 max-w-lg">
      <div className="card p-8 text-center">
        {status === "working" ? (
          <>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/15 text-violet-200 ring-1 ring-violet-400/30">
              <ShieldCheck size={24} />
            </div>
            <h1 className="mt-4 text-xl font-bold text-white">{t("auth.oauth.exchange")}</h1>
            <div className="mt-4 flex justify-center">
              <Spinner size={22} />
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/30">
              <TriangleAlert size={24} />
            </div>
            <h1 className="mt-4 text-xl font-bold text-white">{t("c.error")}</h1>
            <p className="mt-2 break-words text-[0.84rem] leading-relaxed text-slate-300">{message}</p>
            <Link href="/" className="btn btn-primary mt-5">
              {t("c.back")}
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
