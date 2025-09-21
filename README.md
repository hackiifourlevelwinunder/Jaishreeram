# Lottery RNG Demo — Render ready

What this is
- Node.js + Express + Socket.io demo that generates a 0–9 number per minute.
- Emits an **intermediate** value at `:35` and a **final** value at `:00` each minute.
- Uses **crypto.randomInt** (CSPRNG) combined with bytes read from `/dev/urandom` (best-effort hardware entropy).
- Displays wall time/date, history, and branding ("Hackii copyright hackii", "SHREE syam").

How to run locally
1. Install Node 18+.
2. `npm install`
3. `npm start`
4. Open `http://localhost:3000`

Notes about Render
- This is ready to deploy on Render as a Web Service.
- Render containers run on Linux; `/dev/urandom` is typically available, so the code will combine it with crypto RNG.
- A true hardware TRNG (quantum device or external hardware) is not directly available from typical cloud containers — to use such a device you'd need dedicated hardware or an external TRNG API/integration.
- If you need integration with an external entropy source (e.g., random.org, Cloud HSM, or quantum RNG provider), you can modify `server.js` to fetch and combine that entropy.

Files
- server.js
- package.json
- public/index.html

Branding / text
- Title and name are included per request: "Hackii copyright hackii" and "SHREE syam".
- The UI marks the mode as "Real (combined entropy)".

