"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Wordmark } from "../../../../components/Wordmark.tsx";
import { Qr } from "../../../../components/Qr";
import type { AdminQueueState } from "../../../../lib/types.ts";
import { formatWait, minutesAgo } from "../../../../lib/format.ts";

const POLL_MS = 2500;

type Action = "next" | "hold" | "skip";

export function AdminView({ code }: { code: string }) {
  const [key, setKey] = useState<string | null>(null);
  const [state, setState] = useState<AdminQueueState | null>(null);
  const [status, setStatus] = useState<
    "loading" | "ok" | "signin" | "not-found"
  >("loading");
  const [pass, setPass] = useState("");
  const [signInError, setSignInError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [joinUrl, setJoinUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setTimeout(() => {
      const stored = localStorage.getItem(`queueless:admin:${code}`);
      setKey(stored);
      if (!stored) setStatus("signin");
      setJoinUrl(`${window.location.origin}/q/${code}`);
    }, 0);
    return () => clearTimeout(t);
  }, [code]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const poll = useCallback(async () => {
    if (!key) return;
    try {
      const res = await fetch(`/api/queues/${code}`, {
        cache: "no-store",
        headers: { "x-admin-key": key },
      });
      if (res.status === 404) {
        setStatus("not-found");
        return;
      }
      if (res.status === 403) {
        localStorage.removeItem(`queueless:admin:${code}`);
        setKey(null);
        setState(null);
        setStatus("signin");
        return;
      }
      setState((await res.json()) as AdminQueueState);
      setStatus("ok");
    } catch {}
  }, [code, key]);

  useEffect(() => {
    const first = setTimeout(poll, 0);
    const t = setInterval(poll, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [poll]);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    if (!pass || signingIn) return;
    setSigningIn(true);
    setSignInError(null);
    try {
      const res = await fetch(`/api/queues/${code}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pass }),
      });
      if (res.status === 404) {
        setStatus("not-found");
        return;
      }
      if (!res.ok) {
        setSignInError("Wrong pass.");
        return;
      }
      const data = (await res.json()) as { key: string };
      localStorage.setItem(`queueless:admin:${code}`, data.key);
      setPass("");
      setStatus("loading");
      setKey(data.key);
    } catch {
      setSignInError("Could not sign in. Try again.");
    } finally {
      setSigningIn(false);
    }
  }

  function signOut() {
    localStorage.removeItem(`queueless:admin:${code}`);
    setKey(null);
    setState(null);
    setStatus("signin");
  }

  async function act(action: Action) {
    if (!key || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/queues/${code}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      if (res.ok) setState((await res.json()) as AdminQueueState);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  if (status === "signin") {
    return (
      <Centered>
        <p className="label">Admin</p>
        <h1 className="font-serif text-4xl tracking-tight">
          Enter the admin pass
        </h1>
        <form onSubmit={signIn} className="flex w-full flex-col gap-4">
          <input
            type="password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="Admin pass"
            aria-label="Admin pass"
            autoComplete="current-password"
            autoFocus
            className="field"
          />
          <button type="submit" disabled={!pass || signingIn} className="btn">
            {signingIn ? "Checking" : "Open dashboard"}
          </button>
          {signInError && <p className="text-sm text-signal">{signInError}</p>}
        </form>
        <Link href="/" className="link">
          Back home
        </Link>
      </Centered>
    );
  }

  if (status === "not-found") {
    return (
      <Centered>
        <h1 className="font-serif text-4xl tracking-tight">Queue not found</h1>
        <p className="text-muted">This queue does not exist anymore.</p>
        <Link href="/" className="link">
          Back home
        </Link>
      </Centered>
    );
  }

  const nextUp = state?.entries[0] ?? null;
  const serving = state?.serving ?? null;
  const graceLeft = serving?.graceUntil
    ? Math.ceil((serving.graceUntil - now) / 1000)
    : 0;

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-8">
      <header className="flex items-baseline justify-between">
        <Wordmark />
        <span className="label flex items-center gap-5">
          <span className="flex items-center gap-2">
            <span className="dot dot-on live" /> Live
          </span>
          <button onClick={signOut} className="link">
            Sign out
          </button>
        </span>
      </header>

      {!state ? (
        <p className="label py-24">Loading</p>
      ) : (
        <div className="rise mt-14 grid gap-16 lg:grid-cols-[18rem_1fr]">
          <aside className="flex flex-col gap-10">
            <div>
              <p className="label">Queue</p>
              <h1 className="mt-1 font-serif text-4xl leading-none tracking-tight">
                {state.name}
              </h1>
            </div>

            <div className="flex flex-col items-start gap-4">
              <Qr value={joinUrl} size={168} />
              <div className="flex w-full items-baseline justify-between">
                <span className="font-mono text-lg tracking-[0.2em]">
                  {state.code}
                </span>
                <button onClick={copyLink} className="link text-sm">
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            </div>

            <dl className="divide-y divide-rule border-y border-rule">
              <Stat term="Parties waiting" value={String(state.waitingCount)} />
              <Stat term="People waiting" value={String(state.waitingPeople)} />
              <Stat term="Checked in" value={String(state.hereCount)} />
              <Stat
                term="Average wait"
                value={
                  state.avgWaitMins > 0 ? formatWait(state.avgWaitMins) : "-"
                }
              />
            </dl>
          </aside>

          <div className="flex flex-col gap-14">
            <section>
              <p className="label">Now serving</p>
              {serving ? (
                <div className="mt-1 flex items-baseline justify-between gap-4">
                  <h2 className="font-serif text-6xl leading-none tracking-tight">
                    {serving.name}
                    {(serving.partySize ?? 1) > 1 && (
                      <span className="ml-4 font-sans text-xl text-muted">
                        party of {serving.partySize}
                      </span>
                    )}
                  </h2>
                  <span className="label flex items-center gap-2">
                    <span className={`dot ${serving.here ? "dot-on" : ""}`} />
                    {serving.here ? "Here" : "Away"}
                  </span>
                </div>
              ) : (
                <h2 className="mt-1 font-serif text-6xl leading-none tracking-tight text-faint">
                  Nobody
                </h2>
              )}
              {serving && !serving.here && (
                <p className="mt-3 text-sm text-muted">
                  {graceLeft > 0
                    ? `Holding their spot, ${Math.floor(graceLeft / 60)}:${String(graceLeft % 60).padStart(2, "0")} left.`
                    : "Not checked in. Give them time, or skip to the next guest."}
                </p>
              )}
              <button
                onClick={() => act("next")}
                disabled={!nextUp || busy}
                className="btn mt-8 w-full py-4 text-base"
              >
                {nextUp ? `Call ${nextUp.name}` : "Queue is empty"}
              </button>
              {serving && (
                <div className="mt-4 flex items-center gap-6 text-sm">
                  <button
                    onClick={() => act("hold")}
                    disabled={busy}
                    className="link"
                  >
                    Give 5 more minutes
                  </button>
                  <button
                    onClick={() => act("skip")}
                    disabled={busy || !nextUp}
                    className="link"
                  >
                    Skip, call next
                  </button>
                </div>
              )}
            </section>

            <section>
              <h3 className="label pb-3">Up next</h3>
              {state.entries.length === 0 ? (
                <p className="border-t border-rule pt-4 text-muted">
                  Nobody waiting. Show the QR code at the door.
                </p>
              ) : (
                <ol className="divide-y divide-rule border-y border-rule">
                  {state.entries.map((entry, i) => (
                    <li key={entry.id} className="flex items-center gap-4 py-3">
                      <span className="w-6 font-mono text-sm text-faint">
                        {i + 1}
                      </span>
                      <span className="flex-1 truncate">
                        {entry.name}
                        {(entry.partySize ?? 1) > 1 && (
                          <span className="text-faint">
                            {" "}
                            / party of {entry.partySize}
                          </span>
                        )}
                        {(entry.skips ?? 0) > 0 && (
                          <span className="text-faint"> / skipped</span>
                        )}
                      </span>
                      <span className="text-sm text-faint">
                        {minutesAgo(entry.joinedAt)}
                      </span>
                      <span className="label flex w-14 items-center justify-end gap-2">
                        <span className={`dot ${entry.here ? "dot-on" : ""}`} />
                        {entry.here ? "Here" : "Away"}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {state.served.length > 0 && (
              <section>
                <h3 className="label pb-3">Served</h3>
                <ul className="divide-y divide-rule border-y border-rule">
                  {state.served.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center gap-4 py-3 text-muted"
                    >
                      <span className="flex-1 truncate">{entry.name}</span>
                      <span className="text-sm">
                        waited {entry.waitMins} min
                      </span>
                      {entry.reportedWaitMins != null && (
                        <span className="text-sm text-ink">
                          said {entry.reportedWaitMins} min
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between py-3">
      <dt className="text-muted">{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col items-start justify-center gap-4 px-6">
      {children}
    </main>
  );
}
