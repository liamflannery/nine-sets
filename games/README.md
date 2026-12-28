# Save Point

Private game diary. Lives at `/nine-sets/games/` on GitHub Pages, next to Nine Sets and Fuel.

## Connect the Google Sheet and Steam (one time)

1. Open the "Save Point log" Google Sheet, then Extensions > Apps Script. Paste in `sheet-sync.gs` and save.
2. Get a Steam key at https://steamcommunity.com/dev/apikey. In Apps Script, open Project settings > Script properties and add `STEAM_KEY` (the key) and `STEAM_ID` (your 17-digit SteamID64).
3. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Copy the address.
4. In the app: Set up > Google Sheet, paste the address, Connect. If no playtime arrives, set Steam > Privacy settings > Game details to Public.

The address works like a password: anyone with it can read and change the log, so it is not saved in this repo.

## Sheet tabs

- **Quick add**: type a game's name in column A (note, status and who added it are optional). The app looks it up on Steam and adds it to Want to play next time it opens. Claude adds games here too.
- **Games**, **Diary**: full copies kept by the app. A new phone restores from them.
