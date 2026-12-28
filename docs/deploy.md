# Going live

How to put the app on a small rented server. Nothing here has been bought or switched on yet.

The server runs four programs: the app, its database (Postgres), our own WhatsApp connection (WAHA), and Caddy, which takes care of HTTPS. Only Caddy can be reached from the internet. The app itself sends the reminders, so there is no other service to rent.

## What to buy

| What | Which | Price |
| --- | --- | --- |
| Server | DigitalOcean, Basic Droplet, Regular, **4 GB memory, 2 vCPU, 80 GB**, region Sydney, Ubuntu 26.04 LTS | US$24.00 a month |
| Copies of the whole server | DigitalOcean's weekly backups, 20% of the server's price | US$4.80 a month |
| Domain | Any `.com`, for example from Cloudflare or Porkbun | US$11 to 12 a year |

**About US$30 a month in total, plus tax** (DigitalOcean adds 12% VAT for a customer in Indonesia, or 10% GST in Australia). Prices read on 26 December 2026: [servers](https://www.digitalocean.com/pricing/droplets), [backups](https://www.digitalocean.com/pricing/backups), [Cloudflare domains](https://pricing.registrar.cloudflare.com/), [Porkbun domains](https://porkbun.com/tld/com), [tax](https://docs.digitalocean.com/platform/billing/taxes/). A `.com.au` needs an Australian business behind it, such as an ABN.

- **A server of its own.** Never the wa-leads server: the setup script refuses to run there.
- **Any provider works** that rents out Ubuntu 26.04 on an ordinary (x86) processor and lets you in as `root` with an SSH key.
- **DigitalOcean** is what wa-leads already runs on. Sydney is close to the people who use the app.

### Why 4 GB

Checking a photo loads two models, and every PDF starts a browser. Both need memory for a short while. Measured on 26 December 2026 in a virtual machine with 4 GB (3.9 GB usable) and 2 processors, with six 48 megapixel photos, eight PDFs and a 24 MB upload within the same minute. That is far busier than a normal month.

| | |
| --- | --- |
| In use when nothing happens | 1.0 GB |
| In use at the busiest moment | 2.4 GB |
| Most by the app, and by WhatsApp without a number | 2.1 GB and 0.7 GB |
| One 48 megapixel photo, with everything else going on | 11 to 28 seconds |
| One PDF, with everything else going on | 3 to 7 seconds |
| Disk after setup and two versions of the app | 11 GB |

A 2 GB server would run out at such a moment. 4 GB leaves 1.5 GB to spare, also for a linked WhatsApp number, which was not measured.

## Who does what

| Who | What |
| --- | --- |
| damaraa | Pays for the server and the domain, runs the commands below (or lets an agent run them once the server exists), links the WhatsApp number with a phone in hand |
| Whoever owns the domain | Adds one DNS record, step 5 |
| Admin of the app | Fills in the settings, kelompok, accounts and deadlines, step 7 |

## The steps, in order

Run the commands in a checkout of this repo. Replace `<ip>` with the server's address.

### 1. Rent the server

Choose the size above. Add your own SSH key while creating it (`cat ~/.ssh/id_ed25519.pub` shows it), and tick weekly backups. Note the IPv4 address.

### 2. Set it up

```bash
ssh-keygen -t ed25519 -N '' -C laporan-deploy -f ~/.ssh/laporan-deploy   # used only by GitHub Actions
ssh root@<ip> bash -s -- "'$(cat ~/.ssh/laporan-deploy.pub)'" < deploy/setup-server.sh
ssh root@<ip> reboot
```

This installs Docker, closes every port except 22, 80 and 443, switches on automatic security updates, plans the nightly backup, and writes new random passwords to `/opt/laporan/.env` on the server. They exist nowhere else.

The app gets a temporary address, `https://<ip-with-dashes>.sslip.io`, so everything can be tried before there is a domain.

### 3. Switch on deploys

```bash
gh secret set DEPLOY_SSH_KEY < ~/.ssh/laporan-deploy
gh variable set DEPLOY_KNOWN_HOSTS --body "$(ssh-keyscan -t ed25519 <ip>)"
gh variable set DEPLOY_HOST --body <ip>
```

`DEPLOY_HOST` is the switch, so set it last. Until it exists, the Deploy workflow does nothing. From then on every merge to `main` goes live once CI has passed.

### 4. Deploy

On GitHub: Actions, Deploy, Run workflow. At the end it prints the address.

### 5. Point the domain at it

1. Where the domain was bought, add an **A record**: the name people will type, such as `laporan`, with the server's IPv4 address as value. In Cloudflare choose "DNS only" (grey cloud).
2. Do not add an AAAA record. The login limit would then count all IPv6 visitors as one person.
3. Tell the server: `ssh deploy@<ip> laporan domain laporan.example.com`. It gets the HTTPS certificate by itself.

Do this before giving anyone the address. Links in WhatsApp messages use it too.

### 6. Make the first admin

```bash
ssh deploy@<ip> 'laporan admin admin "Nama Admin"'
```

This prints a random password once. Log in with it; the app then asks for a new one. Lost it? `ssh deploy@<ip> laporan admin-reset admin`.

The app starts empty. Demo accounts cannot exist here: they are never made, and with one in the database the app refuses to start.

### 7. Fill in the real settings

As admin, go down the list on the home page: **Pengaturan** (password pattern), **Kelompok** (asks for the desa first), **Akun**, **Bulan** (deadline, and the first month if it is not January 2027).

### 8. Link WhatsApp

Follow [whatsapp.md](whatsapp.md) with a separate number. Sending is off until admin turns it on, so this can wait.

### 9. Get a warning when something breaks

Optional and free. Make a check at [healthchecks.io](https://healthchecks.io) with a period of 5 minutes and a grace time of 10, then:

```bash
echo 'HEALTHCHECK_URL=https://hc-ping.com/...' | ssh deploy@<ip> laporan env-set
```

It sends an email when the app, HTTPS, WhatsApp, the disk or the backups have a problem, and when the server goes silent.

## Every day

Log in with `ssh deploy@<ip>`. `laporan` alone lists every command.

| I want to | Do this |
| --- | --- |
| Deploy | Merge to `main`. From a computer with Docker: `deploy/ship.sh deploy@<ip>` |
| See if everything is fine | `laporan check`, `laporan status` |
| Go back to the previous version | `laporan rollback` |
| Read logs | `laporan logs app` (or `waha`, `caddy`, `postgres`) |
| Restart | `laporan restart app` |
| Back up now | `laporan backup` |
| Test a backup | `laporan restore-check` |
| Put a backup back | `ls /opt/laporan/backups`, then `laporan restore backups/<name>` |
| Open WAHA's own screen | `laporan waha-address` on the server, then `ssh -L 3180:<that address> deploy@<ip>` from your computer and open http://localhost:3180 (user `admin`, password `WAHA_API_KEY` from `/opt/laporan/.env`) |

**What a deploy does:** it backs up, migrates the database while the old version still runs, switches, and waits until the new one is healthy. If it is not, the old version comes back and the workflow fails. Migrations are not undone, so a migration must also work with the version before it: add, do not rename or drop.

## Backups

- Every night at 01.30 Sydney time, before every deploy and before every restore: the database and all uploaded files. Kept for 14 days. The one from the first of each month is kept for a year.
- A restore first loads the backup next to the live data and checks that every file is there. Only then does it replace anything, after making a safety backup.
- After a restore WhatsApp sending is off, so reminders that already went out do not go out again. Admin turns it on again under Pengaturan.
- The WhatsApp link is not in the backup. On a new server, scan the code again.
- **These backups are on the server itself.** DigitalOcean's weekly backups cover losing it. To keep your own copy as well: `rsync -aH deploy@<ip>:/opt/laporan/backups/ laporan-backups/`. It holds personal data, so keep it private.

**Moving to a new server:** switch the old one off, do steps 2 to 4 with the new address, copy one backup folder to `/opt/laporan/backups/` there, run `laporan restore backups/<name> --yes`, and point the domain at the new address.

## How this was tested

The Server test workflow starts a virtual machine with this size and Ubuntu version and does all of the above on it. It sets the server up, deploys, and logs in as the first admin in a real browser. It then deploys a newer version over it, one that does not start and one whose migration fails. It deletes everything and restores it from the backup, tries to start with a demo account, and reboots. It runs when files that matter for this change, or by hand under Actions.

Not tested, because it needs the real thing: a certificate from Let's Encrypt, the DNS record, the Deploy workflow reaching a server over the internet, moving to a second server, and a linked WhatsApp number.
