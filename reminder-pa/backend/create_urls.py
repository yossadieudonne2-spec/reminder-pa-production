import os

apps = ['reminders', 'messages', 'contacts', 'organizations', 'subscriptions', 'automation', 'feeds', 'assistant', 'accounts']

content = "from django.urls import path\nurlpatterns = []\n"

for app in apps:
    os.makedirs(f'apps/{app}', exist_ok=True)
    with open(f'apps/{app}/urls.py', 'w') as f:
        f.write(content)

print("Tous les fichiers urls.py créés !")