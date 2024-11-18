# GitLab Workflow

The GitLab Workflow extension integrates GitLab into Visual Studio Code. After you [set up the extension](#setup), you can:

- [**View GitLab issues and merge requests**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#view-issues-and-merge-requests).
  View issues, comments, merge requests, and changed files in the VS Code sidebar,
  or build a [custom search](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/custom_queries.html)
  to meet your needs.
- [**Create and review merge requests**](#merge-request-reviews).
- [**View security findings in your current branch**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#view-security-findings)
- [**Test your GitLab CI/CD configuration**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/cicd.html#test-gitlab-cicd-configuration) locally.
- [**Manage your pipelines**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/cicd.html). View your pipeline status and open the related merge request. Use advanced pipeline actions to create, retry, or cancel a pipeline.
- [**View the job output**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/cicd.html#view-cicd-job-output). View the output of a running or finished job in an editor tab.
- [**Manage snippets**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#create-a-snippet). Create and insert snippets, and create [snippet patches](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#create-a-patch-file).
- [**Browse a GitLab repository directly**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/remote_urls.html#browse-a-repository-in-read-only-mode)
  in Visual Studio Code without cloning it.
- [**Auto-complete GitLab CI/CD variables**](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/cicd.html#cicd-variable-autocompletion) in your `.gitlab-ci.yml` pipeline file, and any file beginning with `.gitlab-ci` and ending with `.yml` or `.yaml`, like `.gitlab-ci.production.yml`.

If you face an issue, check out our [troubleshooting page](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/troubleshooting.html) and if it's not listed, please [report it](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/blob/main/CONTRIBUTING.md#reporting-issues).

## Minimum supported version

- GitLab versions 16.1 and later. While many extension features might work with earlier versions, they are unsupported.
- [GitLab Duo Code Suggestions](#code-suggestions) requires both:
  1. GitLab version 16.8 or later.
  1. VS Code 1.82.0 or later.
- [Security Findings](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#view-security-findings) requires GitLab Workflow version 3.74.0 or later, and GitLab Ultimate.

To find your GitLab version, visit `/help` (like `https://gitlab.com/help`).

## Features

_These features require you to set up your access token. See the [Setup](#setup) section for instructions._

### Code Suggestions

Write code more efficiently by using generative AI to suggest code while you're developing. To learn more about this feature, see the
[Code Suggestions documentation](https://docs.gitlab.com/ee/user/project/repository/code_suggestions/index.html). With Code Suggestions, you get:

- Code Completion, which suggests completions for the current line you are typing. These suggestions usually have low latency.
- Code Generation, which generates code based on a natural-language code comment block. Responses for code generation are streamed in VS Code to quickly begin giving results.

Code Suggestions is a generative artificial intelligence (AI) model. GitLab selects the best-in-class large-language models for specific tasks. We use [Google Vertex AI Code Models](https://cloud.google.com/vertex-ai/generative-ai/docs/code/code-models-overview) and [Anthropic Claude](https://www.anthropic.com/claude) for Code Suggestions.

No new additional data is collected to enable this feature. Private non-public GitLab customer data is not used as training data.
Learn more about [Code Suggestion data usage](https://docs.gitlab.com/ee/user/project/repository/code_suggestions/#code-suggestions-data-usage).

#### Code Suggestions status icons

Use the status bar icon to see if code suggestions are enabled:

| Status   | Icon                                                                    |
| -------- | ----------------------------------------------------------------------- |
| Enabled  | ![enabled icon](src/assets/icons/gitlab-code-suggestions-enabled.svg)   |
| Disabled | ![disabled icon](src/assets/icons/gitlab-code-suggestions-disabled.svg) |
| Loading  | ![loading icon](src/assets/icons/gitlab-code-suggestions-loading.svg)   |
| Error    | ![error icon](src/assets/icons/gitlab-code-suggestions-error.svg)       |

#### Set up Code Suggestions

To set up Code Suggestions:

1. Ensure your GitLab instance and organization
   [meets all the requirements](https://docs.gitlab.com/ee/user/project/repository/code_suggestions/#use-code-suggestions)
   to use Code Suggestions.
1. [Set up this extension](#setup) and connect it to your instance.
1. To verify Code Suggestions are working properly, open a file that uses an
   [officially supported language](https://docs.gitlab.com/ee/user/project/repository/code_suggestions/supported_extensions.html#supported-languages).
   In the status bar, find the tanuki icon. The enabled icon (![enabled icon](src/assets/icons/gitlab-code-suggestions-enabled.svg)) shows that Code Suggestions are enabled. For the full set of icons and their meanings, see [Code Suggestions status icons](#code-suggestions-status-icons).

To add more languages to Code Suggestions:

1. Find your desired language in the list of
   [language identifiers](https://code.visualstudio.com/docs/languages/identifiers#_known-language-identifiers)
   for VS Code. You need the **Identifier** for a later step.
1. In VS Code, open the extension settings for **GitLab Workflow**:
   1. On the top bar, go to **Code > Settings > Extensions**.
   1. Search for **GitLab Workflow** in the list, and select the gear icon.
   1. Select **Extension Settings**.
   1. In your **User** settings, find
      **GitLab › Ai Assisted Code Suggestions: Additional Languages** and select **Add Item**.
1. In **Item**, add the language identifier, and select **OK**.

#### Accepting code suggestions

To accept suggestions, use the following keyboard shortcuts:

- To accept the entire suggestion, press <kbd>Tab</kbd>.
- To accept the suggestion word-by-word, press <kbd>Command</kbd> + <kbd>→</kbd> (right arrow).

You can also accept a single line using the context menu:

- To accept the suggestion line-by-line, select **Accept Line**.
  - ![accept line](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/43d38aaeb939ebc475625d6cb3fc23c68073892a/docs/assets/cs-accept-line.png)

You can assign different keyboard shortcuts for **Accept Inline Suggestion**, **Accept Next Word Of Inline Suggestion**, or **Accept Next Line Of Inline Suggestion**:

1. Run the `Preferences: Open Keyboard Shortcuts` command.
1. Find the shortcut you want to edit, and select the **Change keybinding** (pencil) icon.
1. Enter your preferred keyboard shortcut, then press <kbd>Enter</kbd>.
   - ![accept code suggestions - keyboard setting](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/43d38aaeb939ebc475625d6cb3fc23c68073892a/docs/assets/cs-accept-keyboard-settings.png)

#### Use Code Generation

To use Code Generation:

1. Add a comment to a supported file type.
1. In the comment, use natural language to describe the code you want to build.
1. Press <kbd>Enter</kbd> to start generating code.

![Demo of Code Generation in use](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/058288b8fe5d7252248ad8e4783fe59af73aab7f/docs/assets/streaming.gif)

You can [disable the streaming function](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/troubleshooting.html#disable-streaming-of-code-generation-results), if needed.

### Browse issues, review MRs

See your issues, MRs (including changed files) and other [custom search results](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/custom_queries.html) on a dedicated panel in the VS Code sidebar. [Read more](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#view-issues-and-merge-requests)

## Setup

This extension requires you to create a GitLab personal access token, and assign it to the extension:

1. [Install the extension](https://marketplace.visualstudio.com/items?itemName=GitLab.gitlab-workflow) from the Visual Studio Marketplace and enable it. If you use an unofficial version of VS Code, install the extension from the [Open VSX Registry](https://open-vsx.org/extension/GitLab/gitlab-workflow).
1. To sign in to your GitLab instance, run the command **GitLab: Authenticate**.
   1. Open Visual Studio Code, then open the command palette by pressing <kbd>Command</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>.
   1. In the command palette, search for **GitLab: Authenticate** and press <kbd>Enter<kbd>.
   1. Select your GitLab instance URL from the offered options, or enter one manually.
      - When manually adding an instance to **URL to GitLab instance**, paste the full URL to your
        GitLab instance, including the `http://` or `https://`. Press <kbd>Enter</kbd> to confirm.
   1. For GitLab.com, you can use the OAuth authentication method.
   1. If you don't use OAuth, use a Personal Access Token to log in.
      - If you have an existing personal access token with `api` scope, select **Enter an existing token** to enter it.
      - If you don't, select **Create a token first**, and the extension opens the PAT settings page for you.
        If this method fails, follow the instructions [in the GitLab documentation](https://docs.gitlab.com/ee/user/profile/personal_access_tokens.html#create-a-personal-access-token).
   1. Copy the token. _For security reasons, this value is never displayed again, so you must copy this value now._
   1. Paste in your GitLab personal access token and press <kbd>Enter</kbd>. The token is not displayed, nor is it accessible to others.

The extension automatically matches your Git repository remote URL with the GitLab instance URL you specified for your token. If you have multiple accounts or projects, you can choose the one you want to use. See [Account management](#account-management) for more details.

The extension is ready to use. If your project has a pipeline for the last commit, and a merge request from your current branch, information about both is displayed in the Visual Studio Code status bar.

### Set token with environment variables

If you often delete your VS Code storage (such as in Gitpod containers) you can create environment variables before starting VS Code. If you set the token in an environment variable you don't have to set the personal access token every time you delete your VS Code storage.

- `GITLAB_WORKFLOW_INSTANCE_URL`: GitLab instance URL (e.g. `https://gitlab.com`).
- `GITLAB_WORKFLOW_TOKEN`: personal access token, which you created [during setup](#setup).

The token configured in an environment variable is overridden if you configure a token for the same GitLab instance in the extension.

### Commands and extension settings

For a full list of GitLab commands you can run from the VS Code Command Palette, see:

- [Command Palette commands](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/settings.html#command-palette-commands).
- [Extension settings you can configure](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/settings.html#extension-settings).

## Features in-depth

### Issue and Merge Request details and comments in VS Code

![Issues in Visual Studio Code](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/d0589878829338b64657e592f3451f1dace41cdf/docs/assets/issues-in-vscode.png)

GitLab Workflow allows you to view issue details and comments right in the VS Code. Click an issue link from the VS Code sidebar to open a new tab with the issue details. You can also comment on the issue from VS Code.

You can use [GitLab Slash Commands](https://docs.gitlab.com/ee/user/project/integrations/gitlab_slack_application.html#slash-commands) to perform actions directly from VS Code. For example, to assign an issue to `@fatihacet`, simply add a comment `/assign @fatihacet` inside VS Code.

#### Merge Request Reviews

GitLab Workflow enables you to review merge requests directly inside the editor:

![Animated gif showing how to review a merge request](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/d0589878829338b64657e592f3451f1dace41cdf/docs/assets/diff-comments.gif)

1. In VS Code, on the left-hand sidebar, go to **Issues and Merge Requests**.
1. Select the appropriate merge request filter to view a list of merge requests.
1. Expand a relevant merge request to view the description and files changed.
1. Select a file to open it, and view the diff.

From the diff, you can:

- Review and create discussions.
- Resolve and unresolve these discussions.
- Delete and edit individual comments.

### Compare with default branch

You can see changes on GitLab by comparing your branch with the repository's default branch.

![_compare-with-master.gif](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/d0589878829338b64657e592f3451f1dace41cdf/docs/assets/compare-with-master.gif)

### Open active file

This command allows you to see active file on GitLab. Extension sends active line number and selected text block to GitLab UI so you can see them highlighted.

![_open_active_file.gif](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/d0589878829338b64657e592f3451f1dace41cdf/docs/assets/open_active_file.gif)

### Clone GitLab projects

This extension integrates with the built-in Git Extension and allows you to search for and clone projects from GitLab (command `Git: Clone`).

- You can search for projects on each GitLab instance for which you [added an access-token](#setup).
- Only projects where you are a **member of** are displayed.
- You can clone with SSH or HTTPS
- With HTTPS, your access token is used to clone the repository, fetch commits, and push commits. Access tokens are used this way for all GitLab projects that are cloned manually with HTTPS, then opened in VS Code.

![Demonstration of cloning a project from GitLab.com](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/d0589878829338b64657e592f3451f1dace41cdf/docs/assets/git-clone.gif)

> **NOTE:** Using the access-token for cloning with HTTPS does not work with VS Code version 1.53.x (See [discussion](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/merge_requests/172#note_513068345))

### Browse a repository without cloning

See [Browse a repository in read-only mode](https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/remote_urls.html#browse-a-repository-in-read-only-mode) in the GitLab documentation.

## Account management

In the extension, you can switch between multiple GitLab accounts. For example, you can add a personal account and work account for `gitlab.com`, and another account for a self-managed instance like `gitlab.gnome.org`.

### How the account and project are selected

To determine which account to use, the extension uses your `git remote` URL. However, sometimes multiple accounts and projects exist. In this case, the extension asks you to select a project and account. For example:

- If you have a single remote URL `git@gitlab.com:gitlab-org/gitlab-vscode-extension.git`, but two accounts for `gitlab.com` (like `@Alice` and `@Bob`).
- If you have a single GitLab account (for example `@Alice`), but you have multiple remotes, like:
  - `origin`: `git@gitlab.com:gitlab-org/gitlab-vscode-extension.git`
  - `personal-fork`: `git@gitlab.com:viktomas/gitlab-vscode-extension.git`

In these cases, the extension needs your input to decide which GitLab project (represented by `git remote` URL) and account it should use.

#### Change the selected project and account

In the GitLab Workflow panel, a **(multiple projects)** label indicates you must choose an account.

![multiple accounts](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/e89c4cb42847263500e923b0aabf238c92062565/docs/assets/multiple-accounts.png)

1. Click the label to select a project-account combination

   ![select project-account combination](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/e89c4cb42847263500e923b0aabf238c92062565/docs/assets/select-project-account.png)

   The list **Issues and Merge requests** list is populated.

   ![issues and MRs](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/e89c4cb42847263500e923b0aabf238c92062565/docs/assets/issues-and-mrs.png)

1. To change your choice, right-click the project label and select **Clear selected project**.

   ![clear selected project](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/raw/e89c4cb42847263500e923b0aabf238c92062565/docs/assets/clear-selected-project.png)

## Roadmap

To learn more about this project's team, processes, and plans, see
the [Create:Editor Extensions Group](https://handbook.gitlab.com/handbook/engineering/development/dev/create/editor-extensions/)
page in the GitLab handbook.

For a list of all open issues in this project, see the
[issues page](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/)
for this project.

---

## Contribution

This extension is open source and [hosted on GitLab](https://gitlab.com/gitlab-org/gitlab-vscode-extension). Contributions are more than welcome. Feel free to fork and add new features or submit bug reports. See [CONTRIBUTING](CONTRIBUTING.md) for more information.

[A list of the great people](https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/blob/main/CONTRIBUTORS.md) who contributed this project, and made it even more awesome, is available. Thank you all! 🎉
