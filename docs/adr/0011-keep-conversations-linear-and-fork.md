---
status: accepted
---

# Keep Conversation History linear and fork instead of branching

6.1 lets a visitor reword a prompt that was already sent and continue a conversation from an earlier response. Conversation History stays a single linear sequence: a Prompt Edit of the latest prompt replaces that prompt and its response in place, while a Prompt Edit of an earlier prompt, or an explicit Fork from a response, copies the messages before that point into a new, independent Conversation History. Nothing that follows the chosen point in the original is ever changed or lost.

## Considered Options

- Store a message tree and switch between versions of a turn, as ChatGPT does. Rejected: the database, the backup format, Model Context, Retry and image Reference Images would all have to resolve an active path, for a feature most conversations never use.
- Keep a linear history and delete everything after an edited prompt. Rejected: it destroys responses that may have cost money, and a confirmation dialog does not make them recoverable.

## Consequences

Editing an earlier prompt adds another conversation to the sidebar. Copied messages get new ids and take additional storage, images included. The Usage Ledger is keyed by conversation, so a Fork starts without any usage and copied responses are never counted twice. Editing the latest prompt discards its previous response immediately, even if the new request then fails. Moving to a message tree later would need a database upgrade and a new backup version.
