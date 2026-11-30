---
layout: home

hero:
  name: Dialecte cli
  text: The lot engine and the lookups
  tagline: For packages of the Dialecte family and apps built on a dialecte, by hand or from an agent.
  image:
    src: /logo-reversed.svg
    alt: Dialecte
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: The lot engine
      link: /guide/lot-engine
    - theme: alt
      text: Commands
      link: /commands/

features:
  - title: One answer per command
    details: Each command has its help and its page, and every command shares one line of exit codes.
  - title: A lot is a sequence of refusals
    details: From the brief to the merge, the steps of a lot are refusals the cli holds, whichever agent drives it.
  - title: Any agent harness
    details: An agent runs the same commands a person does; the skills it reads ship with each package.
---

These pages document the cli's main branch: the command pages are written from main's command map.

## How it fits the ecosystem

| Package             | Bin               | Audience                                                                                          | Phase    |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------- | -------- |
| `@dialecte/create`  | `create-dialecte` | new-dialect authors                                                                               | scaffold |
| **`@dialecte/cli`** | **`dialecte`**    | **packages of the Dialecte family and apps built on a dialecte, by hand, from an agent or in CI** | **dev**  |
| `@dialecte/core`    | `dialecte-xmlfmt` | libraries                                                                                         | runtime  |
| `@dialecte/scl`     | none              | libraries                                                                                         | runtime  |
