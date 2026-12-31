# Who’s Wiser? för Android
Från Android-bygge 44 kan du både leda och delta i ett soffquiz direkt i appen.
Öppna **Soffquiz** och välj **Skapa rum** på den ena telefonen. På den andra väljer du
**Gå med i rum** och anger de sex tecknen som värden visar. Ni kan båda spela med gästprofiler.
Länken `whoswiser://home` öppnar appen.

Som värd trycker du på **Välj quiz** i lobbyn. Välj **Röstning** för att låta alla rösta
som vanligt eller **Året 2026** för att spela ett färdigt quiz på svenska och engelska.
Båda valen fungerar med en gästprofil.

Från bygge 47 kan du välja 1–50 frågor under **Året 2026**. Använd ett snabbval
(5, 10, 20, 30, 40 eller **Alla**), justera med minus och plus eller skriv ett eget antal.
Bekräfta med **Välj 20 frågor** eller det antal du valt. Du kan ändra antalet via
**Byt quiz** fram tills spelet börjar. Frågorna lottas utan upprepning inom omgången.

Välj **Röstning** och tryck på **Kartfrågor** i lobbyn. Kartor är avstängda i nya rum.
Slår du på dem blir ungefär var femte fråga en kartfråga. I en omgång med tio frågor
kommer kartan på fråga 3 och 8. Väljer ni 1–5 frågor får ni alltid en kartfråga.
Egna quiz och **Året 2026** behåller sina ordinarie frågor.

Från bygge 49 går det att trycka på hela kortet. Om reglaget är grått ser värden vilka
spelare som saknar kartstöd. Be dem ladda om webbsidan eller uppdatera appen och öppna
samma rum igen. Rösterna finns kvar. Den som inte kan uppdatera kan lämna rummet
och skanna QR-koden med mobilkameran för att gå med i webbläsaren.

Tryck på kartan för att sätta eller flytta nålen och tryck på **Lås svar** inom
30 sekunder. En träff inom 75 km i Sverige eller 250 km på världskartan ger en poäng.
Efteråt visas rätt plats och numrerade gissningar med avstånd i ordning från närmast
till längst bort. Vid skärmspegling hålls även värdens nål dold tills frågan stängs.

Kartan på `https://whoswiser.com/map` visas i Android System WebView. Den får bara
kartregion, interaktionsläge och kartkoordinater med resultat, aldrig spelarnamn,
rumskod eller inloggningsuppgifter. Appen begär inte enhetens position. Vid lokal
testning laddar debugversionen kartan från samma utvecklingsserver om appen är
ansluten via `http://10.0.2.2:8787` eller `http://127.0.0.1:8787`.

Skapa egna frågor med **Soffquiz → Mina quiz → Skapa quiz** efter inloggning. Du kan spara
upp till 12 quiz med 1–20 frågor per quiz. Skriv fyra olika svar, markera det rätta och
lägg till en förklaring om du vill. Tryck på **Lägg till fråga**, sedan **Spara quiz**.
Öppna **Välj quiz** som värd och tryck på namnet för att spela. Pennan öppnar redigering
och där kan du också radera quizet. Väljer du **Spara och välj** i lobbyn uppdateras
rummets kopia direkt. Ändringar i **Mina quiz** utanför rummet kräver att du väljer
quizet igen. Alla med rumskoden ser frågorna under spelet på språket du skrev dem på.

Native Kotlin och Jetpack Compose, Android 8 (API 26) eller senare. Appen använder samma Worker och frågor som iOS och webbklienten. Appnamnet finns i `app/src/main/res/values/styles.xml`. Gradle paketerar spelgrafik, inloggningsikoner, typsnitten Familjen Grotesk och Google Sans samt deras licenser från `../../brand`. Typsnitten finns lokalt i appen.

Startikonen byggs av `prepareLauncherIcon` från [samma porträtt som iOS](../ios/WhosWiser/Assets.xcassets/AppIcon.appiconset/Icon.png). Android lägger själv på ikonens form. Den enfärgade varianten för temaikoner finns i `app/src/main/res/drawable/launcher_owl_mono.xml`. Spelet använder fortfarande helfiguren i `brand/owl.png`.

Applikations-id för Google Play och Android App Links är `com.eagerpatch.whoswiser`. Kotlin-paketet är `com.whoswiser` och Gradle-projektet heter `WhosWiser`. Android installerar den här versionen som en egen app bredvid tidigare testbyggen med id `com.whoswiser`. Gästprofiler flyttas inte automatiskt. Båda apparna kan hantera samma inloggningslänkar, så välj den nya om Android frågar.

När systemets animationer är avstängda ligger ugglan och stjärnorna stilla och konfettin uteblir. Ett svar är alltid spelbart så snart serverns klocka tillåter det.

## Språk

Gränssnittet följer telefonens språk med engelska som reservspråk. Välj **Appens språk** på välkomstskärmen eller i **Profil** för att byta mellan svenska, engelska och systemets språk. AppCompat sparar valet även på Android 8–12.

**Profil → Frågornas språk** följer appens språk tills du själv väljer svenska eller engelska. Ett tidigare val av frågespråk sparas. Välj **Som appen** för att följa gränssnittet igen. Frågor, svar och förklaringar hämtas från Workern med `X-Question-Language`. Kategoriernas svenska namn används i anropen oavsett visningsspråk.

Texterna finns i `app/src/main/res/values/strings.xml` och `values-sv/strings.xml`. Testet `LanguageTest` kontrollerar att nycklar och formatargument stämmer samt att kategorierna följer `questions/taxonomy.json`.

## Bygg och kör lokalt

Öppna `apps/android` i Android Studio med JDK 17 eller 21 och Android SDK 36. Ange sökvägen till SDK med `ANDROID_HOME` eller i `local.properties`. Från repots rot, kör `npm ci`, `npm run build` och `npm run dev:worker`. Kör följande i en annan terminal.

```sh
cd apps/android
./gradlew :app:assembleDebug :app:testDebugUnitTest
./gradlew :app:installDebug
```

Appen använder [den publika Workern](https://whoswiser.com/) och Cast-ID `DF92C4B2`. Välj `http://10.0.2.2:8787` i Android-emulatorn för att testa mot utvecklingsdatorn. Vid byte av server döljs Cast-knappen eftersom mottagaren söker rum på den publika adressen. För en fysisk mobil eller spel över flera enheter måste alla nå samma adress. Välj **Byt server** på namnsidan eller under **Profil**. Varje adress har en separat session. Bara debugversionen läser det sparade servervalet och tillåter lokal HTTP.

## Granskaråtkomst i Google Play

Lägg de två separata demokontonas uppgifter i **Play Console → App content → App access**. Spara inga lösenord i repot, butiksbeskrivningen eller skärmbilderna.

1. Starta en ny installation utan aktiv profil. Välj **Demo account** (svenska **Demokonto**) på välkomstskärmen. Fyll i **Username** och **Password** från Play Console och välj **Sign in**. Ingen Apple- eller Google-inloggning behövs.
2. Öppna **Friends** för att chatta med det andra demokontot och starta en duell. Använd det andra kontot på en annan testenhet eller växla konto via **Profile → Account settings → Sign out**. Kontoradering finns under **Delete account** i samma meny.
3. I **Couch Quiz** väljer du **Create room**. En spelare med det andra demokontot på en annan Android-enhet kan välja **Join a room** och skriva in koden. Det går också att skanna QR-koden och delta på demowebben. För att prova Google Cast, logga ut från demot och välj **Play as a guest**. Cast-mottagaren tar endast emot rum på den publika servern.

Android använder en egen Worker på `https://whoswiser-play-review.eagerpatch.workers.dev`. Demoinloggningen skickas till `POST /api/review/login` där. Appen behåller demosessionen enbart i minnet och håller demots anrop, chatt, inbjudningar och rum åtskilda från ordinarie spelare och iOS-demot. En aktiv gästprofil eller annan inloggning kan inte ersättas med ett demokonto.

## Bygg för Google Play

Från `apps/android` bygger följande kommando en Android App Bundle i `app/build/outputs/bundle/release/app-release.aab` och kör enhetstesterna för release.

```sh
./gradlew :app:bundleRelease :app:testReleaseUnitTest
```

Utan miljövariablerna nedan är filen osignerad och avsedd för lokal kontroll. För uppladdning till Google Play tillhandahåller du alla fyra via en hemlighetshanterare när du kör kommandot. Förvara uppladdningsnyckeln och dess säkerhetskopia utanför repot. Bygget avbryts vid ofullständiga uppgifter eller om en signerad release skulle använda HTTP.

| Miljövariabel | Värde |
| --- | --- |
| `WW_UPLOAD_STORE_FILE` | Absolut sökväg till nyckellagret |
| `WW_UPLOAD_STORE_PASSWORD` | Nyckellagrets lösenord |
| `WW_UPLOAD_KEY_ALIAS` | Uppladdningsnyckelns alias |
| `WW_UPLOAD_KEY_PASSWORD` | Uppladdningsnyckelns lösenord |

Kontrollera signaturen med `jarsigner -verify app/build/outputs/bundle/release/app-release.aab`. När Google Play signerar appen ska domänens `/.well-known/assetlinks.json` innehålla `package_name` med värdet `com.eagerpatch.whoswiser` och SHA-256-avtrycket från appens signeringscertifikat i Play Console. Uppladdningsnyckeln har ett separat certifikat.

## Konto och inloggning

På välkomstskärmen, under **Profil** och vid inloggning för dueller eller vänner finns länkar till [integritetspolicyn](https://whoswiser.com/integritet) och [support](https://whoswiser.com/support). Förbered [inloggningen på Workern](../worker/README.md#auth) och verifiera båda leverantörerna mot produktionsadressen inför publicering.

**Mot alla** och **Soffquiz** är öppna för gäster. **Vänner** och **Duell** kräver ett konto, även när du har fått en inbjudan. Välj Apple eller Google på välkomstskärmen för att skapa ett konto eller logga in. Första gången väljer du ett spelarnamn. Bara aktiverade inloggningssätt visas. Appen läser tillgängligheten från `GET /api/auth/providers`.

Välj **Profil → Byt namn** för att ändra ditt spelarnamn som gäst eller inloggad spelare. Ange 1–16 tecken och tryck på **Spara**. Ditt nya namn visas på startsidan och i nya soffquiz. Du behåller dina resultat och din samling. Värden kan också byta namn i lobbyn. Som deltagare väljer du namn när du går med.

Öppna **Profil** och välj **Konto och inloggning** som gäst för att spara profilen med Apple eller Google. Om du redan har ett konto med den inloggningen får du välja om du vill byta till det kontot. I så fall sparas gästprofilen separat på telefonen. Du kommer tillbaka till gästen när du loggar ut från kontot. Du hittar **Radera konto** under **Kontoinställningar** och **Radera profil** under **Konto och inloggning**. Båda kräver en bekräftelse.

- `AccountAuth.kt` skapar en ny kodverifierare och skickar dess S256-utmaning till Workern. Inloggningen öppnas på samma HTTPS-server via [Custom Tabs](https://developer.chrome.com/docs/android/custom-tabs/guide-get-started). Alla nycklar för Apple och Google stannar hos Workern.
- `whoswiser://auth` tar emot ett engångsärende. Appen kontrollerar adressen och att `state` hör till den pågående inloggningen. Sedan skickas koden och verifieraren till `POST /api/auth/finish`. Inbjudningskoden följer med genom inloggningen.
- `CredentialStore.kt` skyddar spelarens session, en eventuell gästsession och ett påbörjat inloggningsflöde med AES-GCM och en nyckel i [Android Keystore](https://developer.android.com/privacy-and-security/keystore). Vid uppdatering flyttas en äldre gästtoken till det krypterade formatet. Appdata ingår inte i Androids säkerhetskopiering.
- Knapparna använder grafik från [Google](https://developers.google.com/identity/branding-guidelines) och [Apple](https://developer.apple.com/documentation/signinwithapple/incorporating-sign-in-with-apple-into-other-platforms).

## Vänner och chatt

I 0.8.4 ligger flikarna **Spela**, **Vänner** och **Profil** kvar när du byter flik. Tryck på den aktiva fliken för att rulla till början. Androids bakåtknapp går från en chatt till Vänner och från Vänner eller Profil till Spela. Som gäst kan du öppna Vänner för att logga in.

Från version 0.6.0 kan två inloggade spelare välja **Vänner** på startskärmen. Båda behöver godkänna [spelreglerna](https://whoswiser.com/regler) innan de kan hittas via vänkod. Kopiera eller dela din åttateckenskod. Din vän väljer **Lägg till vän**, anger koden under **En väns kod** och skickar en förfrågan. Du kan acceptera eller avböja, och avsändaren kan återkalla. Siffran på startskärmen räknar både inkommande förfrågningar och olästa meddelanden.

Öppna **Chatta** för att skicka text på upp till 500 tecken och fem rader. Med **Utmana** och **Skicka utmaning** skickar du en duellinbjudan i chatten. Mottagaren väljer **Öppna duell** och kan sedan anta utmaningen eller gå tillbaka till chatten. Text i meddelanden öppnar aldrig externa länkar.

Öppna menyn med tre punkter vid en förfrågan, spelare eller ett mottaget meddelande för att anmäla eller blockera. I spelarens meny kan du även ta bort vänskapen. Under **Blockerade** kan du häva en blockering. De senaste 200 meddelandena sparas i högst 90 dagar. Om någon tar bort vänskapen eller blockerar den andra raderas chatten. Anmält innehåll kan sparas för granskning.

`Social.kt` håller chatt och oskickade meddelanden i minnet per konto. `SocialApi.kt` prenumererar på ändringar via en autentiserad WebSocket när startskärmen, vänlistan eller chatten visas. Anslutningen stängs i bakgrunden och hämtar aktuella uppgifter när den öppnas igen. Appen markerar synliga meddelanden som lästa i den aktiva chatten. Vid nätverksfel kan spelaren själv försöka skicka igen med samma meddelande-id för att undvika dubbletter.

### Testa lokalt med två spelare

Kör den lokala utvecklingsservern med `npm run dev:worker`. För varje emulator med debugversionen, kör `adb -s <serienummer> reverse tcp:8787 tcp:8787`. Ange `http://127.0.0.1:8787` under **Byt server** och skapa en gäst per emulator. Välj **Vänner** och **Länka lokalt testkonto**. Knappen visas bara i debugbyggen på loopbackadresser. Testkontot kräver den lokala Workerns utvecklingskonfiguration. Följ stegen ovan för att kontrollera förfrågningar, olästmarkering, chatt, dueller och blockering. Enhetstesterna i `SocialTest.kt` använder en lokal testserver.

## Design

På startsidan öppnar **Mot alla** listan med ämnen. Under ugglan delar **Soffquiz** och **Ny duell** på en rad. Med stor text på smala skärmar får de varsin rad. På det rosa kortet **Soffquiz** väljer du om du vill skapa ett rum eller gå med i någon annans. Från det mintgröna kortet **Ny duell** kan du logga in eller utmana en vän. Välj **Duellkod** vid spelarnamnet för att gå med i en duell. I menyn längst ner tar **Spela** dig till sidans början. **Vänner** visar förfrågningar och chattar. Tryck på ett ämne under **Profil** för att öva. Där kan du också öppna **Konto och inloggning** som gäst eller **Kontoinställningar** som inloggad.

`Design.kt` samlar paletten, `Space` och `ShapeSize`. Sidmarginal och panelernas inre marginal är 20 dp. Använd 16 dp mellan avsnitt, 12 dp mellan närliggande element och 8 eller 4 dp för detaljer. Paneler, mindre kort och fält har hörnradier på 26, 18 respektive 16 dp. QR-koden har minst fyra fria moduler runt om, utöver kortets marginal. På smala skärmar visas koden ovanför texten.

`QuizType` i `Typography.kt` använder Familjen Grotesk för hela spelet. Vikten är 400 för brödtext och chatt, 500 för svar, etiketter och kategorinamn, 600 för ämnen och knappar, 625 för frågor och 700 för rubriker och stora siffror. På mobilen är frågan 22–24 sp och svaren 18 sp. I helskärm används samma roller med storlek anpassad för tv. Apple och Google har egna knappstilar.

`GameRig.kt` använder OpenGL ES för att animera ugglan, soffan, handskarna och pokalen med samma 3D-modeller som i iOS och på webben. På startsidan rör sig figurerna i tur och ordning. Tryck på ugglan för att få den att snurra. Efter en stund somnar den. Den reagerar på svar och påminner om tiden när fem sekunder återstår. Vänner har en egen figur på vänkortet, vid inloggning, bland spelreglerna och i nya chattar. Vid inbjudan och när man anger duellkod visas kodsymbolen.

Mellan rörelserna behåller figurerna sin viloposition. Animationerna pausas när de rullas ut ur bild eller appen hamnar i bakgrunden. Vid minskad rörelse står figurerna stilla. Även små ikoner använder modellernas viloposition. [Guiden till spelgrafiken](../../README.md#game-art-and-animation) beskriver hur modellerna byggs.

På startsidan finns **Dagens utmaning** med tio gemensamma frågor varje dag. Under **Profil → Min samling** kan du välja avatar och låsa upp en blomma efter fem rätt och en krona efter tjugo rätt i Mot alla och dueller. Dina val sparas på enheten per profil.

`QuestionPaper.kt` ritar den ljust smörgula panelen bakom rubriken så att ämnet kan röra sig fritt. Svaren har samma färg tills du väljer. Vid rätt och fel rör sig symbolen på plats medan tryckytan ligger kvar.

Vid skärmspegling rör sig mjuka färgfält längs kanterna i en 16-sekundersslinga. De ritas på telefonen och stängs av när systemets animationer är avstängda. Statusfältet och navigeringsfältet använder mörka ikoner även när telefonen har mörkt tema.

Duell, Mot alla och Soffquiz delar frågeräknare och klocka, även vid skärmspegling. **1 / 10** läses upp som ”Fråga 1 av 10”. Ringen visar hur mycket tid som återstår och siffran i mitten anger antal sekunder avrundat uppåt. När svaret visas ligger rubriken och svarsalternativen kvar på samma plats.

`TopicIntro.kt` placerar ikonen, kategorin och ämnet i en vänsterställd rad ovanför frågan. På mobilen står kategorin i 15 sp och ämnet i 17 sp. En liten pil skiljer dem åt. När raden blir för lång fortsätter ämnet under kategorin. Om båda heter samma sak visas namnet bara en gång. Frågan börjar vid samma vänsterkant som ikonen, även vid skärmspegling.

När ett svar är bekräftat visas din svarstid och eventuell förklaring direkt under frågan. Vid tidsgränsen visas ingen svarstid. I Soffquiz kommer värdens svarstid från det personliga svaret. På den delade skärmen syns bara förklaringen när frågan har stängts.

Knappen för nästa fråga ligger kvar längst ner även när du rullar. I Mot alla och dueller öppnar flaggan bredvid knappen **Rapportera frågan**. Välj en orsak och skriv eventuellt en kommentar på högst 280 tecken. Om anslutningen bryts kan du försöka igen med samma text. Servern behåller bara din första rapport om frågan.

I facit för **Mot alla** och **Dagens utmaning** står varje fråga i ett eget kort med nummer, kategori, svarstid och rätt svar. Vid en miss står ditt val först. **Tiden gick ut** visas utan svarstid. Filtret **Missade** behåller frågornas ursprungliga nummer. Öppna ett kort med pil för att se förklaring, källa eller andelen rätt i omgången när uppgifterna finns. Placeringen och jämförelsen visas först när flera har spelat klart. Du kan välja **Byt ämne** eller starta nästa omgång direkt från listen längst ned.

Listor, avatarer och frågerubriker använder samma 3D-modeller för varje kategori, inklusive **Blandat** och en reservsymbol för nya ämnen. I Mot alla, dueller och profilen startar en 420 ms lång rörelse direkt vid valet och fortsätter i frågerubriken. Om svaret dröjer väntar figuren stilla. I omröstningen och samlingen ger även ett nytt tryck på samma ämne eller avatar en ny rörelse. Att rulla i listan, återställa ett val eller återansluta startar ingen rörelse.

Vilande kategorirader använder färdiga bilder av 3D-modellerna. Bara den aktiva ikonen behöver en OpenGL ES-yta medan rörelsen pågår. För de fem andra små figurerna (soffa, handskar, pokal, vänner och kod) ritar en gemensam bakgrundstråd vilopositionerna vid behov i en EGL-pbuffer. Varje figur ger en 144 × 144 px stor bild som delas mellan listor. Bildcachen för de fem figurerna rymmer 512 KiB och modellcachen rymmer 5 MiB. Efter två sekunders inaktivitet frigörs EGL-resurserna.

I 0.6.6 visas kategorins ikon och namn direkt när du väljer i Mot alla eller Duell. Vid Blandat visas tärningen tills servern har valt kategori. Under tiden kan du inte råka starta en andra omgång. Vid ett långsamt svar kan du välja **Tillbaka**. Om servern redan öppnat frågan fortsätter tiden att gå. Om valet misslyckas finns kategorilistan kvar på samma plats.

När ett aktivt kategorival öppnar en ny fråga i samma anrop återstår normalt 420 ms av introduktionen. Raden krymper och rör sig uppåt till vänster, där ämnet ansluter. Övriga nya frågor och Soffquiz har kvar hela introduktionen på 650 ms. Frågan och svaren tonas in under de sista 175 ms. Vid återupptagning styr återstående servertid vilken del av rörelsen som visas. Om systemets animationer är avstängda ligger raden direkt på sin slutplats. I båda fallen öppnas svaren från samma starttid.

I Soffquiz behåller värdvyn och skärmspeglingen frågans starttid när poäng, svar eller anslutning uppdateras. När frågan stänger kan värden gå vidare direkt. På värdens telefon markeras det egna valet genast och servern bekräftar sedan om det var rätt. Vid spegling visas en neutral bekräftelse tills alla får se svaren. Höga skärmar har fyra breda svarsrader och i liggande eller kompakt helskärm används två kolumner.

Vid ett aktivt kategorival i Duell eller Mot alla skickar appen `open: true` och kan ta emot frågan i samma svar. Om frågan saknas hämtas den separat. Att öppna listan över dueller startar aldrig en fråga.

**Mot alla** öppnar direkt med de 24 ämnen som finns i appen. Spelaren kan välja ett ämne eller Blandat medan antalet omgångar hämtas i bakgrunden. Om du har svarat på frågor i en pågående Blandat-omgång visar kortet hur långt du har kommit. Siffrorna har reserverad plats så att knapparna ligger kvar. Appen behåller den senaste översikten i minnet för den aktuella spelaren och rensar den vid byte av profil eller server. Vid anslutningsfel går det att uppdatera siffrorna med **Försök igen**. Ett sent svar kan bara uppdatera den vy som begärde det.

### Kategoriikoner

De 24 ämnena, **Blandat** och reservsymbolen har var sin transparent PNG på 192 × 192 px från 3D-modellens viloposition. Samma bild visas från första bildrutan, medan en rörelse laddas, vid minskad rörelse och om grafikdrivrutinen saknar stöd. Det gäller även avatarer, röstning, frågerubriker och facit.

`Topics.kt` kopplar kategori-id, svenska namn och äldre namn till samma bild och modell. Gradles `prepareBrand` hämtar bilderna från `brand/Categories.xcassets/<id>.imageset/<id>.png` och paketerar dem i `drawable-nodpi` tillsammans med motsvarande modeller i `raw`. Följ [guiden till kategoriikonerna](../../README.md#category-art-and-motion) när du ändrar modellerna. `BrandTest` kontrollerar bilder och kopplingar mot `questions/taxonomy.json`.

## Spela

* **Ny duell** skapar en inbjudan. Välj **Dela inbjudan** för att skicka koden, länken och instruktioner för att ladda ner appen och logga in. Båda behöver ett konto. När din vän har tackat ja öppnas första ronden och du kan välja kategori. Spelarna väljer kategori varannan rond. Efter sex ronder kan de begära revansch.
* **Duellkod** tar emot en kod med fem tecken eller en inbjudningslänk. Länkarna `https://whoswiser.com/join/ABCDE` och `whoswiser://join/ABCDE` fyller i koden i appen. Den följer med genom inloggningen med Apple eller Google. Android verifierar domänens koppling till den signerade appen med `/.well-known/assetlinks.json`. Utan verifiering öppnas webblänken normalt i webbläsaren.
* **Mot alla** ger en omgång med tio frågor. Välj samma kategori igen för att fortsätta en pausad omgång. Efter varje svar går det att läsa källan och rapportera frågan.
* **Soffquiz → Skapa rum** låter dig leda och spela samtidigt. Nya rum har **Jag spelar också** aktiverat med ditt profilnamn. Slå av reglaget i lobbyn om du bara vill leda spelet. Tryck på **Visa på tv** för helskärm med skärmspegling eller **Välj tv** om Google Cast är konfigurerat. På en separat skärm går det också att visa `https://whoswiser.com/tv/ABC234`. Tryck på start när alla är med. Välj **Fortsätt som värd** för att återvända till ditt rum.
* **Soffquiz → Gå med i rum** öppnar ett formulär med ditt namn ifyllt. Skriv rumskoden eller klistra in en länk som `https://whoswiser.com/play/ABC234`. Du kan byta namn för just den här omgången innan du trycker på **Gå med**. Djuplänken `whoswiser://play/ABC234` fyller i rumskoden. Om du redan spelar väljer du själv om du vill öppna inbjudan. Den som vill spela på webben kan skanna värdens QR-kod med mobilkameran.

Som gäst kan du rösta, svara, se ditt resultat och stanna kvar för omspel. Du får frågorna på det frågespråk du hade när du gick med. Värden styr när spelet börjar och går vidare. Använd bakåtknappen eller krysset för att gå till startsidan med platsen kvar. Välj **Soffquiz → Tillbaka till** och din rumskod för att fortsätta, även efter en omstart. Om du hellre vill ge upp platsen och poängen väljer du **Lämna rummet** och bekräftar.

I lobbyn kan du välja **Byt namn** för att spela under ett annat namn i rummet. Profilnamnet är oförändrat. Välj **Rösta** för att föreslå antal frågor, ämnen eller båda. Välj ett förslag eller skriv ett eget antal inom intervallet som visas. Du kan välja upp till tre ämnen eller **Blandat**. Tryck på **Spara röst** för att skicka ditt val. Ändra en sparad röst med **Ändra** eller välj **Rensa** och sedan **Ta bort röst**. Lobbyn och helskärmsvyn visar löpande vilket antal och vilka ämnen som leder. Utan röster blir det tio blandade frågor.

Tryck på ett av de fyra svaren i appen. Både värden och gästerna får direkt se om de svarade rätt. Cast-tv:n visar bara antal svar tills alla svarat eller tiden gått ut. Efter ditt svar kan du läsa en förklaring, se svårighetsgrad och öppna källan om den finns.

När frågan stängs får varje spelare en egen rundad namnetikett under sitt svar. På värdens telefon fortsätter etiketterna på nästa rad om de inte ryms. Ditt namn får en violett etikett med **(du)**. De som inte hann svara står under **Inget svar**. På en delad skärm visas alla namn på samma sätt. Är ni många växlar skärmen mellan grupper av namn var tredje sekund. Välj **Allas svar** för hela listan med svar, uteblivna svar och poäng. Du styr när nästa fråga börjar.

Under en fråga och när facit visas kan värden välja **Avbryt quiz**, även i helskärm och när värden bara leder spelet. Bekräfta för att återgå till lobbyn med samma spelare, namn, tv-anslutning och rumskod. Alla poäng och röster nollställs. Välj **Fortsätt spela** för att behålla omgången. Vill du bara sluta visa quizet på tv:n väljer du **Stoppa cast**.

I värdvyn kan du välja **Ta bort** bredvid en gästs namn. Kontrollera namnet och bekräfta för att koppla bort spelaren från rummet. Det går att göra i lobbyn, under spelet och efter resultatet. När du speglar skärmen behöver du gå tillbaka från helskärm till värdvyn för att hantera deltagarna.

Efter resultatet öppnar **Spela igen** en ny omgång i samma rum. Alla spelare stannar kvar med sina namn. Poäng och röster nollställs och ni kan rösta igen utan att skanna QR-koden på nytt. Detta fungerar även i helskärm. Välj **Skapa nytt rum** i värdvyn för en ny kod och en tom deltagarlista.

## Helskärm och skärmspegling

Välj **Visa på tv** i Soffquiz. Har du en version med direktstöd för Cast finns samma vy under **Helskärm för skärmspegling**. Du kan köra quizet i helskärm på telefonen eller visa det på en större skärm.

1. Anslut telefonen och tv:n till samma wifi. I [Google Home](https://support.google.com/chromecast/answer/6059461?hl=sv) håller du inne tv:ns ruta och väljer **Casta** och **Casta skärmen**. Välj gärna bara quizappen så att andra appar förblir privata.
2. Gå tillbaka till quizet och välj **Öppna helskärm**. Vrid gärna telefonen till liggande läge. Appen visar QR-kod, frågor, nedräkning och resultat i en lokal Android-vy. Du startar spelet och går vidare mellan frågorna direkt i vyn.
3. Använd bakåtknappen eller krysset för att återgå till värdvyn. Avsluta själva speglingen i Google Home.

Vid spegling ser alla din skärm. Du kan svara direkt i helskärm. Vyn döljer ditt val och visar rätt svar först vid facit. Om du går tillbaka till den vanliga värdvyn kan andra se din återkoppling. Helskärmsläget håller telefonens skärm vaken och återanvänder rummets anslutning. Det startar ingen spegling automatiskt.

## Google Cast och distribution

Mottagaren `DF92C4B2` är publicerad utan kataloglistning. Appens mottagarsida finns på `https://whoswiser.com/cast`. Anslut mobilen och en tv med Google Cast till samma wifi. Skapa ett rum i **Soffquiz** och tryck på **Välj tv**. Du behöver inte registrera tv:ns serienummer.

När du är ansluten visas **Stoppa cast** högst upp i värdvyn. Tryck där för att stänga quizet på tv:n. Spelet fortsätter på mobilen och alla deltagare är kvar. Du kan också avsluta via Androids Cast-dialog. För skärmspegling som startades i Google Home använder du fortfarande Google Home.

Från version 0.1.3 använder appen [`endCurrentSession(true)`](https://developers.google.com/android/reference/com/google/android/gms/cast/framework/SessionManager) för sin egen knapp och [`setStopReceiverApplicationWhenEndingSession(true)`](https://developers.google.com/android/reference/com/google/android/gms/cast/framework/CastOptions.Builder) för systemdialogen. Båda begär att mottagarappen avslutas. Att stoppa Cast gör inga nya anrop till spelservern.

För en annan server, registrera en [Custom Web Receiver](https://developers.google.com/cast/docs/registration) med adressen `https://<server>/cast` för den Worker som appen ska använda. Bygg med den publika adressen och Googles åttasiffriga hexadecimala app-id. Följande värden är exempel.

```sh
./gradlew :app:assembleRelease -PquizOrigin=https://quiz.example.org -PcastAppId=ABC12345
```

För en egen mottagare går det också att ange dessa två parametrar med `:app:installDebug`. Knappen **Välj tv** öppnar Cast-väljaren. När en tv är ansluten kan du slå av eller på **Tv-ljud**. Ljudet är på från början. Vid anslutning, återanslutning, byte av rum och ändrat ljud skickar appen bara den publika rumskoden och ljudinställningen på kanalen `urn:x-cast:com.whoswiser.room`, exempelvis `{"code":"ABC234","sound":true}`. Utan app-id finns lokal helskärm med skärmspegling kvar. Releasebygget behöver signeras för distribution.

## Anslutning i Soffquiz

Appen skapar och återupptar rum via HTTP. När spelledaren visar rummet använder `RoomSocket.kt` en WebSocket till `/api/rooms/:code/ws` med värdens token i Authorization-huvudet. Servern skickar aktuellt läge och ändringar. Värdens egna svar och kommandot för nästa fråga använder samma anslutning. Deltagande, namnbyte, sparade röster, borttagning av spelare, avbrott och omspel skickas via HTTP. Vid anslutningsfel kan appen skicka samma svar över HTTP med värdens token. Nedräkningen sker på telefonen.

Som deltagare får du en separat biljett för varje server, profil och rum. `GuestSeat.kt` skapar 32 slumpbyte och sparar biljetten krypterad före första anslutningen. Demot håller biljetterna i minnet. Appen skickar biljetten i `X-Room-Ticket` vid HTTP-anrop och i första meddelandet på `/api/rooms/:code/ws?role=guest`. Kontots token används bara i värdflödet. Den egna rösten och svaren visas i deltagarvyn. Värden får dessutom löpande uppdateringar av röster och antal svar. Om värden tar bort en gäst döljs genvägen och den spärrade biljetten behålls. När en gäst själv lämnar raderas biljetten. En utgången biljett påverkar bara rummet.

Anslutningen hålls öppen genom resultatvisning och omspel. När en gäst lämnar försvinner namnet från listan även efter sista frågan. I en stilla lobby och på resultatskärmen skickas inga återkommande anrop. Sena uppdateringar från tidigare omgångar ignoreras. Anslutningen stängs när appen går till bakgrunden eller du stänger rumsvyn.

När appen blir aktiv igen eller telefonen byter nät ansluter den direkt och hämtar aktuellt rumsläge. Vid ett avbrott försöker den igen efter 250 ms och därefter efter 2, 4, 8, 16 och som mest 32 sekunder. Om en ny WebSocket inte kan öppnas används HTTP för att hämta rumsläget. Det går att styra quizet via HTTP under avbrottet.

Om bekräftelsen av ett svar eller en ny fråga uteblir väntar appen på ett färskt rumsläge i upp till fyra sekunder. Den gör högst ett nytt försök via HTTP om samma omgång och fråga fortfarande är aktiva och kommandot fortfarande behövs. Servern kontrollerar omgång och frågenummer. Andra åtgärder, som att ta bort en spelare eller avbryta spelet, upprepas aldrig automatiskt.

## Snabba svar i dueller och Mot alla

När du väljer kategori i en duell öppnas första frågan direkt om servern bekräftar att du ska spela. I Mot alla startar eller återupptar du en omgång direkt när du väljer ett ämne eller Blandat. En uppdatering i bakgrunden startar aldrig din tur. Ämnesrubriken följer med upp och ligger kvar under hela frågan och svaret. När du trycker på ett svar låses valet och markeras i gult. Rätt och fel visas med färg, symbol och olika vibrationer på enheter som stöder det. Alternativen ligger kvar i samma ordning.

Bara svarsanropen för dessa två lägen begär `application/x-ndjson`. Första raden visar facit och låser upp nästa fråga. Statistik kan komma på en andra rad, som bara uppdaterar den aktuella frågan. Vid avbrott före facit kan du skicka samma val igen. Om statistik saknas efter facit skickar appen inget nytt svar. Servern kan även skicka ett vanligt JSON-svar. `AnswerStreamTest` täcker fördröjd och utebliven statistik samt JSON-svar och fel.

## Implementation

`Models.kt` avkodar spelkontraktet med Kotlin serialization. `Api.kt` skickar förfrågningar på en I/O-tråd. `Game.kt` hanterar navigering, sessioner och låser första svaret vid omförsök. Duellvyerna hämtar ändringar när appen är i förgrunden. Klockan använder serverns tidsskillnad och Androids monotona klocka, även när en pågående fråga öppnas igen. Rensar du appdata tappar du åtkomsten till en osparad gästprofil. Ett konto kan du hämta igen genom att logga in med samma leverantör.
