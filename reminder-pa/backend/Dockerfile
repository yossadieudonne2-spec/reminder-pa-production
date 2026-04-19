FROM python:3.12-slim

# System deps
RUN apt-get update && apt-get install -y \
    libpq-dev gcc curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Static files dir
RUN mkdir -p /app/staticfiles /app/mediafiles

EXPOSE 8000

CMD ["gunicorn", "reminder_pa.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "4"]
