# Who’s Wiser?

[![Who’s Wiser?](brand/wordmark.svg)](https://whoswiser.com/)

A quiz in Swedish and English with native clients for [Android](apps/android/README.md) (Kotlin and
Jetpack Compose, Android 8+) and [iOS](apps/ios/README.md) (SwiftUI, iOS 17+).
The apps, [Soffquiz website](https://whoswiser.com/) and TV share one [Cloudflare Worker](apps/worker/README.md).

- **Duell** pairs two signed-in players for six rounds of three questions. Share a link or a five-character invitation code. Both players need [accounts](apps/worker/README.md#auth). The invitation expires after 48 hours. The first turn and its timer only start once a second account accepts.
- **Vänner** lets signed-in players exchange a private friend code, approve requests, chat one-to-one and invite a friend to a duel. [Community rules](https://whoswiser.com/regler) cover consent, reporting, blocking and deletion.
- **Mot alla** ranks players on a fixed set of ten questions. Choose a category or play a mixed set.
- **Soffquiz** lets one phone host a room and optionally show questions on TV. Others can vote and answer in the app or their browser without an account.

<p>
  <img src="screens/native/ios.png" width="28%" alt="SwiftUI home on iOS">
  <img src="screens/native/android.png" width="28%" alt="Compose home on Android">
  <img src="screens/native/guest.png" width="28%" alt="A guest answering a Soffquiz question in the browser">
</p>

Duell, Mot alla and player profiles are native app features. The [web project](apps/web/README.md)
uses React, TypeScript and Panda CSS 2.0 for Soffquiz, the TV receiver and a small invitation
page that opens the native app. The native apps create and manage rooms, and the website
provides guest controls and a display. Use native build 0.5.0 or later for accounts.
Players can start as guests in Soffquiz and Mot alla, then save their current profile
from the app. Guests and signed-in players can use **Profile → Change name** to update
their display name. Friends, pending invitations, active duels and newly hosted rooms
use the new name. Finished duels and names chosen in an existing room stay as they were.
Account deletion is available in Profile and [on the web](https://whoswiser.com/account/delete).

### Question languages

Players can choose their interface and question languages independently in **Profile**.
Each question has one id and answer key. In a bilingual duel, each player reads the same
questions in their own language. Whenever someone plays in English,
new rounds use the international selection. A Swedish-only match can also include local questions.
Soffquiz guests use their app's question language or choose one when joining on the web. The TV uses the host's question language.
[How it works](packages/shared/README.md#languages) ·
[Adding a language](questions/README.md#languages)

### Daily quiz and progress

[Today’s result](screens/native/android-daily.png) · [Collection](screens/native/android-collection.png) · [TV podium](screens/native/tv-results.png) · [Shared victory on iPhone](screens/native/ios-results.png)

**Dagens utmaning** gives everyone the same ten mixed questions for the day.
The first player starts the draw in the day's SetDO. The date rolls over at
midnight in Stockholm. A game in progress can continue for another 30 minutes.
The home screen also offers the most recently played unfinished regular set.
`GET /api/progress` supplies these tickets, personal best, answer totals and
head-to-head duel records. Older scores are recovered one per visit.

Each ten correct answers in duels and pool play adds a level. Three more avatars
unlock at 3, 10 and 15 correct answers. The owl gets a flower at 5 and a crown
at 20. Choices are local to the device and profile. Subject ratings are separate.
A streak of three or more correct answers triggers extra celebration in the current
session. Personal answer sounds can be turned off in account settings.

At the end of Soffquiz the podium shares positions for tied scores. The fastest
correct answer is measured at the room server. A solo correct answer counts
towards the second award when at least one other player guessed. Rematches
reset both counters and keep the room.

### Game art and animation

The clients share the [wordmark](brand/wordmark.svg), [owl](brand/owl.blend) and
[game pieces](scripts/modes.py), including the smaller [subject models](scripts/pins.py). Vite uses the vector wordmark directly. After
editing it, refresh the native image with `rsvg-convert -w 1850 brand/wordmark.svg -o brand/wordmark.png`.
The friends and code illustrations share the [category poster generator](#category-art-and-motion).

Android uses OpenGL ES, iOS uses Metal and browsers use WebGL. Each client
interpolates joint transforms from the same 32 meshes on the device.

Both apps prefer 4× MSAA for animated models and cached game pieces, then try 2×.
Metal resolves to transparent BGRA. Android selects a compatible EGL format
for each surface. Without MSAA it can double both dimensions on views up to
640 pixels per side. The compositor downsamples live models. Android caches small
game pieces at 144 px. Both platforms can fall back to native resolution.
WebGL requests antialiasing and sizes the owl and props in physical pixels,
capped at 1024 px for the owl and 384 px for props. Resizing preserves the pose.

| Model | Joints | Motion |
| --- | ---: | --- |
| [Owl](brand/owl.bin) | 16 | Head, eyes, brows, lower bill, wings, bow and feet |
| [Sofa](brand/sofa.bin) | 2 | The small cushion jumps as the seat rebounds |
| [Gloves](brand/duel.bin) | 5 | Two gloves and three impact marks |
| [Trophy](brand/trophy.bin) | 7 | The cup rotates and the ribbons follow the handles |
| [Friends](brand/friends.bin) | 3 | Two players hop together under a spark |
| [Duel code](brand/code.bin) | 2 | Two tickets fan apart |
| [Topics](brand/topics) | 1–5 | Each of the 24 categories, mixed and unknown has its own gesture |

The [owl](screens/native/owl.png) can wave, spin, peek, sleep, cheer, look shy
or worry. Tap the owl on the home screen to make it spring up, turn and wink.
The spin takes 1.16 seconds. Taps during the jump are ignored until the owl
settles back into its starting pose. When it peeks, the pupils
turn toward Play. As it blinks, the eyes slip behind the face and the lids take
over. The exporter bakes shadows separately for each joint so the open eyes
leave no shadows behind. The crown and flower follow the head joint.
The renderer stops between movements. Reduced motion keeps a static pose.
A single poster covers initial loading and devices without a compatible GPU.

The exporter [owl_rig.py](scripts/owl_rig.py) writes an OWL1 header, vertices,
16-bit triangle indices for the body, crown and flower, and 36 samples per
gesture. Keep the shader inputs and motion order in sync with all three clients.
Use Python 3.11 with `bpy==4.5.3` to rebuild from [owl.py](scripts/owl.py).
Run `node --test scripts/owl.test.mjs` to check the file layout, head attachments,
gesture transitions, blinks between frames and camera bounds for all 1,368 poses.
This check also runs during `npm test`.

```sh
sh scripts/render-owl.sh /tmp/whoswiser-owl --rig-only
```

Omit `--rig-only` to export the [Blender scene](brand/owl.blend),
[GLB](brand/owl.glb) and fallback still as well. This requires `cwebp`.

The home and social illustrations play for 1.5 seconds and rest for seven seconds. Small native
icons share a cached image of the model at rest. The [exporter](scripts/modes.py) builds the compact
meshes, contact shading and 36 joint poses per model with no image rendering.
The negative gloss values in the mesh distinguish fabric, leather and metal.
Keep the shading in [GLSL](brand/owl.frag) and [Metal](apps/ios/WhosWiser/Owl.metal)
in sync.

```sh
python3 scripts/modes.py brand --rig
```

Add `--only sofa`, `--only duel` or `--only trophy` to target a single piece.
Omit `--rig` to regenerate the fallback PNG and WebP posters using `cwebp`.

### Layout and type

In both native apps, **Mot alla** opens the category picker. **Soffquiz** and
**Ny duell** share a row underneath. On Android these two modes stack when
larger type needs more room. Enter a friend's invitation
via **Duellkod** beside the player name. The bottom bar links to **Spela**,
**Vänner** and **Profil**.

Use plum ink (`#291837`) on a peach, cream and pale mauve background
(`#FFE9D9`, `#FFFAF5`, `#F5E9F1`). Reserve rays for gold panels with the owl, mixed die or trophy.
The question card uses a quiet cream gradient. A checked answer gets a single owl
reaction beside the verdict. The correct choice stays legible throughout the animation.

The [mode scenes](brand/Categories.xcassets/Scenes) are independent of the animated
pieces. Edit the SVG paths there and run `node scripts/sync-category-drawables.mjs`
to update Android. The website and SwiftUI load the same source artwork directly.

| Panel | Start | End | Lower edge |
| --- | --- | --- | --- |
| Mot alla, Blandat and final scores | `#FFE896` | `#FFB958` | `#DF8B37` |
| Soffquiz, room codes and voting | `#FFE7DE` | `#F6C6C1` | `#DBA6A1` |
| Duels and invitations | `#DFF3EE` | `#ADDBD6` | `#82BCB5` |
| Profiles and friend codes | `#F1E3FF` | `#D5B3FB` | `#AD83D6` |

Use dark plum for primary actions and outgoing messages. Mark selected votes with an
outline or a check so that players can distinguish them without relying on color.

Use the same reading order in both apps. On feature cards, place the title
and detail on the left and the illustration on the right. Centre the light on
the illustration. In lists, lead with the icon and put progress or a forward
arrow at the end. Reserve the count column while the categories load.

Default phone margins and card insets are 20 units, with 16 between sections.
Compact pages use a 16-unit margin. Home sizes the game cards after reserving
space for the logo, player, shortcuts and bottom navigation. Short screens
scroll once the two rows of game cards reach their combined minimum of 348.
Corner radii are 26 for panels, 18 for smaller cards and 16 for fields.
Keep controls at least 44 points on iOS or 48 dp on Android.

The apps, web and Cast use [Familjen Grotesk](https://github.com/google/fonts/tree/main/ofl/familjengrotesk)
for the interface, scores and game text. Both native builds bundle the same
[variable font](brand/familjen_grotesk.ttf) and [license](brand/familjen_ofl.txt).
The web uses local Fontsource subsets. There is no runtime font service.

| Role | Android | iOS | Web and Cast |
| --- | ---: | ---: | ---: |
| Body and chat | 400 | 400 | 400 |
| Answer, label and category | 500 | 500 | 500 |
| Question | 625 | 625 | 625 |
| Topic | 600 | 700 | 700 |
| Primary action | 600 | 700 | 600 |
| Heading and score | 700 | 700 | 700 |

On phones, use 22–24 sp/pt for prompts and 17–18 sp/pt for choices. Mirrored
screens and Cast scale text to fit. Type styles live in Android’s `Typography.kt`,
iOS’s `Typography.swift` and the web’s `src/styles/theme.ts`.

### Navigation

The bottom bar stays visible on **Spela**, **Vänner** and **Profil**. Guests
can switch tabs directly from the sign-in prompt in **Vänner**. Opening a chat,
choosing a category or starting a quiz gives the activity the full screen.

### Player profiles

[Android profile](screens/native/android-profile.png) · [iPhone profile](screens/native/ios-profile.png) · [iPhone collection](screens/native/ios-collection.png)

Tap a category under **Din nivå per ämne** to play. Guests can sign in or remove
their profile under **Konto och inloggning**. Signed-in players can sign out or
delete their account under **Kontoinställningar**.

### Friends and chat

<p>
  <img src="screens/native/android-friends.png" width="23%" alt="Friend list on Android">
  <img src="screens/native/android-chat.png" width="23%" alt="Chat on Android">
  <img src="screens/native/ios-friends.png" width="23%" alt="Friend list on iOS">
  <img src="screens/native/ios-chat.png" width="23%" alt="Chat and invitation on iOS">
</p>

To test locally with two profiles, see [Android](apps/android/README.md#vänner-och-chatt)
and [iOS](apps/ios/README.md). Local test identities are unavailable on the public Worker.
Check [moderation and account configuration](apps/worker/README.md#friends-and-moderation)
before enabling public access.

### Category art and motion

The list icons use the same models as the questions. Android and iOS share
[192 px resting poses](brand/Categories.xcassets) for all 24 categories, mixed
and unknown. These appear immediately in lists, on avatars, during startup
and with reduced motion. A live surface is needed only during a gesture.
In Mot alla,
duel selection and the profile, a shared white surface and inset dividers keep
the rows together. Taps play a short gesture, including repeat taps on the same
avatar. On mobile, the first question inherits the tap time for its 420 ms
gesture. No request waits for the animation.

Soffquiz loads a single compressed archive in the lobby and shares one WebGL
canvas across votes and questions. On the public home page, the archive loads
only after expanding **Utforska kategorierna**. The web, including Cast, uses
[one sheet of resting poses](apps/web/src/ui/topic-posters.webp) for previews,
lists and reduced motion. Run `node scripts/e2e-topics.mjs` against the local
Worker to check all 24 categories and graphics context recovery.

The [model builders](scripts/pins.py) use the category IDs from
[the taxonomy](questions/taxonomy.json). Rebuild all 28 small models or append
`--only film` for one model. Refresh the native PNGs and web images with Chrome
after editing the models or their shader. The same render produces both.

```sh
python3 scripts/pins.py brand
node scripts/render-topic-posters.mjs
node --test scripts/owl.test.mjs
```

The category icon, name and topic settle along the left edge of the question.
Use a small chevron between the labels when they fit on a single line. Stack
long labels and show identical names only once. The question below uses the
same left inset. Keep the header in place through the reveal. The apps show the chosen category immediately while the request is in flight.
A new question opened by the pick has 420 ms of intro time on the server.
Subsequent questions and all Soffquiz screens use the full 650 ms intro.
Every question still has 20 seconds of answer time. Reduced motion keeps the header in place. Resuming a question
uses the remaining time without replaying the entrance.

Questions use a softer cream panel (`#FFF8E1` to `#FFEBB4`) across subjects. Every answer starts with the same
background and letter color. A press gives immediate feedback. The selected letter
stays visible on a plum badge while the server locks the choice. The first verdict
starts the check or cross animation, even if statistics are still loading.
A single counter shows the current
question and total. Screen readers announce the whole phrase, e.g. “Fråga 1 av 10”.
A ring shows the seconds remaining.

After a confirmed answer, the question card shows **Din svarstid** in seconds
and the explanation when available. A timeout has no personal time. In Soffquiz,
the server keeps the first accepted time across retries and reconnects. Only
the answering player sees it. The shared screen waits for the reveal before
showing an explanation.

In **Mot alla** and duels, the flag beside **Nästa fråga** opens a report
sheet. Select a reason and optionally add up to 280 characters. The sheet keeps
both fields if sending fails. A check replaces the flag after confirmation.

<p>
  <img src="screens/native/android-feedback.png" width="23%" alt="Time beneath the question on Android">
  <img src="screens/native/android-report.png" width="23%" alt="Report form on Android">
  <img src="screens/native/ios-feedback.png" width="23%" alt="Question without an explanation on iOS">
  <img src="screens/native/ios-report.png" width="23%" alt="Report with a selected reason on iOS">
</p>

<p>
  <img src="screens/native/android-categories.png" width="23%" alt="Category list on Android">
  <img src="screens/native/android-topic.png" width="23%" alt="Question card on Android">
  <img src="screens/native/ios-categories.png" width="23%" alt="Category list on iOS">
  <img src="screens/native/ios-topic.png" width="23%" alt="Question card on iOS">
</p>

### Round review

**Mot alla** and **Dagens utmaning** show your score and total time above
**Facit**. Each question keeps its number and category. A missed answer appears
above the correction. A timeout shows **Tiden gick ut** with no answer time.
Tap [**Missade**](screens/native/ios-missed.png) to filter the list or open a card with a chevron for context,
a source and the share of correct answers when available. Filtering and
expanding cards use the result already on the phone.

<p>
  <img src="screens/native/android-round.png" width="23%" alt="Mixed round score and question cards on Android">
  <img src="screens/native/android-review.png" width="23%" alt="Opening a correction on Android">
  <img src="screens/native/ios-round.png" width="23%" alt="Mixed round score and question cards on iOS">
  <img src="screens/native/ios-review.png" width="23%" alt="Filtering missed answers and checking the source on iOS">
</p>

| On whoswiser.com | Use |
| --- | --- |
| [Home](https://whoswiser.com/) | Enter a six-character room code |
| [Guide](https://whoswiser.com/#guide) | Learn how to host in the app and join on the web |
| `/play/ABC456` | Join from a QR code |
| [TV](https://whoswiser.com/tv) or `/tv/ABC456` | Show questions and votes on a screen |
| `/cast` | Google Cast Web Receiver |
| `/join/ABC45` | Install the app, open a duel invitation or copy its five-character code |

## Run it

From the repository root with a recent Node.js LTS and npm, run

```sh
npm ci
npm test
npm run build       # TypeScript, Panda CSS, Vite and Worker dry run
npm run dev:worker  # API and built web client on http://127.0.0.1:8787
```

Open **Soffquiz** in either native app to create a room. Guests can enter the code in another app connected to the same Worker or on [the local website](http://127.0.0.1:8787/).
Both native apps default to [whoswiser.com](https://whoswiser.com/).
Use `http://10.0.2.2:8787` in the Android emulator or `http://127.0.0.1:8787`
in the iOS simulator to connect to a local Worker. See the native guides above for builds,
device configuration and tests.

For Vite hot reload, run `npm run dev` in another terminal. Soffquiz requires the Worker.

## Play Soffquiz

1. Choose **Soffquiz → Skapa rum**. Pick a Google Cast device in the app, or select an AirPlay TV in iOS Control Center under **Skärmdubblering**. When AirPlay has a separate display, the app shows **Egen vy på tv:n**. You can also open the TV page in a browser and enter the room code.
2. On another phone, open **Soffquiz**, enter the six-character room code and confirm a nickname. Guests can also scan the QR code or enter the code on [the player page](http://127.0.0.1:8787/play). The app and browser have separate seats, so reconnect in the same client. To test locally, open a separate browser profile for each guest.
3. The host plays too by default. Use **Byt namn** to set a room nickname, or turn off **Jag spelar också** to moderate. Up to 100 players can take part.
4. Open **Välj quiz** to choose [Året 2026](docs/year-2026.md) and set the number of questions (1–50, default 20), or choose a saved quiz. The host’s profile tracks the year questions shown across rooms until all 50 have appeared. Otherwise players vote from the app or web. Each player gets one ballot for **Blandat** or up to three topics, a question count, or both. The host's vote has the same weight as a guest's. The most popular count wins. Without votes the quiz has ten mixed questions. Choosing a fixed quiz pauses voting. Switching back before start restores the ballots.
5. The host starts the game. The heading shows the category of each question, including in **Blandat**. Each multiple-choice question closes after 20 seconds or when everyone has answered. Players see their own verdict, source and any available explanation as soon as they lock an answer. At reveal, the TV and phones show who picked each option, who timed out and how many got it right. Each correct answer earns one point.
6. **Nästa fråga** becomes available as soon as the answers are public. Advance through the questions, then choose **Spela igen** for a fresh vote and another quiz with the same players and TV. **Skapa nytt rum** starts a separate room with a new code. A room expires four hours after creation or the last rematch.

### Map questions

Turn on **Kartfrågor** in the voting lobby. New rooms start with maps off. When enabled, about one in five questions uses the map, up to the number of unique places available. In a ten-question game, questions 3 and 8 use the map. Games of one to five questions always include one map, so you can vote for a single question to try it out. Everyone must use a map-capable client. Fixed quizzes keep their original questions.

Tap anywhere on the card. If the switch is disabled, only the host sees which players need to reconnect. Have them reload the browser page or update the app and reopen the same room. The server checks map support on reconnect without losing their votes. Players who cannot update can leave the room and scan the QR code to join in a browser.

Players have 30 seconds to zoom, place a pin and lock it. The Worker measures great-circle distance and awards one point within 75 km in Sweden or 250 km worldwide. Only the player sees their locked pin before reveal. The numbered pins then match the distance ranking. Question text, facts, coordinates and Wikipedia sources live in [the Swedish set](apps/worker/src/map-sweden.json) and [the international set](apps/worker/src/map-world.json).

Android and iPhone embed the same React map at `/map` as the browser and TV. The bridge passes coordinates only. Leaflet draws unlabeled [OpenFreeMap](https://openfreemap.org/) vector tiles (© [OpenMapTiles](https://openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright)) over a [Natural Earth](https://www.naturalearthdata.com/) overview in Web Mercator. Run `node scripts/e2e-maps.mjs` against the local Worker after building the web app.

Players can zoom to level 12. During a drag, the phone loads tiles just beyond the viewport and reuses small previews from earlier zoom levels. Run `node scripts/e2e-map-gestures.mjs` to check touch input and tile loading with a simulated tile server.

The host’s profile remembers the IDs of questions actually shown, including landmarks, across rooms and languages. It prioritizes unseen questions in the selected categories. The two map sets cover 80 locations in Sweden and 80 around the world, enough for 80 ten-question games with a fresh history. Cancelling leaves unplayed items available. Custom quizzes always play as written.

### Writing your own questions

Sign in with Apple or Google and open **Soffquiz → Mina quiz → Skapa quiz** in either app.
Save up to 12 private quizzes with 1–20 questions each. Give each question four distinct choices,
mark one correct answer and optionally write an explanation. The library follows your account.
You can prepare a quiz before opening a room or save and select it from the lobby.

People with the room code can see the title and the questions as you play. Keep personal information
out of the text. Custom questions stay in the author's language. The year quiz has Swedish and English
versions with a shared answer order and sources. Both use the normal timers and scoring. Only the host
needs the updated app to choose a quiz.

[![Example TV question](screens/native/tv-question.png)](screens/native/tv.png)

[Guest entry](screens/native/join.png) · [Lobby vote](screens/native/vote.png) · [Guest answers](screens/native/guest-answers.png) · [Guest scores](screens/native/guest-results.png) · [Player answers on TV](screens/native/tv-answers.png) · [Final scores](screens/native/tv-results.png) ·
[Android host](screens/native/android-sofa.png) · [iOS host](screens/native/ios-sofa.png) · [Android ballot](screens/native/android-vote.png) · [iOS ballot](screens/native/ios-vote.png)

Lobby and scoreboard colours follow each player's name across score changes and reconnects.
The name stays visible because several people can share a colour. Guests see their own score beside the question counter and can scroll through
all final standings. On TV, the lobby and score rows cycle through all players.
The top three stay on the podium while the remaining places advance two at a time.

Each revealed answer has a separate name tag per player. Personal screens
highlight your name and add **(du)**. Phones wrap the tags. Cast
and Android screen mirroring cycle through rows of names. The iOS mirror
shows **+N** for names that would overflow. Tap **Alla svar** for the full list.

<p>
  <img src="screens/native/android-answers.png" width="21%" alt="Answer feedback for the Android host">
  <img src="screens/native/ios-answers.png" width="20%" alt="Answer tags on the iPhone host screen">
  <img src="screens/native/ios-wide.png" width="56%" alt="Shared answer grid on a mirrored iPhone">
</p>

### Returning to a room

The apps reconnect to the same room on foregrounding. While the host is away,
players can join or vote and the timer keeps running. The server checks the
game and question number before applying a move, so a delayed retry cannot
start a second question or change another answer. A closed room stays closed.
Idle lobbies and scoreboards need no periodic requests. To test recovery,
background the host, join from the QR code on a second device, reopen the
app and check the room code and player list before starting with a single tap.

### Manage the room

- **Avbryt quiz** returns everyone to the lobby, resets scores and votes, and keeps the TV connected. Confirm the choice or use **Fortsätt spela** to keep playing.
- **Ta bort** beside a guest's name removes them from the room and scoreboard. Removal blocks that guest ticket for the lifetime of the room, including rematches. Anonymous guests have no permanent account, so a different browser can still join.
- **Lämna quizet** lets a guest leave from their phone. They can scan the QR code again when the lobby is open. Refreshing a page alone preserves a guest's seat and any locked answer.

### Show the quiz directly from a phone

The host can stay in the app. Connect the phone and a Google Cast device to the same
Wi-Fi, open **Soffquiz** and select the TV. The app sends the six-character room code
and sound setting to the receiver. Guests scan the QR code on the TV.

Use **Stoppa cast** to close the TV app while everyone continues playing on their
phones. If the last sender loses its network connection, the TV allows 30 seconds
to reconnect. To pick up a new receiver deployment, end the Cast session and
select the TV again. **Spela igen** intentionally reuses the active session.

The TV view requests a screen wake lock and retries if it is revoked. Receivers
that expose [Samsung AppCommon](https://developer.samsung.com/smarttv/develop/guides/fundamentals/setting-screensaver.html)
can also pause their in-app screensaver. A [Cast session's idle timeout](https://developers.google.com/cast/docs/reference/web_receiver/cast.framework.CastReceiverOptions)
is separate from TV panel protection, which the TV firmware ultimately controls.

During the lobby and game, apricot and lilac lights move around the edges of the
same cream gradient used on phones. Cast, AirPlay and Android mirroring use the
same positions, timing and falloff in `scripts/make-tv-background.mjs`,
`MirroredBackdrop` and `mirrorLight`.
A silent MP4 loops locally every 16 seconds after a single download.
CSS keeps the light moving if playback is unsupported, paused or stalled.
The QR code and text stay still. The native mirrored screens draw their own
moving gradients locally without downloading the TV video.
Reduced motion disables the lighting effect and skips the download.
The backdrop and screen lock pause when the display is hidden, the game finishes
or the room is idle for five minutes. Run `node scripts/make-tv-background.mjs`
with FFmpeg and libx264 to regenerate the checked-in backdrop.

The hosted game uses the [published Google Cast receiver](https://developers.google.com/cast/docs/registration)
`DF92C4B2` at `https://whoswiser.com/cast`. It is unlisted
in Google's catalog and works on compatible Cast devices without registering each TV.

### AirPlay and wired displays

On iPhone, choose a TV using [Screen Mirroring](https://support.apple.com/sv-se/102661)
in Control Center or connect a display by cable. Leave Soffquiz open in the app.
On compatible displays, iOS presents a separate audience view with the QR code,
votes, questions and results. The host can keep playing in portrait. The TV uses
the host's connection and clock. The phone alone gets the host's early answer
feedback. To temporarily hide the game, tap **Egen vy på tv:n** and **Pausa tv-visningen**.
Stop AirPlay from Control Center.

<p>
  <img src="screens/native/ios-airplay-phone.png" width="21%" alt="Private answer on iPhone">
  <img src="screens/native/ios-airplay-tv.png" width="77%" alt="The same question on the TV while other players are answering">
</p>

[TV lobby](screens/native/ios-airplay-lobby.png) · [Public results after the question closes](screens/native/ios-airplay-reveal.png) · [Final standings](screens/native/ios-airplay-results.png)

For ordinary mirroring, use **Helskärm** on iOS or
[Google Home on Android](https://support.google.com/chromecast/answer/6059461?hl=sv).
Rotate the phone to landscape. While mirroring, consider silencing notifications.
[Android preview](screens/native/android-tv.png) · [iOS preview](screens/native/ios-tv.png).

For browser testing, enter the six-character room code on [the TV page](http://127.0.0.1:8787/tv).
Physical devices need the same reachable HTTPS origin. A QR code containing a loopback
or emulator address only works inside that environment. Keep the local Worker private
because it uses fixed development secrets.

For another origin, [register its receiver](https://developers.google.com/cast/docs/registration)
and set the ID in the native builds.
See [room traffic and cost](apps/worker/README.md#soffquiz-traffic-and-cost).

## Deploy

```sh
npm run build
cd apps/worker
npx wrangler secret put AUTH_SECRET   # first install only, keep stable across deploys
npx wrangler secret put ADMIN_TOKEN   # optional, enables review endpoints
npx wrangler deploy --keep-vars        # API and Soffquiz on the same origin
```

Configure [Apple and Google](apps/worker/README.md#auth) to enable sign-in and duels.
Cloudflare serves the static site at `whoswiser.com` and `www.whoswiser.com`.
Durable Objects store game state in SQLite. Set the custom domains in
`apps/worker/wrangler.jsonc` to your own domains for a separate installation.

## Questions

`packages/shared/src/questions/bank.sv.json` is the active bank: Swedish questions in the categories of
`questions/taxonomy.json`, each with a
Wikipedia source and a verbatim evidence passage that a script verifies, and each answered blind by a
second model. The pipeline lives in `questions/`. Refresh the app bank with:

```sh
npm run questions -- path/to/sv.json   # default: questions/sv.json, else the seed; also adds pool sets
npm run categories                     # after a change to questions/taxonomy.json
npm test                               # validates the schema and that a duel and a pool set can be filled
```

The Worker bank includes `id`, `category`, `topic`, `question`, `options`, `answer`,
`difficulty`, `explanation`, `scope`, `avoid_with` and `source` (title and link, shown after answering).
The server checks `avoid_with` in both directions across a whole duel, room quiz, daily quiz or set.
Clients never receive those links. Evidence and editorial tags stay in the source files.

The categories live in `packages/shared/src/taxonomy.ts`, a generated copy of `questions/taxonomy.json`;
the app never reads `questions/` at runtime. Add a model in `scripts/pins.py`,
update the native name mappings in `CategoryArtwork.swift` and `Topics.kt`,
then [build the model and generate the posters](#category-art-and-motion).
Xcode reads the generated image sets directly. Gradle copies the PNGs to
`drawable-nodpi` and uses underscores for dashes in resource names.
Names from older banks ("Djur och natur", "Film & TV", …) are mapped to their successors in
`packages/shared/src/categories.ts`.

## Duels and Mot alla

- **One rule engine.** `packages/shared/src/duel.ts` and `pool.ts` are pure functions over
  JSON state. The Worker's Durable Objects run them for both native apps.
- **Anti-cheat basics.** A question is sent only when the player asks for it, with a server
  timestamp that is stored once. The answer is checked on the server, the clock is the
  server's, and the correct option, explanation and source are sent only after the answer.
  Options are shuffled per player.
- **Every answer is counted.** Per question: attempts, right answers, picks per option and a
  difficulty calibrated from who gets it right (`packages/shared/src/rating.ts`). Per player:
  a skill per category, shown on "Din profil". After each answer the player sees how many
  got it right and whether the question is easy, medium or hard.
- **Players can flag questions.** One report per player and question. Three open reports that
  are also 5 % of the attempts quarantine a question until a reviewer clears it.
- **Category sets.** Every category has its own fixed sets of ten next to the mixed ones.
  A player gets the unplayed set with the fewest questions they have already seen.
  The sets are stored in `pool-layout.sv.json` and `pool-layout.en.json`. `npm run questions` appends sets for new
  questions and leaves existing ones alone, so rankings and history survive a bigger bank.
- **Mixed scope.** Swedish rounds aim for one local question out of three. International games
  draw only from translated global questions that pass the [editorial filters](questions/README.md#languages).
- **Rankings.** Pool rankings count only real, finished runs.

## Reviewing reported questions

```sh
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://<host>/api/admin/questions
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://<host>/api/admin/questions/<id>/clear
```

The list holds every question that is quarantined, reported or statistically suspicious
(strong players miss it more than weak ones, or prefer a wrong option to the key), with
option pick counts, calibrated difficulty and the reporters' notes. Locally the token is
`dev-only-admin-token`.

## Store artwork

The App Store and Google Play galleries share the captions, colours, artwork
and display order in `scripts/store-gallery.mjs`. Capture the app in English
and Swedish using test profiles. Each language needs `question.png`, `home.png`,
`categories.png`, `sofa.png` and `results.png`. Use a separate output directory
to preserve the original captures.

| Input directory | Original portrait dimensions |
| --- | --- |
| `captures/ios/iPhone/{sv,en}/` | 1320 × 2868 |
| `captures/ios/iPad/{sv,en}/` | 2064 × 2752 |
| `captures/android/{sv,en}/` | 1080 × 2220 |

With Chrome installed, run the following commands from the repository root.

```sh
node scripts/app-store-listing.mjs ../captures/ios ../store/apple
node scripts/app-store-header.mjs ../store/apple
node scripts/play-listing.mjs ../captures/android ../store/play
```

Upload the individual PNGs in the order shown in each language's preview.
The existing Play filenames retain their original numbers. The shared Apple
header is `ww-header.png`. The scripts only render files locally.

## Verification scripts

With the built app running on port 8787 and Chrome installed, run

```sh
SOFFQUIZ_IDLE_MS=15000 node scripts/e2e-soffquiz.mjs
```

The Soffquiz test checks the app handoff and room entry, decodes the rendered QR code, votes for seven questions,
reloads one guest and starts another game on the same connections. It measures the median time from a click to the local answer lock and the server verdict in the DOM. A delayed reply checks that the letter highlights on press, a second tap cannot submit, and the verdict stays private. It checks TV lighting, QR stability, scores, facts, traffic,
text fit and mute controls. It cancels a round, checks the category in a mixed game,
stops Cast mid-question, checks the TV releases its socket and wake lock, and completes
the quiz on the phones. It also checks departures, rejoining and removal. The script runs two guests, a TV and a Cast receiver in Chrome. It simulates the native
host via HTTP, the Cast SDK and the screen wake lock. Set `CHROME` to
choose a browser executable and `SOFFQUIZ_SCREENSHOTS` to capture a playthrough.

## Known gaps

Identities are tied to the device or browser. There are no push notifications, ads,
purchases or review UI. Review endpoints return JSON.
