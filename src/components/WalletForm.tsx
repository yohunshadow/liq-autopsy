"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default function WalletForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const [typing, setTyping] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      className="search"
      data-typing={typing}
      onSubmit={(e) => {
        e.preventDefault();
        const w = v.trim();
        if (!BASE58.test(w)) {
          setErr("That doesn't look like a Solana address.");
          return;
        }
        setErr("");
        start(() => router.push(`/w/${w}`));
      }}
    >
      <label htmlFor="wallet" className="sr">Phoenix wallet address</label>
      <input
        id="wallet"
        name="wallet"
        autoComplete="off"
        spellCheck={false}
        placeholder="paste a Phoenix wallet…"
        value={v}
        onChange={(e) => {
          setV(e.target.value);
          setTyping(true);
          setErr("");
          window.clearTimeout((window as unknown as { __t?: number }).__t);
          (window as unknown as { __t?: number }).__t = window.setTimeout(() => setTyping(false), 700);
        }}
      />
      <button className="halo primary" data-magnet type="submit" disabled={pending}>
        <span className="glow" aria-hidden="true" />
        {pending ? "Opening…" : "Run autopsy"}
      </button>
      {err && <p className="err" role="alert">{err}</p>}
    </form>
  );
}
