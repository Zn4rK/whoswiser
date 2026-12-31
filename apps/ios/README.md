# Who’s Wiser? för iOS
I **Soffquiz** kan en person leda quizet och de andra svara i sina egna appar.
Välj **Skapa rum** på värdens mobil. På nästa mobil väljer du **Gå med i rum**,
skriver in de sex tecknen som värden visar och trycker på **Gå med**.
Det går också att delta via webben. Tv är valfritt.

SwiftUI för iPhone och iPad från iOS 17. Öppna `WhosWiser.xcodeproj` i Xcode 16.2 eller senare för lokal utveckling och välj schemat `WhosWiser`. Projektet hämtar [Google Cast för iOS](https://developers.google.com/cast/docs/ios_sender) via Swift Package Manager. Appens identifierare är `com.eagerpatch.whoswiser` och utvecklarteamet är Eagerpatch AB (`SRR7QG7L5Z`). Namnet i gränssnittet följer `CFBundleDisplayName`.

## TestFlight via Xcode Cloud

Arbetsflödet **TestFlight** i Xcode Cloud bygger schemat `WhosWiser` från grenen
`testflight`. En push till den grenen startar ett rent iOS-arkiv. Vanliga pushar
till `main` startar inga molnbyggen. Kontrollera vilken commit som ska testas
innan du uppdaterar grenen.

1. Kontrollera nästa byggnummer under **Xcode Cloud → Settings → Build Number**.
   Apple numrerar molnbyggen separat från projektets lokala byggnummer.
2. Uppdatera `testflight` med den valda committen utan att skriva över grenens historik.
   Följ **Archive - iOS** i Xcode Cloud och invänta bearbetningen i **TestFlight → iOS**.
3. Ange vad som ska testas och tilldela bygget manuellt till **Eagerpatch Internal**.
   För externa tester används **Eagerpatch Beta** och Apples betagranskning.
   [Apple granskar ett bygge per appversion åt gången](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/).

Arbetsflödet har inga automatiska utskick till testare. En offentlig lansering
kräver ett separat beslut.

## Svenska och engelska

Appen följer iOS språkval. Under **Profil → Appens språk** öppnas appens inställningar i iOS. Där kan du välja svenska eller engelska om båda språken finns bland enhetens föredragna språk.

**Profil → Frågornas språk** följer appen tills du väljer ett annat språk. Inställningen hör till enheten, även för gäster. Valet sparas i `questionLanguage` och skickas med HTTP-anrop och WebSocket-anslutningar i `X-Question-Language`. Ändringen hämtar nya genvägar till pågående omgångar och dagens quiz. I nya soffquiz väljer värdens frågespråk också tv:ns språk. AirPlay tar emot det språk som servern har sparat för rummet.

Apptexter och kategorinamn finns i [svenska](WhosWiser/sv.lproj/Localizable.strings) och [engelska](WhosWiser/en.lproj/Localizable.strings) språkfiler. Kategorierna sorteras efter visningsnamn i ämneslistorna. Meddelanden, namn och frågetexter visas som de kommer från servern. Kategorier och svarsalternativ skickas alltid tillbaka med sina ursprungliga värden och index.

## Konton och gästspel

Välj **Spela som gäst** för att spela Mot alla, leda ett soffquiz eller gå med i någon annans rum. Dueller, vänner och chatt kräver ett konto. Du kan fortsätta med Apple eller Google direkt från välkomstvyn eller spara en gästprofil från **Profil**. När du skapar ett nytt konto väljer du ett spelarnamn. Nästa gång loggar du in med samma leverantör. I profilen kan du logga ut eller bekräfta att kontot ska raderas.

I en duell behöver båda spelarna var sitt konto. Välj **Ny duell → Dela inbjudan** för att skicka koden, länken och instruktioner för nedladdning och inloggning i samma meddelande. Den som får länken öppnar den på mobilen och väljer **Öppna i appen**. Vid en ny installation kan spelaren öppna länken igen eller ange de fem tecknen under **Duellkod**. Koden följer med genom inloggningen. **Inte nu** på välkomstsidan stänger inbjudan och visar gästalternativet igen.

Medan du väntar på din vän visas ingen rond eller tidsgräns för ditt drag. När din vän har loggat in och valt **Anta utmaningen** visas kategorierna automatiskt och första turens 48 timmar börjar räknas.

Appen hämtar tillgängliga inloggningsalternativ från `GET /api/auth/providers`. [Apples systemknapp](https://developer.apple.com/documentation/authenticationservices/asauthorizationappleidbutton) och [Googles inloggningsknapp](https://developers.google.com/identity/branding-guidelines) öppnar [ASWebAuthenticationSession](https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession). Workern hanterar leverantörernas OAuth-inställningar och nycklar. Appen öppnar bara HTTPS-adresser på samma server under `/api/auth/` och kontrollerar att svaret på `whoswiser://auth` har rätt engångsvärde. Den lokala verifieraren finns bara i minnet. Avbryts inloggningen kan spelaren försöka igen.

Om en gäst försöker koppla ett Apple- eller Google-konto som redan har en spelarprofil kan spelaren välja **Logga in** eller **Avbryt**. Vid ett byte verifieras kontot på nytt. Gästprofilen finns kvar separat på enheten och kommer tillbaka vid utloggning. Om inloggningen är ny kopplas den i stället till gästprofilen, som behåller sina resultat.

Välj **Profil → Byt namn** och sedan **Spara namn** för att ändra namnet som andra spelare ser. Både gäster och inloggade spelare kan byta namn. Du behåller dina resultat, din samling och dina vänner. Nya soffquiz använder det sparade namnet. Om du byter namn inne i ett rum gäller det bara där. Delade demokonton har fasta profilnamn.

### Integritet och support

[Integritetspolicy](https://whoswiser.com/integritet) och [Hjälp och support](https://whoswiser.com/support) finns på välkomstsidan och i **Profil**. Appens [integritetsmanifest](WhosWiser/PrivacyInfo.xcprivacy) beskriver användar-id, spelhistorik, interaktioner, vänrelationer i spelet, privata meddelanden och anmälningar. Kontakter avser vänlistan i spelet. Appen läser inte telefonens adressbok. Resultat används bland annat för att föreslå ämnen att öva på.

`UserDefaults` lagrar appens egna val för utseende, ljud och återanslutning till rum. Spelsessionerna ligger i nyckelringen. Vid inlämning ska [integritetsuppgifterna för App Store](https://developer.apple.com/app-store/app-privacy-details/) också omfatta de SDK:er som ingår i det aktuella arkivet. Granska Xcodes sammanställda integritetsrapport för appen, Google Cast och GTMSessionFetcher.

## Vänner och chatt

På startsidan visar **Vänner** antalet inkommande vänförfrågningar och olästa meddelanden. Båda spelarna behöver först godkänna [reglerna](https://whoswiser.com/regler). Dela eller kopiera din vänkod. Välj **Lägg till vän** för att skriva in någon annans kod med åtta tecken. Mellanslag och bindestreck går bra. Mottagaren kan acceptera eller avböja. Du kan dra tillbaka en skickad förfrågan.

Välj **Chatta** för att skriva ett meddelande på högst 500 tecken och fem rader. Med **Utmana** får du bekräfta att du vill skicka en duellinbjudan i chatten. Mottagaren öppnar duellen med **Öppna duell** och väljer sedan om de vill anta utmaningen.

Öppna menyn med tre punkter vid en förfrågan, spelare eller ett mottaget meddelande för att anmäla eller blockera. Du behöver inte godkänna reglerna för att anmäla. Under **Blockerade** kan du häva en blockering. Du hittar reglerna igen under **Regler och sparande**.

De senaste 200 meddelandena sparas i högst 90 dagar. Om någon tar bort vänskapen eller blockerar den andra raderas chatten. Anmält innehåll kan sparas för granskning.

För inloggade spelare tar en WebSocket mot `/api/friends/ws` i förgrunden emot ändringssignaler. Samma konto hämtar vänlistan och den öppna konversationen igen vid ändring och återanslutning. Historiken hämtas i grupper om 40. Vid omsändning används samma `nonce` så att ett avbrutet svar inte skapar dubbla meddelanden. Kontobyte och utloggning rensar den lokala vyn och utgående meddelanden.

## Starta lokalt

Appen använder [den publika Workern](https://whoswiser.com/) och Cast-ID `DF92C4B2`. Välj Run i Xcode. Spelsessionen sparas i nyckelringen per serveradress.

För en lokal testserver, kör `npm ci`, `npm run build` och `npm run dev:worker` i repots rot. Ange följande i `apps/ios/Local.xcconfig` för simulatorn.

```xcconfig
API_ORIGIN = http:/$()/127.0.0.1:8787
CAST_APP_ID =
```

- Utmana en vän, dela webblänken `https://whoswiser.com/join/ABCDE` eller ange en femteckenskod. Formuläret tar också emot en inklistrad länk. En installerad app kan öppnas direkt med `whoswiser://join/ABCDE`.
- I **Mot alla** kan du spela blandade frågor eller välja ämne. Välj samma ämne igen för att fortsätta en påbörjad omgång.
- Tryck på din avatar för att se statistiken och öva på ett ämne.
- I **Soffquiz** väljer du att vara värd eller spelare. QR-koden och delningsknappen går båda till `https://whoswiser.com/play/ABCDEF`. Du kan klistra in länken i appens fält **Rumskod** eller spela i webbläsaren. Mottagaren finns på `https://whoswiser.com/cast` och tv-vyn på `https://whoswiser.com/tv/ABCDEF`.

## Utseende och rörelse

På startsidan öppnar **Mot alla** listan med ämnen. Under ugglan delar **Soffquiz** och **Ny duell** på en rad. Tryck på det rosa kortet **Soffquiz** för att skapa, återuppta eller gå med i ett rum. Från det mintgröna kortet **Ny duell** kan du logga in eller utmana en vän. Välj **Duellkod** vid spelarnamnet för att gå med i en duell.

Flikarna **Spela**, **Vänner** och **Profil** ligger kvar längst ned när du byter mellan de tre huvudvyerna. Ett extra tryck på **Spela** tar dig till sidans början. Kategorival, chatt och pågående spel får hela skärmen. I **Vänner** ser du förfrågningar och chattar. Som gäst kan du logga in där eller byta flik direkt. Tryck på ett ämne under **Profil** för att öva. Där kan du också öppna **Konto och inloggning** som gäst eller **Kontoinställningar** som inloggad.

`Design.swift` innehåller gemensamma mått för vyer och komponenter. `Space` använder 20 punkter för sidmarginal och panelernas inre marginal, 16 för avsnitt och rader, 12 mellan element, 8 för täta grupper och 4 för detaljer. I `Layout` är hörnradierna 26 punkter för paneler, 18 för mindre kort och 16 för fält. Både värdvyn och helskärmsläget använder `RoomQR` med en vit friyta på minst fyra moduler och ett helt antal skärmpixlar per modul.

Appen innehåller [Familjen Grotesk](../../brand/familjen_grotesk.ttf) och [licensen](../../brand/familjen_ofl.txt). `Typography.swift` använder vikt 400 för brödtext, chatt och metadata, 500 för svar, etiketter och kategorinamn, 625 för frågor och 700 för rubriker, poäng och primära knappar. `TypographyTests` kontrollerar att rollerna får rätt vikt från fontfilen. På telefon visas frågor i 22–24 punkter och svar i 17–18 punkter. Den speglade vyn anpassar storlekarna efter skärmytan. Apple och Google har egna inloggningsknappar.

Ugglan, soffan, handskarna, pokalen och illustrationerna för vänner och duellkoder animeras i realtid. `OwlRig.swift` och `Owl.metal` använder Metal för att rita samma 3D-modeller som på Android och webben. Telefonen och AirPlay delar modellernas data. På startsidan studsar soffkudden och sedan möts handskarna. Varje rörelse tar 1,5 sekunder. Mellan rörelserna vilar renderingen. Spelikoner under 50 punkter visar samma 3D-modell i vila.

Tryck på ugglan för att få den att snurra. Efter en stund somnar den. Den reagerar på svar och påminner om tiden när fem sekunder återstår. Med **Minska rörelse** visas figurerna stilla. [Guiden till spelgrafiken](../../README.md#game-art-and-animation) beskriver hur modellerna byggs.

På startsidan finns **Dagens utmaning** med tio gemensamma frågor varje dag. Under **Profil → Min samling** kan du välja avatar och låsa upp en blomma efter fem rätt och en krona efter tjugo rätt i Mot alla och dueller. Dina val sparas på enheten per profil.

De 24 kategorierna, **Blandat** och okända ämnen har var sin [3D-modell](../../brand/topics) och en [bild av modellen i vila](../../brand/Categories.xcassets). Kör `node scripts/render-topic-posters.mjs` från repots rot efter en modelländring. `CategoryArtwork.swift` kopplar svenska namn, äldre namn och kategori-id till rätt bild. Testerna kontrollerar att varje modell har en egen transparent bild på 192 × 192 pixlar i den kompilerade bildkatalogen och att namnen stämmer med [ämneslistan](../../questions/taxonomy.json).

I **Mot alla**, på profilen och i duellvalet ligger ämnena i en gemensam vit lista. Raderna är minst 68 punkter höga med en 40 punkters ikon. Smala listor använder minst 60 punkter och 36 punkters ikoner. Listor, avatarer, frågor och AirPlay visar bilden av modellen direkt, även under inläsningen, med **Minska rörelse** eller om Metal saknas. Bara kategorin som rör sig behöver en Metal-yta. När rörelsen är klar återgår ikonen till samma bild.

Ett tryck på en tillgänglig kategori startar en rörelse på 420 ms samtidigt som appen begär frågan. Förhandsvisningen och frågan delar tidpunkten för trycket. När frågan kommer följer modellen den av tryckets och frågans klockor som hunnit längst. **Blandat** visar först tärningen. Den nya kategorin får sin egen rörelse. Andra frågor följer rubriken i 650 ms, även i Soffquiz och på AirPlay. Modellen vilar senast vid frågestart och rörelsen spelas aldrig om vid svar eller återanslutning. I omröstningen och samlingen ger varje tryck en rörelse, även om du avmarkerar ett ämne eller väljer samma avatar igen. Att öppna eller rulla i listan startar ingen rörelse.

Frågan ligger på en ljust smörgul panel. Svarsalternativen har samma färg tills du väljer. I alla spellägen visas frågenumret som **1 / 10** och VoiceOver läser ”Fråga 1 av 10”. Ringen visar hur många sekunder som återstår. I dueller och Mot alla ersätts klockan av beskedet om du svarade rätt, svarade fel eller inte hann svara.

## Svar i duell och Mot alla

**Mot alla** visar **Blandat** och appens ämnen direkt. Spelhistoriken och en eventuell påbörjad blandad omgång hämtas i ett enda anrop till `GET /pool`. Ämnena behåller sina platser. Nya ämnen läggs sist och ämnen som saknas på servern blir inaktiva. Vid anslutningsfel kan du hämta historiken igen utan att lämna ämneslistan. När du trycker på ett ämne visas bilden och namnet direkt på den plats där frågans introduktion börjar. För **Blandat** visas spelläget tills servern har skickat frågans kategori. Du kan avbryta med krysset medan du väntar. Ett sent svar kan då inte öppna frågan på en annan skärm.

När servern har bekräftat svaret visas **Din svarstid** direkt under frågan, i sekunder med en decimal. Om tiden tog slut utelämnas svarstiden. En eventuell förklaring står under frågan. Svårighetsgrad, statistik och källänk följer efter svarsalternativen. **Nästa fråga** är alltid inom räckhåll längst ned, även när du rullar genom en längre förklaring. Facit ligger kvar tills nästa fråga kommer.

Tryck på flaggan bredvid **Nästa fråga** för att rapportera frågan. Välj en av fem orsaker och skriv en valfri kommentar på högst 280 tecken. Rapporten skickas först när du trycker på **Skicka rapport**. Om anslutningen bryts kan du försöka igen med samma text. När servern bekräftar rapporten spärras flaggan för den frågan.

Efter kategorivalet går spelaren direkt till första frågan om servern ger klartecken och duellen fortfarande är öppen på skärmen. Motspelaren öppnar sin egen rond när det är dags. En ny fråga som öppnas direkt vid kategorivalet har normalt 420 ms till serverns starttid. Kategoribilden är redan synlig när frågan kommer, så bara de nya orden tonas in innan rubriken flyttar upp. Övriga nya frågor och Soffquiz har kvar hela introduktionen på 650 ms. En pågående fråga behåller sin ursprungliga starttid.

När du väljer en omgång eller en duellkategori ber appen om frågan i samma svar med `open: true`. Om frågan saknas används `/reveal` som vanligt. Att öppna ämneslistan eller resultatet startar ingen fråga.

Kategoribilden, kategorin och ämnet flyttar upp till en vänsterställd rad ovanför frågan och ligger kvar när rätt svar visas. Kategorin använder Familjen Grotesk i 15–16 punkter och vikt 500, ämnet 16–17 punkter och vikt 700. En liten pil skiljer namnen åt. Långa ämnen får en egen rad och identiska namn visas bara en gång. Orden behåller sina radbrytningar under rörelsen. Med **Minska rörelse** visas rubriken direkt på sin slutliga plats. `TopicMotion.swift` utgår från tiden fram till frågestart, så en återupptagen fråga behåller sin återstående svarstid. `TopicMotionTests` kontrollerar tidsförloppet och långa rubriker.

Ett tryck låser valet, markerar knappen och ger en lätt vibration på enheter med haptik. När facit kommer byter knapparna färg och symbol på plats. Rätt, fel och timeout har olika haptik.

Appen begär `application/x-ndjson` för svaren i dessa två spellägen. Första raden innehåller facit och aktiverar nästa fråga direkt. Andra raden kan fylla på med statistik. Om den saknas, kommer sent eller hör till en annan fråga behåller appen facit. Vid avbrott före facit kan spelaren skicka samma val igen. Äldre servrar som returnerar ett enda JSON-svar fungerar också.

## Facit efter en omgång

I **Blandat**, ämnesomgångar och **Dagens utmaning** ser du antal rätt och total tid överst. Om fler har spelat samma omgång ser du också din placering och kan jämföra resultaten under sista frågan.

Varje kort visar frågans kategori och rätt svar. Vid en miss ser du också ditt eget val eller **Tiden gick ut**. Välj **Missade** för att bara gå igenom missarna. Frågorna behåller sina nummer. Tryck igen för att visa alla frågor.

Tryck på ett kort med pil för att fälla ut förklaringen, källan och andelen rätt när uppgifterna finns. Appen läser allt från det hämtade resultatet. **Byt ämne** och **Spela igen** ligger kvar längst ned när du rullar. Om alla omgångar är spelade kan du välja ett annat ämne.

## Egna frågor och Året 2026

Välj **Soffquiz → Mina quiz → Skapa quiz**. Logga in med Apple eller Google om du spelar som gäst. Du kan förbereda upp till 12 quiz med 1–20 frågor per quiz utan att öppna ett rum.

Ge quizet ett namn. Tryck på **Lägg till fråga**, fyll i fyra olika svar och markera bokstaven för rätt svar. Lägg gärna till en förklaring som visas efter svaret. Tryck på **Klar** för varje fråga och sedan **Spara quiz**. För att ändra ett sparat quiz trycker du på det i listan. Menyn med tre punkter låter dig också radera det.

Som värd öppnar du **Välj quiz** i lobbyn. Välj ett sparat quiz, skapa ett nytt med **Spara och välj** eller välj **Året 2026**. Dina egna frågor visas precis som du skrev dem. Alla med rumskoden kan se dem under spelet. Den som bara spelar behöver aldrig logga in.

**Året 2026** innehåller 50 frågor om bland annat Sverige och musik. Välj mellan 1 och 50 frågor med snabbvalen, minus- och plusknapparna eller genom att skriva in antalet. Första gången föreslås 20 frågor. **Alla** väljer samtliga 50. Bekräfta med knappen under snabbvalen. Servern lottar frågorna utan upprepning inom omgången. Öppnar du kortet igen visas det antal du valt. Årsquizet finns på svenska och engelska och kräver inget konto.

Rummet använder en kopia av det valda quizet. Om du redigerar det utanför lobbyn behöver du välja det på nytt för att få med ändringarna. Vill ni rösta igen före start trycker du på quizets namn i lobbyn och väljer **Röstning**. Spelarna behåller sina tidigare röster.

## Kartfrågor

Välj **Röstning** och tryck på **Kartfrågor** i lobbyn. Kartor är avstängda i nya rum. Slår du på dem blir ungefär var femte fråga en kartfråga. I en omgång med tio frågor kommer kartan på fråga 3 och 8. Väljer ni 1–5 frågor får ni alltid en kartfråga. Egna quiz och **Året 2026** behåller sina ordinarie frågor.

Hela kortet går att trycka på. Om reglaget är grått ser värden vilka spelare som saknar kartstöd. Be dem ladda om webbsidan eller uppdatera appen och öppna samma rum igen. Rösterna finns kvar. Den som inte kan uppdatera kan lämna rummet och skanna QR-koden med mobilkameran för att gå med i webbläsaren.

Tryck på kartan för att placera nålen. Zooma, dra kartan och tryck igen för att flytta nålen. Du har 30 sekunder på dig att trycka på **Lås svar**. En gissning inom 75 km i Sverige eller 250 km på världskartan ger en poäng. När frågan stängs ser ni rätt plats och numrerade gissningar med avstånd, närmast först.

Appen hämtar kartan från **/map** i en separat WebKit-vy utan beständiga kakor. Kartan får bara områdeskod, koordinater, träffmarkeringar och besked om spelaren får sätta en nål. Namn, rumskod och biljetter stannar i appen. AirPlay visar aldrig värdens privata nål. Kör `SmokeTests/testMapQuestion` mot den lokala Worker-servern med webbbygget för att prova hela flödet.

## Spela i någon annans rum

Välj **Soffquiz → Gå med i rum**. Kontrollera koden och ditt namn innan du trycker på **Gå med**. Du får använda ett eget namn på 1–16 tecken för just det här rummet. Om någon redan har samma namn kan du ändra det direkt. Ditt profilnamn förblir detsamma.

I lobbyn kan du rösta och se dina egna val eller se vilket färdigt quiz värden har valt. När värden startar kommer frågorna automatiskt till din telefon. Svara på skärmen för att få din egen återkoppling. Efter varje fråga ser du facit och poängställningen. Stanna kvar vid slutresultatet om ni ska spela igen.

**Tillbaka** tar dig till startsidan med platsen kvar. Välj **Soffquiz** och tryck på genvägen med rumskoden för att fortsätta, även efter en omstart. Genvägen döljs efter fyra timmar. Du kan skriva in koden igen för att återuppta ett aktivt rum bland dina 32 senaste. **Lämna rummet** tar bort din plats och dina poäng efter att du bekräftat.

Länken `whoswiser://home` öppnar appen. `whoswiser://play/ABC234` fyller i rumskoden när appen öppnas på startsidan. Om du saknar profil följer koden med när du väljer spelarnamn. En länk ersätter aldrig ett pågående parti med ett nytt soffquiz. Duellinbjudningar har fem tecken och använder `whoswiser://join/ABCDE`.

## Visa Soffquiz på tv

Som värd leder du quizet och spelar med ditt profilnamn i samma app. Välj **Byt namn** i lobbyn för att använda ett annat namn på 1–16 tecken i just det här rummet. Namnet följer med vid omspel och din profil behåller sitt vanliga namn. Vill du enbart vara spelledare kan du slå av **Jag spelar också** i lobbyn. Valet går att ändra tills du startar. Visa rumskoden för appspelarna eller låt vännerna skanna QR-koden med sina mobilkameror.

Med **Röstning** vald kan alla spelare rösta på antal frågor, ämnen eller båda. Välj ett förslag eller ange **Eget antal** inom intervallet som visas. Välj upp till tre ämnen eller **Blandat** för hela frågebanken. Tryck på **Spara min röst** för att skicka valen. Du kan ändra rösten eller välja **Rensa** och **Ta bort min röst** fram till start. Värdens lobby visar löpande vilket antal och vilka ämnen som leder. Utan röster får ni tio blandade frågor.

Ämnesbilden, kategorin och rubriken flyttar upp ovanför frågan och ligger kvar under facit även i Soffquiz. Det gäller både när du spelar själv och när du bara leder quizet. I liggande helskärm delar kategori och rubrik en rad på mindre skärmar. Med **Minska rörelse** visas rubriken direkt på sin slutliga plats.

I tv-vyn och i helskärm rör sig mjuka färgfält längs kanterna i en 16-sekundersslinga. SwiftUI ritar dem lokalt och QR-koden och korten ligger stilla. Med **Minska rörelse** står bakgrunden stilla. Appen håller iOS-skärmen vaken medan tv-vyn eller helskärmsvyn är aktiv. Tv:ns eget bildskydd kan fortfarande aktiveras.

När du svarar på din egen skärm markeras valet genast. Efter serverns bekräftelse visas din svarstid och en eventuell förklaring direkt under frågan. Tiden hämtas från `yourElapsedMs` i ditt personliga rumssvar. Den utelämnas om du inte spelade, om du inte hann svara eller om servern saknar uppgiften. Värdet rensas i `Room.publicDisplay` och visas aldrig i helskärm eller på tv. Den delade skärmen väntar med förklaringen tills frågan har stängts.

När frågan stängs visas en namnbricka per spelare under det valda svaret. På din mobil är din egen bricka lila med tillägget **(du)**. Brickorna kan fördelas på flera rader. Spelare som inte hann svara står under **Inget svar**. Även om du enbart är spelledare ser du alla namn, poäng och hur många som svarade rätt. Tryck på **Nästa fråga** när alla är redo.

Värden kan välja **Ta bort** bredvid en gäst i spelarlistan och bekräfta borttagningen. Listan finns i den vanliga värdvyn under hela spelet. Tryck på **Avbryt quiz** i värdvyn eller i helskärm för att återgå till lobbyn. När du bekräftar nollställs poängen. Deltagarna behåller sina namn, rumskoden och tv-anslutningen.

Välj **Spela igen** från slutresultatet för att återgå till lobbyn med samma spelare, rumskod och tv. Ni börjar om på noll poäng och kan rösta på nytt. Vill du byta grupp kan du välja **Skapa nytt rum** i värdvyn.

- **Google Cast** – anslut mobilen och tv:n till samma wifi och tryck på **Välj tv med Google Cast**. Mottagaren `DF92C4B2` är publicerad utan kataloglistning. Du behöver inte registrera tv:ns serienummer. Knappen visas när ett Cast-ID är konfigurerat. Om en Cast-session redan finns visar den det aktuella rummet. Ljudeffekterna på tv:n är på från början. Tryck på högtalaren för att stänga av eller slå på dem. Välj **Stoppa cast** för att avsluta visningen på tv:n. Spelet fortsätter på telefonerna med samma rumskod.
- **AirPlay** – anslut telefon och Apple TV eller AirPlay-kompatibel tv till samma wifi. Öppna Kontrollcenter och välj **Skärmdubblering**. Välj tv:n och återgå till appen.
- **HDMI** – anslut telefonen eller surfplattan till tv:n med rätt adapter och välj motsvarande HDMI-ingång.

### Egen vy på tv:n

[Anslut via AirPlay](../../screens/native/ios-airplay-help.png) · [Lobbyn på tv:n](../../screens/native/ios-airplay-lobby.png) · [Värdens mobil](../../screens/native/ios-airplay-phone.png) · [Tv:n under frågan](../../screens/native/ios-airplay-tv.png) · [Tv:n efter frågan](../../screens/native/ios-airplay-reveal.png) · [Slutresultat](../../screens/native/ios-airplay-results.png)

När iOS ansluter en separat skärm visas **Egen vy på tv:n** i lobbyn. Håll appen öppen och spela på mobilen som vanligt. Tv:n visar QR-kod, röstläget och spelarna. När en fråga är öppen ser alla hur många som svarat. Ditt val, rätt eller fel och förklaringen visas bara på mobilen tills frågan stängs. Därefter visar tv:n namnen vid varje alternativ och vilka som avstod från att svara.

Precis som i Cast-vyn visas hela namn. Om alla inte ryms på en rad byter tv:n rad var 2,6 sekund. I slutresultatet står de tre första spelarna kvar på prispallen. Övriga visas två åt gången under den, med sidbyte var 3,6 sekund.

Tryck på **Egen vy på tv:n** eller tv-symbolen under en fråga för att hantera visningen. **Tv-ljud** styr de korta signalerna för nya deltagare, frågor, nedräkning och resultat. De spelas bara när iOS skickar ljudet via AirPlay eller HDMI och mobilen har ljudet på. **Pausa tv-visningen** döljer quizet medan spelet fortsätter. Avsluta AirPlay under **Skärmdubblering** i Kontrollcenter. När du lämnar rummet visas en neutral vänteskärm på tv:n.

På iOS 17–26 skapar `TelevisionSceneDelegate` ett separat fönster för den externa skärmen. Med Xcode 27 och iOS 27 används [ExternalNonInteractiveAccessory](https://developer.apple.com/documentation/swiftui/externalnoninteractiveaccessory). Båda visar `TelevisionView` med `Room.publicDisplay`, samma nedräkning som mobilen och enbart värdens befintliga rumsanslutning. Se [Apples dokumentation om externa skärmar](https://developer.apple.com/documentation/uikit/presenting-content-on-a-connected-display).

### När bara vanlig spegling är tillgänglig

Om tv:n visar exakt samma bild som mobilen kan du välja **Helskärm** och vrida mobilen på sidan. Helskärmen har QR-kod, nedräkning, fyra svar i en eller två kolumner, poäng och knappar för att starta och gå vidare. Du kan svara även här. Helskärmen visar att svaret är låst och väntar med facit, namn och förklaring tills frågan stängs. I helskärm visas alla spelare på samma sätt. Om brickorna inte ryms på en rad visar en extra bricka hur många namn som återstår. Välj **Alla svar** för att se hela listan. VoiceOver läser hela namnen även i trånga lägen.

Knappen uppe till vänster återgår till värdvyn i samma rum. Appen håller skärmen vaken i helskärm tills du lämnar vyn eller går till en annan app. Tänk på att skärmdubblering visar hela mobilskärmen, även tryck och aviseringar.

## Uppdateringar i Soffquiz

Appgäster använder samma protokoll som webbgäster. `RoomSeats` sparar en slumpmässig biljett på 32 byte som 64 hextecken i nyckelringen per server, profil och rum. Demoprofiler har bara biljetten i minnet. Gästanrop skickar `X-Room-Ticket` och `X-Question-Language` via HTTP. Varje ny anslutning till `/api/rooms/:code/ws?role=guest` identifierar platsen i första meddelandet. Varken URL:en eller gästanropen innehåller kontots token. En borttagen gäst förlorar genvägen och behåller den spärrade biljetten. En bekräftad utgång eller ett stängt rum rensar platsen. När en profil raderas rensas dess biljetter.

`LiveRoom` delar frågevy, omröstning, återanslutning och resultat mellan rollerna. Gäster får egna bekräftelser, fasbyten och utträden. Enbart värdens vy hanterar skärmar, rumsinställningar, nästa fråga och omspel.

Värden skapar eller återupptar ett rum via HTTP. När vyn är aktiv öppnar appen en WebSocket mot `/api/rooms/:code/ws` med spelsessionen i Authorization-huvudet. Över samma anslutning kommer rumsuppdateringar och värden skickar både svar och kommandot för nästa fråga. Om bekräftelsen saknas efter 1,2 sekunder försöker appen via HTTP med samma spelnummer, frågenummer och eventuella svarsval. Efter 45 sekunder utan uppdateringar går nästa sådant tryck direkt via HTTP medan appen förnyar anslutningen. Ett rum som står still skickar inga periodiska frågor till servern.

Första uppdateringen för en fråga förankrar serverns `startsAt` och `serverNow` i telefonens monotona klocka. Klockan fortsätter när andra svarar, anslutningen återupptas eller du byter visningsläge. Svaren låses upp vid start. **Nästa fråga** är tillgänglig direkt vid facit och visar att den nya frågan hämtas tills servern har bekräftat bytet.

Anslutningen förblir öppen på slutskärmen så att listan uppdateras när spelare lämnar rummet. Den stängs när appen lämnar förgrunden eller värden lämnar vyn. När appen återvänder hämtar den först rummets aktuella läge. Ett väntande svar kan bara skickas om samma fråga fortfarande är öppen och valet saknas. Ett väntande tryck på **Starta quizet** eller **Nästa fråga** gäller i högst tio sekunder.

Vid avbrott försöker appen ansluta igen efter 0,25 sekunder, sedan efter 1, 2, 4, 8, 16 och därefter 30 sekunder. Om anslutningen misslyckas eller den första uppdateringen dröjer mer än fem sekunder hämtar appen rummet via HTTP. Om facit saknas två sekunder efter sista svarstid förnyar appen anslutningen.

Appen sparar rumskoden även på slutskärmen. Vid omspel anropar den `POST /api/rooms/:code/rematch` och behåller den befintliga WebSocket-anslutningen. Värden avbryter via `POST /api/rooms/:code/cancel` eller tar bort en spelare via `POST /api/rooms/:code/kick`. Spelets nummer följer med vid alla dessa åtgärder och vid deltagande, röstning, svar och byte av fråga. Fördröjda uppdateringar från föregående spel ignoreras.

## Delad server och Chromecast

Vid byte av server, sätt en adress som både mobilerna och tv:n kan nå. Skapa `apps/ios/Local.xcconfig` för lokala inställningar. Exempelvärdena nedan behöver ersättas med er HTTPS-adress och ert registrerade Cast-ID. Xcode tolkar `//` som kommentar i en xcconfig, därav den tomma variabeln mellan snedstrecken.

```xcconfig
API_ORIGIN = https:/$()/quiz.example.org
CAST_APP_ID = ABCD1234
```

Registrera en Custom Web Receiver med adressen `https://quiz.example.org/cast` i [Cast Developer Console](https://cast.google.com/publish/). Bygg om efter ändringen. Med ett Cast-ID visas Cast-knappen i rummet. Den använder [en egen kanal](https://developers.google.com/cast/docs/ios_sender/advanced) med namnrymden `urn:x-cast:com.whoswiser.room`. Bara den publika rumskoden och ljudvalet skickas till tv:n, även vid återanslutning. Helskärmsläget i appen fungerar även utan Cast-ID. För en separat installation utanför Eagerpatch anger du ett eget utvecklarteam och en egen appidentifierare i Xcode.

**Stoppa cast** anropar [`endSessionAndStopCasting(true)`](https://developers.google.com/cast/docs/reference/ios/interface_g_c_k_session_manager) för att begära stopp även med flera anslutna avsändare. För Googles egen Cast-dialog aktiverar appen [`stopReceiverApplicationWhenEndingSession`](https://developers.google.com/cast/docs/reference/ios/interface_g_c_k_cast_options). Appen slutar skicka rumskoden så snart stoppet påbörjas. Stoppet gör inga anrop till Workern.

## Testa

Starta en separat lokal Worker med testdata på port 8787. Kör Product → Test i Xcode eller följande kommando härifrån med en installerad simulator.

```sh
xcodebuild -project WhosWiser.xcodeproj -scheme WhosWiser \
  -configuration Debug -destination 'platform=iOS Simulator,name=iPhone 16 Pro' \
  -parallel-testing-enabled NO test
```

Kör hela sviten utan ansluten extraskärm för att testa helskärm och AirPlay-guiden. För tv-vyn, välj **I/O → External Displays → 1280×720** i Simulator och kör samma kommando med `-only-testing:WhosWiserUITests/ExternalDisplayTests`. Testet kontrollerar QR-kodens innehåll, läge och storlek på den andra skärmen, ansluter en gäst, provar röstning, paus, svar, resultat och omspel och sparar båda skärmarna i testresultatet. Om tv-bilden bara fyller ett hörn efter att simulatorn startats om, välj **Disabled** och anslut sedan **1280×720** igen medan simulatorn körs. `RoomDisplayTests` kontrollerar att privata uppgifter hålls borta från tv:n.

`SocialTests` kontrollerar vänkoder, olästa meddelanden och historik. Testet med två lokala konton öppnar Vänner från gästläget, godkänner reglerna, skickar och drar tillbaka en förfrågan, accepterar en inkommande förfrågan och provar meddelanden och duellinbjudningar i båda riktningarna. Den andra spelaren använder HTTP mot samma lokala Worker som appen.

`OAuthTests` kontrollerar verifieraren, startadressen, engångskoden och avbruten inloggning. Testerna täcker också svenska och engelska inbjudningar och att gamla dueller med en enda spelare saknar valbara frågor. I simulatortesterna får en gäst varken skapa eller gå med i en duell. Testerna använder `POST /api/auth/test-account` på den lokala Workern för att kontrollera att inbjudan följer med genom inloggningen och att första spelaren får välja kategori först när ett andra konto har gått med. Kör också en riktig inloggning med varje konfigurerad leverantör från ett HTTPS-bygge.

`SmokeTests` verifierar namnet på välkomstvyn och startsidan och skapar en lokal spelare. I Mot alla kontrollerar det att svarstiden och en eventuell förklaring visas mellan frågan och svaren när facit kommer. Det öppnar rapportformuläret, väljer en orsak, sparar en skärmbild och stänger utan att skicka. Därefter provar det nästa fråga, växlar mellan de tre flikarna och kontrollerar att en duell startar direkt efter kategorivalet.

I Soffquiz provar testet att slå av och på värdens deltagande, rösta på eget antal och Blandat, ta bort rösten och välja ett ämne med två frågor. Det ansluter två gäster, provar ett upptaget namn och byter sedan värdens namn. Det besvarar frågor i både liggande helskärm och stående värdvy. Testet kontrollerar att namnen grupperas vid rätt svarsalternativ först när frågan stängts och att värdens privata återkoppling hålls borta från helskärmen.

`CouchQuizGuestTests` använder en separat värd på den lokala servern och går med från appen med gästprofil. Testet täcker namnkonflikt, röstning, återgång till startsidan, en fråga som startar när appen är i bakgrunden, svar, facit, omspel och aktivt utträde. `RoomGuestTests` kontrollerar koder, länkar, biljetter, meddelanden och anropshuvuden.

När en gäst lämnar rummet kontrollerar testet att slutresultatet uppdateras direkt. Värden startar ett omspel med fem blandade frågor och den kvarvarande gästen. Testet jämför kategorin med serverns svar, avbryter quizet som både deltagande och icke deltagande värd och tar bort gästen.

`PoolReviewTests` spelar en hel blandad omgång med två lokala gäster, jämför svaren, visar bara missarna och öppnar en förklaring. Testet kontrollerar även frågor där tiden tog slut och äldre resultat utan sparat svar.

Se skärmbilder i testresultatets bilagor. Testläget är begränsat till Debug i simulatorn, använder loopback och lämnar din vanliga spelare i nyckelringen orörd.

Testa Cast med den publika servern och en fysisk Cast-enhet på samma wifi som telefonen. Anslut tv:n, ändra ljudvalet och välj **Stoppa cast** under en fråga. Kontrollera att tv:n lämnar quizet och att spelarna kan fortsätta svara i samma rum. Växla till en annan app och tillbaka för att kontrollera att tv:n förblir frånkopplad. Anslut tv:n på nytt och upprepa stoppet via Googles egen Cast-dialog.
