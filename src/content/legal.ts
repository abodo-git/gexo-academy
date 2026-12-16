/**
 * The two legal pages, as drafts, in both languages.
 *
 * Written from what this product actually does rather than from a template: the tables it holds, the cookies it sets,
 * the deletion that really cascades and the two records that deliberately survive it, the export that exists today.
 * A policy copied from another site describes another site, and the first person to read it against the code finds
 * every difference.
 *
 * **Three blanks, and only three**, because a draft with forty brackets is a draft nobody finishes:
 *   1. the legal entity and its registration number,
 *   2. the address a privacy request goes to,
 *   3. the governing law and the courts that hear a dispute.
 * They are marked `{{...}}` in the text so a search finds all of them, and they are listed in `BLANKS` so the tests
 * can assert the drafts are still drafts.
 *
 * This is not legal advice and the pages say so on their face. It is a draft for a lawyer to review and for the owner
 * to fill.
 */
export const BLANKS = ['ENTITY', 'PRIVACY_CONTACT', 'GOVERNING_LAW'] as const;

export interface LegalSection {
  readonly heading: string;
  readonly body: readonly string[];
}

export interface LegalPage {
  readonly title: string;
  readonly lead: string;
  readonly sections: readonly LegalSection[];
}

export const DRAFT_NOTICE: Record<'ar' | 'en', string> = {
  ar: 'مسوّدة: هذا النص كتبه من بنى الموقع من الكود، وليس مشورة قانونية. فيه ثلاثة فراغات يملؤها صاحب الأكاديمية، ثم يراجعه محامٍ قبل النشر.',
  en: 'Draft: written from the code by whoever built the site, and not legal advice. It has three blanks for the academy owner to fill, and a lawyer reviews it before it is published.',
};

export const PRIVACY: Record<'ar' | 'en', LegalPage> = {
  ar: {
    title: 'سياسة الخصوصية',
    lead: 'ما نحفظه عنك، ولماذا، وما تستطيع أن تفعله به بنفسك.',
    sections: [
      {
        heading: 'من نحن',
        body: ['الأكاديمية تشغّلها {{ENTITY}}. للطلبات المتعلقة ببياناتك: {{PRIVACY_CONTACT}}.'],
      },
      {
        heading: 'ما نحفظه',
        body: [
          'حسابك: الاسم والبريد، وصورة إن وضعتها، واللغة والمنطقة الزمنية.',
          'تعلّمك: تقدّمك في الدروس، وإجاباتك في التمارين، والأدلة التي ترسلها لمراجعتها، وشهاداتك.',
          'مشاركاتك: أسئلتك وأجوبتك وتقييماتك وأصواتك وملاحظاتك على المسارات.',
          'الدفع: سجل بالعملية ومبلغها وحالتها. لا نحفظ رقم بطاقة: الدفع يتم على صفحة مزوّد الدفع، ولا يمر بنا.',
          'سجلّ الإدارة: من فعل ماذا ومتى، للعمليات الحساسة مثل النشر وتغيير الأدوار. هذا السجل يبقى حتى بعد حذف الحساب، لأنه السجل الذي يُسأل عنه صاحب الأكاديمية.',
        ],
      },
      {
        heading: 'ملفات تعريف الارتباط',
        body: [
          'ملف واحد للجلسة بعد تسجيل الدخول، وملف مؤقت لعشر دقائق أثناء تفعيل التحقق بخطوتين. لا نستخدم ملفات تتبّع ولا إعلانات.',
        ],
      },
      {
        heading: 'من يعالج البيانات',
        body: [
          'مزوّد الاستضافة الذي يشغّل الخادم وقاعدة البيانات، ومزوّد الدفع عند الشراء، ومزوّد البريد الذي يرسل رابط الدخول. لا نبيع بياناتك ولا نشاركها لأي غرض آخر.',
        ],
      },
      {
        heading: 'حقوقك',
        body: [
          'تستطيع تنزيل كل ما نحفظه عنك كملف من صفحة حسابك، دون أن تطلب من أحد.',
          'وتستطيع حذف حسابك من الصفحة نفسها: يُمحى تقدّمك وأدلتك ومراجعاتك وأصواتك وجلستك، وتبقى الشهادات التي أُصدرت (بلا ارتباط بحساب) وسجلّ الإدارة كما هو مكتوب أعلاه.',
        ],
      },
      {
        heading: 'مدة الحفظ',
        body: [
          'نحفظ بيانات الحساب ما دام الحساب قائماً. بعد الحذف لا يبقى منها شيء إلا ما ذُكر صريحاً في الفقرة السابقة.',
        ],
      },
    ],
  },
  en: {
    title: 'Privacy policy',
    lead: 'What we keep about you, why, and what you can do about it yourself.',
    sections: [
      {
        heading: 'Who we are',
        body: ['The academy is operated by {{ENTITY}}. For requests about your data: {{PRIVACY_CONTACT}}.'],
      },
      {
        heading: 'What we keep',
        body: [
          'Your account: name, email, an image if you set one, your language and time zone.',
          'Your learning: progress through lessons, quiz answers, the proofs you submit for review, and your certificates.',
          'What you post: your questions, answers, ratings, votes and track reviews.',
          'Payment: a record of the transaction, its amount and its state. We do not keep a card number - payment happens on the provider’s page and does not pass through us.',
          'An audit log: who did what and when, for sensitive operations such as publishing and changing roles. This log survives account deletion, because it is the record the academy owner answers for.',
        ],
      },
      {
        heading: 'Cookies',
        body: [
          'One session cookie after sign-in, and one ten-minute cookie while two-step verification is being set up. No tracking cookies and no advertising.',
        ],
      },
      {
        heading: 'Who processes it',
        body: [
          'The host running the server and the database, the payment provider at checkout, and the mail provider that sends the sign-in link. We do not sell your data or share it for any other purpose.',
        ],
      },
      {
        heading: 'Your rights',
        body: [
          'You can download everything we hold about you as a file from your account page, without asking anyone.',
          'You can delete your account from the same page: your progress, proofs, reviews, votes and session are erased, and certificates already issued stay valid without a link to the account, as does the audit log described above.',
        ],
      },
      {
        heading: 'How long',
        body: [
          'Account data is kept while the account exists. After deletion nothing of it remains except what the paragraph above names.',
        ],
      },
    ],
  },
};

export const TERMS: Record<'ar' | 'en', LegalPage> = {
  ar: {
    title: 'شروط الاستخدام',
    lead: 'ما تدفعه، وما تحصل عليه، وما لا نضمنه.',
    sections: [
      {
        heading: 'الخدمة',
        body: ['الأكاديمية موقع تعليمي يشغّله {{ENTITY}}. باستخدامك له توافق على هذه الشروط.'],
      },
      {
        heading: 'حسابك',
        body: [
          'الدخول برابط يُرسل إلى بريدك، فلا تحتفظ بكلمة سر. أنت مسؤول عن بريدك، وعن أي نشاط يحدث من حسابك.',
          'يمكن لصاحب الأكاديمية إيقاف حساب يخالف هذه الشروط أو ينشر ما يضرّ غيره.',
        ],
      },
      {
        heading: 'الدفع والاشتراك',
        body: [
          'الأسعار معروضة بالجنيه المصري وتشمل ما يظهر عند الدفع. الدفع يتم عبر مزوّد دفع خارجي وتخضع عمليتك لشروطه.',
          'الاشتراك يتجدّد حسب ما تختاره عند الشراء، ويمكن إلغاؤه من صفحة حسابك.',
        ],
      },
      {
        heading: 'المحتوى',
        body: [
          'الدروس ملك صاحب الأكاديمية ومن كتبها. حسابك يمنحك حق التعلّم الشخصي، لا حق إعادة النشر أو البيع.',
          'ما تنشره من أسئلة وأجوبة يبقى ملكك، وتمنحنا حق عرضه داخل الموقع لمن يدرسه.',
        ],
      },
      {
        heading: 'المسؤولية',
        body: [
          'نسعى أن يعمل الموقع دائماً، ولا نضمن انقطاعاً صفراً. لا نضمن نتيجة تعليمية بعينها، ولا نتحمّل أكثر من المبلغ الذي دفعته عن آخر فترة اشتراك.',
          'القانون الحاكم: {{GOVERNING_LAW}}.',
        ],
      },
    ],
  },
  en: {
    title: 'Terms of use',
    lead: 'What you pay, what you get, and what we do not promise.',
    sections: [
      {
        heading: 'The service',
        body: [
          'The academy is a learning site operated by {{ENTITY}}. By using it you agree to these terms.',
        ],
      },
      {
        heading: 'Your account',
        body: [
          'Sign-in is a link sent to your email, so there is no password to keep. You are responsible for your mailbox and for activity from your account.',
          'The academy owner may suspend an account that breaks these terms or publishes what harms others.',
        ],
      },
      {
        heading: 'Payment and subscription',
        body: [
          'Prices are shown in Egyptian pounds and include what is shown at checkout. Payment is taken by an external provider and your transaction is subject to its terms.',
          'A subscription renews as chosen at purchase and can be cancelled from your account page.',
        ],
      },
      {
        heading: 'Content',
        body: [
          'The lessons belong to the academy and the people who wrote them. Your account grants personal learning, not the right to republish or resell.',
          'What you post stays yours, and you give us the right to show it on the site to the people studying it.',
        ],
      },
      {
        heading: 'Liability',
        body: [
          'We work to keep the site running and do not promise zero downtime. We do not promise a particular learning outcome, and our liability is limited to what you paid for the most recent subscription period.',
          'Governing law: {{GOVERNING_LAW}}.',
        ],
      },
    ],
  },
};

/** Every blank in one page's text, so a test can prove the draft still has exactly the three it should. */
export function blanksIn(page: LegalPage): readonly string[] {
  const text = [page.lead, ...page.sections.flatMap((section) => [section.heading, ...section.body])].join(
    ' ',
  );
  return BLANKS.filter((blank) => text.includes(`{{${blank}}}`));
}
