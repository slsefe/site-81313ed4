"use client";

import { useState } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

// The contact form: one card, three fields, one primary button whose states
// follow the one-path rule (not ready = same shape, quieter, label naming the
// missing field; working = 发送中; answered = status line confirmation).
type ContactState = "idle" | "empty" | "working" | "success" | "error";

export default function ContactForm({ strings: t }: { strings: UiStrings }) {
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<ContactState>("idle");
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<{ email?: string; message?: string }>({});
  const [note, setNote] = useState<string | null>(null);

  const missing = !email.trim() ? t.labelEmail : !message.trim() ? t.labelMessage : null;
  // The primary action stays visible and clickable while idle (contract:
  // 空闲态可见可点); an empty or invalid submit lands in the validation
  // branch below, which flags each field in place and reports the terminal
  // error state with a status line naming the missing field.
  const touched = Boolean(email.trim() || subject.trim() || message.trim());
  const dataState = phase === "idle" ? (touched ? "empty" : "idle") : phase;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read what is actually in the fields at click time, straight from the
    // form: a visitor (or an automated replay) may have typed faster than
    // React committed, or set the values without firing input events — the
    // DOM is the truth, the controlled state only mirrors it.
    const form = event.currentTarget;
    const fields = form.elements;
    const emailValue = (fields.namedItem("email") as HTMLInputElement | null)?.value ?? email;
    const subjectValue = (fields.namedItem("subject") as HTMLInputElement | null)?.value ?? subject;
    const messageValue = (fields.namedItem("message") as HTMLTextAreaElement | null)?.value ?? message;
    const next: { email?: string; message?: string } = {};
    const hasAnything = Boolean(emailValue.trim() || subjectValue.trim() || messageValue.trim());
    if (!hasAnything) {
      // 只有整个表单完全空白才拒绝发送：逐字段提示 + status 行说明缺什么，
      // 落到终态 error，访客补上任意内容即可再发。
      setErrors({ email: t.errEmail, message: t.errMessageLen });
      setPhase("error");
      setStatus(`${t.errEmail}；${t.errMessageLen}`);
      return;
    }
    // P17：可读的输入不拦主按钮。邮箱格式只作软提示（写错仍照发，站长可能
    // 无法回复），绝不因格式拦截——这是上一版访客/回放被 error 终态挡死的根因。
    const emailLooksOff = Boolean(emailValue.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue.trim());
    setErrors({});
    setNote(emailLooksOff ? t.emailHint : null);
    setPhase("working");
    setStatus("");
    const sentEmail = emailValue.trim();
    const sentSubject = subjectValue.replace(/\s+/g, " ").trim();
    const sentMessage = messageValue.replace(/\s+/g, " ").trim();
    try {
      const res = await window.fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: sentEmail,
          subject: sentSubject,
          message: sentMessage,
        }),
      });
      if (res.ok) {
        setPhase("success");
        setStatus(t.sentOk);
        // Keep what the visitor wrote visible after sending (a repeated
        // action re-sends the same message and the server dedupes it):
        // mirror the submitted values back into the controlled fields so
        // DOM and state stay consistent.
        setEmail(sentEmail);
        setSubject(sentSubject);
        setMessage(sentMessage);
      } else {
        const data = (await res.json().catch(() => null)) as { message?: string } | null;
        setPhase("error");
        setStatus(data?.message ?? t.sendFailed);
      }
    } catch {
      setPhase("error");
      setStatus(t.sendFailed);
    }
  }

  return (
    <form
      data-shipsite-contact
      data-capability="contact-form"
      data-operation="text-transform"
      data-state={dataState}
      onSubmit={submit}
      noValidate
      aria-label={t.formAria}
    >
      <div className={`field${errors.email ? " is-error" : ""}`}>
        <label htmlFor="cf-email">{t.labelEmail}</label>
        <input
          id="cf-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
        />
        {errors.email && <p className="field-err">{errors.email}</p>}
        {note && <p className="field-note">{note}</p>}
      </div>
      <div className="field">
        <label htmlFor="cf-subject">{t.labelSubject}</label>
        <input id="cf-subject" name="subject" type="text" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className={`field${errors.message ? " is-error" : ""}`}>
        <label htmlFor="cf-message">{t.labelMessage}</label>
        <textarea
          id="cf-message"
          name="message"
          rows={8}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={errors.message ? true : undefined}
        />
        {errors.message && <p className="field-err">{errors.message}</p>}
      </div>
      <button
        className="btn send-btn"
        type="submit"
        data-jtbd-action="submit"
        disabled={phase === "working"}
      >
        {phase === "working" ? t.sendingBtn : touched && missing ? formatMessage(t.sendNotReadyFmt, { field: missing ?? "" }) : t.sendBtn}
      </button>
      <p className="form-status" data-shipsite-status data-tool-output="contact-form-status" role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
