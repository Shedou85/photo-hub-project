<?php
// backend/helpers/owner-mail.php
//
// Plain emails to the site owner: lists of items grouped under headings, in Lithuanian.

require_once __DIR__ . '/mailer.php';

const OWNER_TIMEZONE = 'Europe/Vilnius';

/** A UTC timestamp as local HH:MM. */
function ownerTime(string $utc): string {
    return (new DateTimeImmutable($utc, new DateTimeZone('UTC')))
        ->setTimezone(new DateTimeZone(OWNER_TIMEZONE))
        ->format('H:i');
}

/**
 * @param array<string, array<array{0: string, 1: string}>> $sections title => list of [heading, details]
 */
function ownerMailText(array $sections): string {
    $text = '';
    foreach ($sections as $title => $items) {
        $text .= "{$title} (" . count($items) . ")\n";
        foreach ($items as [$heading, $details]) {
            $text .= "- {$heading}\n  " . str_replace("\n", "\n  ", $details) . "\n";
        }
        $text .= "\n";
    }
    return $text;
}

/** Email the sections to the owner. */
function sendOwnerMail(string $subject, string $title, array $sections): void {
    $plain = fn(string $value) => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

    $html = '';
    foreach ($sections as $sectionTitle => $items) {
        $html .= '<h2 style="font-size: 17px; margin: 24px 0 8px;">' . $plain($sectionTitle) . ' (' . count($items) . ')</h2>';
        foreach ($items as [$heading, $details]) {
            $html .= '<p style="font-size: 14px; line-height: 1.5; margin: 0 0 12px; word-break: break-word;"><strong>'
                . $plain($heading) . '</strong><br>' . nl2br($plain($details)) . '</p>';
        }
    }

    $mail = createMailer();
    $mail->addAddress(MAIL_REPLY_TO, 'PixelForge');
    $mail->Subject = $subject;
    $mail->Body = '<!DOCTYPE html><html lang="lt"><head><meta charset="UTF-8"></head>'
        . '<body style="font-family: Arial, Helvetica, sans-serif; color: #222222; max-width: 600px; margin: 0 auto; padding: 16px;">'
        . '<h1 style="font-size: 20px; margin: 0;">' . $plain($title) . '</h1>' . $html
        . '<p style="font-size: 14px; margin-top: 24px;"><a href="https://pixelforge.pro/admin">Atidaryti administravimą</a></p>'
        . '</body></html>';
    $mail->AltBody = ownerMailText($sections) . "Administravimas: https://pixelforge.pro/admin\n";
    $mail->send();
}
