import { useState } from 'preact/hooks';

/** Copies this page's address, for handing it over when Ask AI cannot send; says Copied once it is on the clipboard. */
export function CopyLink() {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(location.origin + location.pathname).then(() => setCopied(true), () => setCopied(false));
  return (
    <button type="button" class="link-btn" onClick={copy} title="Copy this page's link to hand it over another way">
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}
