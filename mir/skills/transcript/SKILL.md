---
name: transcript
description: Save the transcript of this session to transcripts/<session-name>.md, without the technical parts (zero tokens)
disable-model-invocation: true
model: haiku
---

This command should be handled by the plugin's UserPromptSubmit hook and never reach the model. Reply with one sentence only: the transcript hook is not active, check /hooks. Do nothing else.
