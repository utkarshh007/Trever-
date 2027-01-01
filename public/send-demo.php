<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

const FIELD_LIMITS = [
    'fullName' => 100,
    'email' => 254,
    'companyName' => 100,
    'phone' => 30,
    'projectDescription' => 2000,
    'selectedServiceItem' => 100,
    'platformItem' => 50,
    'complexity' => 40,
    'estimatedCostRange' => 60,
    'recommendedTeamSummary' => 300,
];

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

function readEnvValue(string $key): string
{
    $value = getenv($key);
    if (is_string($value) && trim($value) !== '') {
        return trim($value);
    }

    foreach ([$_ENV, $_SERVER] as $source) {
        if (isset($source[$key]) && is_string($source[$key]) && trim($source[$key]) !== '') {
            return trim($source[$key]);
        }
    }

    return '';
}

function utf8Length(string $value): int
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($value, 'UTF-8');
    }

    $count = preg_match_all('/./us', $value);
    return $count === false ? strlen($value) : $count;
}

function sanitizeText(string $value, bool $preserveNewlines = false): string
{
    $cleaned = str_replace(["\r\n", "\r"], "\n", $value);
    // Remove HTML/script tags and angle brackets so downstream webhooks/SMTP stay clean.
    $cleaned = preg_replace('/<script\b[^>]*>.*?<\/script>/is', '', $cleaned) ?? $cleaned;
    $cleaned = strip_tags($cleaned);
    $cleaned = str_replace(['<', '>'], '', $cleaned);

    if ($preserveNewlines) {
        // Strip control characters except tab and newline.
        $cleaned = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/\n{3,}/', "\n\n", $cleaned) ?? $cleaned;
    } else {
        // Replace all ASCII control characters with a single space and collapse spaces.
        $cleaned = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/\s{2,}/', ' ', $cleaned) ?? $cleaned;
    }

    return trim($cleaned);
}

function isValidEmailAddress(string $email): bool
{
    if ($email === '' || utf8Length($email) > FIELD_LIMITS['email']) {
        return false;
    }
    if (str_contains($email, '..') || preg_match('/[\r\n\0]/', $email) === 1) {
        return false;
    }
    if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        return false;
    }

    return preg_match(
        '/^[A-Za-z0-9.!#$%&\'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/',
        $email
    ) === 1;
}

function requireStringField(
    array $data,
    string $key,
    string $label,
    int $maxLength,
    bool $preserveNewlines = false
): string {
    if (!array_key_exists($key, $data)) {
        respond(400, ['ok' => false, 'error' => "{$label} is required."]);
    }
    if (!is_string($data[$key])) {
        respond(400, ['ok' => false, 'error' => "{$label} must be a string."]);
    }

    $sanitized = sanitizeText($data[$key], $preserveNewlines);
    if ($sanitized === '') {
        respond(400, ['ok' => false, 'error' => "{$label} cannot be empty."]);
    }
    if (utf8Length($sanitized) > $maxLength) {
        respond(400, ['ok' => false, 'error' => "{$label} must be {$maxLength} characters or fewer."]);
    }

    return $sanitized;
}

function optionalStringField(
    array $data,
    string $key,
    string $label,
    int $maxLength,
    bool $preserveNewlines = false
): string {
    if (!array_key_exists($key, $data)) {
        return '';
    }
    if (!is_string($data[$key])) {
        respond(400, ['ok' => false, 'error' => "{$label} must be a string."]);
    }

    $sanitized = sanitizeText($data[$key], $preserveNewlines);
    if (utf8Length($sanitized) > $maxLength) {
        respond(400, ['ok' => false, 'error' => "{$label} must be {$maxLength} characters or fewer."]);
    }

    return $sanitized;
}

function optionalStringArrayField(
    array $data,
    string $key,
    string $label,
    int $itemMaxLength,
    int $maxItems = 20
): array {
    if (!array_key_exists($key, $data)) {
        return [];
    }
    if (!is_array($data[$key]) || !array_is_list($data[$key])) {
        respond(400, ['ok' => false, 'error' => "{$label} must be an array of strings."]);
    }
    if (count($data[$key]) > $maxItems) {
        respond(400, ['ok' => false, 'error' => "{$label} cannot contain more than {$maxItems} items."]);
    }

    $result = [];
    foreach ($data[$key] as $item) {
        if (!is_string($item)) {
            respond(400, ['ok' => false, 'error' => "Each item in {$label} must be a string."]);
        }
        $clean = sanitizeText($item);
        if ($clean === '') {
            continue;
        }
        if (utf8Length($clean) > $itemMaxLength) {
            respond(400, ['ok' => false, 'error' => "Each item in {$label} must be {$itemMaxLength} characters or fewer."]);
        }
        $result[] = $clean;
    }

    return $result;
}

function optionalNonNegativeNumberString(array $data, string $key, string $label): string
{
    if (!array_key_exists($key, $data)) {
        return 'Not provided';
    }
    $value = $data[$key];
    if ((!is_int($value) && !is_float($value)) || is_nan((float) $value) || $value < 0) {
        respond(400, ['ok' => false, 'error' => "{$label} must be a non-negative number."]);
    }

    return (string) (int) round((float) $value);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

$rawBody = file_get_contents('php://input');
if ($rawBody === false || $rawBody === '' || strlen($rawBody) > 65536) {
    respond(400, ['ok' => false, 'error' => 'Invalid request body.']);
}

$inquiry = json_decode($rawBody, true);
if (json_last_error() !== JSON_ERROR_NONE || !is_array($inquiry) || ($inquiry !== [] && array_is_list($inquiry))) {
    respond(400, ['ok' => false, 'error' => 'Request body must be a valid JSON object.']);
}

$name = requireStringField($inquiry, 'fullName', 'fullName', FIELD_LIMITS['fullName']);
$email = requireStringField($inquiry, 'email', 'email', FIELD_LIMITS['email']);
if (!isValidEmailAddress($email)) {
    respond(400, ['ok' => false, 'error' => 'Please enter a valid email address with a domain and TLD.']);
}

$company = optionalStringField($inquiry, 'companyName', 'companyName', FIELD_LIMITS['companyName']);
$phone = optionalStringField($inquiry, 'phone', 'phone', FIELD_LIMITS['phone']);
$description = requireStringField(
    $inquiry,
    'projectDescription',
    'projectDescription',
    FIELD_LIMITS['projectDescription'],
    true
);
if (utf8Length($description) < 10) {
    respond(400, ['ok' => false, 'error' => 'projectDescription must be at least 10 characters.']);
}

$services = optionalStringArrayField(
    $inquiry,
    'selectedServices',
    'selectedServices',
    FIELD_LIMITS['selectedServiceItem']
);
$platforms = optionalStringArrayField(
    $inquiry,
    'platforms',
    'platforms',
    FIELD_LIMITS['platformItem']
);
$complexity = optionalStringField($inquiry, 'complexity', 'complexity', FIELD_LIMITS['complexity']);
$estimatedCostRange = optionalStringField(
    $inquiry,
    'estimatedCostRange',
    'estimatedCostRange',
    FIELD_LIMITS['estimatedCostRange']
);
$recommendedTeamSummary = optionalStringField(
    $inquiry,
    'recommendedTeamSummary',
    'recommendedTeamSummary',
    FIELD_LIMITS['recommendedTeamSummary']
);
$weeksMin = optionalNonNegativeNumberString($inquiry, 'estimatedWeeksMin', 'estimatedWeeksMin');
$weeksMax = optionalNonNegativeNumberString($inquiry, 'estimatedWeeksMax', 'estimatedWeeksMax');

$recipient = readEnvValue('ZOHO_RECIPIENT_EMAIL');
if ($recipient === '') {
    $recipient = 'trever@hypepensec.com';
}
$sender = readEnvValue('DEMO_MAIL_FROM');
if ($sender === '') {
    $sender = readEnvValue('ZOHO_MAIL_USER');
}

if (!isValidEmailAddress($recipient) || !isValidEmailAddress($sender)) {
    error_log('Get Demo email is not configured: set ZOHO_RECIPIENT_EMAIL and DEMO_MAIL_FROM (or ZOHO_MAIL_USER).');
    respond(503, [
        'ok' => false,
        'error' => 'Email delivery is not configured on this server. Set DEMO_MAIL_FROM or ZOHO_MAIL_USER.',
    ]);
}

$safeSender = str_replace(["\r", "\n"], '', $sender);
$safeReplyTo = str_replace(["\r", "\n"], '', $email);

$lines = [
    'New Get Demo request received from the Trever website.',
    '',
    'Name: ' . $name,
    'Email: ' . $email,
    'Company: ' . ($company !== '' ? $company : 'Not provided'),
    'Phone: ' . ($phone !== '' ? $phone : 'Not provided'),
    'Services: ' . ($services !== [] ? implode(', ', $services) : 'Not provided'),
    'Complexity: ' . ($complexity !== '' ? $complexity : 'Not provided'),
    'Platforms: ' . ($platforms !== [] ? implode(', ', $platforms) : 'Not provided'),
    'Estimated delivery: ' . $weeksMin . ' - ' . $weeksMax . ' weeks',
    'Estimated budget: ' . ($estimatedCostRange !== '' ? $estimatedCostRange : 'Not provided'),
    'Recommended team: ' . ($recommendedTeamSummary !== '' ? $recommendedTeamSummary : 'Not provided'),
    '',
    'Project brief:',
    $description,
];

$headers = [
    'From: Trever Website <' . $safeSender . '>',
    'Reply-To: ' . $safeReplyTo,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
];

if (!@mail($recipient, 'New Trever Get Demo request', implode("\r\n", $lines), implode("\r\n", $headers))) {
    error_log('PHP mail() failed to send a Get Demo notification.');
    respond(500, ['ok' => false, 'error' => 'We could not send your demo request. Please try again later.']);
}

respond(200, ['ok' => true, 'timestamp' => gmdate('c')]);
