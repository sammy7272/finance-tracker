import { useId, useRef, useState } from "react";
import { signIn } from "../lib/api";
import { Wordmark } from "./Wordmark";

export function SignIn() {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!password) {
      setProblem("Enter your password.");
      return input.current?.focus();
    }
    setBusy(true);
    setProblem("");
    try {
      await signIn(password);
    } catch (error) {
      setBusy(false);
      setProblem((error as Error).message);
      input.current?.select();
    }
  }

  return (
    <>
      <title>Sign in | Silt</title>
      <div className="dust" />
      <main className="grid min-h-dvh place-items-center p-5">
        <form
          noValidate
          className="glass w-full max-w-md p-8"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <p className="wordmark"><Wordmark />Silt</p>
          <h1 className="mt-7 text-h2">Sign in</h1>
          {/* Gives password managers a name to save the password under. */}
          <input type="text" name="username" autoComplete="username" value="Silt" readOnly hidden />
          <label htmlFor={id} className="mt-5 mb-2 block text-sm">Password</label>
          <input
            ref={input}
            id={id}
            type="password"
            name="password"
            autoComplete="current-password"
            autoFocus
            className="field"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={!!problem}
            aria-describedby={problem ? `${id}-problem` : undefined}
          />
          {problem && <p id={`${id}-problem`} role="alert" className="mt-2 text-sm font-medium">{problem}</p>}
          <button type="submit" className="btn btn-blue mt-6 w-full" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
          <p className="mt-4 text-fine text-soft">This device stays signed in for six months.</p>
        </form>
      </main>
    </>
  );
}
