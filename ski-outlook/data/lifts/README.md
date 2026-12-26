# Lift inventory and mapped connections

Reviewed 2026-12-26. Offline reference data for P0.1–P0.6. No production imports or requests. **Scoring remains gated.** A mapped route says nothing about today's operation, snow cover, access restrictions, crowds or temporary closures.

## Coverage

| Resort | Inventory | Observed labels | Source IDs | Ride times | Trail IDs | Ski lifts | In | Out | Both | With loop | Loops | Transfers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Stowe | 12 | 12 | 12 | 12 | 43 | 11 | 8 | 8 | 7 | 7 | 9 | 0 |
| Mt. Brighton | 12 | 4 | 0 | 2 | 22 | 12 | 10 | 9 | 9 | 9 | 14 | 0 |
| Tremblant | 15 | 15 | 0 | 14 | 37 | 13 | 10 | 10 | 10 | 10 | 13 | 2 |
| Boyne Mountain | 10 | 10 | 0 | 10 | 26 | 10 | 9 | 10 | 9 | 9 | 13 | 0 |
| **Total** | **49** | **41** | **12** | **38** | **128** | **46** | **37** | **37** | **35** | **35** | **49** | **2** |

In and Out count lifts with at least one verified map edge in that direction. Loops and transfers count paths, excluding eight inferred paths. Inventory includes three transport lifts. Trail IDs cover selected runs and connectors only. No completeness claim for all trails or all exits at any lift.

## Evidence and unresolved work

- **Stowe** uses station associations from the existing stoweMap and the 2025–26 illustration. The additional Liftline cross-check supports the FourRunner descent. Review Lookout, Sunrise and both carpets. Recheck numeric IDs against the next guide payload.
- **Brighton** has a 12-lift resort total, four visible lift labels and eight archive-based matches. A secondary mirror also lists Carpet 6. Keep it unresolved until an unfiltered resort roster confirms it. Rope tows 11–13 lack verified loops. Confirm the archived layout against the current map before operational use. Only Chairs 3 and 4 have supported timing. Mt. Baker's Chair 2 is unrelated.
- **Tremblant** uses the public 15-lift TELUS list. Match names against Vico Map 1711 before binding IDs. Review both Équilibre carpets and Orée. Orée has no confirmed ride time. The map shows future Timber terrain which is outside this inventory.
- **Boyne** includes all ten public lift labels. Alpine's return junction needs confirmation. Check lift IDs from a full ReportPal response. The area labels describe map locations.
- **Provider limitation**. Report labels came from public resort pages. Raw operational payloads were unavailable for end-to-end replay. The existing report worker on the base commit summarizes some sources. No operational feed or worker changed. Missing provider IDs stay null. No wait times, hours, statuses or closure causes are baked into the files.

## Data contract

Use the resort key plus the local lift ID or trail key. Preserve IDs when renaming labels. The sources object gives the report and map, optional secondary evidence and rating references. Each spec links to its lift catalog entry. Ride durations are nominal seconds, never measured queues. Boyne dimensions prefer the resort's feet converted to nearest metre. Other numeric lift fields use the linked catalog. Unknown numeric values and unresolved ratings are null. verifiedAt is the review date.

Provider match values distinguish an existing ID crosswalk, a public label and a map-only match. Compare only explicit names and aliases after Unicode, case and whitespace normalization. Never identify a lift by array position or by its display abbreviation.

- outgoing starts at the unload station. incoming ends at the loading area. An empty array means no documented link.
- verified means traced on the cited map at that map's resolution and vintage. Inferred means a junction, approach or connection needs confirmation. Archive geometry does not establish current access.
- joins record directed transitions between named trail segments. routes are reviewed sequences from one lift's top to the same or another lift's base. No reverse paths or arbitrary combinations are implied. A verified route requires both endpoints and every transition verified. The highest segment grade sets the route grade.
- Before scoring, reconcile every segment with current provider trail identities and fresh open status, confirm unrestricted access, and check both lifts. Never assume a run returns to the same lift solely because it appears in both lists.

## Reproduce

From ski-outlook with Node 18 or newer, run `node tests/validate-lifts.js`. It audits references and reachability, prints coverage and runs negative tests. For a new local snapshot, run `node tests/validate-lifts.js brighton snapshot.json` using a JSON array of objects with name and optional numeric id. It reports unmatched, missing and conflicting labels and exits nonzero on discrepancies. An ID can only be compared where a crosswalk exists.

For full structural checks, validate the four documents against data/lift-schema.json with a Draft 2020-12 validator. Example with Python jsonschema installed in the test environment only

```python
import json, pathlib, jsonschema
schema = json.loads(pathlib.Path("data/lift-schema.json").read_text())
for file in pathlib.Path("data/lifts").glob("*.json"):
    jsonschema.validate(json.loads(file.read_text()), schema, format_checker=jsonschema.FormatChecker())
```
