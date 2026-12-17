# Security Policy

## Local-First Privacy Architecture

`newyear.date` executes all file transformations, PDF edits, OCR, image conversions, DuckDB SQL queries, FFmpeg transcodes, encryption, and offline RAG strictly inside the user's browser tab (`0.00 Bytes` uploaded to servers).

## Reporting a Vulnerability

If you discover a security issue (for example: XSS, CSP bypass, worker sandbox escape, or unsafe dependency behavior):

1. Please **do not** open a public GitHub issue with exploit details.
2. Email **hello@newyear.date** or use GitHub Private Vulnerability Reporting on `newyeardotdate/newyear-date`.
3. Include reproduction steps and affected component/file paths.

We aim to acknowledge reports promptly and ship fixes directly to the static edge build.
