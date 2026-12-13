# Asikon Bilingual Course Resource Catalog

This directory is the GitHub-hosted metadata source for Asikon learning resources.

## Current scope
- 89 canonical courses mapped from all 123 legacy course slugs in the Course Catalog v2 handoff.
- Each canonical course has separate `bn` and `en` resource arrays; merged arrays are deduplicated by URL within each language.
- Empty arrays mean research is not complete; they are not evidence that no resources exist.
- Free and paid resources are both supported. The website must filter by learner language and Free-only preference.

## Resource record schema
```json
{
  "id": "stable-resource-id",
  "title": "Resource title",
  "url": "https://...",
  "type": "website|video|short|pdf|book|document|notes|practice|quiz|tool|software|documentation|project",
  "language": "bn|en",
  "level": "beginner|intermediate|advanced|all",
  "access": "free|freemium|paid|unknown",
  "price_amount": 12.50,
  "price_currency": "USD",
  "price_note": "Listed price; null when not confirmed",
  "quality_score": 1,
  "topic": "course topic",
  "roadmap_order": 1,
  "role": "core|supplementary|practice|reference",
  "license_note": "required for downloadable files",
  "verified_at": "YYYY-MM-DD",
  "status": "candidate|verified|rejected"
}
```

## Rules
1. Never invent a Bangla equivalent. If a suitable Bangla resource is unavailable, leave the Bangla array empty and record a research note.
2. Mark a link `verified` only after opening it and checking language, topic fit, access/cost and current availability.
3. For downloadable PDFs/books, only upload files that are public domain, openly licensed, or explicitly permitted for redistribution. Otherwise store the original URL only.
4. YouTube, Shorts/Reels and websites are linked to their original host; do not copy or re-upload third-party media.
5. Free resources must not carry a price. Paid resources may carry a numeric price and ISO currency; record a human-readable note when the exact price is not confirmed.
6. Do not show paid resources when the learner has selected Free Only.
7. Quality scores are editorial assessments, not public star ratings.

## Files
- `catalog/index.json`: complete course manifest and language-separated resource arrays.
