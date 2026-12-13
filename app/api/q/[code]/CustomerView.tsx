"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Wordmark } from "./../../../../components/Wordmark";
import type { PublicQueueState } from "../../../../lib/types";
import { formatWait } from "../../../../lib/format";

type StoredEntry = { id: string; name: string };

const POLL_MS = 2500;
const REPORT_CHOICES = [2, 5, 10, 15, 20, 30];

export function CustomerView({ code }: { code: string }) {
  const [state, setState] = useState<PublicQueueState | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [stored, setStored] = useState<StoredEntry | null>(null);
  const [name, setName] = useState("");
  const [partySize, setPartySize] = useState(1);
  const [now, setNow] = useState(() => Date.now());
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notifiedFor = useRef<string | null>(null);

  const storageKey = `queueless:entry:${code}`;

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const entryParam = params.get("entry");
        const nameParam = params.get("name");
        if (entryParam && nameParam) {
          const entry = { id: entryParam, name: nameParam };
          localStorage.setItem(storageKey, JSON.stringify(entry));
          setStored(entry);
          return;
        }
        const raw = localStorage.getItem(storageKey);
        if (raw) setStored(JSON.parse(raw) as StoredEntry);
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, [code]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const poll = useCallback(async () => {
    try {
      const url = stored
        ? `/api/queues/${code}?entry=${stored.id}`
        : `/api/queues/${code}`;
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const data = (await res.json()) as PublicQueueState;
      setState(data);
    } catch {}
  }, [code, stored]);

  useEffect(() => {
    const first = setTimeout(poll, 0);
    const t = setInterval(poll, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [poll]);
  useEffect(() => {
    const entry = state?.entry;
    if (!entry || entry.status === "gone" || entry.status === "done") return;
    const near =
      entry.status === "serving" ||
      (entry.status === "waiting" && entry.peopleAhead <= 1);
    if (!near || notifiedFor.current === `${entry.id}:${entry.status}`) return;
    notifiedFor.current = `${entry.id}:${entry.status}`;
    const message =
      entry.status === "serving"
        ? `It's your turn at ${state?.name}!`
        : `Almost your turn at ${state?.name} - one party ahead.`;
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "granted") {
        new Notification("QueueLess", { body: message });
      } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then((p) => {
          if (p === "granted") new Notification("QueueLess", { body: message });
        });
      }
    }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }, [state]);

  async function join(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || joining) return;
    setJoining(true);
    setError(null);

    try {
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "default"
      ) {
        Notification.requestPermission().catch(() => undefined);
      }
      const res = await fetch(`/api/queues/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), partySize }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { entryId: string; name: string };
      const entry = { id: data.entryId, name: data.name };
      localStorage.setItem(storageKey, JSON.stringify(entry));
      setStored(entry);
    } catch {
      setError("Could not join. Check the code and try again.");
    } finally {
      setJoining(false);
    }
  }

  async function leave() {
    if (!stored) return;
    await fetch(`/api/queues/${code}/leave`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId: stored.id }),
    }).catch(() => undefined);
    localStorage.removeItem(storageKey);
    setStored(null);
    setState(null);
  }

  async function toggleHere(here: boolean) {
    if (!stored) return;
    setState((s) =>
      s?.entry && (s.entry.status === "waiting" || s.entry.status === "serving")
        ? { ...s, entry: { ...s.entry, here } }
        : s,
    );
    await fetch(`/api/queues/${code}/here`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId: stored.id, here }),
    }).catch(() => undefined);
  }

  async function reportWait(waitMins: number) {
    if (!stored) return;
    await fetch(`/api/queues/${code}/wait-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId: stored.id, waitMins }),
    }).catch(() => undefined);
    poll();
  }
  function rejoin() {
    localStorage.removeItem(storageKey);
    setStored(null);
    setState(null);
  }
  const entry = state?.entry;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-6 py-8">
      <header className="flex items-baseline justify-between">
        <Wordmark />
        <span className="font-mono text-xs text-muted">{code}</span>
      </header>

      <div className="flex flex-1 flex-col justify-center py-12">
        {notFound ? (
          <div className="rise flex flex-col items-start gap-4">
            <h1 className="font-serif text-4xl tracking-tight">
              Queue not found
            </h1>
            <p className="text-muted">
              This code does not match an open queue. Check the QR code or the
              link.
            </p>
            <Link href="/" className="link">
              Back home
            </Link>
          </div>
        ) : !stored ? (
          <form onSubmit={join} className="rise flex flex-col gap-8">
            <div>
              <p className="label">You&apos;re joining</p>
              <h1 className="mt-1 font-serif text-5xl leading-none tracking-tight">
                {state?.name ?? "\u00a0"}
              </h1>
              {state && (
                <p className="mt-3 text-muted">
                  {state.waitingCount === 0
                    ? "No one in line"
                    : `${state.waitingCount} in line`}
                  {state.avgWaitMins > 0 &&
                    `, about ${formatWait(state.avgWaitMins)} each`}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                aria-label="Your name"
                maxLength={40}
                autoFocus
                className="field"
              />
              <div className="flex items-center justify-between border-b border-faint py-2">
                <span className="text-muted">Party size</span>
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => setPartySize((n) => Math.max(1, n - 1))}
                    disabled={partySize <= 1}
                    aria-label="Fewer people"
                    className="px-2 text-xl text-muted transition hover:text-ink disabled:text-faint"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-mono">{partySize}</span>
                  <button
                    type="button"
                    onClick={() => setPartySize((n) => Math.min(20, n + 1))}
                    disabled={partySize >= 20}
                    aria-label="More people"
                    className="px-2 text-xl text-muted transition hover:text-ink disabled:text-faint"
                  >
                    +
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={joining || !name.trim()}
                className="btn"
              >
                {joining ? "Joining" : "Join the queue"}
              </button>
              {error && <p className="text-sm text-signal">{error}</p>}
            </div>
          </form>
        ) : !state || !entry ? (
          <p className="rise label">Loading</p>
        ) : entry.status === "gone" ? (
          <div className="rise flex flex-col items-start gap-4">
            <h1 className="font-serif text-4xl tracking-tight">
              You left the queue
            </h1>
            <p className="text-muted">Your spot is no longer held.</p>
            <button onClick={rejoin} className="btn">
              Join again
            </button>
          </div>
        ) : entry.status === "done" ? (
          <div className="rise flex flex-col items-start gap-4">
            <h1 className="font-serif text-4xl tracking-tight">
              Thanks, {entry.name}
            </h1>
            <p className="text-muted">
              That&apos;s everything. See you next time.
            </p>
            <button onClick={rejoin} className="link">
              Join again
            </button>
          </div>
        ) : entry.status === "awaiting-report" ? (
          <div className="rise flex flex-col gap-8">
            <div>
              <h1 className="font-serif text-4xl leading-tight tracking-tight">
                How long did you wait?
              </h1>
              <p className="mt-3 text-muted">
                Your answer keeps the estimate honest for the next person.
              </p>
            </div>
            <div className="grid grid-cols-3 border-l border-t border-rule">
              {REPORT_CHOICES.map((m) => (
                <button
                  key={m}
                  onClick={() => reportWait(m)}
                  className="border-b border-r border-rule py-4 font-mono transition hover:bg-ink hover:text-paper"
                >
                  {m} min
                </button>
              ))}
            </div>
            <button
              onClick={() => reportWait(state.avgWaitMins)}
              className="link self-start"
            >
              Skip
            </button>
          </div>
        ) : entry.status === "serving" ? (
          <div className="rise flex flex-col gap-6">
            <p className="label flex items-center gap-2">
              <span className="dot dot-on live" /> Now
            </p>
            <h1 className="font-serif text-7xl leading-[0.95] tracking-tight">
              Your turn{entry.name ? `, ${entry.name}` : ""}.
            </h1>
            <p className="text-muted">
              Head to the counter
              {entry.partySize > 1
                ? ` with your party of ${entry.partySize}`
                : ""}
              .
            </p>
            {entry.graceUntil && entry.graceUntil > now && (
              <p className="border-t border-rule pt-4 text-muted">
                They are holding your spot for{" "}
                <span className="font-mono text-ink">
                  {countdown(entry.graceUntil - now)}
                </span>
                .
              </p>
            )}
          </div>
        ) : (
          <div className="rise flex flex-col">
            <p className="label">
              {entry.peopleAhead === 0
                ? "You're next. Stay close."
                : entry.peopleAhead === 1
                  ? "Almost there. One ahead of you."
                  : "Your position"}
            </p>
            <div className="font-serif text-[11rem] leading-[0.9] tracking-tighter">
              {entry.position}
            </div>
            <dl className="mt-6 divide-y divide-rule border-y border-rule">
              <Row
                term="Party"
                value={
                  entry.partySize === 1
                    ? "Just you"
                    : `${entry.partySize} people`
                }
              />
              <Row term="Parties ahead" value={String(entry.peopleAhead)} />
              <Row
                term="Estimated wait"
                value={formatWait(entry.estWaitMins)}
              />
              <Row
                term="Now serving"
                value={state.servingName ?? "Nobody yet"}
              />
              <Row term="Where" value={state.name} />
            </dl>
            <div className="mt-8 flex items-center justify-between gap-4">
              <button
                onClick={() => toggleHere(!entry.here)}
                className="btn"
                aria-pressed={entry.here}
              >
                {entry.here ? "Checked in" : "I'm here"}
              </button>
              <button onClick={leave} className="link">
                Leave queue
              </button>
            </div>
            <p className="label mt-8 flex items-center gap-2">
              <span className="dot dot-on live" /> Updates live
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between py-3">
      <dt className="text-muted">{term}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
