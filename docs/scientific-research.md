# Scientific research mode

Adds a fifth, veterinarian-only research specialist to the existing support endpoint/UI. The four original support specialties remain available. This is research education and evidence-appraisal assistance, not medical decision support.

## Methodology
Curated original instructions adapted from K-Dense Inc.'s [Scientific Agent Skills](https://github.com/K-Dense-AI/scientific-agent-skills) (the reviewed skill headers declare MIT licenses). Reviewed 2026-12-19. No third-party scripts, API keys or runtime dependencies have been added.

- [literature-review](https://github.com/K-Dense-AI/scientific-agent-skills/blob/main/skills/literature-review/SKILL.md) — blob 5178dce6419cee412155e7b9dd523d5b2ef703f5
- [scientific-critical-thinking](https://github.com/K-Dense-AI/scientific-agent-skills/blob/main/skills/scientific-critical-thinking/SKILL.md) — blob 2a2fc151b5b13e4e11ece7410f21a14d5b25e30d
- [hypothesis-generation](https://github.com/K-Dense-AI/scientific-agent-skills/blob/main/skills/hypothesis-generation/SKILL.md) — blob cac00e1e0980402f14722af084e9305fdf965a57
- [statistical-analysis](https://github.com/K-Dense-AI/scientific-agent-skills/blob/main/skills/statistical-analysis/SKILL.md) — blob 4ea7453a12e63f0dbc31d7a47ed41fe3ff4c4c1a
- [citation-management](https://github.com/K-Dense-AI/scientific-agent-skills/blob/main/skills/citation-management/SKILL.md) — blob b63b589d4d423969a63e032e62c2b74969147c1c
- [scientific-writing](https://github.com/K-Dense-AI/scientific-agent-skills/blob/main/skills/scientific-writing/SKILL.md) — blob 446993fcd4716ae54ab74bc2a91e3bc5af5235c7

## Security and boundaries
- Existing authenticated support API, role check before model call, existing request validation/rate limiting/provider configuration.
- No automatic claims of evidence retrieval, no access to clinic or patient records, no new third-party services. User submissions still pass to configured OpenAI support provider (store:false); this is not a guarantee of zero retention. Do not submit identifiable records or secrets.
- Vetted links to PubMed and WSAVA for manual verification. No direct automated search. A source submitted by a user is not independently verified.
- No patient-specific diagnosis, prescribing or autonomous treatment decisions. Existing human emergency referral applies.
- General research only; generated outputs need a human veterinarian's review. No change to billing, telemedicine or production deployments.

## Verification
Run npm run test:support and npm run build. In a staging environment, confirm that logged-in veterinarians see the specialist and can request generic research help with configured provider credentials; check direct POST with a non-veterinarian returns HTTP 403, all four legacy roles still work, prompt injection is refused, and an emergency query is redirected. Do not use real patient data. The unit tests verify registration, validation, role helper and instruction boundaries; model behavior needs distinct clinical and security review.
