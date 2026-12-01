# Privacy Policy

Last updated: November 30, 2026

This Privacy Policy explains how `oh-my-opencode` / `oh-my-openagent` handle information. Both
names refer to the same OpenCode v2 plugin.

For this policy, "Application" means the published plugin package and the runtime it registers
in an OpenCode host. "Service" means the Application and the project distribution surfaces
together. "We" and "our" refer to the maintainer. "You" refers to a user of the Service.

By using the Service, you accept this Privacy Policy and the accompanying Terms of Service in
[terms-of-service.md](./terms-of-service.md).

## 1. Information we collect

**The plugin collects no telemetry and sends no analytics events.**

It does not create an installation identifier, does not report usage, and does not transmit
your prompts, source files, repository contents, model responses, file paths, hostnames or
credentials to us. There is no analytics SDK in the plugin runtime and no telemetry endpoint
to disable.

### Local state

The plugin writes only what the boulder bridge needs, inside the projects where you invoke it:

- `.omo/boulder.json` — the work registry (plan path, plan name, status, session ids,
  optional worktree path);
- `.omo/plans/` — plan files, written by the planner agent.

Both live in your working tree and stay there. Deleting them removes all plugin state.

### Network access

The plugin itself makes no outbound request. Network access happens through:

- the **built-in MCP servers** you use (`websearch`, `context7`, `grep_app`), which query
  their own services with your own credentials;
- the **OpenCode host** and the **model providers** you configured, for every prompt.

Those requests are governed by the terms of the services involved, not by this plugin.

## 2. Third-party services

The Service interoperates with, but does not proxy:

- **npm** and **GitHub** — package distribution, releases, repository hosting;
- **OpenCode** — the host that loads the plugin;
- **model providers** — whatever you configured in the host;
- **MCP services** — whichever servers you query.

Each has its own terms and privacy practices.

## 3. How we use information

We do not receive user information through the plugin. We use the public distribution surfaces
(npm download counts, GitHub metadata) only in aggregate, to understand adoption.

## 4. Data retention

We hold no user data, so there is nothing to retain or delete on our side. Your local `.omo`
state and your host configuration stay on your machine until you remove them.

## 5. Your choices

You may:

- remove the plugin from the host's `plugins` array;
- delete `.omo/boulder.json` and `.omo/plans/` in any project;
- disable any built-in MCP server in the host configuration;
- stop using the Service at any time.

## 6. Security

We use reasonable measures to protect the systems we control. No method of transmission or
storage is completely secure, and the security of your credentials and repositories is your
responsibility.

## 7. Changes to this policy

Material updates are reflected by revising the date at the top of this document.

## 8. Contact

Questions about this Privacy Policy should be raised through the project repository issue
tracker or the maintainer contact channels published in the repository.
