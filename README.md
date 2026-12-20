# Talk to Tinu

A hands-free voice mode for TinyPal's parenting assistant, Tinu. You pick what's happening ("Meltdown when the TV goes off"), say your child's name and age, then talk. Tinu answers out loud, one short step at a time, and stops the moment you start speaking.

It also times every reply, from when you stop talking to Tinu's first sound, and plots the results so two voice setups can be compared on real numbers.

This is a concept I built for TinyPal's Design Engineer (AI + Voice) role. It is not an official TinyPal product.

**Live demo:** _add your Vercel link_  
**Scripted preview** (no mic or key needed): _your Vercel link_ + `/?preview=1`

## Run it locally

You need Node 20 or newer and a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). No card is needed for the free tier.

```bash
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev
```

Open http://localhost:3000 in Chrome or Edge. The browser asks for the microphone the first time.

## Deploy it for free

1. Push this folder to a public GitHub repo.
2. On [vercel.com](https://vercel.com), choose **Add New → Project**, import the repo and keep the defaults.
3. Under **Environment Variables**, add `GEMINI_API_KEY`, and `NEXT_PUBLIC_REPO_URL` set to the repo's URL.
4. Deploy. The Hobby plan is free for personal projects.

The API key never reaches the browser. `/api/token` swaps it for a single-use token that expires within a minute if unused, with the model, voice and prompt locked in.

## The two setups

**Realtime.** Mic audio streams to Gemini Live as 16 kHz PCM over a WebSocket, and Tinu's voice streams back as 24 kHz PCM. Gemini decides when you've finished talking. When you talk over Tinu, Gemini sends `interrupted`, and the app drops the queued audio straight away.

**Pipeline.** The usual first build. The browser's speech recognition turns your words into text, Gemini Flash writes a reply, and the browser's speech synthesis reads it out from the first complete sentence on. It can't hear you while it speaks, so it has a Stop button.

Realtime also has a setting for how long Gemini waits in silence before ending your turn: its default (about 800 ms), 500 ms or 300 ms. Shorter waits answer faster but risk cutting off a parent who pauses mid-thought.

## How the timing works

A reply's latency is the gap between **the moment you stopped making sound** and **the moment Tinu's first audio plays**.

- *You stopped* is measured in the browser from the mic level. An audio worklet reports loudness every 32 ms, and a noise floor that adapts to the room decides what counts as speech. Your turn ends at the last loud frame, followed by 260 ms of quiet.
- *Tinu started* is the exact scheduled play time of the first audio chunk (realtime), or the speech synthesis `start` event (pipeline).
- The pipeline also records each hand-off: speech-to-text final result, first full sentence from the model, voice start.
- Greetings aren't timed, because nobody spoke first.

Timings are saved in your browser only. **Download CSV** exports them.

## My results

_Run at least 10 replies per setup on the same network, then fill this in from the CSV. Don't estimate._

| Setup | Replies | Median | Slowest 10% | Network |
|---|---|---|---|---|
| Pipeline | | | | |
| Realtime, default wait | | | | |
| Realtime, 500 ms wait | | | | |

## Design decisions

- **No button to hold.** Parents use this mid-meltdown, often holding a child. Tinu listens continuously.
- **Interruptions are normal.** Tinu stops mid-word, and the transcript marks where you cut in.
- **One step, then quiet.** The prompt caps replies at about 40 spoken words with one action, often the exact words to say.
- **Night light.** After 9 pm the screen turns a dim indigo, and Tinu is the only bright thing on it.
- **Safety limits.** No diagnoses, no medicine names or doses. Anything dangerous gets "call 112" (or the local number) and coaching stops.
- **Consent before the mic.** One short screen says what's sent to Google and what's kept.
- **Readable when tired.** Body text is Atkinson Hyperlegible, a typeface designed for legibility.

## Left out to ship it

Accounts and saved history, real TinyPal goal content, a mode for children to talk to Tinu, languages beyond what Gemini handles on its own, and server-side analytics. The rate limit is per server instance, so it slows abuse but isn't a hard cap.

## Code map

| Path | What it does |
|---|---|
| `src/app/api/token/route.ts` | Makes single-use Gemini Live tokens with the config locked in |
| `src/app/api/chat/route.ts` | Streams Gemini Flash text for the pipeline |
| `src/lib/prompt.ts` | Tinu's spoken-style system prompt and safety limits |
| `src/lib/engines/realtime.ts` | Live session, interruption handling, latency timing |
| `src/lib/engines/pipeline.ts` | Browser speech-to-text, sentence streaming and browser voice |
| `src/lib/audio/` | Mic capture worklet, speech-end clock, gapless 24 kHz player |
| `src/components/TinuBlob.tsx` | Tinu's face, drawn as an SVG spline each frame |
| `src/components/LatencyChart.tsx` | Dot plot, pipeline breakdown, table view |

## How this was built

_Fill this in honestly: what an AI tool wrote, what you changed, and what you tested yourself. Reviewers asked for this specifically._

- First version written with Claude (Anthropic) from my brief, using Gemini Live's current docs.
- What I changed after reviewing and testing:
  - _…_
- What I tested myself: _browsers, devices, network_
