# My Agent

My Agent is an optional Workspace app for scoped DeepSeek tasks on Windows. Sign in to Workspace and open My Agent to install the pinned native Codex runtime. This is an explicit first-use action. The runtime comes directly from the official Codex release, and the app verifies both the archive and its contents.

The dashboard uses MyAccounts. The Workspace owner can manage the Windows worker and save their own DeepSeek API key. To authorize a provider change, run the installed MyAgent executable with `authorize-provider --data <Workspace private data folder>/myagent` as the same Windows runtime account and enter its short-lived code in the dashboard.

The worker is scoped to this app's private data. Signing out of the dashboard or Workspace only signs out the web session. Stopping the managed My Agent service stops its process tree. After an enabled worker restarts with the Workspace service, it verifies the runtime again before accepting a task. Local task content is sent only after owner consent. To share a file with a task, place an intended text-file copy in the displayed project folder.

Existing standalone My Agent data is kept separate. Managed import, official ChatGPT mobile pairing and general shell access require further acceptance. See the [My Agent source and compatibility guide](https://github.com/oneworkspacestudio/deepseek-codex).
