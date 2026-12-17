# Beacon Dot

Install Beacon Dot from the **Creative & Development** category in One Workspace. Open it from Apps and use your usual MyAccounts sign-in. Each Workspace account has its own conversations, preferences, and connected apps.

Choose a name for your Dot when you open it for the first time. You can rename it in **Preferences**. Open **Tasks** to see work in progress, scheduled reminders and watches, and recent results. Dot checks connected Gmail in the background and posts a short update when it finds a useful result or needs a decision.

Ask Dot to find an email or document, draft a reply, check a bill, or set a reminder. Dot can compare recurring charges and flag price increases and possible overlapping subscriptions using source emails. For public deals and stock watches, configure OpenAI in Preferences. Dot can check an item twice a day for a week and post the first sourced match.

Enable Gmail sending in **Connected apps** or from a draft card. Google asks you to grant sending access for your connected Gmail account. The card shows the sender, recipients, subject and exact text. You can edit the draft, send it from chat, or leave it unsent. A draft can watch for a reply for seven days after sending.

The Workspace owner can open **Preferences → Admin · Shared model providers** to set an OpenAI or DeepSeek key and model ID. Beacon uses DeepSeek by default when a shared key is configured. The owner can choose a different available default, and each user can choose a configured provider for their own chat. The app stores the keys encrypted on the server and displays only their configured status. Removing or rotating a key applies to subsequent provider requests.

By default, connected-app context stays with the local Ollama model. A user can choose to send that context to the selected cloud provider for an individual reply. Background Gmail scans and drafts use Ollama. Configure Google OAuth separately if you want to connect Google apps. The redirect URL ends in `/beacon/api/google/callback`.

The managed app stores its database and private provider settings under the Workspace private Beacon Dot directory and uses Workspace backup and recovery. The previous standalone app and the local simulator keep their separate data and sign-in. The managed app does not start the standalone WSL browser worker.

The bundled Node.js runtime and its license come from [Node.js](https://github.com/nodejs/node/tree/v26.8.2). The package includes the Markdown parser and its license.
