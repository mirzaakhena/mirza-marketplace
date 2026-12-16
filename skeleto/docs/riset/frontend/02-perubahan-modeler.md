# Draft: perubahan untuk `skeleto/agents/modeler.md`

Teks untuk disisipkan (bahasa Inggris, mengikuti keputusan bahasa untuk agent). Belum diterapkan.

## Add to Method

- **Refusals.** For every use case, collect every business refusal reachable through the backend interface and declare it as `<UseCase>Refusal`: kind, code, field, fill, in check order, with evidence. Follow the call through every layer (door, keeper, rule, shared helpers such as paging). A code that exists in code or in the wording table but cannot be reached through the interface is not declared; name it in the report.
- **Data behind sentences.** When the dummy answers a ready-made sentence or label, list every variable interpolated in it. Each must be a Response field or derivable from one.
- **Stored state.** For every `@State`, the entity carries the state as a field, or the report shows how each member is derived. Check: no two members may have identical stored data.
- **Operations without a method.** After the interface, sweep for writes that happen inside reads, timers, settle/refresh routines and other areas' operations. Each gets a use case with certainty `from dummy logic`.
- **Freshness.** Search for subscriptions, event buses and reactive stores the screens rely on. For each command, name the reads that go stale. If the backend has no equivalent yet, write a Gap; cover both the actor's own screen and other people's.
- **Callers.** For every read, list all actors that call it, including view-as, preview and read-only modes, before fixing the actor.
- **Consumers in other areas.** List fields of this area that other areas' screens display (lists, home, reports, badges). Cover them with a use case or a Gap.
- **Identity.** The caller's own id comes from the session and is never read from query or body, not even provisionally.

## Change

- Add a third certainty: `from dummy logic` (no interface method and no screen, but read from code).
- State the label form explicitly: `// Gap <id>: <question>`. Run `agt labels src` before handing over; zero MALFORMED. (Both runs first wrote `// TechDebt <id>:` copied from the Skeleto examples, which also need fixing.)
- Before writing a Gap, try to answer it from the prototype code. If the code answers it, it is a Recommendation to confirm.
- Group dummy-rule Recommendations: one label per business rule a person would confirm in one answer, not one per branch. (One run produced 39 Recommendations for one small area.)

## Conflicts in the Skeleto docs that need the owner

1. `BusinessError` has no `code`, `field`, `fill`, so declared refusals cannot be thrown or sent. UC-18 says JSDoc + `BusinessError` is enough.
2. DEV-16 (use case named after the method) conflicts with KOM-7 (`<Area><Verb>`).
3. CTL-2 (repeat every screen check in the controller) would reject an empty reason before the use case can answer `withdrawal_reason_missing`.
4. ENT-14 `@Ref` when the referenced entity belongs to an area not modeled yet.
5. A `Decision` already recorded in prototype code is demoted to a Recommendation, so the owner is asked again.
