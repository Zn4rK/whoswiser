import type { ReactNode } from "react";
import type { Section } from "./guide";
import type { Guide } from "./site";

/** Shared section IDs keep bookmarked anchors and links from the apps working in either language. */
export function englishGuides(guide: Guide, contact: ReactNode): Section[] {
  if (guide === "support") return [
    {
      id: "konto", label: "Account", title: "Sign in and find your profile",
      body: <>
        <p>Open the app and choose <strong>Continue with Apple</strong> or <strong>Continue with Google</strong>.
          On your first visit, choose a player name. Already played as a guest? Go to <strong>Profile</strong> and
          open <strong>Account and sign-in</strong> to save your results to a new account.</p>
        <details>
          <summary>Why are my results missing?</summary>
          <p>Use the same sign-in method and the same Apple or Google account you used last time.
            Apple and Google create separate game accounts even if you use the same email address.
            A guest profile is only available on the device where you created it.</p>
        </details>
        <details>
          <summary>I can’t get back to the game</summary>
          <p>Open the app and start signing in again. Finish in the browser the app opens and allow it
            to reopen Who’s Wiser? If you’re deleting your account on the web, stay in the same tab.</p>
        </details>
      </>,
    },
    {
      id: "duell", label: "Duels", title: "Challenge a friend",
      body: <>
        <p>Both players need the app and their own account. Sign in with Apple or Google, choose <strong>New duel</strong>
          and share the invitation. The first round starts when the other player signs in and accepts.</p>
        <p>Got an invitation? Open the link on your phone for download instructions. If you only have the five
          characters, enter them on the <a href="/">home page</a>. Once you’re signed in, choose <strong>Duel code</strong>
          in the app and enter the code. Invitations expire after 48 hours.</p>
        <details>
          <summary>I have a duel code but can’t download the app</summary>
          <p>During the private beta you also need an invitation to test the app through TestFlight or Google Play.
            If you haven’t received one, you can contact us at {contact}.</p>
        </details>
        <details>
          <summary>Can we play in different languages?</summary>
          <p>Yes. Choose <strong>Question language</strong> in <strong>Profile</strong>. If one of you plays in
            Swedish and the other in English, you get the same questions in your own language. We pick questions
            for an international audience. If you both play in Swedish, you can also get questions specific to Sweden.</p>
        </details>
        <details>
          <summary>How do I add a friend?</summary>
          <p>Open <strong>Friends</strong> and accept the <a href="/regler">friends and chat rules</a>.
            Share your eight-character friend code. Once the other player sends a request and you accept,
            you can chat and challenge each other directly.</p>
        </details>
      </>,
    },
    {
      id: "soffquiz", label: "Couch Quiz", title: "Play together on TV",
      body: <>
        <p>The host selects <strong>Couch Quiz</strong> in the app and creates a room.
          On another phone, choose <strong>Couch Quiz</strong> and enter the six-character room code.
          Confirm your name to vote and answer in the app. Choose your question language in <strong>Profile</strong>.</p>
        <p>You can also scan the QR code or <a href="/play">enter the room code on the web</a>.
          Choose <strong>Open in app</strong> or enter your name and select a language to play in your browser.
          The TV uses the host’s question language.</p>
        <details>
          <summary>How do I choose a quiz or write my own?</summary>
          <p>As host, open <strong>Choose quiz</strong> in the lobby. Let everyone vote or pick <strong>2026 in review</strong>
            and choose how many of the 50 questions to play. Stay in the same room and you’ll get fresh questions
            until you’ve seen all 50.</p>
          <p>To create your own quiz, sign in with Apple or Google in the app. Add a title and up to 20 questions.
            Give each question four options, mark the correct one and add an optional explanation.</p>
          <p>Save your quiz and select it in the room. Guests can play without an account. Everyone sees your
            questions as written, even if they choose a different language.</p>
        </details>
        <details>
          <summary>How do we play with maps?</summary>
          <p>Enable <strong>Map questions</strong> in the voting lobby. A ten-question game includes four maps. Turn the switch off to play without maps.
            If the switch is unavailable, someone may need to update the app or join on the web.</p>
          <p>Zoom in, tap the location and lock your guess within 30 seconds. Tap again to move the pin before
            locking. Score a point within 75 km on the map of Sweden or 250 km on the world map.
            Once everyone answers or time runs out, you’ll see all pins and distances.</p>
        </details>
        <details>
          <summary>My TV isn’t on the list</summary>
          <p>Connect your phone and TV to the same Wi-Fi network. Select Google Cast in the app,
            or open Control Centre on iPhone and choose <strong>Screen Mirroring</strong> for AirPlay.
            You can also open the <a href="/tv">TV view</a> in a browser on a bigger screen.</p>
        </details>
        <details>
          <summary>I lost my connection</summary>
          <p>If you played in the app, open <strong>Couch Quiz</strong> again on the same phone.
            On the web, reopen the room link in the same browser. If you left the room,
            you can rejoin when the host is back in the lobby.</p>
        </details>
      </>,
    },
    {
      id: "anmal", label: "Reports", title: "Report a player or question",
      body: <>
        <p>Open <strong>Friends</strong> and tap the three dots next to the player or message.
          Choose <strong>Report</strong> before blocking a player because blocking deletes your chat.
          Read more about <a href="/regler#anmal">reporting and blocking</a>.</p>
        <p>Spotted a mistake in a quiz question? Select <strong>Report question</strong> next to the answer in the app.
          Describe the issue and leave out personal information.</p>
      </>,
    },
    {
      id: "radera", label: "Delete account", title: "Delete your account",
      body: <>
        <p>Go to <strong>Profile</strong>, open <strong>Account settings</strong> and choose <strong>Delete account</strong>.
          You can also <a href="/account/delete">delete your account on the web</a> using the same sign-in.
          To delete a guest profile, use <strong>Account and sign-in</strong> on the original phone.</p>
        <p>Deletion is permanent. See what we delete in our <a href="/en/privacy#radering">privacy policy</a>.</p>
      </>,
    },
    {
      id: "kontakt", label: "Contact", title: "Get in touch",
      body: <>
        <p>Email {contact}. Eagerpatch AB can help with the game and answer questions about your account and personal data.</p>
        <p>Tell us what happened and whether you were playing on iPhone, Android or in a browser.
          Never send passwords, sign-in codes or private chat messages.</p>
      </>,
    },
  ];

  return [
    {
      id: "profil", label: "Profile and account", title: "What we store about you",
      body: <>
        <p><strong>Eagerpatch AB</strong> is the data controller for Who’s Wiser? in the apps and on
          whoswiser.com. If you have questions about your data, email {contact}.</p>
        <p><strong>In the app</strong> you get a player ID and choose a player name. We store when you created
          your profile, the questions you’ve seen, your answers, response times, results and ongoing matches.
          We also save your language choice to match questions across languages. This lets you resume games,
          see new questions, track your progress and compare your results with other players.</p>
        <p><strong>As a guest in the app</strong> you can try Play Everyone. You can also host or join a Couch Quiz. If you later
          link your guest profile to a new account, your game history goes with it.</p>
        <p><strong>Signing in with Apple or Google</strong> lets you play duels and use Friends. We request
          an identifier to recognise you and store a transformed version of it with your sign-in method.
          We don’t request your name, email or contacts from the provider. Your password stays with Apple or
          Google. The game doesn’t read your phone’s address book.</p>
        <p>You stay signed in for up to 90 days per device. You can sign out sooner.
          For Apple we also store an encrypted key so we can revoke the link when you delete your account.</p>
      </>,
    },
    {
      id: "spel", label: "In the game", title: "What can other players see?",
      body: <>
        <p><strong>Duel.</strong> Anyone with a regular duel code can see who sent the invitation.
          Your opponent sees your player name and how the match is going. A challenge through Friends
          is tied to that friendship.</p>
        <p><strong>Couch Quiz.</strong> You can join in the app or on the web without an account. We store the name you
          choose in the room, your vote, answers, response times and score. Anyone with the room code can
          see names, vote totals and results. Once a question closes, everyone can see who picked each answer.
          We may show the fastest player’s name and response time at the end. Consider using a nickname.</p>
        <p>To avoid repeats, we keep the IDs of questions and map locations shown in the host’s profile
          across rooms. Deleting the profile removes this history. It excludes custom quizzes.</p>
        <p><strong>Your own quizzes.</strong> We keep your quizzes in your account until you delete them or the account.
          Choosing a quiz copies it into the room. Anyone with the code can see its title, then the questions, answers
          and explanations as you play. Leave out private information. If you edit or delete a saved quiz, an existing
          room copy remains until the host changes the selection, returns to the lobby after play or the room expires.</p>
        <p>The room expires after four hours. When the host chooses <strong>Play again</strong>, a new
          four-hour period starts. We delete the room data when it expires.</p>
      </>,
    },
    {
      id: "vanner", label: "Friends and chat", title: "Friends, chat and reports",
      body: <>
        <p>We store your friend code, friend requests, friends list, blocks and when you accepted the
          {" "}<a href="/regler">rules</a>. Players who receive a request can see your player name.
          You and a friend can message each other once you’ve both accepted the friendship.</p>
        <p>We keep the latest <strong>200 messages per chat for up to 90 days</strong> and track which
          messages you’ve read. We can read the messages on the server and automatically filter the text
          to prevent abuse. If either of you removes or blocks the other, we delete the chat for both of you.</p>
        <p>If you <a href="/regler#anmal">report a player or message</a>, a moderator can review the player
          names, reason and reported message. We store the report separately for up to 90 days from
          the date of the report, even if the chat is deleted.</p>
        <p>If you report an error in a quiz question, we store the reason and any comment to help us
          correct the question. Leave private information out of your comment.</p>
      </>,
    },
    {
      id: "teknik", label: "Technology and storage", title: "How the service works",
      body: <>
        <p>We use Cloudflare to deliver the website, run the game and store game data. When you connect,
          technical data such as your IP address is processed to route traffic to the right device.
          The game uses encrypted connections to the server.</p>
        <p>Map questions load map data from <a href="https://openfreemap.org/">OpenFreeMap</a>.
          The service receives your IP address and the areas you view. We don’t send names or answers to it.
          A pin represents your guess. The game doesn’t use your device location.</p>
        <p>Apple or Google handles your chosen sign-in method. When you show the game on TV using Google Cast
          or AirPlay, you also use that service. We don’t use advertising tools in the game.</p>
        <p>Google Cast in the iOS app may collect device IDs, diagnostics and information about how you
          use the feature. Google uses this data to provide the service and for analytics. According to
          Google, this data is neither linked to your identity nor used for tracking.</p>
        <p>On Android, Google Cast sends anonymous data about how Cast features are used to Google.
          Google aggregates the data to improve the service and then deletes the individual logs.</p>
        <p>The app stores a key for your profile on your device. When you join a Couch Quiz, the app or
          browser stores a random room ticket so you can reconnect. The ticket and your question language preference
          may remain on your device after the room expires. In a browser, you can remove them by clearing site data.
          If you select a language for the website, we store that choice in the tab.</p>
        <p>During sign-in we use a temporary security cookie for up to ten minutes.
          When you delete an account on the web, the tab also stores a temporary verification code.</p>
      </>,
    },
    {
      id: "radering", label: "Deletion", title: "How to delete your data",
      body: <>
        <p>We keep your profile and game history until you delete them. Go to <strong>Profile</strong> in
          the app or <a href="/account/delete">delete your account on the web</a>.
          Delete a guest profile in the app on the device where you created it.</p>
        <p>We end all sessions and delete your profile, game history, friends, chats, reports and question
          comments linked to your account. Clearing shared matches and rooms can take some time.
          We keep aggregate question statistics with no link to your profile.</p>
        <p>We keep your previous player ID to prevent an old sign-in key from reactivating your profile.</p>
      </>,
    },
    {
      id: "kontakt", label: "Your rights", title: "Your rights and how to contact us",
      body: <>
        <p>Contact Eagerpatch AB at {contact} to request a copy of your data, correct an error, ask
          us to delete your data or restrict processing, object to how we use your data, or transfer
          your data to another service. We may need to verify that the account is yours.</p>
        <p>When you email us we use your email address and message to handle your request.
          Never send passwords or sign-in codes.</p>
        <p>You can also lodge a complaint with the <a href="https://www.imy.se/">Swedish Authority for Privacy Protection</a>.</p>
      </>,
    },
  ];
}
