# YouTrack Issue Templates App

A YouTrack app for issue templates per project: create issues from a template with one click, open them prefilled in the native issue form, save existing issues as templates and create recurring issues on a schedule, for example on the first day of every month.

---

<div>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/youtrack-certified-partner-white.svg">
    <img src="docs/images/youtrack-certified-partner-black.svg" alt="YouTrack Certified Partner" align="middle">
  </picture>
  <img src="docs/images/spacer.png" width="40" height="1" alt="" align="middle">
  <img src="docs/images/youtrack-honored-app-creator.png" alt="Honored YouTrack App Creator" height="120" align="middle">
</div>

## YouTrack Apps, TeamCity Plugins & more

### J&J Ideenschmiede GmbH - Your Partner for JetBrains Solutions

We are **YouTrack Certified** and **TeamCity Certified** developers, specializing in custom solutions for JetBrains products.

👉🏼 Visit our [website](https://www.jj-ideenschmiede.de) to learn more about our services.

---

## Features

The App adds a "Templates" tab to every project it is attached to. Templates belong to the project and are shared by everyone who can create issues in it. Access is controlled by the YouTrack permissions of the project, there is no own user management.

- Templates with summary, description, custom fields and tags, edited in a form that looks like the YouTrack issue form
- "Create issue" creates the issue directly from the template
- "Open in issue form" creates a draft from the template and opens it in the native YouTrack issue form, so the issue can be adjusted before it is submitted
- "Save as Template" in the issue options menu turns an existing issue into a template
- Recurring issues: daily, weekly on selected weekdays, monthly on a day of the month or the last day, or yearly, each with an interval (e.g. every 2 weeks), a start and end date and a time of day
- Optional: reopen the same issue every time instead of creating a new one, for chores like watering the plants
- Optional: skip a recurring issue while the last issue from the same template is still unresolved, so issues don't pile up
- Pause and resume a recurring schedule from the list of templates or the editor, without losing its settings
- Placeholders for the date of the issue in summary and description, e.g. `Invoice run {prevMonthName} {prevMonthYear}`, inserted from a menu next to the summary
- Date fields relative to the creation date, e.g. a due date 5 days after creation
- Preview of the next issue with rendered Markdown and replaced placeholders
- Version history per template with the last 10 saved versions, who saved them and a way to restore an earlier version
- E-mail notification to the creator of a template when a recurring issue could not be created
- Required fields of the project are detected: dates default to the creation day, other missing values open the template in the issue form instead
- MCP tools for AI assistants: list and read the templates of a project, create an issue from a template and create, change or delete templates
- Issues and template versions that an AI assistant created are marked as `ai-assisted`
- User interface in English and German, based on the user's YouTrack language, in the light and dark theme of YouTrack

## Requirements

- YouTrack 2026.2 or later

## Installation

1. Download the latest release from the JetBrains Marketplace
2. Go to the YouTrack Administration area
3. Navigate to Apps
4. Click "Upload app zip"
5. Select the downloaded zip file
6. Attach the app to the projects that should use templates, in the project settings under "Apps"

## Access

The app only uses the permissions of the project.

| Action | Who |
| --- | --- |
| See the "Templates" tab and create issues from templates | Users with the permission `Create Issue` in the project |
| Create, edit, copy, delete and schedule templates, "Save as Template" | Users with the permission `Update Project` in the project (project administrators) |

The app checks the permissions on the server for every request, the visibility of the tab is only a convenience. The only setting of the app is the [reporter of recurring issues](#recurring-issues).

> [!IMPORTANT]
> Everyone with the permission `Create Issue` in the project can read all templates of the project, including their descriptions. In helpdesk projects, this can include reporters. Don't put internal information into templates of projects in which external users can create issues.

## Templates

A template contains the summary, the description, values for custom fields and tags of the new issue. Fields without a value get the default value of the project when the issue is created. A project can have up to 200 templates, each with up to 50 fields and 20 tags.

The description is written in Markdown, the same format that YouTrack uses to store descriptions. Mentions such as `@jane.doe` and issue IDs such as `DEMO-12` are kept as text and work as usual in the created issue.

The editor shows who created and last updated a template. Every time a template is saved with a changed summary or description, the app records a version. The version history next to the summary lists the last 10 versions of the summary and the description, highlights the differences to the previous version and loads an earlier one back into the editor. Changes to fields, tags and the schedule are not part of a version.

"Save as Template" copies the summary, the description, the custom fields and the tags of an issue. Date fields and attachments are not copied. Images in the description that point to attachments of the original issue don't work in the new issues.

If the project has required fields without a default value, the app fills required date fields with the creation day. For other required fields without a value in the template, "Create issue" opens the template in the issue form instead, so the missing values can be entered there.

## Recurring issues

Recurring issues are created by an hourly scheduled rule of the app. YouTrack runs scheduled rules only for issues of the projects that the app is attached to, so the app uses the oldest issue of the project as an anchor. The anchor issue is not changed. A project needs at least one issue before recurring templates start; the "Templates" tab shows a warning when that is not the case.

- The rule runs at the start of every hour, so the time of day can be set in full hours.
- The time zone is the one of the person who saved the schedule.
- Recurring issues are created with the person who last saved the schedule as reporter. To use a fixed user instead, for example a service account, select it as `Reporter of recurring issues` in the settings of the app, globally or per project. The app only uses a reporter who is not banned and has the permission `Create Issue` in the project. Otherwise it falls back to the person who last saved the schedule, under the same conditions, and then to the project lead.
- With "Skip while the last issue from this template is still unresolved", no new issue is created as long as the previous one is open. The next issue is created at the next regular time after it is resolved.
- With "Reopen the same issue", the schedule keeps using the issue it created last. When that issue is resolved at the due time, it is reopened: the summary and the fields of the template are applied again, so it returns to the state of the template, date fields move on and placeholders are updated. Without a state in the template, the default state of the project is used. The description, comments and tags of the issue are kept. Project administrators see a "Template" section above the activity stream of every issue. It shows which template the issue belongs to and, for recurring issues, when it was last reopened and when it is due next. While the issue is still unresolved, nothing happens. If the issue was deleted or moved to another project, a new one is created and used from then on.
- A schedule can be paused and resumed with the button in the list of templates or with the status switch in the editor. No issues are created while it is paused, and the settings are kept. Turning the schedule off in the editor removes it and turns the template back into a regular one.
- If YouTrack or the app was disabled for a while, missed occurrences are not created afterwards. The next issue is created at the next regular time.
- The list of templates shows the next and the last issue of every schedule. Errors and fields that could not be set are shown there as well.
- If a recurring issue cannot be created, the creator of the template gets an e-mail notification from YouTrack, so YouTrack needs a configured mail server. If the creator is banned or has no e-mail address, the person who saved the schedule or the project lead is notified instead.

> [!NOTE]
> Always install updates over the existing app. Deleting the app deletes all templates and schedules.

## Placeholders

Placeholders are replaced with the date of the issue: the creation day for issues created by hand, the scheduled day for recurring issues.

| Placeholder | Description | Example for 1 January 2027 |
| --- | --- | --- |
| `{date}` | Date | 2027-01-01 |
| `{day}` | Day | 01 |
| `{month}` | Month | 01 |
| `{monthName}` | Month name | January |
| `{year}` | Year | 2027 |
| `{week}` | Calendar week | 53 |
| `{prevMonth}` | Previous month | 12 |
| `{prevMonthName}` | Previous month name | December |
| `{prevMonthYear}` | Year of the previous month | 2026 |

Month names use the YouTrack language of the person who creates the issue. For recurring issues, this is the language of the person who last saved the schedule.

## MCP Tools

The app provides tools for AI assistants that are connected to YouTrack via the [YouTrack MCP server](https://www.jetbrains.com/help/youtrack/server/model-context-protocol-server.html).

| Tool | Description |
| --- | --- |
| `issue_templates_list` | Lists the templates of a project with their name, summary, tags and recurring schedule. |
| `issue_templates_get` | Returns one template with its description and field values. |
| `issue_templates_create_issue` | Creates an issue from a template, for example "create the invoice run in DEMO". The assistant can pass another summary, description or field values for this issue. |
| `issue_templates_save` | Creates a template or changes an existing one: name, summary, description, field values and tags. Unknown fields, values or tags are rejected. Requires `Update Project`. |
| `issue_templates_delete` | Deletes a template with its schedule and version history. Requires `Update Project`. |

Every tool runs with the permissions of the connected user, who needs `Create Issue` in the project and `Update Project` to save or delete templates. Recurring schedules cannot be set with the tools; a template that is changed with `issue_templates_save` keeps its schedule.

What an assistant does is marked as `ai-assisted`: an issue created with `issue_templates_create_issue` in the _Template_ panel of the issue, and a template saved with `issue_templates_save` in the list of templates, below the summary in the editor and in its version history. `issue_templates_list` and `issue_templates_get` return `aiAssisted` for templates that an assistant changed last.

Placeholders are replaced with today's date. If the project has required fields without a value in the template, the assistant has to pass them, otherwise YouTrack rejects the issue.

### Connecting an AI assistant

JetBrains describes how to connect AI assistants to YouTrack, including authentication with OAuth or a permanent token, in the documentation of the MCP server for [YouTrack Cloud](https://www.jetbrains.com/help/youtrack/cloud/model-context-protocol-server.html) and [YouTrack Server](https://www.jetbrains.com/help/youtrack/server/model-context-protocol-server.html).

For security reasons, YouTrack only offers tools of apps that are listed in the URL of the MCP server. Add the parameter `customToolPackages` to the URL of your YouTrack MCP server:

```
https://youtrack.example.com/mcp?customToolPackages=issue-templates
```

All built-in YouTrack tools keep working with this URL, so you can replace an existing YouTrack connection instead of adding a second one. If you already use tools of other apps, separate the app names with commas, for example `customToolPackages=other-app,issue-templates`.

**Claude (claude.ai and Claude Desktop):** Open Settings, then Connectors, remove an existing YouTrack connector and add a custom connector with the URL above. Sign in to YouTrack when you are asked to.

**Claude Code:** Create a [permanent token](https://www.jetbrains.com/help/youtrack/server/manage-permanent-token.html) in YouTrack and run:

```
claude mcp add --transport http youtrack "https://youtrack.example.com/mcp?customToolPackages=issue-templates" --header "Authorization: Bearer <token>"
```

**Cursor, VS Code and other clients:** Add the server to the MCP configuration of the client, for example in `mcp.json`:

```json
{
  "mcpServers": {
    "youtrack": {
      "url": "https://youtrack.example.com/mcp?customToolPackages=issue-templates",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

After the app is installed or updated, disconnect and reconnect the assistant, otherwise it doesn't see new tools.

## Development

> [!NOTE]
> You need to have Node.js and npm installed to install, build, and pack the app.

You can clone this repository and build the app locally. Make sure you have Node.js and npm installed. Install the dependencies and build the app using:

```bash
npm install
```

After that, you can run the following command to build the app:

```bash
npm run build
```

`npm run build` type-checks the widgets, bundles them into `dist` and validates the app package. The unit tests for the schedule calculation and the placeholders run with:

```bash
npm test
```

If you want to pack the app for distribution, you can use:

```bash
npm run pack
```

## Help & Support

If you have any questions or need support, feel free to reach out to us via [e-mail](mailto:support@jj-ideenschmiede.de) or visit our [website](https://www.jj-ideenschmiede.de).
