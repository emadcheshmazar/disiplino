# Disiplino production deployment

This directory owns only Disiplino resources. It must not replace or modify the
Ariadokht Compose project, volumes, networks, Nginx vhost, certificate, backup,
or systemd units.

## Allocation

- Code: `/opt/disiplino`
- Compose project: `disiplino-production`
- Public origin endpoint: `127.0.0.1:3001`
- Public names: `disciplino.ir` (marketing), `www.disciplino.ir`, `app.disciplino.ir` (web app)
- PostgreSQL volume: `disiplino_prod_postgres_data`
- Media volume: `disiplino_prod_media_data`
- Backups: `/srv/disiplino/backups`
- Nginx vhost: `/etc/nginx/sites-available/disciplino`

PostgreSQL and the backend have no published host port. The frontend container
proxies `/api/` to the backend over the private Compose network.

## First deployment order

1. Wait for the authoritative DNS records to resolve to `85.198.14.123`.
2. Clone the repository to `/opt/disiplino` and check out a reviewed `main`.
3. Copy `.env.production.example` to `.env.production`, replace placeholders,
   and set its ownership to `root:root` and mode to `0600`.
4. Run `sh deploy/scripts/deploy.sh`.
5. Install `deploy/nginx/disciplino.bootstrap.conf` as the new, independent
   Disiplino vhost. Test with `nginx -t`, then reload Nginx.
6. Verify an ACME challenge file through both public names.
7. Request one certificate containing `disciplino.ir`,
   `www.disciplino.ir`, and `app.disciplino.ir` with Certbot webroot
   (or expand an existing cert: `certbot certonly --webroot ... --expand`).
8. Replace the bootstrap vhost with
   `deploy/nginx/disciplino.production.conf`. Test with `nginx -t`, then reload.
9. Ensure `.env.production` CORS includes `https://app.disciplino.ir`.
10. Copy release artifacts into `frontend/landing/download/` before rebuild when
    you want public APK/extension links (`disiplino.apk`,
    `disiplino-chrome-extension.zip`).
11. Run `sh deploy/scripts/verify-production.sh https://disciplino.ir` and open
    `https://app.disciplino.ir`.
12. Re-run `/opt/ariadokht/deploy/scripts/verify-production.sh`.
13. Install and enable the Disiplino backup timer.
14. Enable the Arvan edge only after direct origin HTTPS verification succeeds.

Never run `docker compose down -v`, volume prune, system prune with volumes, or
Git reset commands as part of this deployment.

## Restore

List and checksum snapshots:

```sh
sh deploy/scripts/list-backups.sh
```

Restore requires both an exact snapshot name and a deliberate confirmation
environment variable:

```sh
CONFIRM_RESTORE=disiplino \
  sh deploy/scripts/restore-backup.sh disiplino-YYYYMMDDTHHMMSSZ
```

The restore script first creates a new safety backup, stops application traffic,
replaces only the Disiplino database and media volume, reapplies current
migrations, and verifies the loopback endpoint. It never touches Ariadokht.
