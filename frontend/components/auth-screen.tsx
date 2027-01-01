"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { api } from "@/lib/api";
import { loginSchema, registerSchema } from "@/lib/schemas";
import { Brand } from "./brand";
import { ErrorNotice } from "./ui";

type AuthValues = z.infer<typeof registerSchema>;
const loginFormSchema = loginSchema.extend({ username: z.string() });
export function AuthScreen({ mode, expired = false }: { mode: "login" | "register"; expired?: boolean }) {
  const registerMode = mode === "register";
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [visible, setVisible] = useState(false);
  const schema = registerMode ? registerSchema : loginFormSchema;
  const form = useForm<AuthValues>({ resolver: zodResolver(schema), defaultValues: { email: "", username: "", password: "" } });
  async function submit(values: AuthValues) {
    setError(null);
    try {
      if (registerMode) await api.register(values.email, values.username || "", values.password);
      await api.login(values.email, values.password);
      client.clear();
      router.replace("/overview");
      router.refresh();
    } catch (err) { setError(err); }
  }
  return <div className="auth-layout">
    <section className="auth-art"><Link href="/login" className="auth-brand"><Brand /></Link>
      <div className="auth-art-content"><div className="eyebrow">PRIVATE RESEARCH PLATFORM</div>
        <h1>Build a better<br />research process.</h1>
        <p>A focused workspace for trading strategies, historical data and reproducible research.</p>
        <div className="auth-graphic" aria-hidden="true">
          <svg viewBox="0 0 500 220" fill="none">
            {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M ${12 + i * 10} 182 L ${140 + i * 10} 49 L ${278 + i * 10} 115 L 490 ${30 + i * 10}`} stroke="#42c9ad" strokeOpacity={0.18 + i * 0.025} strokeWidth="1.2" />)}
          </svg>
        </div>
      </div>
      <div className="auth-art-footer"><ShieldCheck size={17} /> Private by design <span>LIQUIDITY / RESEARCH</span></div>
    </section>
    <section className="auth-form-side"><div className="auth-mobile-brand"><Brand /></div>
      <div className="auth-form"><div className="auth-icon"><LockKeyhole size={21} /></div>
        <div className="eyebrow">ACCOUNT ACCESS</div>
        <h2>{registerMode ? "Create your account" : "Sign in to Liquidity"}</h2>
        <p className="muted">{registerMode ? "Set up your private research workspace." : "Access your research workspace."}</p>
        {expired && <div className="notice">Your session expired. Please sign in again.</div>}
        {error ? <ErrorNotice error={error} /> : null}
        <form onSubmit={form.handleSubmit(submit)} className="form-stack" noValidate>
          {registerMode && <label className="field">Username<input autoComplete="username" {...form.register("username")} placeholder="researcher" />
            <small className="field-error">{form.formState.errors.username?.message}</small></label>}
          <label className="field">Email address<input type="email" autoComplete="email" {...form.register("email")} placeholder="you@example.com" />
            <small className="field-error">{form.formState.errors.email?.message}</small></label>
          <label className="field">Password<span className="password-input">
            <input type={visible ? "text" : "password"} autoComplete={registerMode ? "new-password" : "current-password"} {...form.register("password")} placeholder={registerMode ? "At least 12 characters" : "Enter your password"} />
            <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span><small className="field-error">{form.formState.errors.password?.message}</small></label>
          <button className="button primary auth-submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Please wait…" : registerMode ? "Create account" : "Sign in"}<ArrowRight size={17} /></button>
        </form>
        <p className="auth-switch">{registerMode ? "Already have an account?" : "New to Liquidity?"} <Link href={registerMode ? "/login" : "/register"}>{registerMode ? "Sign in" : "Create an account"}</Link></p>
      </div>
    </section>
  </div>;
}
