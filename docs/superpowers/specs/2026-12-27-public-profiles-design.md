# Public photographer profiles

**Why:** give each photographer a public page (`pixelforge.pro/{username}`) that brings them clients, and brings PixelForge search visitors.

**Goals**
- Photographer fills in and switches on a profile from the Profile page. Off by default; an unpublished profile answers 404.
- A delivered collection can be shown on the profile with one switch, a separate public title and a reminder to get the client's consent.
- A visitor can open a collection and view its final photos at reduced size, without a download button.
- English, Lithuanian and Russian.

**Never public:** client name, client email, internal collection name, file names, collection password, account email and plan. Archived collections and suspended accounts disappear.

**Non-goals:** choosing single photos, manual ordering, contact form, dynamic sitemap.

**Approaches**
- A. Show every final photo of a collection (picked): one switch, relies on client consent.
- B. Photographer picks single photos: safer for clients, more work for everyone.

**How**
- New columns are read only by new endpoints, so existing pages do not depend on the migration.
  - `GET|PATCH /profile/public`: own settings
  - `GET|PATCH /collections/{id}/portfolio`: own collection
  - `GET /u/{username}[/{collectionId}[/{photoId}]]`: public
- Thumbnails are 400 px and originals are full size, so the gallery uses a 1600 px preview, created on first view and kept in R2.
- Logo is shown to everyone while `UNLIMITED_ACCESS` is on, otherwise to PRO only.

**Known limit:** originals sit in the same public bucket, so hiding them from a technically skilled visitor is not possible without changing storage.

**Rollout:** migration, backend files, then frontend.
