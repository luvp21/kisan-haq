// Word lists for the rule-based extractor. Terms are lowercase. Latin terms
// match whole words only. Devanagari and Gujarati terms also match when a
// word starts with them, to cover suffixes such as "varsadthi".

import type { AreaUnit, Cause, FieldKey } from "./types";

export const CROP_TERMS: Record<string, readonly string[]> = {
  cotton: ["kapas", "kapaas", "cotton", "कपास", "कपस", "कपासी", "કપાસ"],
  paddy: ["dhan", "dhaan", "paddy", "धान", "डांगर", "ડાંગર"],
  rice: ["chawal", "rice", "चावल", "ચોખા"],
  wheat: ["gehu", "gehun", "wheat", "गेहूं", "गेहूँ", "गेहू", "ઘઉં"],
  soybean: ["soyabean", "soybean", "soya", "सोयाबीन", "સોયાબીન"],
  maize: ["makka", "makkai", "maize", "corn", "मक्का", "મકાઈ"],
  groundnut: ["mungfali", "moongfali", "groundnut", "मूंगफली", "मूँगफली", "મગફળી"],
  sugarcane: ["ganna", "sugarcane", "गन्ना", "શેરડી"],
  onion: ["pyaz", "pyaaz", "onion", "प्याज", "प्याज़", "ડુંગળી"],
  tomato: ["tamatar", "tomato", "टमाटर", "ટામેટા"],
  potato: ["aloo", "potato", "आलू", "બટાકા"],
  chickpea: ["chana", "chane", "gram", "चना", "चने", "ચણા"],
  pigeonpea: ["tur", "arhar", "tuar", "तुअर", "अरहर", "तूर", "તુવેર"],
  mustard: ["sarson", "sarso", "mustard", "सरसों", "सरसो", "સરસવ"],
  bajra: ["bajra", "बाजरा", "બાજરી"],
  jowar: ["jowar", "ज्वार", "જુવાર"],
  mungbean: ["moong", "mung", "मूंग", "મગ"],
  blackgram: ["urad", "उड़द", "અડદ"],
};

export const CAUSE_TERMS: Record<Cause, readonly string[]> = {
  rain: ["baarish", "barish", "baris", "barsaat", "बारिश", "बरसात", "बारीश", "वर्षा", "વરસાદ", "varsad", "rain"],
  hail: ["ole", "olaa", "olo", "ओले", "ओला", "કરા", "kara", "hail"],
  flood: ["baadh", "bhaadh", "बाढ़", "बाढ", "पूर", "પૂર", "pur", "flood"],
  drought: ["sukha", "sukhaa", "sookha", "सूखा", "सूखे", "दुष्काल", "દુષ્કાળ", "drought"],
  pest: ["keeda", "keede", "kide", "कीड़े", "कीड़ा", "कीट", "जीवात", "જીવાત", "pest"],
  disease: ["rog", "bimari", "bimaari", "रोग", "बीमारी", "રોગ", "disease"],
  storm: ["tufan", "toofan", "aandhi", "andhi", "आंधी", "तूफान", "વાવાઝોડું", "storm"],
  fire: ["aag", "आग", "આગ", "fire"],
  other: [],
};

export const UNIT_TERMS: Record<AreaUnit, readonly string[]> = {
  bigha: ["bigha", "bigah", "bighe", "vigha", "vigah", "बीघा", "बीघे", "बिघा", "વીઘા"],
  acre: ["acre", "acres", "एकड़", "एकड", "एकर", "એકર"],
  hectare: ["hectare", "hectares", "hectar", "हेक्टेयर", "हेक्टर", "હેક્ટર"],
  guntha: ["guntha", "gunta", "गुंठा", "गुंठे", "ગુંઠા"],
};

/** Number words map to their value. Decimal words cover "dedh" and "dhai". */
export const NUMBER_TERMS: Record<string, number> = {
  ek: 1, एक: 1, એક: 1, one: 1,
  be: 2, bey: 2,
  traan: 3, trann: 3, tran: 3,
  nav: 9,
  do: 2, दो: 2, બે: 2, two: 2,
  teen: 3, तीन: 3, ત્રણ: 3, three: 3,
  char: 4, chaar: 4, चार: 4, ચાર: 4, four: 4,
  paanch: 5, panch: 5, पांच: 5, पाँच: 5, પાંચ: 5, five: 5,
  chhe: 6, che: 6, छह: 6, છ: 6, six: 6,
  saat: 7, सात: 7, સાત: 7, seven: 7,
  aath: 8, आठ: 8, આઠ: 8, eight: 8,
  nau: 9, नौ: 9, નવ: 9, nine: 9,
  das: 10, दस: 10, દસ: 10, ten: 10,
  પિસ્તાલીસ: 45, पैंतालीस: 45, पिस्तालीस: 45, pistalis: 45,
  dedh: 1.5, डेढ़: 1.5, डेढ: 1.5, દોઢ: 1.5,
  dhai: 2.5, ढाई: 2.5, ઢાઈ: 2.5, અઢી: 2.5,
  aadha: 0.5, आधा: 0.5, અડધો: 0.5, half: 0.5,
};

export const TODAY_TERMS = ["aaj", "आज", "आजे", "આજે", "આજ", "today"];
export const YESTERDAY_TERMS = ["kal", "kaal", "kaale", "gaikaale", "gaikaal", "कल", "काल", "કાલે", "ગઈકાલે", "ગઇકાલે", "yesterday"];
export const DAY_BEFORE_TERMS = ["parso", "parson", "परसों", "परसो"];
export const AGO_TERMS = ["pehle", "पहले", "પહેલા", "પહેલાં", "ago"];
export const DAY_NOUN_TERMS = ["din", "दिन", "દિવસ", "day", "days"];

export const PERIOD_TERMS: Record<string, readonly string[]> = {
  morning: ["subah", "savere", "savera", "savare", "savaare", "सुबह", "सवेरे", "सवेरा", "સવારે", "સવારમાં"],
  afternoon: ["dopahar", "bapore", "dopahare", "दोपहर", "બપોરે", "બપોર"],
  evening: ["shaam", "sham", "saanje", "sanje", "saanjh", "sanjh", "शाम", "सांझ", "સાંજે", "સાંજ"],
  night: ["raat", "raate", "ratre", "रात", "रात्रि", "રાત", "રાત્રે"],
};

export const VILLAGE_KEYWORDS = [
  "gaon", "gaam", "gao", "village", "गांव", "गाँव", "गाव", "गाम", "ગામ",
];
/** Filler words dropped from the start of a village answer. */
export const VILLAGE_FILLER = [
  "mera", "mere", "hamara", "hamare", "my", "our",
  "मेरा", "मेरे", "हमारा", "हमारे", "ka", "ke", "का", "के", "નું", "ની",
  "મારું", "મારા", "મારી", "અમારું", "અમારા", "marun", "mara",
  ...VILLAGE_KEYWORDS,
];
/** Words that end a village name. */
export const VILLAGE_STOP = [
  "hai", "he", "hain", "chhe", "che", "है", "हैं", "छे", "છે", "mein", "me", "ma", "में", "માં",
  "se", "से", "થી", "ke", "ki", "के", "की", "ની", "નું",
];

/** Words spoken between parts of a survey number, such as "45 by 2" or "45 slash 2". */
export const SLASH_TERMS = ["by", "slash", "બાય", "સ્લેશ", "बाय", "स्लैश", "स्लेश"];

export const SURVEY_KEYWORDS = [
  "khasra", "khasro", "khasara", "khata", "khatauni", "survey",
  "खसरा", "खसरे", "खाता", "खतौनी", "ખસરા", "ખાતા", "સર્વે",
];

// Only clear affirmatives. "theek" and "ok" are not accepted: the spec needs an
// explicit "haan" or the Confirm button before a report is created.
export const YES_TERMS = [
  "haan", "haa", "han", "ha", "ji", "हाँ", "हां", "हा", "जी", "હા", "હાં", "yes",
];
export const NO_TERMS = [
  "nahi", "nahin", "nhi", "na", "naa", "नहीं", "नही", "ना", "ના", "નહીં", "no",
];
export const UNSURE_TERMS = [
  "pata", "khabar", "malum", "maloom", "पता", "खबर", "मालूम", "ખબર", "માલૂમ", "unsure",
];

export const RESTART_TERMS = ["restart", "shuru", "start", "शुरू", "શરૂ"];
export const BACK_TERMS = ["peeche", "pichhe", "pichle", "pichla", "back", "पीछे", "पिछला", "પાછળ"];
export const REPEAT_TERMS = ["repeat", "dobara", "दोबारा", "ફરીથી", "ફરી"];
export const CHANGE_TERMS = [
  "badlo", "badlu", "badal", "बदलो", "बदल", "बदलिए", "બદલો", "change",
  "sudhar", "sudharo", "सुधारो", "सुधार", "સુધારો",
];

/** Words that name a field during a change request. */
export const TARGET_TERMS: Record<FieldKey, readonly string[]> = {
  crop: ["fasal", "pak", "crop", "फसल", "ફસલ"],
  cause: ["karan", "kaaran", "cause", "कारण", "કારણ"],
  damageDate: ["tarikh", "taarikh", "date", "तारीख", "તારીખ"],
  damageTime: ["samay", "time", "समय", "સમય"],
  area: ["rakba", "raqba", "area", "vistar", "रकबा", "વિસ્તાર"],
  areaUnit: [],
  village: VILLAGE_KEYWORDS,
  surveyNumber: SURVEY_KEYWORDS,
  insured: ["bima", "beema", "vima", "vimo", "insurance", "insured", "बीमा", "બીમા", "વીમો"],
};
