# Silt

Keeps track of monthly expenses. It runs on your own computer, with no account and no internet after the first start. It can also run online, behind a password.

## Start it on your computer

Double-click `start.bat`. The first time, it installs and builds what it needs. Then it opens http://localhost:4600.

Keep the black window open while you use Silt. Close it to stop.

You need [Node.js](https://nodejs.org) 22.13 or newer.

To look around with made-up numbers, run `npm run demo` and open http://localhost:4601. Nothing you do there is saved.

## Put it online

The online copy runs on [Vercel](https://vercel.com) and keeps its data in a hosted SQLite database at [Turso](https://turso.tech). It has its own data: entries added online don't show up in the copy on your computer, or the other way round.

1. Import this repository in Vercel. The settings are in `vercel.json`.
2. In the project's Storage tab, add a Turso Cloud database in Mumbai, next to where the site runs. It adds `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` by itself.
3. Under Settings, Environment Variables, add `SILT_PASSWORD` with at least 12 characters.
4. Redeploy.

Until all three are set, the site answers nothing. Changing the password signs every device out. After that, each push to `main` updates the site.

## Where your data is

On your computer, everything is in the `data` folder. Git ignores that folder, so it never ends up in a repository.

| File | What it is |
| --- | --- |
| `data/silt.db` | Every entry, category and budget |
| `data/backups/` | A copy from each day Silt was used, for the last 14 of those days |
| `data/starting-plan.json` | The budget Silt started with. Only read on the very first start |

**To go back to a copy:** stop Silt, delete `silt.db`, `silt.db-wal` and `silt.db-shm` from `data`, copy a file out of `data/backups` into `data`, and rename it to `silt.db`.

**To move to another computer:** copy the whole folder, without `node_modules` and `dist`.

## Good to know

- `N` adds an expense from any page. `/` jumps to search.
- On the Entries page, click a bar or a category to narrow the list to it. A year opens into months, and a month into days.
- A budget change counts from the month you are looking at onward. Earlier months keep the plan they had.
- "Paste a list" on the Budget page reads a budget the way it arrives in a message, and shows what it understood before saving.
- Month, Entries and Year each have an Excel download. The totals in those files are real formulas.
- A deleted expense can be undone from the message that appears. A deleted category can't be, but its entries move to a category you choose.

## Changing the code

`npm run dev` starts Silt at http://localhost:4600 and reloads as you edit. It uses your real data. To work on a copy, set `SILT_DATA` to another folder first.

`npm test` runs the tests and `npm run typecheck` checks the types. After a change, `start.bat` builds again by itself.

| Folder | What is in it |
| --- | --- |
| `server` | The database, the API, signing in and the Excel files. `sqlite.ts` is the file on your computer, `hosted.ts` the online database |
| `pack-for-vercel.mjs` | Lays the built app out for Vercel |
| `shared` | Dates, the budget-text reader and the types both sides use |
| `src/pages`, `src/components` | The interface |
| `src/jar` | The glass jar: one WebGL shader and the code that moves it |
| `src/styles` | Colours, glass and layout. Start with `index.css` |

## Credits

| Part | From | Licence |
| --- | --- | --- |
| Rolling digits | [NumberFlow](https://github.com/barvian/number-flow) | MIT |
| Dock that rises toward the pointer | Adapted from Magnetic Dock at [Kosh UI](https://koshui.dev) | MIT |
| Light along the edge of the glass | Adapted from Border Glow at [React Bits](https://reactbits.dev) | MIT with Commons Clause |
| Chart and table patterns | Studied at [Klar](https://klar.run) | MIT |
| Typeface | [Geologica](https://fonts.google.com/specimen/Geologica) | OFL 1.1 |

The jar, its shader, the charts and the powder textures were made for Silt.
