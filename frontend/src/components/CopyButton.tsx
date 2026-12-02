import { useState } from "react";

interface Props {
  getText: () => string;
}

export function CopyButton({ getText }: Props) {
  const [copied, setCopied] = useState(false);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(getText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="copy-button" onClick={handleClick}>
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}
