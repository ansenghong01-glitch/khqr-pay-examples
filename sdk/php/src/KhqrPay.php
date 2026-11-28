<?php
declare(strict_types=1);

/**
 * KhqrPay — tiny zero-dependency client for the KHQR PAY API (https://khqrpay.site/docs). PHP 7.4+ with ext-curl.
 */
class KhqrPayException extends RuntimeException
{
    public string $errorCode;
    public int $httpStatus;
    public function __construct(string $message, string $errorCode = 'unknown_error', int $httpStatus = 0)
    {
        parent::__construct($message);
        $this->errorCode = $errorCode;
        $this->httpStatus = $httpStatus;
    }
}

class KhqrPay
{
    public const FINAL_STATUSES = ['Paid', 'Expired', 'Failed', 'UnderPaid'];
    private string $apiKey;
    private string $baseUrl;
    private int $timeout;
    private int $retries;

    public function __construct(string $apiKey, string $baseUrl = 'https://khqrpay.site', int $timeout = 15, int $retries = 2)
    {
        if ($apiKey === '') throw new InvalidArgumentException('apiKey is required');
        $this->apiKey = $apiKey;
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->timeout = $timeout;
        $this->retries = $retries;
    }

    private function request(string $method, string $path, ?array $body = null, array $headers = [], ?bool $retryable = null): array
    {
        $retryable = $retryable ?? ($method === 'GET');
        $attempts = 1 + ($retryable ? $this->retries : 0);
        for ($i = 0; $i < $attempts; $i++) {
            if ($i) usleep((int)(300000 * (2 ** ($i - 1))));
            $h = array_merge(["Authorization: Bearer {$this->apiKey}", 'Accept: application/json'], $body !== null ? ['Content-Type: application/json'] : [], $headers);
            $ch = curl_init($this->baseUrl . $path);
            curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $this->timeout, CURLOPT_HTTPHEADER => $h]);
            if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
            $raw = curl_exec($ch);
            $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            $curlErr = curl_error($ch);
            curl_close($ch);
            if ($raw === false) {
                if ($i === $attempts - 1) throw new KhqrPayException($curlErr ?: 'network error', 'network_error');
                continue;
            }
            $data = json_decode((string)$raw, true) ?: [];
            if ($status < 400 && ($data['ok'] ?? true) !== false) return $data;
            if (in_array($status, [502, 503], true) && $i < $attempts - 1) continue;
            throw new KhqrPayException($data['msg'] ?? "HTTP $status", $data['error'] ?? 'unknown_error', $status);
        }
        throw new KhqrPayException('request failed', 'network_error');
    }

    private function create(string $path, float $amount, ?string $webhook, ?string $idempotencyKey): array
    {
        if ($amount < 0.01 || $amount > 10000) throw new RangeException('amount must be between 0.01 and 10000 (USD)');
        $body = ['amount' => $amount] + ($webhook ? ['webhook' => $webhook] : []);
        return $this->request('POST', $path, $body, $idempotencyKey ? ["Idempotency-Key: $idempotencyKey"] : [], $idempotencyKey !== null);
    }

    /** Create a Bakong KHQR (fast). Needs a Bakong key. */
    public function createBakong(float $amount, ?string $webhook = null, ?string $idempotencyKey = null): array
    { return $this->create('/api/v1/bakong/create', $amount, $webhook, $idempotencyKey); }

    /** Create an ABA PayWay KHQR. Needs an ABA key. */
    public function createAba(float $amount, ?string $webhook = null, ?string $idempotencyKey = null): array
    { return $this->create('/api/v1/aba/create', $amount, $webhook, $idempotencyKey); }

    public function getPayment(string $id): array
    { return $this->request('GET', '/api/v1/payment?id=' . urlencode($id))['payment']; }

    public function listPayments(int $limit = 50): array
    { return $this->request('GET', '/api/v1/payments?limit=' . max(1, min(200, $limit)))['payments'] ?? []; }

    /** Poll until Paid / Expired / Failed / UnderPaid. Prefer webhooks in production. */
    public function waitForPayment(string $id, int $intervalSec = 3, int $timeoutSec = 660, ?callable $onUpdate = null): array
    {
        $deadline = time() + $timeoutSec;
        $last = null;
        while (true) {
            $p = $this->getPayment($id);
            if ($p['status'] !== $last) { $last = $p['status']; if ($onUpdate) $onUpdate($p); }
            if (self::isFinal($p['status'])) return $p;
            if (time() + $intervalSec > $deadline) throw new KhqrPayException('timed out waiting for payment', 'wait_timeout');
            sleep(max(1, $intervalSec));
        }
    }

    public static function isFinal(string $status): bool
    { return in_array($status, self::FINAL_STATUSES, true); }

    /** Verify X-Webhook-Signature against the RAW body. Constant-time. */
    public static function verifyWebhook(string $rawBody, ?string $signatureHeader, ?string $secret): bool
    {
        if ($secret === null || $secret === '') return true;
        return hash_equals('sha256=' . hash_hmac('sha256', $rawBody, $secret), (string)$signatureHeader);
    }
}
