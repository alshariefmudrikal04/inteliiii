HOW TO USE
1. Create a fresh Laravel project (composer create-project laravel/laravel intelliproc).
2. Copy the contents of this zip into the project root, merging folders:
     public/*          -> intelliproc/public/   (frontend, files are byte-for-byte unchanged)
     routes/web.php    -> intelliproc/routes/web.php (replaces the default welcome route)
3. php artisan serve  -> open http://127.0.0.1:8000  (redirects to /index.html)

Notes
- No HTML/CSS/JS was edited. Data still lives in browser localStorage until the backend is wired.
- The sample Excel/Word files are in docs-samples/ (NOT in public) for backend/parser work later.
