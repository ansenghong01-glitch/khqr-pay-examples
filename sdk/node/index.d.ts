export type PaymentStatus = "Pending" | "Paid" | "Expired" | "Failed" | "UnderPaid";
export interface Payment {
  id: number; type: "bakong" | "aba"; amount: number; status: PaymentStatus;
  expires_at: string; qr?: string; qr_image?: string; checkout_url: string; md5?: string;
  aba_deeplink?: string; aba_deeplink_android?: string;
}
export interface CreateOptions { amount: number; webhook?: string; idempotencyKey?: string }
export interface WebhookEvent { event: "payment.update"; id: number; type: "bakong" | "aba"; status: PaymentStatus; amount: number; md5: string; time: string }
export class KhqrPayError extends Error { code: string; status: number; response?: unknown }
export class KhqrPay {
  constructor(opts: { apiKey: string; baseUrl?: string; timeoutMs?: number; retries?: number });
  createBakong(opts: CreateOptions): Promise<Payment & { ok: true }>;
  createAba(opts: CreateOptions): Promise<Payment & { ok: true }>;
  getPayment(id: string | number): Promise<Payment>;
  listPayments(opts?: { limit?: number }): Promise<Payment[]>;
  health(): Promise<{ ok: boolean }>;
  waitForPayment(id: string | number, opts?: { intervalMs?: number; timeoutMs?: number; onUpdate?: (p: Payment) => void }): Promise<Payment>;
  static isFinal(status: string): boolean;
  static verifyWebhook(rawBody: Buffer | string, signatureHeader: string | undefined, secret?: string): boolean;
  static webhookHandler(opts: { secret?: string; onEvent: (e: WebhookEvent, meta: { delivery?: string }) => void | Promise<void>; seenStore?: Set<string> }): (req: any, res: any) => void;
}
export const FINAL: Set<string>;
