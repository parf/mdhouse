# UI/UX Principles

**Every new UI element must earn its place.** Apply these rules when designing,
implementing and reviewing each new element, including additions to existing screens.

## What stays visible

1. **Content first.** Give the document or task the space. Keep controls compact and readable.
2. **Reuse first.** Find the closest existing component. Reuse its behavior, labels, spacing,
   colors and shortcuts. Explain the gap before introducing a new pattern.
3. **Keep it clean.** Keep an element visible only if it helps the user understand the current
   state, take the next action or avoid a mistake.
4. **Say it once.** Omit repeated titles, obvious destinations and empty counters.
   Show the recipient once. Show a selection count beside Send only when positive.
5. **Reveal details on demand.** Put hints in tooltips, explanations behind ⓘ and rare options
   under More. Keep errors, required input and consequences visible at the point of action.
6. **Reveal extra actions in context.** Show row actions on hover and keyboard focus.
   Keep them reachable while focus moves into them. On touch, show them or a visible menu.

## What each signal means

7. **Consistent colors.** Use shared theme colors by meaning. Pair color with a glyph, label
   or position. Preserve the same meaning and readable contrast in both themes.
8. **Consistent glyphs.** Follow the [glyph dictionary](glyphs.md). One glyph, one meaning.
   Give icon-only controls an accessible name and a tooltip on hover and focus.
9. **Visual hierarchy.** Give urgent problems the strongest signal. Dim settled items.
   Give every item awaiting user action a colored left edge. Mark the whole question,
   suggestion or confirmation once. Mark independent tasks individually. Preserve an
   explicit severity color. Otherwise use amber until the user acts.

   | Item | Left edge |
   | --- | --- |
   | 🔴 Critical, open | Red |
   | 🟠 Important | Orange |
   | User action needed, no severity | Amber |
   | ⚪ Minor | Light grey |
   | ✅ Verified fix | Light green |
   | 🔵 Information only, safe to skip | Blue |

   An accepted suggestion can still need a fix. 🟢 means OK and gets no edge.
   An optional action alone needs no edge. Keep chat bubbles and the Ask AI panel plain.
   Render open questions and disagreements as muted red `?` and `!?`.
   Show waiting for an agent in grey.
   Show errors in bright red with an alert triangle and a recovery action.

10. **Clear authorship.** In conversations, put the user's messages on the right with a blue
    background and person icon. Put agent messages on the left with a purple background and
    robot icon. Keep system notices neutral. Use the robot only for AI replies or actions the
    AI took itself. Omit redundant “You” and “AI” labels. Keep author names accessible.

## How actions work

11. **One primary action per form.** Make the default obvious. Clicking it and using its
    shortcut must produce the same result on the same selection.
12. **Keyboard first.** Give frequent actions shortcuts. Show the main shortcut on the button
    and variants in its tooltip. Keep focus visible and tab order predictable.
13. **Short pointer travel.** Group related actions near the input. In mdhouse reply forms,
    attach compact tabs below the field, primary first on the left, Esc at the far right.
    Reserve space for the mic inside the lower-right corner.
14. **Stable layout.** Hover, focus, loading and live updates must preserve reading position,
    caret and click targets. Reserve space before revealing controls.
15. **Safe interaction.** Prevent double submits. Keep drafts and selections on failure.
    Offer retry. Confirm irreversible actions with the target and consequence in plain words.
16. **Responsive by design.** Allow long labels and action rows to wrap. Keep touch targets
    easy to tap even when labels are small. Keep the main action reachable at narrow widths.

## Before approval

- Identify the reused pattern or explain why it falls short.
- Try the main and secondary actions with keyboard, pointer and touch.
- Check desktop and phone layouts in light and dark themes with long content.
- Check applicable empty, loading, error and success states. Verify recovery keeps the draft.
