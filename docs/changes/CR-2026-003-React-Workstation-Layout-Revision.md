# React Client Layout Revision

> Date: 2026-08-14
> Scope: `apps/client/`
> Status: implemented for review

## Intent

The previous client gave the Agent, project tree, source monitor, metadata and asset canvas similar visual weight. The result made the primary organize-and-preview loop difficult to scan and forced too many unrelated controls into one toolbar row.

## Revised structure

- The center remains the primary work surface: source monitor above the asset canvas.
- The right inspector is a separate two-row column. Details align with the source monitor and evidence aligns with the asset canvas.
- The center and inspector share `--top-height`, so horizontal resizing preserves row alignment.
- Agent and project folder panels remain resident and adjustable.
- The asset toolbar is grouped into search/facets, range/sort, view switching and secondary arrange controls.
- The desktop minimum is lowered to the documented 1366x768 verification baseline instead of relying on a 1440px minimum that could crop smaller accepted viewports.

## Preserved boundaries

- The accepted static low-fidelity HTML baseline is not overwritten.
- Freeform, grid, list, multi-canvas, drag-in, selection, zoom, arrange and evidence seeking remain available.
- Search remains in the local asset canvas and natural-language search remains in Agent; no duplicate global search or task center was introduced.
- Mock-only data and existing Adobe/source-file boundaries remain unchanged.

## Verification scope

- TypeScript typecheck and Vite production build.
- Desktop browser checks at 1366x768, 1440x900 and 1920x1080.
- Alignment checks for source monitor/canvas against inspector details/evidence.
- Selection linkage, canvas view changes, Agent send flow and inspector collapse.

## Verification note

The production build and typecheck pass. A first browser attempt used an incorrectly forwarded npm host argument and produced an empty page; the server was stopped and restarted directly through the client Vite script with `--host 127.0.0.1`. The browser pass is being rerun against that corrected server.
