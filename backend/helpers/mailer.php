<?php
// backend/helpers/mailer.php

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/locale.php';
require_once __DIR__ . '/mail-texts.php';

// Inbox that receives replies to automated emails.
const MAIL_REPLY_TO = 'pixelforge@pixelforge.pro';

/**
 * Configure a PHPMailer instance with shared SMTP settings.
 */
function createMailer(): PHPMailer {
    $config = require __DIR__ . '/../config.php';
    $smtp   = $config['smtp'];

    $mail = new PHPMailer(true);

    $mail->isSMTP();
    $mail->Host       = $smtp['host'];
    $mail->SMTPAuth   = true;
    $mail->Username   = $smtp['username'];
    $mail->Password   = $smtp['password'];
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
    $mail->Port       = $smtp['port'];
    $mail->Timeout    = 30; // seconds; the photographer waits for some emails
    $mail->CharSet    = 'UTF-8';
    $mail->Encoding   = 'base64';
    $mail->XMailer    = 'PixelForge Mailer';

    $mail->setFrom($smtp['from'], $smtp['fromName']);
    $mail->addReplyTo(MAIL_REPLY_TO, 'PixelForge');

    // Proper multipart: text/plain + text/html
    $mail->isHTML(true);

    return $mail;
}

/** First supported language of the given ones, English when there is none. */
function mailLocale(array $locales): string {
    return array_values(array_filter(array_map('readLocale', $locales)))[0] ?? 'en';
}

/** A YYYY-MM-DD date the way it is written in the language; '' stays ''. */
function mailDate(string $date, string $locale): string {
    return $date !== '' ? date(['lt' => 'Y-m-d', 'en' => 'F j, Y', 'ru' => 'd.m.Y'][$locale], strtotime($date)) : '';
}

/** The page around the content of every email. Title and footer are plain text. */
function mailFrame(string $locale, string $title, string $contentHtml, string $footer): string {
    $plain = fn(string $value) => htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
    return '<!DOCTYPE html>
<html lang="' . $locale . '">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>' . $plain($title) . '</title></head>
<body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #0f0f14; color: #e5e5e5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #0f0f14; padding: 40px 20px;">
    <tr><td align="center">
      <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width: 480px; background-color: #1a1a2e; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 40px;">
        <tr><td style="text-align: center; padding-bottom: 32px;">
          <span style="font-size: 18px; font-weight: 600; color: #ffffff;">PixelForge</span>
        </td></tr>
        <tr><td>
          <h1 style="font-size: 22px; font-weight: 700; color: #ffffff; margin: 0 0 12px;">' . $plain($title) . '</h1>
          ' . $contentHtml . '
          <hr style="border: none; border-top: 1px solid rgba(255,255,255,0.07); margin: 28px 0;">
          <p style="color: #8c8c8c; font-size: 12px; text-align: center; margin: 0;">' . $plain($footer) . '</p>
          <p style="color: #8c8c8c; font-size: 12px; text-align: center; margin: 8px 0 0;">&copy; ' . date('Y') . ' PixelForge. ' . $plain(MAIL_COMMON_TEXTS[$locale]['rights']) . '</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>';
}

/**
 * Send one of the MAIL_TEXTS messages, as HTML and as plain text.
 * Languages are tried in the given order; English is used when none is known.
 */
function sendMailMessage(string $type, array $locales, string $toEmail, string $toName, string $url, string $collectionName = '', string $date = ''): bool {
    $locale = mailLocale($locales);
    $common = MAIL_COMMON_TEXTS[$locale];
    $text   = MAIL_TEXTS[$type][$locale];
    $toName = trim($toName);
    $year   = date('Y');
    $date   = mailDate($date, $locale);

    $fill  = fn(string $value) => strtr($value, ['{collection}' => $collectionName, '{name}' => $toName, '{date}' => $date]);
    $plain = fn(string $value) => htmlspecialchars($fill($value), ENT_QUOTES, 'UTF-8');

    $greeting = $toName !== '' ? $common['greetingNamed'] : $common['greeting'];
    $safeUrl  = htmlspecialchars($url, ENT_QUOTES, 'UTF-8');
    $strong   = fn(string $value) => '<strong style="color: #ffffff;">' . $plain($value) . '</strong>';
    $bodyHtml = strtr(htmlspecialchars($text['body'], ENT_QUOTES, 'UTF-8'), [
        '{collection}' => $strong('{collection}'),
        '{date}'       => $strong('{date}'),
    ]);
    $noteHtml = isset($text['note'])
        ? '<p style="color: #8c8c8c; font-size: 13px; line-height: 1.5; margin: 0;">' . $plain($text['note']) . '</p>'
        : '';

    $contentHtml = '<p style="color: #999999; font-size: 15px; line-height: 1.6; margin: 0 0 8px;">' . $plain($greeting) . '</p>
          <p style="color: #999999; font-size: 15px; line-height: 1.6; margin: 0 0 28px;">' . $bodyHtml . '</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
            <tr><td align="center">
              <a href="' . $safeUrl . '" style="display: inline-block; background-color: #4f6bf4; background: linear-gradient(135deg, #3b82f6 0%, #6366f1 100%); color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; padding: 14px 32px; border-radius: 8px;">' . $plain($text['button']) . '</a>
            </td></tr>
          </table>
          <p style="color: #8c8c8c; font-size: 13px; line-height: 1.6; margin: 0 0 8px;">' . $plain($common['linkHint']) . '</p>
          <p style="color: #5b9cf5; font-size: 13px; line-height: 1.5; margin: 0 0 24px; word-break: break-all;">' . $safeUrl . '</p>
          ' . $noteHtml;

    $mail = createMailer();
    $mail->addAddress($toEmail, $toName);
    $mail->Subject = $fill($text['subject']);
    $mail->Body    = mailFrame($locale, $fill($text['title']), $contentHtml, $common['automated']);

    $mail->AltBody = $fill($text['title']) . "\n"
        . "================================\n\n"
        . $fill($greeting) . "\n\n"
        . $fill($text['body']) . "\n\n"
        . "{$text['button']}:\n{$url}\n\n"
        . (isset($text['note']) ? "{$text['note']}\n\n" : '')
        . "---\n"
        . "{$common['automated']}\n"
        . "© {$year} PixelForge. {$common['rights']}\n";

    return $mail->send();
}

/**
 * Email a visitor's inquiry to the photographer. Replying to it writes to the visitor.
 *
 * @param array{name: string, email: string, phone: string, sessionType: string, date: string, message: string} $inquiry
 *        Typed by the visitor; fields left empty are not shown.
 */
function sendInquiryMail(array $locales, string $toEmail, string $toName, array $inquiry): bool {
    $locale = mailLocale($locales);
    $text   = MAIL_INQUIRY_TEXTS[$locale];
    $inquiry['date'] = mailDate($inquiry['date'], $locale);

    $rowsHtml = '';
    $rowsText = '';
    foreach ($text['labels'] as $field => $label) {
        if ($inquiry[$field] === '') {
            continue;
        }
        $rowsHtml .= '<p style="color: #999999; font-size: 13px; line-height: 1.5; margin: 0;">' . $label . '</p>'
            . '<p style="color: #ffffff; font-size: 15px; line-height: 1.6; margin: 0 0 16px; word-break: break-word;">'
            . nl2br(htmlspecialchars($inquiry[$field], ENT_QUOTES, 'UTF-8')) . '</p>';
        $rowsText .= "{$label}:\n{$inquiry[$field]}\n\n";
    }

    $mail = createMailer();
    $mail->addAddress($toEmail, trim($toName));
    $mail->clearReplyTos();
    $mail->addReplyTo($inquiry['email'], $inquiry['name']);
    $mail->Subject = $text['subject'] . ': ' . $inquiry['name'];
    $mail->Body    = mailFrame($locale, $text['title'],
        '<p style="color: #999999; font-size: 15px; line-height: 1.6; margin: 0 0 24px;">' . $text['body'] . '</p>' . $rowsHtml, $text['footer']);
    $mail->AltBody = "{$text['title']}\n================================\n\n{$text['body']}\n\n{$rowsText}---\n{$text['footer']}\n";

    return $mail->send();
}

/**
 * Shared helper: query collection + user, check emailNotifications + PRO, send download notification.
 * Used by both zip-download.php and photo-download.php.
 */
function sendDownloadNotification(PDO $pdo, string $collectionId): void {
    $stmt = $pdo->prepare("
        SELECT c.emailNotifications, c.name AS collectionName,
               u.email AS photographerEmail, u.name AS photographerName, u.locale, u.plan
        FROM `Collection` c
        JOIN `User` u ON c.userId = u.id
        WHERE c.id = ? LIMIT 1
    ");
    $stmt->execute([$collectionId]);
    $data = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($data && $data['emailNotifications'] && (UNLIMITED_ACCESS || $data['plan'] === 'PRO')
        && !empty($data['photographerEmail'])) {
        sendMailMessage(
            'photosDownloaded',
            [$data['locale']],
            $data['photographerEmail'],
            $data['photographerName'] ?? '',
            'https://pixelforge.pro/collection/' . $collectionId,
            $data['collectionName']
        );
    }
}
