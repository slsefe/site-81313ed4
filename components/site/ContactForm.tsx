"use client";

import { useState, type FormEvent } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

// The contact form: three fields and one primary button. Every click lands in
// a visible terminal state — an unfilled form names the first missing field
// (its own error state, distinct from a refused submission), a working state
// is announced on the status line while the request runs, and a failure gets
// its own message. data-state therefore follows the real phase, never "empty".
type Phase = "idle" | "working" | "success" | "error";

export default function ContactForm({ strings: t }: { strings: UiStrings }) {
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<{ email?: string; message?: string }>({});

  const missing = !email.trim() ? t.labelEmail : !message.trim() ? t.labelMessage : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "working") return;
    const next: { email?: string; message?: string } = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t.errEmail;
    if (message.replace(/\s+/g, "").trim().length < 10) next.message = t.errMessageLen;
    setErrors(next);
    if (next.email || next.message) {
      // A click on an unfilled form still reaches its terminal state; the
      // field error is the status, so it cannot be mistaken for a refused
      // send (that one says 发送失败 and clears the field errors).
      setPhase("error");
      setStatus(next.email ?? next.message ?? t.sendFailed);
      return;
    }
    setPhase("working");
    setStatus(t.sendingNote);
    try {
      const res = await window.fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ email: email.trim(), subject: subject.trim(), message: message.trim() }),
      });
      if (res.ok) {
        setPhase("success");
        setStatus(t.sentOk);
        setMessage("");
        setSubject("");
        return;
      }
      setPhase("error");
      setStatus(t.sendFailed);
    } catch {
      setPhase("error");
      setStatus(t.sendFailed);
    }
  }

  const label = phase === "working" ? t.sendingBtn : missing && phase !== "success" ? formatMessage(t.sendNotReadyFmt, { field: missing ?? "" }) : t.sendBtn;

  return (
    <form
      data-shipsite-contact
      data-capability="contact-form"
      data-operation="text-transform"
      data-state={phase}
      onSubmit={submit}
      noValidate
      aria-busy={phase === "working" || undefined}
    >
      <div className="field">
        <label htmlFor="contact-email">{t.labelEmail}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
        />
        {errors.email && <p className="field-err">{errors.email}</p>}
      </div>

      <div className="field">
        <label htmlFor="contact-subject">{t.labelSubject}</label>
        <input
          id="contact-subject"
          name="subject"
          type="text"
          placeholder={t.placeholderSubject}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="contact-message">{t.labelMessage}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          placeholder={t.placeholderMessage}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={errors.message ? true : undefined}
        />
        {errors.message && <p className="field-err">{errors.message}</p>}
      </div>

      <button className="btn send-btn" type="submit" data-jtbd-action="send" data-tool-primary disabled={phase === "working"}>
        {label}
      </button>
      {status ? (
        <p className="form-status" data-shipsite-status data-jtbd-output data-tool-output role="status" aria-live="polite">
          {status}
        </p>
      ) : null}
    </form>
  );
}
