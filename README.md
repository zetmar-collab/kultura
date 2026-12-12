# Kultura w Polsce

Aplikacja PWA z wydarzeniami kulturalnymi: koncerty, wystawy, teatr i inne, z wyszukiwaniem po mieście i województwie oraz sortowaniem po dacie.

## Uruchomienie na komputerze

```powershell
npm run dane
```

```powershell
npm start
```

Potem otwórz http://localhost:4173.

## Internet i telefon

Adres: https://kultura.zetmar.com.pl

Na telefonie otwórz adres i wybierz „Zainstaluj aplikację” (Android) albo Udostępnij → „Do ekranu początkowego” (iPhone).

Publikacja po zmianach w kodzie, z katalogu `cloudflare` (wymaga zalogowanego Wranglera):

```powershell
npm run deploy
```

Dane odświeżają się same: codziennie `.github/workflows/data.yml` pobiera je z gov.pl na gałąź `data`, a Worker (`cloudflare/worker.mjs`) podaje je aplikacji. GitHub wyłącza harmonogram po 60 dniach bez aktywności w repozytorium; włączysz go w zakładce Actions.

## Skąd są dane

- **gov.pl „Odkryj kulturę”** – jedyne źródło danych w aplikacji. Ministerstwo publikuje tabelę wydarzeń, którą czyta `scripts/fetch-data.mjs`.
- **kiedykoncert.pl** i **gogiga.pl** – tylko linki. Ich regulaminy (stan na 12.12.2026) nie pozwalają na systematyczne (kiedykoncert.pl) lub jakiekolwiek automatyczne (gogiga.pl) pobieranie do takiej aplikacji bez pisemnej zgody.

Rodzaj wydarzenia jest zgadywany z nazwy, organizatora i opisu (`scripts/parse.mjs`), więc bywa niedokładny.

## Testy

```powershell
npm test
```
