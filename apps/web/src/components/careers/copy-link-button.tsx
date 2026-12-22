"use client";

import { useState } from "react";

export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      className="inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium"
      onClick={copy}
      type="button"
    >
      {copied ? "Link copied" : "Copy link"}
    </button>
  );
}
