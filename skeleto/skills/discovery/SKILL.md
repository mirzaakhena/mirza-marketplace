---
name: discovery
description: The front stage before Skeleto. Use it when the user starts a new application, or a large new part, from a user story, shows screenshots as hints, or asks to be interviewed, to have the business areas classified (Core, Supporting, Generic), to have a draft and a prototype made, or to have an entity and use case proposal prepared for review. This skill works in conversation with the owner; once the proposal is approved, the work continues with the skeleto skill, or with the naive skill when the application's CLAUDE.md says that its backend is written the naive way.
---

# Discovery (the front stage)

This skill guides the conversation with the owner from a user story to a **proposal approved by the owner**. The rules are not written here: they all live in [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md), numbered `DEV-1` to `DEV-6`, `DEV-16` to `DEV-18`, and `DEV-25` to `DEV-31`; the only one outside that file is the draft rule, `DEV-20`, in [docs/proses/pengembangan.md](docs/proses/pengembangan.md). Both are written in Indonesian. Read them first; if this skill and those documents differ, the documents apply.

This skill talks with the owner, so it runs in a conversation session, not in the background. The owner decides; you only propose (DEV-4).

## Order of work

1. **Story.** Ask the owner to tell what is being built, who uses it, and how it works (DEV-1).
2. **Interview.** Ask in business language until the business areas can be named; do not design before that. Note nouns and verbs as candidates, not yet official. Screenshots are accepted as hints; then dig for the use cases behind them (DEV-1, DEV-2). Terms whose meaning lives only in the owner's head are asked about and recorded per DEV-6.
3. **Classification.** Propose Core, Supporting or Generic for every area **with its reason**, then wait for the owner's answer; the answer is the classification (DEV-3, DEV-4).
4. **Text draft.** Write the result as a temporary plaintext draft, not a living document (DEV-20).
5. **Fate of the prototype code.** Before writing the prototype, ask the owner, in plain words: will this prototype code be carried on into the real application, or is it only an example to throw away once it has been studied? Explain what each answer leads to: if it is carried on, the prototype is built in a stricter shape so its sample data can later be pulled out in one go. Record the owner's answer, with name and date, in `CLAUDE.md` at the root of the application repository (DEV-25). If that `CLAUDE.md` already holds the answer, do not ask again.
6. **Prototype.** Build the prototype in a language and framework that suit the owner, in the application repository, with the minimal DEV-16 constraints: data through a dummy repository and one method per use case; that dummy may run business logic, and the logic present at the saturation point is the agreed rule. The prototype's screens may have their own logic and check simple input (CTL-7); the business process being imitated is run by the dummy repository (in a carried-on prototype: decided in the rules files it calls), because in the finished application it belongs to the backend (CTL-8). Explore it with the owner, update the draft, repeat (DEV-2, DEV-16). If the answer in step 5 was to carry it on, build it in the shape of the section "A prototype carried on into the application" below from the first file on. A carried-on prototype also follows the skill `frontend` (FE-1 to FE-10), which also says how much of it to prove and how to cut the first stage.
7. **Saturation point.** Make sure every screen and every action on it, including those without a screen, has been agreed; the owner is the one who declares it (DEV-18).
8. **Inference agent.** Call the `modeler` agent ([agents/modeler.md](../../agents/modeler.md)) to infer entities and use cases from the prototype code. Tell that agent the answer of step 5: if the prototype is carried on, it also records every rule the dummy runs in the skeleton, for the owner to confirm (DEV-29).
9. **Proposal to the owner.** Take the proposal to the owner; to examine it, build the static viewer pages with `skeleto-explorer build <dir> <out>`. Run `skeleto-explorer check <dir>` before handing over.
10. **Hand over.** Once the owner approves, continue with the skill `skeleto`.

Go back to an earlier step whenever the prototype opens a gap in the draft. Do not write Skeleto application code before the saturation point.

## What is handed over

The proposal consists of three things, and only those (see the section "Yang diserahkan ke tahap berikutnya" in [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md)):

- **code skeletons** for entities and use cases: JSON markers, `Planned` on use cases not built yet, and label ids from `agt label-id` (agent-tickets);
- **an area file** for every area, `src/usecase/<area>/<area>.ts`, comments only: classification, its reason, and the owner's decisions (DEV-5);
- **a REST controller skeleton** for every area that has use cases, `src/controller/<area>.ts`, which already calls its use cases; the open questions of the HTTP boundary sit there as `Gap` labels (DEV-17).

The area files and controllers are in the code, so nothing is archived. The working draft is not handed over.

## Prototype: any language

The skill requires no language or framework. Only the shape is enforced (DEV-16), for example:

```text
Dart:        abstract class OrderRepository { Future<PlaceOrderResponse> placeOrder(PlaceOrderRequest r); }
             class DummyOrderRepository implements OrderRepository { ... }   // serves sample data, may hold business logic
TypeScript:  type OrderRepository = { placeOrder(r: PlaceOrderRequest): Promise<PlaceOrderResponse> };
Python:      class OrderRepository(Protocol): def place_order(self, r: PlaceOrderRequest) -> PlaceOrderResponse: ...
```

One method, one use case. The use case is named by KOM-7 (`<Area><Verb>`) and the method by the habits of its language; the proposal records which method became which use case. Request and Response carry the same content, except the caller identity the controller adds (CTL-9).

## A prototype carried on into the application

Only if the owner answered in step 5 that the prototype code is carried on into the application (DEV-25). Otherwise the shape in the previous section is enough. Build it from the first file on, in any language:

- **Five parts with different fates** (DEV-26): the screen part and the contract part (the repository interface with its data types) stay; the rules part (the business rules the dummy runs, as pure functions) moves to the backend; the dummy part (all sample data and the dummy repository, which only fetches, asks the rules and stores) is deleted later; the API part (which will call the backend) stays. Types, formatters and screen wording are not put in the dummy folder, even when the dummy is the first to need them.
- **One place that chooses the dummy** (DEV-27): screens receive the repository from one assembly point at the start of the frontend application, and screen tests use their own fakes, not the dummy.
- **Import guard** (DEV-28): from the first commit there is a test that turns red when any file other than the assembly point imports from the dummy folder, when a screen, the contract or the API part imports the rules, or when a rules file imports anything but types, contract codes, other rules files and plain helpers without state; show once that it really can turn red.
- **Later on**: every rule the dummy runs is recorded in the backend code at the saturation point, and backend tests start from those records (DEV-29); the finished application has no demo mode, and demos for the client are taken from git tags (DEV-30); integration is done when it takes only deleting the dummy folder and the rules files with their tests and replacing the assembly point, with every test still green (DEV-31). Before that folder may be deleted, the owner must have answered every one of those rule records, including when the answer is "this rule will not be used" (it is still written), and the ones they confirmed must be tested in the backend.

Explain to the owner that only the sample data is thrown away; the flows, the rules and the screen wording are still taken from the prototype.
