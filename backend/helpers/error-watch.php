<?php
// backend/helpers/error-watch.php
//
// Tells the site owner about new errors in the PHP logs and about pages that do not open.
// Errors in visitors' browsers are in the log too: see client-errors.php.
//
// Uses a state file instead of the database, so that it also works when the database does not.

require_once __DIR__ . '/owner-mail.php';

// The same problem is not reported again for this long
const WATCH_REPEAT_SECONDS = 86400;
const WATCH_MAX_PROBLEMS = 20;
const WATCH_MAX_LOG_BYTES = 1048576;

// Lines that the log has although nothing went wrong
const WATCH_NOT_ERRORS = '/^(Individual photo download: |ZIP download (tracked|complete) for |Collection \S+ transitioned to )/';

/**
 * Entries added to a log since $offset; $offset moves to the end of what was read.
 *
 * @return array<array{time: string, text: string}>
 */
function readNewLogEntries(string $path, int &$offset): array {
    clearstatcache(true, $path);
    $size = (int) @filesize($path);
    if ($size < $offset) {
        $offset = 0; // The log was started anew
    }
    if ($size === $offset) {
        return [];
    }
    $offset = max($offset, $size - WATCH_MAX_LOG_BYTES);
    $new = (string) file_get_contents($path, false, null, $offset, $size - $offset);
    // A line that is still being written waits for the next time
    $new = substr($new, 0, (int) strrpos("\n" . $new, "\n"));
    $offset += strlen($new);

    // Lines without a time belong to the entry above them
    preg_match_all('/^\[(\d\d-\w{3}-\d{4} [\d:]{8})[^\]]*\] (.*(?:\R(?!\[\d\d-\w{3}-\d{4} ).*)*+)/m', $new, $matches, PREG_SET_ORDER);
    return array_map(fn(array $match) => ['time' => $match[1], 'text' => trim($match[2])], $matches);
}

/**
 * Entries about the same problem together. Ids, numbers and emails do not make a problem different.
 *
 * @return array<string, array{text: string, time: string, count: int}>
 */
function groupLogEntries(array $entries): array {
    $problems = [];
    foreach ($entries as ['time' => $time, 'text' => $text]) {
        if (preg_match(WATCH_NOT_ERRORS, $text)) {
            continue;
        }
        $text = preg_replace("/[^\s'\"<>@]+@[^\s'\"<>@]+/", '***@***', $text);
        // What follows the first " | " is where a browser error happened
        $key = md5(preg_replace('/[\w-]{16,}|\d+/', '#', strtok(strtok($text, "\n"), '|')));
        $problems[$key] = [
            'text' => $problems[$key]['text'] ?? mb_strimwidth(mb_scrub($text), 0, 600, '…'),
            'time' => $time,
            'count' => ($problems[$key]['count'] ?? 0) + 1,
        ];
    }
    return $problems;
}

/** Why a page does not open, or null when it does. Tries twice, because one failure may be chance. */
function findSiteProblem(string $url, string $expectedText): ?string {
    $problem = null;
    for ($try = 0; $try < 2; $try++) {
        if ($try > 0) {
            sleep(15);
        }
        $request = curl_init($url);
        curl_setopt_array($request, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_USERAGENT => 'PixelForge site check',
        ]);
        $body = curl_exec($request);
        $status = curl_getinfo($request, CURLINFO_HTTP_CODE);
        if ($status === 200 && str_contains((string) $body, $expectedText)) {
            return null;
        }
        $problem = $body === false ? curl_error($request) : ($status === 200 ? 'Neįprastas puslapio turinys' : "HTTP {$status}");
    }
    return $problem;
}

/**
 * Look for problems and email the ones the owner does not know about yet.
 * The state is saved only after the email is sent, so a failed one is tried again next time.
 *
 * @param string[] $logs
 * @param array<string, ?string> $sites address => what findSiteProblem() returned
 * @return array<string, array> the sections that were (or, in a dry run, would be) emailed
 */
function watchErrors(array $logs, string $stateFile, array $sites, bool $dryRun = false): array {
    $state = json_decode((string) @file_get_contents($stateFile), true);
    $isFirstRun = !is_array($state);
    $state = $isFirstRun ? ['offsets' => [], 'reported' => []] : $state;
    $now = time();
    $state['reported'] = array_filter($state['reported'], fn(int $time) => $time > $now - WATCH_REPEAT_SECONDS);

    $sections = [];
    foreach ($sites as $url => $problem) {
        $key = 'site:' . $url;
        if ($problem !== null && !isset($state['reported'][$key])) {
            $sections['Neatsidaro'][] = [$url, $problem];
            $state['reported'][$key] = $now;
        } elseif ($problem === null && isset($state['reported'][$key])) {
            $sections['Vėl veikia'][] = [$url, 'Puslapis vėl atsidaro.'];
            unset($state['reported'][$key]);
        }
    }

    $entries = [];
    foreach ($logs as $log) {
        // Old errors are not news on the first run
        $offset = $state['offsets'][$log] ?? ($isFirstRun ? (int) @filesize($log) : 0);
        array_push($entries, ...readNewLogEntries($log, $offset));
        $state['offsets'][$log] = $offset;
    }
    $problems = array_diff_key(groupLogEntries($entries), $state['reported']);
    foreach (array_slice($problems, 0, WATCH_MAX_PROBLEMS) as $key => ['text' => $text, 'time' => $time, 'count' => $count]) {
        $title = str_starts_with($text, '[browser] ') ? 'Klaidos lankytojų naršyklėse' : 'Serverio klaidos';
        $sections[$title][] = [$text, "Kartų: {$count}, paskutinį kartą " . ownerTime($time)];
        $state['reported'][$key] = $now;
    }

    if ($dryRun) {
        return $sections;
    }
    if ($sections) {
        $title = match (true) {
            isset($sections['Neatsidaro']) => 'PixelForge neatsidaro',
            array_keys($sections) === ['Vėl veikia'] => 'PixelForge vėl veikia',
            default => 'PixelForge: naujos klaidos',
        };
        sendOwnerMail($title, $title, $sections);
    }
    if (file_put_contents($stateFile, json_encode($state, JSON_THROW_ON_ERROR), LOCK_EX) === false) {
        throw new RuntimeException('Could not save ' . $stateFile);
    }
    return $sections;
}
