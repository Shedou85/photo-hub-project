/**
 * Runs the real backend without PHP or MariaDB being installed: PHP in WebAssembly, with SQLite.
 *
 * Replaced by stubs: the database connection, R2 (files in /r2), CSRF checks and Composer packages.
 * Everything else is the code from ../backend.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PHP } from '@php-wasm/universal';
import { loadNodeRuntime } from '@php-wasm/node';
import { checkAnswer } from './openapi.mjs';

const BACKEND = path.join(import.meta.dirname, '../backend');
const TABLES = ['User', 'Account', 'Collection', 'Photo', 'EditedPhoto', 'Selection', 'Download', 'AuditLog', 'PromotionalPhoto', 'Payment', 'FeedbackReport'];

const DB_STUB = `<?php
// The one MySQL-only statement the tests need, in the words of SQLite
class TestPdo extends PDO {
    function prepare(string $query, array $options = []): PDOStatement|false {
        return parent::prepare(str_replace('ON DUPLICATE KEY UPDATE label = VALUES(label)', 'ON CONFLICT DO UPDATE SET label = excluded.label', $query), $options);
    }
}
function getDbConnection() {
    static $pdo = null;
    if ($pdo === null) {
        $pdo = new TestPdo('sqlite:/test.db');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->sqliteCreateFunction('RAND', fn() => mt_rand());
        $pdo->sqliteCreateFunction('NOW', fn($precision = 0) => date('Y-m-d H:i:s'));
    }
    return $pdo;
}`;

const R2_STUB = `<?php
function r2Path($key) { return '/r2/' . str_replace('/', '~', $key); }
class FakeR2Body {
    function __construct(private $key) {}
    function detach() { return fopen(r2Path($this->key), 'r'); }
    function __toString(): string { return file_get_contents(r2Path($this->key)); }
}
function r2Exists(string $key): bool { return file_exists(r2Path($key)); }
function r2GetSize(string $key) { return filesize(r2Path($key)); }
function r2GetStream(string $key) {
    if (!r2Exists($key)) throw new RuntimeException('Not found: ' . $key);
    return new FakeR2Body($key);
}
function r2Upload($file, $key, $type) { copy($file, r2Path($key)); return $key; }
function r2Copy(string $from, string $to): void { copy(r2Path($from), r2Path($to)); }
function r2Delete($key) { return @unlink(r2Path($key)); }
function r2DeleteBatch(array $keys) { foreach ($keys as $key) @unlink(r2Path($key)); return count($keys); }
function r2GetUrl(string $key): string { return 'https://r2.test/' . $key; }
function r2ListKeys(string $prefix): array {
    $keys = array_map(fn($file) => str_replace('~', '/', basename($file)), glob('/r2/*'));
    return array_values(array_filter($keys, fn($key) => str_starts_with($key, $prefix)));
}
`;

// The ZIP is written as a readable list of names instead of a real archive
const VENDOR_STUB = `<?php
namespace ZipStream;
enum CompressionMethod { case STORE; }
class ZipStream {
    function __construct(...$options) {}
    function addFileFromStream($fileName, $stream) {
        $size = @getimagesizefromstring(stream_get_contents($stream));
        file_put_contents('/zip-sizes.txt', $fileName . ' ' . ($size ? "$size[0]x$size[1] $size[mime]" : 'no image') . "\\n", FILE_APPEND);
        echo "[$fileName]";
    }
    function addFile($fileName, $data) { echo "[$fileName: $data]"; }
    function finish() {}
}`;

// Accepts "id|email" instead of a signed Google token
const CONFIG_STUB = `<?php
if (!class_exists('Google_Client')) { class Google_Client {
    function __construct($options) {}
    function verifyIdToken($token) {
        [$id, $email] = explode('|', $token);
        return ['sub' => $id, 'email' => $email, 'email_verified' => true];
    }
} }
$_ENV += ['STRIPE_PRICE_PROFESSIONAL' => 'price_standard', 'STRIPE_PRICE_BUSINESS' => 'price_pro', 'STRIPE_WEBHOOK_SECRET' => 'x'];
require_once __DIR__ . '/vendor/stripe.php';
return ['google_client_id' => 'test', 'smtp' => array_fill_keys(['host', 'username', 'password', 'port', 'from', 'fromName'], 'x')];`;

// No event is genuine in the tests
const STRIPE_STUB = `<?php
namespace Stripe;
class Webhook {
    static function constructEvent($payload, $signature, $secret) { throw new \\UnexpectedValueException('Not an event'); }
}`;

// Writes the emails to a file instead of sending them
const MAILER_STUB = `<?php
namespace PHPMailer\\PHPMailer;
#[\\AllowDynamicProperties]
class PHPMailer {
    const ENCRYPTION_SMTPS = 'ssl';
    public $to;
    public $replyTo;
    function addAddress($email, $name = '') { $this->to = $email; }
    function addReplyTo($email, $name = '') { $this->replyTo = $email; }
    function __call($method, $arguments) {}
    function send() {
        if (file_exists('/mail-down')) throw new \\Exception('SMTP connect() failed');
        file_put_contents('/mails.jsonl', json_encode(['to' => $this->to, 'replyTo' => $this->replyTo, 'subject' => $this->Subject, 'html' => $this->Body, 'text' => $this->AltBody]) . "\\n", FILE_APPEND);
        return true;
    }
}`;

// Builds SQLite tables from the MariaDB schema
const SCHEMA_SCRIPT = `<?php
require '/app/db.php';
$schema = file_get_contents('/schema.sql');
foreach (explode(',', '${TABLES.join(',')}') as $table) {
    preg_match('/CREATE TABLE .' . $table . '. \\((.*?)\\n\\) ENGINE/s', $schema, $match) || die("No table $table");
    $columns = [];
    foreach (explode("\\n", trim($match[1])) as $line) {
        $line = trim($line, ' ,');
        if ($line === '' || $line[0] !== '\`') {
            if (preg_match('/^UNIQUE KEY \\S+ (\\(.*\\))/', $line, $unique)) $columns[] = 'UNIQUE ' . $unique[1];
            elseif (str_starts_with($line, 'PRIMARY')) $columns[] = $line;
            continue;
        }
        preg_match('/^(.\\w+.) +(\\w+)/', $line, $name);
        $default = preg_match("/DEFAULT (false|true|\\d+|'[^']*')/", $line, $value)
            ? ' DEFAULT ' . str_replace(['false', 'true'], ['0', '1'], $value[1]) : '';
        $columns[] = $name[1] . ' ' . (in_array($name[2], ['INT', 'BOOLEAN']) ? 'INT' : 'TEXT') . $default;
    }
    getDbConnection()->exec("CREATE TABLE \`$table\` (" . implode(',', $columns) . ')');
}
echo 'ok';`;

export async function startBackend() {
  const php = new PHP(await loadNodeRuntime('8.3', { emscriptenOptions: { processId: 1 } }));

  const copy = (from, to) => {
    php.mkdir(to);
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      if (entry.name === 'vendor') continue;
      const source = path.join(from, entry.name);
      if (entry.isDirectory()) copy(source, `${to}/${entry.name}`);
      else if (/\.(php|ttf)$/.test(entry.name)) php.writeFile(`${to}/${entry.name}`, fs.readFileSync(source));
    }
  };
  copy(BACKEND, '/app');
  php.mkdir('/r2');
  php.writeFile('/app/client-errors.php', "<?php ini_set('error_log', '/browser.log'); ?>" + fs.readFileSync(path.join(BACKEND, 'client-errors.php'), 'utf8'));
  php.mkdir('/app/vendor');

  const realR2 = fs.readFileSync(path.join(BACKEND, 'helpers/r2.php'), 'utf8');
  php.mkdir('/r2-config/helpers'); // The real helper, for its own test
  php.writeFile('/r2-config/helpers/r2.php', realR2);
  php.writeFile('/app/helpers/r2.php', R2_STUB + realR2.match(/function portfolioPreviewKey[\s\S]*?\n}/)[0]);
  // This PHP build cannot draw text
  const watermark = fs.readFileSync(path.join(BACKEND, 'helpers/watermark.php'), 'utf8');
  php.writeFile('/app/helpers/watermark.php', watermark.replaceAll('imagettfbbox(', 'fakeTextBox(').replaceAll('imagettftext(', 'fakeTextBox(')
    + '\nfunction fakeTextBox(...$args) { return [0, 0, 100, 0, 100, -20, 0, -20]; }\n');
  php.writeFile('/app/helpers/csrf.php', "<?php function requireCsrfToken() {} function generateCsrfToken() { return 'x'; }");
  php.writeFile('/app/vendor/mailer.php', MAILER_STUB);
  php.writeFile('/app/vendor/stripe.php', STRIPE_STUB);
  php.writeFile('/app/vendor/autoload.php', `${VENDOR_STUB}\nrequire_once __DIR__ . '/mailer.php';`);
  php.writeFile('/app/config.php', CONFIG_STUB);
  php.writeFile('/app/db.php', DB_STUB);
  php.writeFile('/schema.sql', fs.readFileSync(path.join(BACKEND, '../database_schema.sql'), 'utf8').replaceAll('\r', ''));

  const runFile = async (scriptPath) => {
    const result = await php.run({ scriptPath }).catch((e) => e.response ?? Promise.reject(e));
    return { status: result.httpStatusCode, text: result.text };
  };
  const runCode = async (code) => {
    php.writeFile('/code.php', code);
    return (await runFile('/code.php')).text;
  };
  const created = await runCode(SCHEMA_SCRIPT);
  if (created !== 'ok') throw new Error(`Schema: ${created}`);

  // SQL goes through a file, so PHP does not read "$" in it as a variable
  const sql = async (statement) => {
    php.writeFile('/statement.sql', statement);
    return JSON.parse(await runCode(
      "<?php require '/app/db.php'; echo json_encode(getDbConnection()->query(file_get_contents('/statement.sql'))->fetchAll());"
    ));
  };

  /** A browser with its own cookies. Every answer has to match docs/openapi.yaml. */
  const browser = () => {
    let cookie = '';
    return async (method, url, body, headers = {}) => {
      const response = await php.run({
        scriptPath: '/app/index.php',
        method,
        relativeUri: `/backend${url}`,
        headers: { 'content-type': 'application/json', 'user-agent': 'test', ...(cookie && { cookie }), ...headers },
        body: body && Buffer.from(JSON.stringify(body)),
      }).catch((e) => e.response ?? Promise.reject(e));
      for (const header of response.headers['set-cookie'] ?? []) cookie = header.split(';')[0];
      const text = Buffer.from(response.bytes).toString();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not every answer is JSON */ }
      const answer = { status: response.httpStatusCode, headers: response.headers, text, json };
      checkAnswer(method, url, answer);
      return answer;
    };
  };

  const file = (key) => `/r2/${key.replaceAll('/', '~')}`;
  return {
    sql,
    browser,
    runCode,
    runFile: (name) => runFile(`/app/${name}`),
    passwordHash: (password) => runCode(`<?php echo password_hash('${password}', PASSWORD_BCRYPT, ['cost' => 4]);`),
    putJpeg: (key) => runCode(`<?php $i = imagecreatetruecolor(900, 600); imagejpeg($i, '${file(key)}');`),
    putImage: (key, width, height, type = 'jpeg') => runCode(`<?php $i = imagecreatetruecolor(${width}, ${height}); image${type}($i, '${file(key)}');`),
    putText: (key, text) => php.writeFile(file(key), text),
    /** Name, pixel size and type of every photo put in a ZIP since the last call. */
    takeZipSizes: () => {
      if (!php.fileExists('/zip-sizes.txt')) return [];
      const lines = php.readFileAsText('/zip-sizes.txt').trim().split('\n');
      php.unlink('/zip-sizes.txt');
      return lines;
    },
    clearRateLimits: () => runCode("<?php array_map('unlink', glob(sys_get_temp_dir() . '/photohub_ratelimit/*'));"),
    setMailDown: (isDown) => (isDown ? php.writeFile('/mail-down', '') : php.unlink('/mail-down')),
    /** Emails sent since the last call. */
    takeMails: () => {
      if (!php.fileExists('/mails.jsonl')) return [];
      const lines = php.readFileAsText('/mails.jsonl').trim().split('\n');
      php.unlink('/mails.jsonl');
      return lines.map((line) => JSON.parse(line));
    },
    hasFile: (key) => php.fileExists(file(key)),
  };
}
