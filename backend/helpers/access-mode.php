<?php
// backend/helpers/access-mode.php
//
// The one switch for free mode in the backend (frontend: src/constants/accessMode.js).

// UNLIMITED_ACCESS: when true, every plan check is off, every user gets the PRO features
// and nothing is archived or deleted automatically.
// Before setting it to false, run migrations/007_clear_free_mode_timers.sql.
define('UNLIMITED_ACCESS', true);
