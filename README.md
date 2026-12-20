# Hackathon Details Extractor

A small Node.js app that extracts consistent hackathon details from pasted text or a webpage link. It uses the Gemini API; your key stays on the server.

## Run it

Requires Node.js 18 or newer.

```sh
export GEMINI_API_KEY="your_google_ai_studio_key_here"
node server.js
```

Then open [http://localhost:3000](http://localhost:3000). Get a key in [Google AI Studio](https://aistudio.google.com/app/apikey). Use a project that has Free tier access and do not set up billing if you want to avoid charges. Free access and quotas depend on Google's current eligibility and model limits; requests can fail when a quota is unavailable or exhausted. The default model is `gemini-3.5-flash-lite`, called via Google's Interactions API with `store: false`. You can optionally set `GEMINI_MODEL` or `PORT`.

## Deploy on Vercel

The repository includes a Vercel Node.js Function at `api/extract.js`. Import the GitHub repository in Vercel, then add `GEMINI_API_KEY` under the project’s Environment Variables. Optionally add `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`). Redeploy after adding environment variables. Do not commit `.env` or expose the API key in the browser.

The extractor returns name, overview, themes, eligibility, team size, mode/location, organizers, prizes, dates, registration link, and other notes. It marks details missing from the source as “Not specified”. Some sites block server-side page reading; paste their description if a link cannot be read.
