# Project skills

The `.agents` submodule points to the shared organization repository [gumi-conqueror/agent-skills](https://github.com/gumi-conqueror/agent-skills). The initial pin matches the reference checkout at `a2838517af21171350ffbcbb54d90e8a441880e7`.

Run `git submodule update --init --recursive` after cloning or switching to a commit that changes the pin. Each upstream skill uses its recorded commit. Application builds do not require the skill files.

Read the [skill catalog](../.agents/skills/README.md) for task entry points and companion skills. Keep project constraints in `AGENTS.md`. Update upstream pins in the shared package before advancing this repository's `.agents` reference. Do not modify upstream files locally.

Lint, formatting and application builds exclude the skill package. Its licenses and notices remain in the submodule.
