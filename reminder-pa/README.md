# Reminder.PA — Assistant Personnel Intelligent

> **Full-stack production application** — Django REST Framework + Next.js 14 + PostgreSQL + Celery + Redis

---

## Stack Technique

| Couche | Technologie |
|--------|-------------|
| Frontend Web | Next.js 14 (App Router) + TypeScript + Tailwind CSS |
| Backend API | Django 5 + Django REST Framework |
| Base de données | PostgreSQL 16 |
| Jobs planifiés | Celery + Redis + Celery Beat |
| Email | SendGrid |
| SMS & Appels | Twilio |
| Paiements | Stripe |
| IA (messages + assistant) | OpenAI API (GPT-4o) |
| Voix synthétique | Twilio TTS / ElevenLabs |
| Auth | JWT (djangorestframework-simplejwt) |
| Stockage fichiers | AWS S3 (django-storages) |
| Monitoring | Sentry |
| CI/CD | GitHub Actions |
| Hébergement | Railway / Render (backend) + Vercel (frontend) |
| Containers | Docker + Docker Compose |

---

## Phases

- **MVP** : Rappels, Email, IA messages, Destinataires, Calendrier, Abonnement
- **Phase 2** : SMS/Appels, Paiements auto, Commandes, Organisations, Récurrence, Assistant PA Chat+Voix
- **Phase 3** : Marketplace, IA proactive, Alertes intelligentes, International

---

## Lancement rapide

```bash
# 1. Variables d'environnement
cp .env.example .env
# Remplir les clés API dans .env

# 2. Docker Compose (développement)
docker compose up --build

# 3. Migrations & fixtures
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py loaddata fixtures/initial_data.json
docker compose exec backend python manage.py createsuperuser

# 4. Frontend
cd frontend && npm install && npm run dev
```

L'API sera disponible sur `http://localhost:8000/api/`
Le frontend sur `http://localhost:3000`
L'admin Django sur `http://localhost:8000/admin/`

---

## Structure du projet

```
reminder-pa/
├── backend/              # Django API
│   ├── apps/
│   │   ├── accounts/     # Utilisateurs, auth, profils
│   │   ├── reminders/    # Rappels, types, récurrence
│   │   ├── messages/     # Messages IA, canaux, livraison
│   │   ├── contacts/     # Contacts, connexions, cercles, groupes
│   │   ├── organizations/# Organisations, membres, rôles
│   │   ├── subscriptions/# Plans, abonnements, paiements
│   │   ├── automation/   # Factures auto, commandes
│   │   ├── feeds/        # Alertes & veille
│   │   └── assistant/    # Assistant PA (chat + voix)
│   ├── config/           # Settings Django
│   ├── celery_tasks/     # Tâches planifiées Celery
│   └── reminder_pa/      # wsgi/asgi/urls racine
├── frontend/             # Next.js 14 App
│   └── src/
│       ├── app/          # Routes (App Router)
│       ├── components/   # Composants React
│       ├── lib/          # API client, utils
│       ├── hooks/        # Custom hooks
│       ├── types/        # TypeScript types
│       └── store/        # Zustand state
├── docs/                 # Documentation API & architecture
├── scripts/              # Scripts de déploiement
├── docker-compose.yml
├── docker-compose.prod.yml
└── .env.example
```
