# Security Summary

**Reviewed Files**: 12 (`server.ts`, `src/server/resqAgents.ts`, `src/server/externalApis.ts`, `src/server/hazardApis.ts`, `src/shared/validation.ts`, `src/services/api.ts`, `src/App.tsx`, `src/pages/EvidenceVaultPage.tsx`, `src/pages/InfrastructureImpactPage.tsx`, `src/pages/ScenarioLabPage.tsx`, `src/pages/ReportsPage.tsx`, `package.json`)
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Agent Input Validation & Prompt Safety | `server.ts`, `src/server/resqAgents.ts` | 179, 25 | `POST /api/resq/agents` passed client-supplied strings and unbounded arrays straight into the Gemini prompt and allowed Gemini generation even when `sufficientEvidence` was false. | High | Fixed | Added `validateAndSanitizeAgentsInput` (bounds arrays, clamps scores 0–100, strips angle brackets/whitespace) and short-circuited Gemini when `sufficientEvidence === false`. |
| Security Headers & Error Normalization | `server.ts` | 35–190 | Express exposed `x-powered-by`, lacked protective HTTP headers, accepted 2 MB JSON bodies, and passed raw `err.message` strings on 502 responses. | Medium | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`, tightened JSON body limit to `512kb`, and added `safeUpstreamError()`. |
| Unbounded Caches & Missing Deduplication | `src/server/externalApis.ts`, `src/server/hazardApis.ts` | 58, 23 | Overpass/OSRM/Geocoding caches lacked in-flight deduplication and maximum size caps, risking redundant upstream bursts and unbounded memory growth. | Medium | Fixed | Added bounded `cachedDedupe` (`MAX_CACHE_ENTRIES` FIFO eviction + concurrent promise sharing) across all external API clients. |
| Query Parameter Sanitization | `server.ts` | 66, 138 | Query parameters `name`, `label`, and `radius` were forwarded without length/range clamping. | Low | Fixed | Applied `sanitizePlainText` (`120` chars) to `name`/`label` and clamped `radius` strictly to `500–15000` meters. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `src/server/resqAgents.ts` | `GEMINI_API_KEY` is read exclusively server-side via `process.env.GEMINI_API_KEY` and never bundled into `src/` client code. |
| Coordinate & Query Validation | `src/shared/validation.ts`, `server.ts` | All lat/lon query params and search strings pass finite range checks (`validateCoordinates`, `validateSearchQuery`) returning HTTP 400 on invalid input. |
| Safe Rendering | `src/pages/*`, `src/components/LeafletMap.tsx` | React JSX bindings and Leaflet DOM text helpers (`createElement`/`textContent`) prevent raw HTML script execution. |
| Dependency Audit | `package.json`, `bun.lock` | `bun audit` verified `0` known vulnerabilities across 318 packages; unused `motion` dependency removed. |

---

## PoC Verification

### Agent Endpoint Validation & Insufficient-Evidence Guardrail

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded/Unsanitized AI Agent Payload & Missing-Evidence Bypass |
| Impact | High |
| Affected File | `server.ts:179`, `src/server/resqAgents.ts:25,358` |
| Test Scenario | `POST /api/resq/agents` with `<script>alert(1)</script>` inside zone names, `compositeScore: 999`, and `verification.sufficientEvidence: false` |

#### How It Was Fixed
Added strict structural validation and sanitization (`validateAndSanitizeAgentsInput`) before invoking either deterministic or Gemini agent synthesis, and added an early return in `runCooperatingAiAgentsWithGemini` when `verification.sufficientEvidence` is `false`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload arrives at `POST /api/resq/agents` (`server.ts:191`) | Enters `validateAndSanitizeAgentsInput(req.body)` |
| 2 | `validateAndSanitizeAgentsInput` (`src/server/resqAgents.ts:25`) checks types, caps arrays, runs `sanitizePlainText` on zone names, and runs `clampScore` (`999 -> 100`) | Untrusted markup stripped & scores bounded |
| 3 | `runCooperatingAiAgentsWithGemini` (`src/server/resqAgents.ts:363`) checks `if (!input.verification.sufficientEvidence) return baseline;` | **Handled Safely** — returns withheld insufficient-evidence report without calling Gemini |

#### Conclusion
**Fix Verified** - Untrusted payload strings cannot inject raw markup or oversized payloads into prompts, and missing-evidence assessments can no longer be overridden by Gemini output.
