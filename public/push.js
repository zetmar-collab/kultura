import { names } from './logic.js';
export async function setupAlerts(reg, prefs) {
  const on = document.getElementById('subscribe'),
    off = document.getElementById('unsubscribe');
  const status = (s) => (document.getElementById('pushStatus').textContent = s);
  on.disabled = true;
  if (!reg.pushManager || !('Notification' in window))
    return status('Ta przeglądarka nie obsługuje Web Push.');
  const current = await reg.pushManager.getSubscription();
  off.hidden = !current;
  const send = async (method, subscription, options = {}) => {
    const res = await fetch('/api/push', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription, ...options }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw Error();
  };
  off.onclick = async () => {
    off.disabled = true;
    try {
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await send('DELETE', sub);
        await sub.unsubscribe();
      }
      off.hidden = true;
      status('Powiadomienia wyłączone.');
    } catch {
      status('Nie udało się wyłączyć alertu. Spróbuj ponownie.');
    } finally {
      off.disabled = false;
    }
  };
  let key;
  try {
    key = (await (await fetch('/api/push', { signal: AbortSignal.timeout(7000) })).json()).publicKey;
  } catch {}
  if (!key) return status('Alerty wymagają połączenia z serwerem Web Push i konfiguracji usługi.');
  on.disabled = false;
  status(
    current
      ? 'Subskrypcja w przeglądarce jest aktywna. Zapis zastąpi poprzednie filtry.'
      : 'Alert obejmuje nowe wydarzenia w wybranym mieście.',
  );
  on.onclick = async () => {
    const { city, categories, region } = prefs();
    if (![...document.getElementById('cities').options].some((o) => o.value === city))
      return status('Wybierz pełną nazwę miasta z podpowiedzi.');
    on.disabled = true;
    try {
      if ((await Notification.requestPermission()) !== 'granted')
        return status('Brak zgody na powiadomienia.');
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      off.hidden = false;
      await send('POST', sub, { city, categories, region });
      status(
        'Alert zapisany • ' + city + ' • ' + (categories.map((t) => names[t]).join(', ') || 'Wszystkie'),
      );
    } catch {
      status('Nie zapisano alertu. Sprawdź połączenie i uprawnienia.');
    } finally {
      on.disabled = false;
    }
  };
}
