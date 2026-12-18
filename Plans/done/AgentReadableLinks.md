# Agent-readable document links

## README

Serve source from the ordinary Markdown document URL. Browser navigation opens the mdhouse app. HTTP clients can request `text/markdown`, and curl works with its default headers. Keep the existing root, host, sign-in and Team checks.

## DONE

- [x] ARL.1 Document GET/HEAD serves Markdown on explicit request or to recognized command-line clients and crawlers accepting generic text. HTML links to the raw source.
- Verified exact bytes, missing files, the path jail, cache variation, Basic sign-in and Public exclusions and revocation. Scratch curl and Chrome used the same URL.
- `bun test` 1822 passed. TypeScript clean.
