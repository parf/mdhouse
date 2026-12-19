/** Inline 16px icons — no icon font, no sprite, no extra request. */

interface Props {
  size?: number;
}

const svg = (path: preact.ComponentChildren, { size = 16 }: Props = {}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {path}
  </svg>
);

export const IconPanel = (p: Props) =>
  svg(
    <>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" />
      <line x1="6" y1="2.75" x2="6" y2="13.25" />
    </>,
    p,
  );

export const IconPanelWide = (p: Props) =>
  svg(
    <>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" />
      <line x1="9" y1="2.75" x2="9" y2="13.25" />
    </>,
    p,
  );

export const IconPanelOff = (p: Props) => svg(<rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" />, p);

export const IconChevron = ({ open, ...p }: Props & { open?: boolean }) =>
  svg(<polyline points={open ? '3,6 8,11 13,6' : '6,3 11,8 6,13'} />, p);

export const IconDoc = (p: Props) =>
  svg(
    <>
      <path d="M9 1.75H4.25A1.5 1.5 0 0 0 2.75 3.25v9.5a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5V5.75z" />
      <polyline points="9,1.75 9,5.75 13.25,5.75" />
    </>,
    p,
  );

export const IconFolder = (p: Props) =>
  svg(<path d="M1.75 4.25A1.5 1.5 0 0 1 3.25 2.75h2.6l1.4 1.6h5.5a1.5 1.5 0 0 1 1.5 1.5v6.4a1.5 1.5 0 0 1-1.5 1.5h-9.5a1.5 1.5 0 0 1-1.5-1.5z" />, p);

export const IconSearch = (p: Props) =>
  svg(
    <>
      <circle cx="7" cy="7" r="4.25" />
      <line x1="10.2" y1="10.2" x2="13.5" y2="13.5" />
    </>,
    p,
  );

export const IconStar = ({ filled, ...p }: Props & { filled?: boolean }) => (
  <svg
    width={p.size ?? 16}
    height={p.size ?? 16}
    viewBox="0 0 16 16"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    stroke-width="1.4"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M8 1.9l1.85 3.9 4.15.6-3 3 .71 4.25L8 11.65 4.29 13.65 5 9.4l-3-3 4.15-.6z" />
  </svg>
);

export const IconMute = (p: Props) =>
  svg(
    <>
      <path d="M8.5 3.2 5.4 5.8H2.9v4.4h2.5l3.1 2.6z" />
      <line x1="11" y1="6.2" x2="13.6" y2="9.8" />
      <line x1="13.6" y1="6.2" x2="11" y2="9.8" />
    </>,
    p,
  );

export const IconEye = (p: Props) =>
  svg(
    <>
      <path d="M2 8s2.4-3.6 6-3.6S14 8 14 8s-2.4 3.6-6 3.6S2 8 2 8z" />
      <circle cx="8" cy="8" r="1.8" />
    </>,
    p,
  );

export const IconEyeOff = (p: Props) =>
  svg(
    <>
      <path d="M6.1 6.2A2.2 2.2 0 0 0 8 9.9c.5 0 1-.17 1.4-.46" />
      <path d="M2 8s2.4-3.6 6-3.6c1 0 1.9.28 2.7.7M14 8s-.9 1.35-2.35 2.4" />
      <line x1="2.6" y1="2.6" x2="13.4" y2="13.4" />
    </>,
    p,
  );

export const IconClock = (p: Props) =>
  svg(
    <>
      <circle cx="8" cy="8" r="5.6" />
      <polyline points="8,4.6 8,8 10.4,9.4" />
    </>,
    p,
  );

export const IconGit = (p: Props) =>
  svg(
    <>
      <circle cx="4.4" cy="4" r="1.8" />
      <circle cx="4.4" cy="12" r="1.8" />
      <circle cx="11.6" cy="8" r="1.8" />
      <path d="M4.4 5.8v4.4M6.2 4h2.1a1.5 1.5 0 0 1 1.5 1.5v1" />
    </>,
    p,
  );

/** The git mark — a diamond with a branch in it: the git view, as against its Commits tab. */
export const IconGitMark = (p: Props) =>
  svg(
    <>
      <path d="M8 1.4 14.6 8 8 14.6 1.4 8z" />
      <path d="M5.6 5.6 8 8v2.4M8 8h2.2" stroke-width="1.3" />
      <circle cx="8" cy="10.6" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="8" r="0.9" fill="currentColor" stroke="none" />
    </>,
    p,
  );

/** A file with a plus above a minus: what a diff is, in the shape the octicon set uses. */
export const IconDiff = (p: Props) =>
  svg(
    <>
      <path d="M12.75 5.75v7a1.5 1.5 0 0 1-1.5 1.5h-6.5a1.5 1.5 0 0 1-1.5-1.5v-9.5a1.5 1.5 0 0 1 1.5-1.5h4" />
      <path d="M9 1.75v3a1 1 0 0 0 1 1h2.75" />
      <path d="M6 7.5h4M8 5.5v4" />
      <path d="M6 11.5h4" />
    </>,
    p,
  );

/** Lines of prose with a change bar down the margin: the document, with its diff on it. */
export const IconDiffDoc = (p: Props) =>
  svg(
    <>
      <path d="M2.5 3.5v9" stroke-width="2.4" />
      <path d="M6 3.5h7.5M6 6.6h5.5M6 9.7h7.5M6 12.8h4" />
    </>,
    p,
  );

export const IconUser = (p: Props) =>
  svg(
    <>
      <circle cx="8" cy="5.25" r="2.75" />
      <path d="M2.75 13.75c0-2.5 2.35-4 5.25-4s5.25 1.5 5.25 4" />
    </>,
    p,
  );

/**
 * Fit-to-width: two margins with an arrow pushing out to them, or pulling back in once the
 * document already fills the pane.
 */
export const IconWide = ({ inward, ...p }: Props & { inward?: boolean }) =>
  svg(
    <>
      <line x1="1.75" y1="3.25" x2="1.75" y2="12.75" />
      <line x1="14.25" y1="3.25" x2="14.25" y2="12.75" />
      <line x1="4.5" y1="8" x2="11.5" y2="8" />
      {inward ? (
        <>
          <polyline points="6.75,5.5 4.5,8 6.75,10.5" />
          <polyline points="9.25,5.5 11.5,8 9.25,10.5" />
        </>
      ) : (
        <>
          <polyline points="6.75,10.5 4.5,8 6.75,5.5" transform="translate(-0.25 0)" />
          <polyline points="9.25,10.5 11.5,8 9.25,5.5" transform="translate(0.25 0)" />
        </>
      )}
    </>,
    p,
  );

export const IconX = (p: Props) =>
  svg(
    <>
      <line x1="4" y1="4" x2="12" y2="12" />
      <line x1="12" y1="4" x2="4" y2="12" />
    </>,
    p,
  );

export const IconCheck = (p: Props) => svg(<polyline points="3,8.25 6.4,11.5 13,4.75" />, p);

export const IconMic = (p: Props) =>
  svg(
    <>
      <rect x="5.5" y="1.75" width="5" height="8.5" rx="2.5" />
      <path d="M3.5 7.75a4.5 4.5 0 0 0 9 0M8 12.25v2M5.75 14.25h4.5" />
    </>,
    p,
  );

export const IconLink = (p: Props) =>
  svg(
    <>
      <path d="M6.8 9.2a2.6 2.6 0 0 0 3.85.3l1.9-1.9a2.6 2.6 0 0 0-3.7-3.7l-1.1 1.1" />
      <path d="M9.2 6.8a2.6 2.6 0 0 0-3.85-.3l-1.9 1.9a2.6 2.6 0 0 0 3.7 3.7l1.1-1.1" />
    </>,
    p,
  );

/** Agent Bus: a speech bubble with an antenna — ask an agent. */
export const IconBus = (p: Props) =>
  svg(
    <>
      <path d="M3 5.25h10a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H7.5L5 14.5v-2.25H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z" />
      <path d="M8 5.25V2.75" />
      <circle cx="8" cy="2" r="0.75" />
      <path d="M5.5 8.75h5" />
    </>,
    p,
  );

/** A view: two sheets stacked, its number on the front one. */
export const IconView = ({ n, size = 16 }: { n: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">
    <rect x="4.6" y="1.2" width="10.2" height="10.2" rx="2" opacity="0.55" />
    <rect x="1.2" y="4.6" width="10.2" height="10.2" rx="2" style={{ fill: 'var(--view-sheet, var(--bg-panel))' }} />
    <text x="6.3" y="12.7" text-anchor="middle" font-size="8.4" font-weight="700" fill="currentColor" stroke="none" font-family="var(--mono)">
      {n}
    </text>
  </svg>
);

/** Settings: a cog, six teeth. */
export const IconGear = (p: Props) =>
  svg(
    <>
      <circle cx="8" cy="8" r="2.1" />
      <path d="M8 1.9v1.6M8 12.5v1.6M14.1 8h-1.6M3.5 8H1.9M12.3 3.7l-1.1 1.1M4.8 11.2l-1.1 1.1M12.3 12.3l-1.1-1.1M4.8 4.8 3.7 3.7" />
      <circle cx="8" cy="8" r="4.6" />
    </>,
    p,
  );

export const IconTrash = (p: Props) =>
  svg(
    <>
      <path d="M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5" />
      <path d="M3.9 4.25l.65 8.6a1.4 1.4 0 0 0 1.4 1.3h4.1a1.4 1.4 0 0 0 1.4-1.3l.65-8.6" />
      <path d="M6.6 7v4.6M9.4 7v4.6" />
    </>,
    p,
  );

/** Edit: a pencil, drawn within the same 3.4–12.6 box the gear fills, so the two sit level. */
export const IconEdit = (p: Props) =>
  svg(
    <>
      <path d="M10.5 3.6a1.4 1.4 0 0 1 2 2L6 12.1l-2.6.6.6-2.6z" />
      <line x1="9.3" y1="4.8" x2="11.3" y2="6.8" />
    </>,
    p,
  );

/** A page with `+` — a new Markdown file. */
export const IconNewDoc = (p: Props) =>
  svg(
    <>
      <path d="M9 1.75H4.25A1.5 1.5 0 0 0 2.75 3.25v9.5a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5V5.75z" />
      <polyline points="9,1.75 9,5.75 13.25,5.75" />
      <line x1="8" y1="8" x2="8" y2="12" />
      <line x1="6" y1="10" x2="10" y2="10" />
    </>,
    p,
  );

/** `</>` — the document's source. */
export const IconCode = (p: Props) =>
  svg(
    <>
      <polyline points="5,4.5 1.75,8 5,11.5" />
      <polyline points="11,4.5 14.25,8 11,11.5" />
      <line x1="9.25" y1="3" x2="6.75" y2="13" />
    </>,
    p,
  );

/** An AI reply or an action the AI took itself — never on a user control or a system notice. */
export const IconRobot = (p: Props) =>
  svg(
    <>
      <rect x="2.75" y="5" width="10.5" height="8.25" rx="2.25" fill="currentColor" stroke="none" />
      <path d="M8 5V2.75" />
      <circle cx="8" cy="2.25" r="1" fill="currentColor" stroke="none" />
      <circle cx="5.9" cy="8.75" r="1.05" fill="var(--bg, #fff)" stroke="none" />
      <circle cx="10.1" cy="8.75" r="1.05" fill="var(--bg, #fff)" stroke="none" />
      <path d="M1.25 8v2.5M14.75 8v2.5" />
    </>,
    p,
  );

/** An error: a filled alert triangle, always with its text beside it. */
export const IconAlert = (p: Props) =>
  svg(
    <>
      <path d="M8 1.75 15 14H1z" fill="currentColor" stroke="none" />
      <path d="M8 6v3.75" stroke="var(--bg, #fff)" stroke-width="1.7" />
      <circle cx="8" cy="11.9" r="0.95" fill="var(--bg, #fff)" stroke="none" />
    </>,
    p,
  );

/** A person: the reader's own messages. */
export const IconPerson = (p: Props) =>
  svg(
    <>
      <circle cx="8" cy="4.75" r="3" fill="currentColor" stroke="none" />
      <path d="M2.25 15c0-3.3 2.6-5.25 5.75-5.25s5.75 1.95 5.75 5.25z" fill="currentColor" stroke="none" />
    </>,
    p,
  );
