# Live Quiz

Live classroom quiz built on Next.js (hosted on Vercel) and Supabase (Postgres + Realtime).

## Flow
1. **/admin**: log in with the admin password, create a quiz, then click **▶ Host live**.
2. **Projector (/host/CODE)**: shows instructions, the QR code and the join code. Teams appear as they join. Click **Start**.
3. **Each question**: has a 30s timer. Teams answer on their phones. The question closes when time runs out or when every team has answered.
4. **Results**: the correct answer, how many teams picked each option, and a leaderboard (score + total time). Then **Next question**.
5. **End**: either the last question or **Stop quiz** shows a bar chart of scores and times, and announces the winner.

Scoring: 100 points per correct answer. Ties are broken by lower total time. A missed question, including one missed by joining late, scores 0 and counts as the full time limit.

## Setup (one time)

1. **Node 20 or newer**: a portable Node 22 is unpacked in `.node/` (git-ignored, only for this project). In each new PowerShell window, run this first:
   ```
   $env:Path = "$PWD\.node\node-v22.24.0-win-x64;$env:Path"
   ```
2. **Supabase**: create a project. Open **SQL Editor**, paste `supabase/schema.sql`, and click **Run**.
3. **Keys**: in Supabase, go to **Project Settings → API**. Copy the URL, the `anon` key and the `service_role` key into `.env.local`, using `.env.example` as the template, and choose an `ADMIN_PASSWORD`.
4. Run locally:
   ```
   npm install
   npm run dev
   ```
   Open http://localhost:3000/admin. To test with phones on the same Wi-Fi, open `http://<your-PC-IP>:3000`. The QR code uses whatever address the projector page was opened with.
5. **Deploy**: push to GitHub, then in Vercel choose **New Project → import the repo**. Add the same 4 environment variables and deploy.

`npm test` runs a check of the leaderboard logic.

## Notes
- Free-tier Supabase pauses after about 1 week with no activity. Open the dashboard before class to wake it up.
- Don't edit a quiz while it is being hosted live: a running game reads the quiz's current questions.
- A team that loses its phone session can rejoin with the **same team name and email**.
