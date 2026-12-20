# CadenceLock (Lite)

Keystroke-rhythm authenticator in pure HTML/CSS/JS. Enroll a passphrase 3 times, then unlock by typing it with the same rhythm.

**Live site:** _add your Vercel/Netlify/GitHub Pages URL_
**Screenshots / recording:** _add them here_

## How the similarity algorithm works
1. `keydown` stores `performance.now()` for each printable key (ignores `event.repeat`, Shift/Caps/Ctrl, Backspace, Enter).
2. `getIntervals()` turns timestamps into gaps between consecutive keys.
3. Enrollment averages the gaps of 3 identical reps and saves them in `localStorage`.
4. `gapScore(expected, actual, tolerance)`:
   `allowed = max(expected * tolerance, 30ms)`, `score = max(0, 1 - |actual - expected| / (2 * allowed))`.
5. `similarity()` is the mean gap score x 100. 70% or more unlocks. Wrong text is always denied.
6. Optional Normalized mode rescales the attempt so its total time equals the profile's total, so only relative rhythm counts.

## Question 01
Type 5 letters, Backspace twice, then hold Shift for a capital letter: where do timestamps stay synced?

- In the `keydown` handler, only keys with `e.key.length === 1` push a timestamp, so **Shift, Caps Lock, Backspace and Enter never add one**. Shift+s arrives as the single key `"S"`, so it adds exactly one.
- Held keys are dropped by `if (e.repeat) { e.preventDefault(); return; }`.
- In the `input` handler the text is the source of truth: `while (times.length > input.value.length) times.pop();`. After 5 letters and 2 Backspaces the value has 3 characters, so 2 timestamps are popped, leaving 3. The capital then pushes the 4th. This also covers select-and-delete, Ctrl+Backspace and clearing (`if (!input.value) times = []`), with no off-by-one. Arrow keys/Home/End are blocked and the caret is forced to the end so edits only happen at the end.

## Question 02
Saved gap 200 ms, typed 300 ms: what score, and what does the slider change?

In `gapScore()` with the default tolerance 50%: `allowed = max(200 * 0.5, 30) = 100`, error = 100 ms, `score = 1 - 100 / (2 * 100) = 0.5`, so **50%** for that gap. The slider sets `tolerance` and therefore `allowed`: at 100% it is `1 - 100/400 = 75%`, at 20% it is `allowed = 40` and the score clamps to **0%**. The overall result is the mean of all gap scores, and the pass mark stays at 70%.

<img width="925" height="737" alt="image" src="https://github.com/user-attachments/assets/a6d9c05b-2f0a-4f3b-b963-26f2efa6a083" />
<img width="905" height="862" alt="image" src="https://github.com/user-attachments/assets/ef683bd3-234e-4b45-9543-aca98999b3c8" />
