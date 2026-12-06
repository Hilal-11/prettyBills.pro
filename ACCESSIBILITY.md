# Accessibility

PrettyBills should work for everyone who needs to send an invoice or get paid,
including people who use a keyboard, a screen reader, magnification or high
contrast.

## Our commitment

We aim to meet **[WCAG 2.2 level AA](https://www.w3.org/TR/WCAG22/)** across the
app, the public share pages and the generated invoice PDFs. Accessibility is
treated as a bug, not a feature request: if something blocks you, we want to
fix it.

## What we do today

- **Keyboard first.** The command palette (<kbd>Ctrl</kbd> + <kbd>K</kbd>) and
  keyboard shortcuts (<kbd>?</kbd>) reach the main actions; interactive
  elements are focusable with a visible focus ring.
- **Accessible primitives.** UI is built on [Base UI](https://base-ui.com) and
  [shadcn/ui](https://ui.shadcn.com) components, which follow WAI-ARIA patterns
  for menus, dialogs, popovers, tabs and comboboxes.
- **Light and dark themes** with text colours chosen for contrast.
- **Respects reduced motion** preferences for animations.
- **Real text in invoices.** Invoice previews and PDFs use text, not images, so
  amounts and details can be selected, copied and read aloud.

## Supported environments

- Latest two versions of Chrome, Edge, Firefox and Safari on desktop
- Safari on iOS and Chrome on Android
- Screen readers we test with when possible: NVDA (Windows), VoiceOver (macOS / iOS)

## Known limitations

- Line items can be reordered with the keyboard (focus the drag handle, press
  <kbd>Space</kbd>, then the arrow keys), but screen-reader announcements for
  reordering are still basic.
- Some charts on the dashboard convey trends visually; the key figures are
  also shown as text next to them.
- Generated PDFs are not yet fully tagged for screen readers.
- Non-English languages are not available yet.

## Report a barrier

If something in PrettyBills is hard or impossible to use, please
[open an accessibility issue](https://github.com/Hilal-11/prettyBills.pro/issues/new?template=accessibility.yml).
Tell us the page, what you were trying to do, and the browser and assistive
technology you use. We prioritise accessibility issues alongside bugs.

## Contributing

Accessibility improvements are great first contributions. See
[CONTRIBUTING.md](CONTRIBUTING.md) and look for issues labelled
`accessibility`.
