# Supplied source review

Sources received in `all_srcs/` (excluded from Git):

- `CS234AI_ADLDCO_ LAB MANUAL 2025-2026.pdf`: 53 PDF pages.
- `givone text book.pdf`: 727 PDF pages, extractable text with OCR errors.

The manual's PDF page 11 lists all twelve experiments. PDF page 50 (printed page 47) specifies a 4-bit CPU, eight registers, 16-bit instructions, Harvard/multiple-bus architecture, 1,024 ROM locations and 256 RAM locations. Its program-counter requirement separately mentions 256 code locations. Preserve these as distinct configuration values pending faculty clarification.

The six explicitly required operations are MOV, ADD, SUB, AND, XOR and NOT. A sample uses OR despite its omission from that list. Keep OR as a separately enabled extension pending confirmation. The sample's RØ spelling needs normalization to R0 before tests are authored.

The filename and internal academic-year labels differ. Retain source identity without assuming a single academic year.

Givone's contents supports reading references for adders (5.1), comparators (5.3), decoders (5.4), encoders (5.5), multiplexers (5.6), and latches (6.2). Use bibliographic pointers only; do not publish the PDF or copied exercises.

The user supplied the faculty channel handle @drkbadarinath4636. Automated browser access failed during this review, so the canonical channel ID is unverified. Videos must enter a faculty review queue, not publish automatically.
