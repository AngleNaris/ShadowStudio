# ShadowStudio Canonical JSON v1

> Lifecycle: `PRE_FREEZE`
>
> Canonicalization version: `1`
>
> Work package: M0A-09

This candidate specification defines the bytes used for Tier-1 integrity
digests and plan approval hashes. It does not mark Gate D as passed.

## Input domain

- Input must be a JSON value.
- Strings and object keys are normalized to Unicode NFC.
- `undefined`, functions, symbols, bigint values, sparse array slots,
  non-finite numbers, non-plain objects, and duplicate keys created by NFC
  normalization are rejected.
- Integers outside the JavaScript safe-integer range are rejected. Values that
  require larger integer precision must use decimal strings in the contract.

## Serialization

- Output encoding is UTF-8 without BOM.
- No insignificant whitespace is emitted.
- Object keys are sorted by normalized UTF-16 code-unit order.
- Array order is preserved and remains semantically significant.
- `null` is emitted as `null`. Missing properties remain absent and are not
  filled with defaults.
- Strings use JSON escaping after NFC normalization.
- Boolean values use `true` and `false`.
- Negative zero is emitted as `0`.
- Other finite numbers use the ECMAScript `JSON.stringify` shortest
  round-trip binary64 representation.
- Timestamps are contract strings and must already use the schema-defined
  RFC 3339 representation. Canonicalization does not reinterpret time zones.

## Digest

1. Canonicalize the JSON value.
2. Encode the canonical string as UTF-8 without BOM.
3. Compute SHA-256 over those exact bytes.
4. Encode the lowercase hexadecimal digest as `sha256:<64 hex characters>`.

The vectors in `vectors/core-vectors.json` are executable acceptance data.
Future Rust, TypeScript, Python, and UXP generators must produce identical
canonical strings and digests before Gate D can pass.
