# Workouts

A workout tracker for the iPhone Home Screen. It logs lifting, cardio, bodyweight training and body weight, shows progress and records for every exercise, switches between kg and lb on any screen, and works with no signal.

Everything you log stays on your phone. There is no account and no server, so make a backup now and then: **Workout → Settings → Back Up**.

## Put it on your iPhone

1. Open <https://ulashyshyk.github.io/workout-tracker/> in Safari.
2. Tap the page menu in the address bar, then **Share**.
3. Tap **Add to Home Screen**, leave **Open as Web App** on, and tap **Add**.

## Work on it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` makes the finished app in `dist`. Every push to `main` is tested, built and published to GitHub Pages.

| Folder | What's in it |
|---|---|
| `src/model` | Exercises, units, records, charts and backups, with no interface code |
| `src/store` | What is saved on the phone |
| `src/ui` | Shared pieces: rows, sheets, charts, the number pad |
| `src/screens` | The screens |
| `sw.js` | Keeps the app on the phone so it opens offline |
