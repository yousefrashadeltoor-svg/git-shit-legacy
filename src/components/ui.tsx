"use client";

import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Loader2, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { cn, copyText } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

/* ------------------------------- buttons ------------------------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "danger" | "ghost";
  size?: "md" | "sm" | "icon";
  loading?: boolean;
};

export function Button({
  variant = "default",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "btn",
        variant === "primary" && "btn-primary",
        variant === "danger" && "btn-danger",
        variant === "ghost" && "border-transparent bg-transparent hover:bg-white/5",
        size === "sm" && "btn-sm",
        size === "icon" && "btn-icon",
        className,
      )}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

/* ------------------------------- inputs -------------------------------- */

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn("input", className)} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn("input", className)} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cn("input appearance-none bg-[#070b16]", className)}>
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  required,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  required?: boolean;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="label">
        {label}
        {required ? <span className="text-rose-300"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1.5 block text-[0.72rem] leading-relaxed text-slate-400">{hint}</span> : null}
    </label>
  );
}

/* ------------------------------- toggle -------------------------------- */

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-200",
        checked ? "border-violet-400/60 bg-gradient-to-r from-violet-500 to-indigo-500" : "border-white/10 bg-white/10",
      )}
    >
      <span
        className="absolute top-1/2 block -translate-y-1/2 rounded-full bg-white shadow-md transition-all duration-200"
        style={{ width: 16, height: 16, insetInlineStart: checked ? 24 : 4 }}
      />
    </button>
  );
}

/* ------------------------------- modal --------------------------------- */

const MODAL_SIZES: Record<string, string> = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  icon,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof MODAL_SIZES;
  icon?: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <motion.div
            className="fixed inset-0 bg-black/75 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cn("card relative z-10 my-auto w-full overflow-hidden", MODAL_SIZES[size])}
            initial={{ opacity: 0, y: 22, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-start gap-3 border-b border-white/[0.07] bg-white/[0.02] p-5">
              {icon ? (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-200 ring-1 ring-violet-400/25">
                  {icon}
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-bold text-white">{title}</h3>
                {description ? <p className="mt-1 text-[0.82rem] leading-relaxed text-slate-400">{description}</p> : null}
              </div>
              <button type="button" onClick={onClose} className="btn btn-icon btn-ghost" aria-label="close">
                <X size={17} />
              </button>
            </div>
            <div className="max-h-[68vh] overflow-y-auto p-5">{children}</div>
            {footer ? (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.07] bg-white/[0.02] p-4">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

/* ------------------------------ feedback ------------------------------- */

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cn("animate-spin text-violet-300", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-14 text-center", className)}>
      {icon ? (
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.04] text-slate-300 ring-1 ring-white/10">
          {icon}
        </span>
      ) : null}
      <h3 className="text-base font-bold text-white">{title}</h3>
      {description ? <p className="max-w-sm text-[0.83rem] leading-relaxed text-slate-400">{description}</p> : null}
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon ? (
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-400/15 text-violet-100 ring-1 ring-white/10">
            {icon}
          </span>
        ) : null}
        <div>
          <h1 className="text-2xl font-extrabold leading-tight text-white sm:text-3xl">{title}</h1>
          {subtitle ? <p className="mt-1 max-w-2xl text-[0.85rem] leading-relaxed text-slate-400">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Avatar({ src, name, size = 36 }: { src?: string | null; name?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const label = (name ?? "?").slice(0, 1).toUpperCase();
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name ?? ""}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full border border-white/15 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border border-white/15 bg-gradient-to-br from-violet-500/40 to-cyan-500/30 font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {label}
    </span>
  );
}

export function SignInGate({ title, description }: { title?: string; description?: string }) {
  const { t } = useI18n();
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/15 text-violet-200 ring-1 ring-violet-400/30">
        <Lock size={22} />
      </div>
      <h2 className="mt-4 text-xl font-bold text-white">{title ?? t("auth.title")}</h2>
      <p className="mt-2 text-[0.85rem] leading-relaxed text-slate-400">{description ?? t("auth.desc")}</p>
      <Link href="/" className="btn btn-primary mt-5">
        {t("home.start")}
      </Link>
    </div>
  );
}

export function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="panel flex items-center gap-3 p-3">
      {icon ? <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/[0.05] text-violet-200">{icon}</span> : null}
      <div className="min-w-0">
        <p className="truncate text-[0.7rem] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="truncate text-lg font-extrabold text-white">{value}</p>
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4 w-full", className)} />;
}

export function CopyButton({
  value,
  label,
  size = "sm",
  variant = "default",
  className,
}: {
  value: string;
  label?: string;
  size?: "sm" | "md";
  variant?: "default" | "primary" | "danger" | "ghost";
  className?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      onClick={async () => {
        const ok = await copyText(value);
        if (!ok) return;
        setCopied(true);
        toast.success(t("c.copied"));
        window.setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {label ?? t("c.copy")}
    </Button>
  );
}
