export type Lang = 'en' | 'ar';

export const detectLang = (text: string, fallback: Lang = 'en'): Lang =>
  /[\u0600-\u06FF]/.test(text) ? 'ar' : /[a-z]/i.test(text) ? 'en' : fallback;

type Msg = Record<Lang, string>;

const m = {
  welcome: {
    en: 'Welcome to our supermarket! 🛒\nSend the items you want (e.g. "2 milk, 1 kg tomatoes"). You can send several messages, then type *done*.\nType *cancel* at any time to start over.',
    ar: 'أهلاً بك في السوبر ماركت! 🛒\nاكتب الأصناف التي تريدها (مثال: "٢ لبن، ١ كيلو طماطم"). يمكنك إرسال عدة رسائل ثم اكتب *تم*.\nاكتب *إلغاء* في أي وقت للبدء من جديد.',
  },
  itemsAdded: {
    en: 'Added ✅ Send more items, or type *done* to continue.',
    ar: 'تمت الإضافة ✅ أرسل المزيد أو اكتب *تم* للمتابعة.',
  },
  noItems: {
    en: 'Your list is empty. Please send the items you want first.',
    ar: 'القائمة فارغة. أرسل الأصناف التي تريدها أولاً.',
  },
  textOnly: {
    en: 'Please send text messages only.',
    ar: 'من فضلك أرسل رسائل نصية فقط.',
  },
  askAddressNew: {
    en: 'Please type your full delivery address (street, building, area, city).',
    ar: 'من فضلك اكتب عنوان التوصيل بالكامل (الشارع، المبنى، المنطقة، المدينة).',
  },
  addressShort: {
    en: 'That address looks too short. Please type the full delivery address.',
    ar: 'العنوان قصير جداً. من فضلك اكتب عنوان التوصيل بالكامل.',
  },
  cancelled: {
    en: 'Cancelled. Send a message whenever you want to order again.',
    ar: 'تم الإلغاء. أرسل رسالة في أي وقت لبدء طلب جديد.',
  },
  confirmYesNo: {
    en: 'Please answer *yes* to place the order or *no* to cancel.',
    ar: 'من فضلك أجب بـ *نعم* لتأكيد الطلب أو *لا* للإلغاء.',
  },
  declined: {
    en: 'Order not placed. Send a message to start again.',
    ar: 'لم يتم إرسال الطلب. أرسل رسالة للبدء من جديد.',
  },
  blocked: {
    en: 'Sorry, we cannot take orders from this number. Please contact the store.',
    ar: 'عذراً، لا يمكننا استقبال طلبات من هذا الرقم. تواصل مع المتجر.',
  },
  unsupportedNumber: {
    en: 'Sorry, only Egyptian mobile numbers are supported for now.',
    ar: 'عذراً، نقبل الأرقام المصرية فقط حالياً.',
  },
  failed: {
    en: 'Sorry, something went wrong. Please try again in a moment.',
    ar: 'عذراً، حدث خطأ ما. حاول مرة أخرى بعد قليل.',
  },
} satisfies Record<string, Msg>;

export const t = (key: keyof typeof m, lang: Lang): string => m[key][lang];

export const chooseAddress = (
  lang: Lang,
  addresses: { text: string; isDefault: boolean }[],
): string => {
  const lines = addresses.map((a, i) => `${i + 1}. ${a.text}${a.isDefault ? ' ⭐' : ''}`);
  return lang === 'ar'
    ? `اختر عنوان التوصيل برقمه:\n${lines.join('\n')}\nأو اكتب عنواناً جديداً.`
    : `Choose a delivery address by number:\n${lines.join('\n')}\nor type a new address.`;
};

export const confirmOrder = (lang: Lang, items: string[], address: string): string =>
  lang === 'ar'
    ? `تأكيد الطلب:\n🛒 ${items.join('\n')}\n📍 ${address}\n\nهل تريد إرسال الطلب؟ (*نعم* / *لا*)`
    : `Please confirm your order:\n🛒 ${items.join('\n')}\n📍 ${address}\n\nPlace this order? (*yes* / *no*)`;

export const orderPlaced = (lang: Lang, code: string): string =>
  lang === 'ar'
    ? `تم استلام طلبك ✅\nرقم الطلب: *${code}*\nسنتواصل معك قريباً.`
    : `Your order is placed ✅\nOrder number: *${code}*\nWe will be in touch shortly.`;

const normalize = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[.!؟?]+$/u, '');

export const isCancel = (text: string): boolean =>
  ['cancel', 'stop', 'إلغاء', 'الغاء', 'الغاء الطلب'].includes(normalize(text));
export const isDone = (text: string): boolean =>
  ['done', 'تم', 'خلص', 'انتهيت'].includes(normalize(text));
export const isYes = (text: string): boolean =>
  ['yes', 'y', 'ok', 'confirm', 'نعم', 'ايوه', 'أيوه', 'تأكيد'].includes(normalize(text));
export const isNo = (text: string): boolean => ['no', 'n', 'لا', 'لأ'].includes(normalize(text));
export const isGreeting = (text: string): boolean =>
  ['hi', 'hello', 'hey', 'start', 'مرحبا', 'مرحباً', 'اهلا', 'أهلا', 'السلام عليكم'].includes(
    normalize(text),
  );
