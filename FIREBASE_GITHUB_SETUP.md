# NEXORA: Firebase и GitHub

Эта инструкция описывает действующую связку аккаунтов NEXORA с Firebase и GitHub. Серверная публикация игр в текущей версии сайта не используется.

## 1. Cloud Firestore

1. Открой https://console.firebase.google.com/project/nexora-15a7f/firestore
2. Создай базу Firestore в production mode.
3. Открой Rules и опубликуй содержимое `firestore.rules`.

Коллекции:
- `users/{uid}/library/{gameId}` — игры, принадлежащие аккаунту.
- `users/{uid}/developerProjects/{projectId}` — проекты разработчика, если они создаются доверенным административным процессом.

Клиенту запрещена самостоятельная запись прав владения играми. Это предотвращает бесплатное добавление платных игр через изменение запросов браузера.

## 2. GitHub OAuth для Firebase Authentication

1. Открой https://console.firebase.google.com/project/nexora-15a7f/authentication/providers
2. Включи провайдер GitHub.
3. Создай GitHub OAuth App: https://github.com/settings/developers.
4. Укажи Authorization callback URL: `https://nexora-15a7f.firebaseapp.com/__/auth/handler`.
5. Вставь OAuth Client ID и Client Secret в настройки GitHub provider в Firebase.
6. Добавь `nyawkz.github.io` в Firebase Authorized domains.

Сайт использует GitHub OAuth для входа или привязки GitHub-идентичности к существующему аккаунту NEXORA. Запрашиваются только scopes `read:user` и `user:email`. Это подтверждает личность GitHub-профиля, но само по себе не предоставляет приложению доступ к содержимому приватных репозиториев.

## 3. Проверка

После изменения настроек:
1. Открой https://nyawkz.github.io/NEXORA/developers/.
2. Войди в NEXORA.
3. Нажми «Подключить GitHub».
4. Проверь, что после успешной привязки отображается подключённый GitHub-аккаунт.

Не публикуй OAuth Client Secret, Firebase service account key или другие секреты в репозитории и клиентском коде.
