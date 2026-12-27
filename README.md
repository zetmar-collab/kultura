# Kultura w Polsce 2.0

Aplikacja PWA z wydarzeniami kulturalnymi: koncerty, wystawy, teatr i inne, z wyszukiwaniem po mieście i województwie oraz sortowaniem po dacie.

## Korzystanie z aplikacji

- Wybierz kilka kategorii, aby pokazać wydarzenia z dowolnej z nich. „Wszystkie” wyłącza ograniczenie. „Wyczyść filtry” resetuje też kategorie. Miasto, województwo, kolejność i kategorie są zapamiętywane na tym urządzeniu.
- Skróty terminów obejmują także trwające wydarzenia. Ponowne kliknięcie aktywnego skrótu usuwa zakres. Wszystkie terminy liczymy w strefie Europe/Warsaw.
- Serduszko zapisuje kopię wydarzenia w ulubionych. W zakładce Ulubione bez filtra daty widać też zakończone pozycje. Wyczyszczenie danych witryny usuwa lokalne ustawienia i ulubione.
- W szczegółach można udostępnić link, otworzyć Google Calendar lub Outlook oraz pobrać plik ICS z opcjonalnym przypomnieniem. Dla jednodniowego terminu ze znaną godziną zakładamy godzinę trwania. Inne terminy zapisujemy jako całodniowe. Zmiana tytułu, godziny, miejsca lub daty rozpoczęcia może zmienić identyfikator wydarzenia.
- Mapa jest lokalna. Liczby oznaczają wydarzenia w miejscowościach. Punkty są orientacyjne i mogą być lekko przesunięte dla czytelności. Lista pod mapą obejmuje też miejscowości bez współrzędnych. Wydarzenia bez miejscowości można przeglądać w widoku Lista.
- Wybór wyglądu obejmuje motyw jasny, ciemny i zgodny z systemem. Pierwsze otwarcie online jest potrzebne, aby zapisać aplikację i wydarzenia na urządzeniu. Pasek aktualizacji ostrzega po 36 godzinach.
- Import odrzuca błędne daty, uszkodzone CSV i braki wymaganych kolumn. Spadek liczby nadal aktualnych wydarzeń o ponad 40% względem poprzedniej kopii zatrzymuje publikację. Przy takim ostrzeżeniu sprawdź źródło i format danych przed zatwierdzeniem nowej bazy odniesienia.

## Uruchomienie na komputerze

Wymagany Node.js 22 lub nowszy. W głównym katalogu projektu wykonaj kolejno

```powershell
npm ci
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

Dane odświeżają się same: codziennie `.github/workflows/data.yml` pobiera je z gov.pl na gałąź `data`, a Worker (`cloudflare/worker.mjs`) podaje je aplikacji. Gdy serwer GitHub Actions nie może połączyć się z gov.pl, import pobiera tę samą tabelę przez `/api/source` w Workerze. Worker sprawdza tabelę co godzinę i w tle przy otwarciu listy w Polsce. Udane pobranie przechowuje w KV przez maksymalnie dobę, po 6 godzinach próbuje je odświeżyć. Aplikacja używa nowszej z poprawnych kopii na GitHubie i we wdrożeniu. GitHub wyłącza harmonogram po 60 dniach bez aktywności w repozytorium; włączysz go w zakładce Actions.

### Powiadomienia Web Push

Serwer podglądu pod localhost:4173 obsługuje pliki statyczne. Powiadomienia w tle wymagają wdrożenia Workera z powiązaniem KV ALERTS, harmonogramem i kluczami VAPID. Po pierwszym wdrożeniu zachowaj identyfikator utworzonego zasobu KV w konfiguracji. Jednorazowe polecenie z głównego katalogu generuje parę kluczy i przesyła ją jako sekrety na zalogowane konto Cloudflare. Nie uruchamiaj go w ramach testów.

```powershell
node scripts/setup-push.mjs
```

Po konfiguracji otwórz stronę przez HTTPS, wskaż pełną nazwę miasta z podpowiedzi i opcjonalnie kategorie. W sekcji Powiadomienia zapisz alert i udziel zgody. Nowy zapis zastępuje kryteria na urządzeniu. Filtry tekstu i dat nie dotyczą alertu. Worker co 30 minut sprawdza partię do 20 subskrypcji i wysyła zbiorczą wiadomość o nowych dopasowaniach. Przy większej liczbie subskrypcji pełny obieg trwa dłużej. Kliknięcie prowadzi do pierwszej nowej pozycji.

KV przechowuje adres i klucze subskrypcji przeglądarki, wybrane miasto, województwo, kategorie oraz identyfikatory dopasowań. Przycisk Wyłącz usuwa subskrypcję. Worker usuwa też adresy odrzucone przez dostawcę kodem 404 lub 410.

## Skąd są dane

- **gov.pl „Odkryj kulturę”** – jedyne źródło danych w aplikacji. Ministerstwo publikuje tabelę wydarzeń, którą czyta `scripts/fetch-data.mjs`.
- **kiedykoncert.pl** i **gogiga.pl** – tylko linki. Ich regulaminy (stan na 12.12.2026) nie pozwalają na systematyczne (kiedykoncert.pl) lub jakiekolwiek automatyczne (gogiga.pl) pobieranie do takiej aplikacji bez pisemnej zgody.

Rodzaj wydarzenia jest zgadywany z nazwy, organizatora i opisu (`scripts/parse.mjs`), więc bywa niedokładny.

Mapa korzysta z [Natural Earth 1:50m](https://www.naturalearthdata.com/) i [polish-cities](https://github.com/jarekosm/polish-cities) 2026.0.2. Baza współrzędnych © współtwórcy OpenStreetMap i GUS, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Plik public/cities.json można odtworzyć poleceniem `node scripts/map.mjs`.

## Testy

```powershell
npm test
python -X utf8 scripts/browser-test.py
npm exec -- wrangler deploy --dry-run --config cloudflare/wrangler.jsonc
```

Test przeglądarki wymaga pakietu Python playwright i zainstalowanego Chrome. Używa lokalnych danych testowych i osobnego profilu. Test Web Push szyfruje wiadomość i podstawia lokalny odbiornik.
