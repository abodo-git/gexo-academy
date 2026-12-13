/**
 * وصلة الدفع. هذا هو الموضع الوحيد الذي يُوصَل فيه مزوّد الدفع.
 *
 * لم يُختر المزوّد بعد، فالدالة تعيد null، والصفحة تعرض زرًّا معطّلًا ونصًّا
 * يقول ذلك. لا نموذج بطاقة في هذا الموقع، ولا زرّ يبدو أنه يحصّل ثم لا يفعل.
 *
 * حين يُقرَّر المزوّد (Paymob مثلًا، أو Stripe أو Paddle إذا كان هناك كيان
 * خارج مصر): تُنفَّذ هذه الدالة فتعيد رابط صفحة الدفع التي يستضيفها المزوّد،
 * ويُبنى الرابط من السعر في ملف الباقات. لا يتغيّر شيء في الصفحة نفسها.
 */
export interface CheckoutContext {
  readonly planId: string;
  /** بالقرش، كما يصل من ملف اللوحة: 199.00 ج.م = 19900. */
  readonly amountMinor: number;
  readonly currencyCode: string;
}

export type CheckoutHref = (context: CheckoutContext) => string;

export const checkoutHref: CheckoutHref | null = null;
