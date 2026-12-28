<?php
// backend/helpers/locale.php

/** Languages of the site and of the emails it sends. */
const SUPPORTED_LOCALES = ['lt', 'en', 'ru'];

/** The given language when it is supported, otherwise null. */
function readLocale(mixed $value): ?string {
    return in_array($value, SUPPORTED_LOCALES, true) ? $value : null;
}
