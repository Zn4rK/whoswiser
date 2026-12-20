// Conservative first pass for short, plain-text conversations. Reports and human
// review are still needed: a word list can't infer intent or cover every language.
const unsafe = /(?:^|[^\p{L}])(?:hora|horunge|fitta|kukhuvud|bögjävel|nigger|negerjävel|kuksugare|jävla\s+idiot|kys|kill\s+yourself|fuck\s+you|bitch|cunt|dickhead|nudes?|porr|porn|sexting|skicka\s+nakenbilder|ta\s+livet\s+av\s+dig|jag\s+(?:ska\s+)?(?:döda|dödar|våldta|våldtar)\s+dig)(?!\p{L})/iu;
const links = /(?:https?:|www\s*\.|[\p{L}\d_-]+\s*@\s*[\p{L}\d_-]+|[\p{L}\d_-]+\.(?:com|net|org|io|se|me|nu|gg|app|co|xyz|info|dev|ly|ru|de|dk|no|fi|uk|tv)(?!\p{L})|[\p{L}][\p{L}\d-]*\.[\p{L}]{2,}(?:\/|\s|$))/iu;
const phone = /(?:\p{Nd}[\s().+-]*){7,}/u;

export function permittedText(text: string): boolean {
  const clean = text.normalize("NFKC");
  if (clean.split("\n").length > 5 || !clean.replace(/[\s\p{Cf}\p{Mn}]/gu, "")) return false;
  if (/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069\p{Cs}]/u.test(clean)) return false;
  const comparable = clean.replace(/\p{Cf}/gu, "");
  return !unsafe.test(comparable) && !links.test(comparable) && !phone.test(comparable);
}
