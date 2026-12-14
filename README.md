# ExCheck

CloudTAK plugin for ExCheck execution checklists. It lists the checklists and templates of the user's channels, lets users work through a checklist, and starts new ones, so that CloudTAK, ATAK and WinTAK work on the same checklists through the TAK Server.

## What it does

* **Checklists** menu entry with two lists. *Active* shows each checklist with its progress, how many tasks are overdue and the Data Sync it is linked to. *Templates* shows the templates, with a Start button.
* **A checklist** shows its progress, a filter (all, open, overdue, done), the tasks under their phase headings and who completed each one and when. A large round button ticks a task or reopens it. A task opens for its notes and for the columns the template makes editable (a list column is a choice). The checklist is read again shortly after the TAK Server announces a change in it, and also every 20 seconds while it is open and when the page comes back to the front, because an announcement that is missed is not repeated. The progress on the Active list follows the same announcements.
* **Due times.** A task shows when it is due and how long is left, or how long ago it was due, and is overdue once that has passed. The time comes from an absolute `dueDTG`, or from a column of the type *Time after the start* (RelativeTime) whose value is read as a time after the start of the checklist: `00:30`, `T+00:30`, `1:05`, `01:30:15`, `30m`, `2h` or `1h30m`. How ATAK and WinTAK write these values has not been checked, so a value that is not one of these forms is shown as text and sets no due time.
* **Data Sync.** The Data Sync a checklist is linked to is a button that opens it. When you are not subscribed to it, its page opens and offers to subscribe.
* **Saving is careful.** The TAK Server keeps the whole task as sent and the last write wins. Before it saves, the plugin reads the task and sends nothing if someone else changed it since it was loaded. It shows the task as it is now and says so. When the TAK Server answers a save with 404, the task is read again: if it holds the change, the change is kept and a notice says the TAK Server answered with an error after saving, which is what it does when it cannot notify a Data Sync the checklist is linked to.
* **Start** a checklist from a template, with a name and a description, in one or more channels (the channels the template was stored in are ticked to begin with, and follow the template you choose until you tick your own), and optionally in a Data Sync you are subscribed to and an Event. The channels offered are the ones you are subscribed to and can write to, as when a Data Sync is created. Only people in those channels see the checklist, in CloudTAK, ATAK and WinTAK. The ExCheck API cannot start a checklist in chosen channels, so it is started in all of yours and narrowed straight away, and stopped again when that fails. Its owner can change the channels later (Channels in the menu of the checklist). Checked on a TAK Server 5.9: a task that someone saves is stored with that person's own channels, not the checklist's. So with several channels, people who are only in one of them do not see a task that someone in only another one ticked. Checklists started before this, or in ATAK or WinTAK, are in all of their creator's channels. Templates have a channel choice too (see below).
* **Checklists tab** on the page of a Data Sync you are subscribed to: the checklists linked to it with their progress, a Start checklist button that starts one in this Data Sync, and Link existing, which links a checklist that is in no Data Sync or in another one. The tab follows the TAK Server's announcements like the other pages.
* **Event Board.** A **Checklists** tab on the page of an Event lists the checklists the Event links to with their progress, starts a checklist and links it to the Event, links an existing one and unlinks one. The link is kept in the metadata of the Event, under the key `excheck` (`{ "excheck": { "checklists": [uid] } }`), where it shows with the other metadata of the Event. A card of the board with linked checklists shows their progress added up, the number overdue and when the progress was read. The tab only lets a user who may change the Event link and unlink.
* **Gate on a column of the Event Board.** The editor of a column has a Checklists setting: Events move to the column only when their checklists are complete. When someone moves an Event there from the board or the list, CloudTAK reads its checklists from the TAK Server and, if some tasks are open, refuses the move with the checklists, how many tasks are open and overdue, and which, and a button that opens the checklist in a dialog over it (the list is read again when the dialog is closed). An Event with no checklist moves freely, and so does one whose checklist was stopped. A checklist that cannot be read refuses the move, because it is not known to be complete. The gate is made by CloudTAK only: ATAK, WinTAK and the API do not check it.
* **Data Sync** (in the menu of a checklist): link the checklist to a Data Sync, which then lists it and tells its subscribers when a task changes, or unlink it. A checklist is linked to one Data Sync at a time, so linking it to another moves it.
* **Template channels.** The template editor and the upload of a CSV ask for the channels that can see the template: the ones you are subscribed to and can write to. The ExCheck API cannot do that, so such a template is stored with the TAK Server's file upload and added to the list of templates, which allows only letters, digits, spaces and some punctuation in its name and description (an apostrophe or a semicolon is refused, and the editor says so). The TAK Server does not say which channels a file is in, so CloudTAK keeps the channels it stored a template in: the list of templates shows them, and editing a template begins with them. A template made in ATAK or WinTAK, or before CloudTAK kept them, shows "not known" and editing it asks again. The CSV upload asks for channels too: the TAK Server reads the CSV in all of your channels first and the template is moved into the chosen ones straight after.
* **Event Board.** Checklists do not appear on an Event by themselves: an Event shows the checklists that are linked to it. Link one when you start it (the Start dialog has an Event choice), from the menu of the checklist (Event Board), or on the Event: its Details have a Checklists section, next to the Data Syncs, with buttons to start a checklist and to link an existing one, and the same list is on the Checklists tab, which shows how many it has. A checklist shows the Events it is on, in the list and on its page, and says "Not on an Event" when it is on none (which a checklist started in ATAK or WinTAK is until someone links it). The list of checklists puts the ones with the most overdue tasks first and can be narrowed to the overdue ones and to the ones that are on no Event. Stopping a checklist takes it off its Events. A checklist whose channels do not include all the channels of its Event (people in them see the Event and not the checklist) is marked on the Event, in the choice of Events, and in the Start dialog, which ticks the channels of the Event it is started for. A linked checklist shows its progress on the card of the Event, in the board and in the list, and an Event Column can hold back an Event until its checklists are complete. The board page runs the plugin through `board.ts`, which adds only these parts. On the board page a checklist of an Event opens in a wide dialog over the Event, with its tasks, ticking and the editing of a task's values and notes, as on its page in the app (both draw the same part). The dialog has a link to the page in the app, which has the menu: channels, Data Sync, Event, the downloads and Stop. Tasks cannot be added to a checklist that is running, as the TAK Server does not list them.
* **Template editor** (the New Template button, or Edit on a template): name and describe the template, add, rename, retype, reorder and remove columns (a list column has its choices), and add, move and delete tasks and phases. It saves a new template, and when it edits one it can replace the original. A checklist that is running keeps the tasks it started with, so tasks and phases are added in a template, not in a running checklist: the TAK Server stores a task added to a running checklist but does not list it.

  On a desktop (a wide window with a mouse) the editor opens as a large window over the list, with the tabs Details, Columns, Tasks and Preview. The Tasks tab is a grid: Enter moves to the cell below and adds a task at the end, cells copied from a spreadsheet can be pasted into it, and a task or phase can be duplicated, moved or deleted. The Preview tab shows the tasks as they look when the checklist runs. Closing the window with unsaved changes asks first. Nothing is kept in the browser as a draft. On a phone or tablet the editor is a page, as before. The list of channels has a filter when there are more than eight.
* **Upload a template** from a CSV file. Row 1 holds the column names and row 2 the format of each column (`type=ShortString|width=300|editable=false`). Every row after that is a task, and a task row that starts with `break=true` is a heading. A column named Notes becomes the task's notes. A sample, a cordon and evacuation checklist with three phases, is in [docs/samples/cordon-and-evacuation.csv](docs/samples/cordon-and-evacuation.csv).
* **Download** a record of a checklist as CSV (every column, then status, who completed it, when, the due time and the notes), or a template CSV that can be uploaded again.
* **Stop** a checklist. The TAK Server deletes the checklist and its tasks and keeps no archive, so the dialog offers the record first.

## Plan

The plan and what is not built yet are in TAK-NZ/CloudTAK#319.

## Requirements

The [TAK-NZ CloudTAK fork](https://github.com/TAK-NZ/CloudTAK) with the ExCheck relay (`/api/marti/excheck`) and its plugin extension points (tabs on a Data Sync and on an Event, rows on the cards of the Event Board, rules for Event Board columns), and a TAK Server that answers `/Marti/api/excheck` on its API port. The plugin has no artwork and adds no dependency to the app. Times are shown by the app's formatter (`api.time`), in the time zone and on the clock of the user's settings, when the app has it, and in the device's own way when it does not.

## Install

The plugin is compiled into the CloudTAK web bundle when the CloudTAK image is built. List its URL in the `webPlugins` setting of the CDK context (several plugins can be separated by commas or spaces):

```json
"webPlugins": "https://github.com/TAK-NZ/cloudtak-plugin-excheck.git"
```

The build clones the default branch (`main`) with `--depth 1`. A change to this repository alone does not change the image hash, so re-run the image build with `force_rebuild` or change a file under `api/` or `app/`. Users then choose **Settings → Refresh App**, because the service worker caches the old app.

A link straight to a checklist (`/menu/excheck/<uid>`) opens only once the app has started, so open Checklists from the menu first.

## Development

Put a clone, or a symlink to one, at `app/plugins/cloudtak-plugin-excheck` inside a CloudTAK checkout of the fork (the folder is git-ignored by CloudTAK). The name must be `cloudtak-plugin-excheck`. The app's own ESLint, `vue-tsc` and Vitest apply:

```bash
npm run lint
npm run check   # vue-tsc for the whole app
npm run test
```

With a symlink, Vitest needs `resolve.preserveSymlinks`, which a real clone does not. `lib/host.ts` is the only file that imports the app's own code, apart from the menu template and list item the pages use.

## Licence

GNU Affero General Public License v3.0 only. See [LICENSE](LICENSE). This project is not affiliated with the TAK Product Center; see [NOTICE](NOTICE).
