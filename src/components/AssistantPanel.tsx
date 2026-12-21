"use client";

import { useState } from "react";
import { ASSISTANT_KINDS } from "@/lib/assistant";
import type { AssistantKind, AssistantResult } from "@/lib/types";

export function AssistantPanel({ dealId }: { dealId: string }) {
  const [kind, setKind] = useState<AssistantKind>("whatsapp");
  const [result, setResult] = useState<AssistantResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [allowExternalAi, setAllowExternalAi] = useState(false);

  async function generate(nextKind = kind) {
    setLoading(true);
    setCopied(false);
    const response = await fetch(`/api/deals/${dealId}/assistant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: nextKind, allowExternalAi }),
    });
    const json = (await response.json()) as AssistantResult;
    setResult(json);
    setLoading(false);
  }

  return (
    <section className="card p-5">
      <h2 className="text-lg font-semibold">AI follow-up & proposal assistant</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Rule-based Malaysian solar copy is the default. Optional AI runs only if you opt in below, and only redacted deal context is sent.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input
          className="mt-1"
          type="checkbox"
          checked={allowExternalAi}
          onChange={(event) => setAllowExternalAi(event.target.checked)}
        />
        Allow optional external AI to rewrite this message using redacted deal context only
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        {ASSISTANT_KINDS.map((item) => (
          <button
            key={item.kind}
            type="button"
            className={`btn ${kind === item.kind ? "btn-primary" : "btn-ghost"}`}
            onClick={() => {
              setKind(item.kind);
              void generate(item.kind);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-gold mt-3" onClick={() => void generate()} disabled={loading}>
        {loading ? "Generating…" : "Generate"}
      </button>
      {result ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {result.title} · {result.source === "llm" ? "LLM" : "Rule engine"}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(result.body);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-2xl bg-[var(--paper)] p-4 text-sm leading-6">{result.body}</pre>
        </div>
      ) : null}
    </section>
  );
}
