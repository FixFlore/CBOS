"use client";

import { useActionState } from "react";
import { Button, Field, inputClass } from "@/components/ui/primitives";
import { loginAction, type LoginState } from "@/server/actions/auth";

type Labels = {
  email: string;
  password: string;
  submit: string;
  invalid: string;
  rate_limited: string;
  generic: string;
};

export function LoginForm({ locale, labels }: { locale: string; labels: Labels }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {
    error: null,
  });
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <Field label={labels.email}>
        <input name="email" type="email" autoComplete="username" required className={inputClass} />
      </Field>
      <Field label={labels.password}>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </Field>
      {state.error && (
        <p role="alert" className="text-sm text-rust">
          {labels[state.error]}
        </p>
      )}
      <Button type="submit" disabled={pending} className="mt-2">
        {labels.submit}
      </Button>
    </form>
  );
}
