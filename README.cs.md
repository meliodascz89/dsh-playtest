# dsh-playtest

Host-only plugin pro DeepSeek Harness: rychlé časované klávesové a myší makro na macOS.

Běžné computer-use volání čeká mezi každou klávesou na model. To je na hraní hry při vývoji moc pomalé. `playtest_macro` pošle celou připravenou sekvenci — držení kláves, pohyb myši, kliknutí, čekání a scrollování — jedním voláním DSH, bez modelu mezi kroky.

## Požadavky

- macOS (testováno na Apple Silicon, macOS 27)
- DeepSeek Harness `0.3.0-rc.4` nebo kompatibilní `0.3.x`
- oprávnění Accessibility pro proces, který běží DSH (Nastavení systému → Soukromí a zabezpečení → Zpřístupnění); bez něj se syntetické vstupy do aplikace nedostanou
- oprávnění Screen Recording pro screenshoty, pokud ho macOS pro `/usr/sbin/screencapture` vyžaduje

Plugin podporuje jen macOS. Je to host bundle bez UI, bez sítě a bez externích závislostí.

## Instalace

1. Naklonujte tento repozitář.
2. V DSH otevřete **Plugins → Add plugin → local directory** a vyberte tento adresář.
3. Nebo z agenta s plugin-manager nástrojem: `plugin_manager action="install_bundle" target="/absolutni/cesta/dsh-playtest"`.

Po instalaci mají agenti v nových i stávajících sezeních k dispozici nástroje `playtest_status`, `playtest_macro` a `playtest_screenshot`.

Plugin-market index: <https://meliodascz89.github.io/dsh-playtest/index.json>

## Nástroje

### `playtest_status`

Ukáže oprávnění Accessibility, aplikaci v popředí, až 80 běžících GUI aplikací (jméno, bundle id, pid) a velikosti obrazovek. Zavolejte ho první — zjistíte přesné jméno nebo bundle id pro `playtest_macro`.

### `playtest_macro`

Parametry:

| parametr | povinný | význam |
|---|---|---|
| `app` | ano | Běžící aplikace jménem nebo bundle id. Před vstupy ji plugin aktivuje a ověří, že je v popředí. |
| `steps` | ano | JSON string s polem kroků (níže). |
| `dryRun` | ne | `true` sekvenci jen ověří a změří, nic neposílá. |

Příklad — držet W 1,2 s, přitom otočit myš za 300 ms, pak kliknout:

```json
[
  {"type":"keyDown","key":"w"},
  {"type":"wait","ms":1200},
  {"type":"mouseMove","dx":240,"dy":0,"durationMs":300},
  {"type":"mouseMove","dx":-40,"dy":0,"durationMs":120},
  {"type":"keyUp","key":"w"},
  {"type":"click","button":"left"}
]
```

Typy kroků:

| `type` | pole | efekt |
|---|---|---|
| `wait` | `ms` (0–60000) | pauza |
| `keyDown` / `keyUp` | `key` nebo `code` | stisk nebo uvolnění klávesy |
| `tap` | `key` nebo `code`, volitelně `holdMs` (výchozí 80) | stisk, držení, uvolnění |
| `mouseMove` | `dx`, `dy`, volitelně `durationMs`, volitelně `steps` | relativní pohyb kurzoru; s dobou se pohyb interpoluje až ve 240 krocích po ~16 ms |
| `mouseDown` / `mouseUp` | volitelně `button`: `left` (výchozí), `right`, `middle` | držení nebo uvolnění tlačítka myši |
| `click` | volitelně `button`, volitelně `holdMs` (výchozí 60) | stisk, držení a uvolnění tlačítka na aktuální pozici kurzoru |
| `scroll` | `dy` (-50–50) | scrollování po řádcích; kladné číslo nahoru |

`key` bere běžná jména jako `w`, `a`, `s`, `d`, `space`, `shift`, `control`, `option`, `command`, `escape`, `tab`, `return`, šipky, `f1`–`f20`, číslice a interpunkci. Názvy kláves odpovídají fyzickému rozvržení US. Pro jiné rozvržení nebo zvláštní klávesu použijte `code` (macOS virtuální key code 0–127). `steps` může být při přímém volání API i pole, ale parametr pro model je text JSON.

Limity: 1200 kroků, celková odhadovaná doba až 120 s. Každá klávesa nebo tlačítko myši, které zůstane na konci držené, se automaticky uvolní a objeví se v `autoReleased`. Při chybě uprostřed se helper snaží držené klávesy a tlačítka také uvolnit.

### `playtest_screenshot`

Uloží obrazovku macOS do PNG. Volitelný `region` je `x,y,w,h` v bodech obrazovky, volitelný `delayMs` počká až 10 s. Vrátí `path`, `width`, `height`, `bytes`. Na soubor se podívejte běžným nástrojem pro čtení obrázků. Bez `path` vznikne PNG v systémovém temp adresáři.

## Příklad toku

1. `playtest_status` → jméno cílové aplikace a potvrzení `accessibility: true`.
2. `playtest_macro` s `dryRun: true` na kontrolu času a auto-release.
3. `playtest_macro` ostrý běh.
4. `playtest_screenshot` → kontrola obrázku → úprava dalšího scénáře.

Syntetické vstupy jsou globální: dostane je aplikace v popředí. `playtest_macro` nejdřív pojmenovanou aplikaci aktivuje a ověří. Nepoužívejte ho u aplikací nebo online her, kde je automatizace zakázaná, a při testech používejte jednorázovou uloženou pozici.

## Omezení

- Je to automatizace vstupů, ne herní bot: nemá rozpoznávání obrazu, hledání cesty, čtení paměti, podporu anti-cheatu ani automatické zjišťování stavu.
- Nefunguje s Windows ani Linux cíli; je jen pro macOS aplikace.
- Aplikace mohou syntetické eventy ignorovat, hry s anti-cheatem je mohou blokovat.
- Jedno volání makra blokuje do skončení sekvence, maximum je 120 s. Delší test řetězte více voláními.
- Plugin nic neukládá a neposílá po síti. `playtest_status` čte lokální seznam aplikací, screenshoty ukládá jen na zvolenou cestu nebo do systémového temp adresáře.

## Vývoj

```bash
npm test   # čisté Node testy: validace, klávesy, generování JXA
```

Živý běh byl vyzkoušen na macOS s nativním textovým editorem: aktivace aplikace, držené W, tap klávesy, relativní pohyb myši a PNG screenshot.

Licence: MIT © 2026 Michal Ožuch
