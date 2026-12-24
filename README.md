# ObsidianFeed

A local, explainable photo recommendation engine for one viewer. It runs on the Python 3.10+ standard library, stores feedback in SQLite and serves the UI on loopback. The catalog contains 96 photos, 22 fictional channels and 11 topics. The dark theme and photo filters work offline. Influencers and celebrities appear in editorial features from fictional channels. Each portrait links to its source and license. No Instagram login, tracking scripts, API keys, database server or package installation is needed.

## Windows

**Updating an existing installation** — Stop the server with Ctrl+C. Extract the ZIP and copy the contents of the extracted `obsidianfeed` folder into `C:\github\obsidianfeed`, replacing matching app files. Keep the existing `data` folder to preserve your preferences and saved posts. Double-click `run.cmd`.

**First installation**

1. Extract the entire ZIP. Double-click `install.cmd` in the extracted project folder.
2. It copies the app to `C:\github\obsidianfeed` and opens [the feed](http://127.0.0.1:8765/). It refuses to replace existing files. If you already extracted directly to that location, use `run.cmd`.
3. Keep the terminal open. Press Ctrl+C to stop. Start again with `C:\github\obsidianfeed\run.cmd`.

If Python is missing, install [Python 3.10 or later](https://www.python.org/downloads/windows/) and enable its launcher or add Python to PATH. The app can also run directly from the extracted folder without installation.

```powershell
cd C:\github\obsidianfeed
py -3 server.py --open
```

On Linux or macOS, run `python3 server.py --open` in this directory. Use `--port 9000` if 8765 is busy. The service binds to 127.0.0.1. Keep it local. There is a single profile shared by local browser tabs and no account authentication.

## Try the model

- Start with **For you**. Note the suggestions under **Up next**. Like or save two posts about an interest. On a phone, scroll down to see the updated recommendations.
- Open **Why this post?** to inspect the current point contributions. The on-screen card stays in place while later posts change. Home restores the latest model order. Refresh introduces a new shuffle seed.
- Filter topics, browse **Explore**, search by name, tag or channel, and follow channels. Saved and Liked are local collections. The photo opens at full size.
- Skip moves a post down and gives negative feedback. Hide removes it until you restore it in the profile. Hiding also removes the post from the visible saved collection without erasing its saved flag.
- **Tune feed** boosts specific topics and sets discovery. Higher discovery reduces the weight of familiar topics and favours variety. Use the profile button to inspect learned interests or reset all feedback.

## Ranking

1. **Content filtering.** Each post has a normalized sparse vector of inverse-frequency weighted tags plus topic and channel features. Cosine similarity transfers feedback to related items.
2. **Collaborative filtering.** A reproducible simulation of 360 viewers supplies a binary item-by-viewer matrix. Cosine similarity between columns of the viewer-by-item matrix estimates co-interest. These are synthetic interactions, never Instagram data.
3. **Personalization.** Saves add 3.5, likes 2.4, skips −1.8, hides −3.5 and an uninterrupted eight-second view adds 0.35 once. Feedback decays by half per 40 more recent active feedback entries. Following boosts a channel directly and its topic. User-selected topics receive an extra boost.
4. **Ranking.** Score every visible candidate using signed affinities, simulated freshness, editorial score, seen penalties and discovery. Then greedily rerank to penalize similar recent items and repeated channels. The displayed points are a ranking heuristic, not click probabilities. The cold start uses editorial scores and simulated ages.
5. **Local state.** SQLite stores active feedback, follows, preferences and shuffle seed in `data/feed.sqlite3`. Photos, font, icons and code are all local. No external account or private data is read. Ages are fixed demo values. The prototype uses photos only and scores the entire small catalog. For a large service, replace exhaustive scoring with indexed candidate retrieval and use real consented feedback for evaluation.

## Run checks

```sh
python -m unittest discover -s tests -v
python evaluate.py
```

The preference check excludes the first two posts for each topic and counts other same-topic posts in the top ten. Mean across the 11 topics is 0.455 without history, 4.182 after two likes and 0 after two skips. This checks directional behaviour in the bundled catalog. It does not measure prediction accuracy for real users.

## API

`GET /api/feed` returns post metadata, signal explanations, topic interests and ranked IDs. `POST /api/action` accepts JSON and returns the updated feed. Example bodies follow.

```json
{"action":"like","id":"Nature0","enabled":true}
```

```json
{"action":"tune","boosts":["Food","Design"],"discovery":50}
```

Other per-post actions are `save`, `follow`, `hide`, `skip` and `view`. Set enabled to false to withdraw an action. The `shuffle` and `reset` actions need no other fields. Reset erases all profile choices. The catalog and local assets are trusted application files.

## Credits

[Photo credits and licenses for Unsplash and Wikimedia Commons](licenses/photos.md) · [Plus Jakarta Sans](licenses/PlusJakartaSans.txt) · [Lucide icons](licenses/Lucide.txt). ObsidianFeed is an independent project and has no connection to Meta.
