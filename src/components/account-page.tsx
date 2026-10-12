"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

type Mode = "sign-in" | "register";
type Field = "email" | "password" | "name";
type Errors = Partial<Record<Field, string>>;

export function AccountPage() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [errors, setErrors] = useState<Errors>({});
  const [signedInEmail, setSignedInEmail] = useState("");

  function switchMode(nextMode: Mode) {
    setMode(nextMode);
    setErrors({});
    setSignedInEmail("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    const nextErrors: Errors = {};
    if (!email) nextErrors.email = "Enter your email address.";
    else if (!/^\S+@\S+\.\S+$/.test(email)) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Enter a password.";
    if (mode === "register" && !name) nextErrors.name = "Enter your name.";
    if (Object.keys(nextErrors).length) return setErrors(nextErrors);
    setErrors({});
    setSignedInEmail(email);
  }

  return <main className="utility-page" aria-labelledby="account-heading"><div className="utility-layout account-layout"><section className="utility-intro"><p className="checkout-kicker">Your account</p><h1 id="account-heading">A quieter way to return.</h1><p>Save a familiar place for your stationery rituals and order details.</p><p className="utility-disclosure">This is a local demo. No account is created on a server, and no password is stored or sent.</p></section><section className="account-card" aria-label="Account access">{signedInEmail ? <div className="account-success" role="status"><p className="checkout-kicker">Local account ready</p><h2>You are signed in as {signedInEmail}.</h2><p>This session exists only on this page. No account was created on a server.</p><Link className="primary-cta" href="/">Return to shop</Link></div> : <><div className="account-tabs" role="tablist" aria-label="Account mode"><button type="button" role="tab" aria-selected={mode === "sign-in"} className={mode === "sign-in" ? "active" : ""} onClick={() => switchMode("sign-in")}>Sign in</button><button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")}>Create account</button></div><form className="account-form" onSubmit={submit} noValidate>{mode === "register" ? <label>Name<input name="name" autoComplete="name" aria-invalid={Boolean(errors.name)} />{errors.name ? <span>{errors.name}</span> : null}</label> : null}<label>Email<input name="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} />{errors.email ? <span>{errors.email}</span> : null}</label><label>Password<input name="password" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} aria-invalid={Boolean(errors.password)} />{errors.password ? <span>{errors.password}</span> : null}</label><button className="primary-cta" type="submit">{mode === "sign-in" ? "Sign in" : "Create account"}</button></form></>}</section></div></main>;
}
