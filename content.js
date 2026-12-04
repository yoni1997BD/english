// The only content source. Ids are permanent and never reused. Changing an expression's text means rev + 1;
// removing one means retired: true (it stays here so old reviews still make sense). See README.md.
// `accept` lists other spellings of the same expression that count as an exact typed match.
// Situations are written gender-neutral; the screen adds "התגובה שלך באנגלית:" under them.

export const CONTENT_VERSION = "2026-12-04.1";

export const CATEGORIES = { "opinions-agreement": "Expressing Opinions and Agreement" };

export const EXPRESSIONS = [
  {
    id: "exp-0001", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "I see where you're coming from",
    he: "אני מבין מאיפה אתה מגיע",
    accept: ["I see where you are coming from"],
    examples: [
      { en: "I see where you're coming from, but I still think we should wait until next quarter.",
        he: "אני מבין מאיפה אתה מגיע, אבל אני עדיין חושב שכדאי לחכות לרבעון הבא." },
      { en: "I see where you're coming from. Moving to a new city is a big decision.",
        he: "אני מבין מאיפה אתה מגיע. מעבר לעיר חדשה זו החלטה גדולה." },
    ],
    situation: {
      he: "בשיחת מכירה, לקוח אומר שהמחיר גבוה מדי לעסק קטן כמו שלו. רוצים להראות שמבינים את החשש שלו, ואז להסביר למה זה משתלם.",
      response: { en: "I see where you're coming from. Let me show you how it pays for itself in the first month.",
                  he: "אני מבין מאיפה אתה מגיע. תן לי להראות לך איך זה מחזיר את עצמו כבר בחודש הראשון." },
    },
  },
  {
    id: "exp-0002", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "You have a point",
    he: "יש משהו במה שאתה אומר",
    accept: [],
    examples: [
      { en: "You have a point. We probably should have tested it before the launch.",
        he: "יש משהו במה שאתה אומר. כנראה שהיינו צריכים לבדוק את זה לפני ההשקה." },
      { en: "Okay, you have a point. Taking the train would be cheaper than driving.",
        he: "אוקיי, יש משהו במה שאתה אומר. לנסוע ברכבת יהיה זול יותר מאשר לנסוע באוטו." },
    ],
    situation: {
      he: "חבר אומר שכדאי לצאת לשדה התעופה מוקדם יותר, כי ביום שישי בבוקר תמיד יש פקקים. התוכנית הייתה לצאת מאוחר יותר, אבל הטיעון שלו משכנע.",
      response: { en: "You have a point. Let's leave an hour earlier, just to be safe.",
                  he: "יש משהו במה שאתה אומר. בוא נצא שעה קודם, ליתר ביטחון." },
    },
  },
  {
    id: "exp-0003", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "That's a fair point",
    he: "זאת נקודה לגיטימית",
    accept: ["That is a fair point"],
    examples: [
      { en: "That's a fair point. I hadn't thought about the extra shipping costs.",
        he: "זאת נקודה לגיטימית. לא חשבתי על עלויות המשלוח הנוספות." },
      { en: "That's a fair point, but the deadline still doesn't give us much time.",
        he: "זאת נקודה לגיטימית, אבל הדדליין עדיין לא משאיר לנו הרבה זמן." },
    ],
    situation: {
      he: "בישיבת צוות, מישהו מעיר שאם משיקים את הפיצ׳ר החדש ביום חמישי בערב, אף אחד לא יהיה זמין לטפל בתקלות בסוף השבוע. ההערה במקום.",
      response: { en: "That's a fair point. Let's push the launch to next week.",
                  he: "זאת נקודה לגיטימית. בואו נדחה את ההשקה לשבוע הבא." },
    },
  },
  {
    id: "exp-0004", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "I couldn't agree more",
    he: "אני מסכים איתך לחלוטין",
    accept: ["I could not agree more"],
    examples: [
      { en: "I couldn't agree more. This team really needs another developer.",
        he: "אני מסכים איתך לחלוטין. הצוות הזה באמת צריך עוד מפתח." },
      { en: "I couldn't agree more with what you said about work-life balance.",
        he: "אני מסכים לחלוטין עם מה שאמרת על האיזון בין העבודה לחיים הפרטיים." },
    ],
    situation: {
      he: 'חברה אומרת: "החופשה הכי טובה היא בלי שום תוכניות – רק ים, ספר ושקט." זו בדיוק גם הדעה שלך.',
      response: { en: "I couldn't agree more. No plans, no alarms, just the beach.",
                  he: "אני מסכים איתך לחלוטין. בלי תוכניות, בלי שעון מעורר, רק חוף." },
    },
  },
  {
    id: "exp-0005", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "I wouldn't go that far",
    he: "לא הייתי מרחיק לכת עד כדי כך",
    accept: ["I would not go that far"],
    examples: [
      { en: "A disaster? I wouldn't go that far. It just needs more work.",
        he: "אסון? לא הייתי מרחיק לכת עד כדי כך. זה פשוט צריך עוד עבודה." },
      { en: "Calling it a scam? I wouldn't go that far, but it's definitely overpriced.",
        he: "לקרוא לזה עוקץ? לא הייתי מרחיק לכת עד כדי כך, אבל זה בהחלט יקר מדי." },
    ],
    situation: {
      he: 'בפגישה, מישהו מהצוות אומר: "הלקוח הזה לא רציני, צריך לוותר עליו." זו הגזמה – הלקוח פשוט איטי בתגובות.',
      response: { en: "I wouldn't go that far. They're just slow to reply.",
                  he: "לא הייתי מרחיק לכת עד כדי כך. הם פשוט איטיים בתגובות." },
    },
  },
  {
    id: "exp-0006", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "That's one way to look at it",
    he: "זו דרך אחת להסתכל על זה",
    accept: ["That is one way to look at it"],
    examples: [
      { en: "That's one way to look at it, but I see it more as an opportunity than a risk.",
        he: "זו דרך אחת להסתכל על זה, אבל אני רואה בזה יותר הזדמנות מאשר סיכון." },
      { en: "Sure, that's one way to look at it. Personally, I think we just got unlucky.",
        he: "בטח, זו דרך אחת להסתכל על זה. אישית, אני חושב שפשוט לא היה לנו מזל." },
    ],
    situation: {
      he: 'חבר שפוטר מהעבודה אומר: "זהו, הכול נגמר." נראה שדווקא יש כאן הזדמנות למצוא משהו שמתאים לו יותר.',
      response: { en: "That's one way to look at it. Or maybe it's your chance to find something you actually enjoy.",
                  he: "זו דרך אחת להסתכל על זה. או שאולי זו ההזדמנות שלך למצוא משהו שבאמת תיהנה ממנו." },
    },
  },
  {
    id: "exp-0007", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "As far as I'm concerned",
    he: "מבחינתי",
    accept: ["As far as I am concerned"],
    examples: [
      { en: "As far as I'm concerned, we can start tomorrow.",
        he: "מבחינתי, אנחנו יכולים להתחיל מחר." },
      { en: "As far as I'm concerned, the price is fine. It's the contract terms I'm worried about.",
        he: "מבחינתי המחיר בסדר. מה שמדאיג אותי זה תנאי החוזה." },
    ],
    situation: {
      he: "שותף לדירה שואל אם זה בסדר שחבר שלו יישן אצלכם בסלון כמה לילות. מצדך אין שום בעיה.",
      response: { en: "As far as I'm concerned, it's totally fine. Just let me know when he's coming.",
                  he: "מבחינתי, זה לגמרי בסדר. רק תגיד לי מתי הוא מגיע." },
    },
  },
  {
    id: "exp-0008", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "Now that you mention it",
    he: "עכשיו כשאתה מזכיר את זה",
    accept: [],
    examples: [
      { en: "Now that you mention it, I haven't seen Dan at the office all week.",
        he: "עכשיו כשאתה מזכיר את זה, לא ראיתי את דן במשרד כל השבוע." },
      { en: "Now that you mention it, the app has been kind of slow lately.",
        he: "עכשיו כשאתה מזכיר את זה, האפליקציה באמת קצת איטית לאחרונה." },
    ],
    situation: {
      he: "חבר שואל אם שמת לב שבית הקפה הקבוע שלכם כמעט ריק בזמן האחרון. לא חשבת על זה קודם, אבל זה נכון.",
      response: { en: "Now that you mention it, I haven't seen many people there lately.",
                  he: "עכשיו כשאתה מזכיר את זה, באמת לא ראיתי שם הרבה אנשים לאחרונה." },
    },
  },
  {
    id: "exp-0009", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "I beg to differ",
    he: "אני דווקא לא מסכים",
    accept: [],
    examples: [
      { en: "I beg to differ. The numbers show the exact opposite.",
        he: "אני דווקא לא מסכים. המספרים מראים בדיוק את ההפך." },
      { en: "You think pineapple doesn't belong on pizza? I beg to differ.",
        he: "אתה חושב שאננס לא שייך לפיצה? אני דווקא לא מסכים." },
    ],
    situation: {
      he: "בדיון בכיתה, מישהו טוען שאין טעם ללמוד מתמטיקה כי יש מחשבונים. הטענה הזאת שגויה, ורוצים לחלוק עליה בנימוס אבל בתקיפות.",
      response: { en: "I beg to differ. A calculator can't teach you how to think through a problem.",
                  he: "אני דווקא לא מסכים. מחשבון לא ילמד אותך איך לחשוב על בעיה." },
    },
  },
  {
    id: "exp-0010", rev: 1, category: "opinions-agreement", added: "2026-12-04",
    en: "I wouldn't necessarily say that",
    he: "לא בהכרח הייתי אומר את זה",
    accept: ["I would not necessarily say that"],
    examples: [
      { en: "I wouldn't necessarily say that. It really depends on the situation.",
        he: "לא בהכרח הייתי אומר את זה. זה באמת תלוי במצב." },
      { en: "Expensive means better? I wouldn't necessarily say that.",
        he: "יקר זה אומר טוב יותר? לא בהכרח הייתי אומר את זה." },
    ],
    situation: {
      he: 'חבר אומר: "בתל אביב אי אפשר למצוא דירה טובה במחיר סביר." זה לא ממש מדויק, ורוצים לחלוק עליו בעדינות.',
      response: { en: "I wouldn't necessarily say that. You just have to look a bit farther from the center.",
                  he: "לא בהכרח הייתי אומר את זה. פשוט צריך לחפש קצת יותר רחוק מהמרכז." },
    },
  },
];
