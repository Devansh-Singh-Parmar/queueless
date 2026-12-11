"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Wordmark } from ".././components/Wordmark";

export default function Home() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [pass, setPass] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createQueue(e: FormEvent) {
    e.preventDefault();
    if (!businessName.trim() || pass.length < 4 || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/queues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: businessName.trim(), pass }),
      });
      if (!res.ok) throw new Error("Could not create the queue.");
      const data = (await res.json()) as { code: string; key: string };
      localStorage.setItem(`queueless:admin:${data.code}`, data.key);
      router.push(`/q/${data.code}/admin`);
    } catch {
      setError("Could not create the queue. Try again.");
      setCreating(false);
    }
  }

  function joinQueue(e: FormEvent) {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code.length === 0) return;
    router.push(`/q/${code}`);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col px-6 py-8">
      <header>
        <Wordmark />
      </header>

      <div className="rise flex flex-1 flex-col justify-center gap-16 py-16">
        <div>
          <h1 className="font-serif text-6xl leading-[0.98] tracking-tight sm:text-7xl">
            Wait anywhere.
            <br />
            <span className="text-muted">Be called when it&apos;s time.</span>
          </h1>
        </div>

        <div className="flex flex-col gap-10">
          <form onSubmit={createQueue} className="flex flex-col gap-3">
            <label htmlFor="business" className="label">
              Run a place? Open a queue
            </label>
            <input
              id="business"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Name of your business"
              maxLength={60}
              className="field"
            />
            <div className="flex items-end gap-4">
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="Admin pass (4+ characters)"
                aria-label="Admin pass"
                autoComplete="new-password"
                maxLength={100}
                className="field"
              />
              <button
                type="submit"
                disabled={creating || !businessName.trim() || pass.length < 4}
                className="btn shrink-0"
              >
                {creating ? "Opening" : "Open"}
              </button>
            </div>
            <p className="text-sm text-faint">
              You need the pass to open the dashboard and call guests.
            </p>
            {error && <p className="text-sm text-signal">{error}</p>}
          </form>

          <form onSubmit={joinQueue} className="flex flex-col gap-3">
            <label htmlFor="code" className="label">
              Have a code? Join a queue
            </label>
            <div className="flex items-end gap-4">
              <input
                id="code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                maxLength={6}
                className="field font-mono uppercase tracking-[0.2em]"
              />
              <button
                type="submit"
                disabled={joinCode.trim().length !== 6}
                className="btn shrink-0"
              >
                Join
              </button>
            </div>
          </form>
        </div>
      </div>

      <footer className="label">
        No accounts. Guests scan a QR code, you call them in.
      </footer>
    </main>
  );
}
