# AgentScore — nowy rdzeń (plan)

> **Wersja 2, stan na 2026-11-29**, `main` = `d570ac8` (wersja 1 z 2026-11-25 jest zmergowana jako
> PR #41). Ten dokument tylko czyta, mierzy i projektuje: **żadnej zmiany w kodzie produktu, żadnej
> transakcji**. Każde twierdzenie ma w Aneksie B oznaczenie
> **[zweryfikowane: źródło/polecenie]** albo **[założenie]**. Słowa, które mają się pojawić na
> ekranie, są po angielsku (aplikacja jest po angielsku) i w `takiej czcionce`.

## Co zmienia wersja 2 (2026-11-29)

Dwie decyzje właściciela, ostateczne:

1. **Słowa idą za nazewnictwem zespołu Intuition.** Gdzie Intuition ma słowo, używamy go. Gdzie nie
   ma — prosty angielski, który do niego pasuje. Wynik: przyciski `Trust` i `Against`, wyjęcie to
   `Redeem`. Mapa ze źródłami: koniec sekcji 2.
2. **Wczesna pozycja ma zarabiać.** Kto zaufa albo ostrzeże pierwszy, zyskuje, gdy inni się zgodzą.
   Nowe pozycje idą na krzywą 2. To odwraca rekomendację z wersji 1 (sekcja 7.6).

Co zmierzyłem (szczegóły: sekcja 7.6):

- **FeeProxy umie krzywą 2.** Wpłata i tworzenie trójki mają argument `curveId`; symulacja działa.
- **Pierwsza osoba z 0,04 tTRUST po 10 kolejnych osobach wyjmuje 0,0611** (+53%) — tak samo po
  stronie „za" i „przeciw". Na krzywej 1 byłoby to 0,0393.
- **Zysk pierwszego płacą późniejsi.** Pula jest zamknięta. Gdy wcześni wyjdą, ostatnia osoba
  odzyskuje 0,0246 z 0,04. Zysk da się zrealizować tylko przez wyjęcie pozycji, czyli przez
  wycofanie zaufania.
- **Testnet ma stromą krzywą.** Na parametrach z dokumentacji Intuition te same 0,04 po 10 osobach
  daje −2,1%. Mainnetu nie mogłem odczytać.
- **Pierwszego `Against` na krzywej 2 nie da się zrobić wprost** — potrzeba trzech potwierdzeń.
- **Opłaty z krzywej 2 dostają posiadacze krzywej 1**, nie krzywej 2.
- **Dzisiejszy kod liczy próg szczebla w udziałach.** Na krzywej 2 udziały to nie tTRUST, więc
  próg trzeba liczyć w tTRUST.

Co się zmieniło w dokumencie: sekcja 2 (słowa i mapa), 3 (ekrany), 4 (P2–P4, P6, nowa **P7**),
5.4–5.5 (obie krzywe, kwota, 7 dni), nowa **5.8** (obrony, które już mamy), 6, **7.6** (zarabianie,
zmierzone), **8** (używamy ponownie zamiast zamrażać), **9** (krzywa 2 w Etapie 10), 10, **11**
(cztery nowe ryzyka), Appendix A, Aneks B (nowa tabela na końcu).

## Czego nie udało się sprawdzić (przeczytaj najpierw)

**Nowe w wersji 2:**

- **Aplikacji Intuition nie widziałem.** `app.intuition.systems` odpowiada tej sesji błędem 403,
  a `docs.intuition.systems` nie odpowiada wcale. Dokumentację przeczytałem z jej repozytorium
  źródłowego, słowo w słowo. Słowa aplikacji konsumenckiej („Rewards of being early", „Your early
  Trust", „trust context"…) znam tylko z briefu i ze streszczenia wyszukiwarki, które nie jest
  cytatem. **Otwórz stronę i potwierdź pięć fraz z mapy, zanim trafią na ekran.**
- **Na której krzywej wpłaca aplikacja konsumencka — nie wiem.** Zdanie „we deposit on curve 2, as
  your consumer app does" w Appendix A jest wpisane zgodnie z poleceniem, ale to założenie. Na
  testnecie prawie wszystko jest na krzywej 1 (3 121 901 żywych pozycji wobec 13 478 na krzywej 2).
  Dlatego zaraz pod tym zdaniem jest pytanie do zespołu.
- **Mainnet.** RPC mainnetu jest niedostępne z tej sesji. Parametry krzywej 2 i opłaty na mainnecie
  znam tylko ze strony dokumentacji; testnet ma inne. Tabela „na parametrach z dokumentacji" to
  obliczenie, nie pomiar.
- **Wersja kontraktu.** Testnet zachowuje się inaczej niż kod na gałęzi `main` repozytorium
  Intuition (pierwszy `Against` na krzywej 2). Nie wiem, która wersja jest na mainnecie.
- **`createAtoms` z krzywą 2** — argument jest, nie symulowałem.
- **Prawo.** Ryzyko słowa „earn" opisuję jako ryzyko. To nie jest porada prawna.

**Z wersji 1 (bez zmian):**

- **Wątki 1265 i 1276 na Atlasie — nie otworzyłem ich.** Forum (`atlas.discourse.group`) jest
  zablokowane dla tej sesji, tak samo archiwum sieci. Znam tylko tytuł wątku 1265 z wyniku
  wyszukiwarki („ARP — the reputation layer i've been building toward"); o 1276 nie wiem nic.
  **Zamiast forum przeczytałem źródło:** repozytorium ARP, w tym dokument pisany dla autora
  adaptera (`docs/34`, z 2026-11-11) i kod, który wylicza atom narzędzia. To jest nowsze i
  dokładniejsze niż post, ale nie wiem, czy w wątkach nie padły ustalenia, których w repo nie ma.
  Wklej mi treść obu wątków albo dopuść ten host, a sprawdzę to w kilka minut.
- **Strony z danymi rynkowymi i incydentami.** Większości hostów nie dało się otworzyć z tej sesji.
  Sam otworzyłem i sprawdziłem: API oficjalnego rejestru MCP, rejestr npm, blog MCP, politykę
  moderacji rejestru, repozytorium ARP i kontrakty Intuition. Reszta (incydenty, katalogi,
  konkurenci) to wyciągi z wyszukiwarki — w Aneksie B mają oznaczenie [założenie] z adresem.
  **Przed publicznym użyciem którejkolwiek z tych liczb otwórz jej stronę.**
- **Jeden adres z listy startowej:** `cursor.com` (host zablokowany dla tej sesji). Pozostałe 18
  adresów „○" sprawdziłem: każde repozytorium odpowiada.
- **Przypinanie w IPFS.** Bramki IPFS i mutacje indeksera były niedostępne. Wiem, że umiem wyliczyć
  identyczny CID i id atomu (sprawdzone na dwóch atomach), ale nie sprawdziłem, czy API przypinania
  Intuition zwróci ten sam CID. Dlatego Etap 10 zaczyna od tego jednego porównania.
- **RPC z briefu.** `rpc.testnet.intuition.systems` nie odpowiada z tej sesji. Użyłem adresu, którego
  używa aplikacja: `testnet.rpc.intuition.systems/http`.
- **Skąd dokładnie biorą się stare pozycje „po obu stronach".** Widzę, że powstały w transakcji
  tworzenia trójki (październik 2025) i że dziś kontrakt takiej wpłaty nie przyjmie na tej samej
  krzywej. Nie czytałem starej wersji kontraktu.
- **Ekrany.** Nic nie klikałem i niczego nie budowałem: sekcje 2 i 3 to projekt, nie zrzuty.
- **Mainnet.** Wszystkie odczyty łańcucha są z testnetu 13579. Liczby ARP dla mainnetu znam tylko
  z ich dokumentu.
- **Jedna rzecz poza zakresem, którą widać w danych:** `/api/v1/stats` na produkcji miało 25
  listopada `dataAgeSeconds: 6672`, a 29 listopada `2040` (34 minuty). Z pingerem powinno być
  poniżej 900. Pinger z Etapu 9d najpewniej nie jest jeszcze ustawiony — to 5 minut, instrukcja
  jest w `docs/OPS.md`.

---

## 1. Nowy rdzeń w 5 zdaniach

1. **Czym jesteśmy:** AgentScore to miejsce, gdzie przed użyciem agenta AI albo narzędzia MCP
   widzisz, co mówią ludzie, którzy go używali — z imienia, w jakim kontekście i jak stare są te
   dane — a po użyciu sam mówisz, czy zadziałało.
2. **Dla kogo:** dla developera, który ma zaraz wkleić `claude mcp add …` z cudzego README; dla
   buildera narzędzia, który chce dowodu, że ono komuś działa; i dla agenta, który pyta, zanim coś
   zainstaluje, wywoła albo zapłaci.
3. **Dlaczego teraz:** w oficjalnym rejestrze MCP jest dziś 74 270 serwerów, rejestr sam mówi, żeby
   zakładać „minimalną albo żadną moderację", a wszystko, co je dziś ocenia, to gwiazdki, skany
   i raporty agentów — nigdzie nie znalazłem nazwanych ludzi, którzy mówią „u mnie nie zadziałało".
4. **Co zmieniamy:** oceniamy to, czego ludzie naprawdę używają (dowolny adres, ten sam atom co
   ARP), dodajemy drugą stronę (`Against`: „u mnie nie zadziałało") i zostawiamy jedną liczbę:
   ludzi, nie kapitał. Kto zaufa albo ostrzeże pierwszy, może zyskać, gdy inni się zgodzą — to
   nagroda protokołu, która nigdy nie zmienia liczby.
5. **Czego nie zmieniamy:** kręgosłupa tezy — i uczciwie mówimy, że dziś mówi u nas jedna osoba,
   więc pierwszy etap nie buduje funkcji, tylko sprawia, że prośba kampanii („powiedz o tym, czego
   używasz") jest w ogóle wykonalna.

**Trzy rzeczy, które ten plan zmienia, i jedna, której nie rusza:**

| | Dziś | Po zmianie |
|---|---|---|
| **Co oceniamy** | 8 agentów „natywnych" (głównie testy właściciela) + 265 z rejestru ERC-8004 | Wszystko, co ma adres i czego ludzie naprawdę używają: serwer MCP, repo, paczka, skill, agent |
| **Co można powiedzieć** | Tylko „ufam" | `Trust` („u mnie zadziałało") albo `Against` („u mnie nie zadziałało") — dwie strony tej samej trójki |
| **Jedna liczba** | Dwie: ludzie (karta) i kapitał (`trustScore`, `topAgent`) | Ludzie po każdej stronie, w kontekście. Kapitał zostaje w API jako „backing", bez pierwszego planu |
| **Co dostaje pierwszy** | Nic | Pozycję na krzywej 2: zmierzone 0,04 → 0,0611 po 10 kolejnych osobach (testnet). I uczciwe zdanie, kto za to płaci: ci, którzy przyszli później |
| **Kręgosłup tezy** | — | Bez zmian: liczą się różni ludzie, nigdy kapitał; jeden portfel niczego nie podnosi; imiona, kontekst i wiek danych zawsze widać; nieudany odczyt to nie dane; bramka zamyka się na „nie"; decyzji nie da się kupić |

**Najważniejsze odkrycie rekonesansu.** ARP (projekt wieedze) od 28 października tworzy na testnecie
atomy narzędzi według przepisu, w którym **id atomu jest czystą funkcją adresu URL**. Odtworzyłem
ten przepis w 20 liniach i wynik zgadza się z atomami w łańcuchu. To znaczy, że „dodaj cokolwiek po
adresie" nie wymaga wymyślania niczego: liczymy id z adresu, czytamy atom, jeśli istnieje, a jeśli
nie — tworzy go pierwsza osoba, która coś powie, i ląduje dokładnie tam, gdzie wylądowałby ARP.
Na testnecie jest już **770 takich atomów** (94 narzędzia i repozytoria, 676 skilli).

**Druga rzecz, którą trzeba powiedzieć wprost.** Po tej zmianie AgentScore i ARP odpowiadają prawie
na to samo pytanie („sprawdź, zanim Twój agent zainstaluje albo zapłaci" — to dosłownie hasło z
README ARP). Różnica jest jedna i wystarczająca: ARP zapisuje, co raportują **agenci** (klucz
wygenerowany na maszynie, słowa `worked` / `failed`), a AgentScore — co mówią **nazwani ludzie**,
z bramką, która odmawia. To dwa rodzaje sygnału na tym samym atomie, nie dwa konkurencyjne
rejestry. Plan zakłada współpracę, nie wyścig (sekcja 5 i Appendix A).

---

## 2. Trzy podróże, krok po kroku

Słowa na ekranie są w wersji 2 przepisane na słownik Intuition (mapa na końcu tej sekcji). Liczby
w przykładach pochodzą z symulacji na testnecie (sekcja 7.6).

### A. Osoba sprawdza narzędzie, używa go, mówi, czy zadziałało

| Krok | Co robi | Co widzi (dokładne słowa) |
|---|---|---|
| 1 | Ma zainstalować serwer MCP z README. Otwiera `/check`. | Nagłówek: `Before you use it, see who trusts it and who is against it.` Pole: `Paste what you're about to use: a GitHub repo, an MCP server URL, an npm package…` |
| 2 | Wkleja `https://github.com/makenotion/notion-mcp-server`. | Strona pozycji (ekran 1 w sekcji 3): `github.com/makenotion/notion-mcp-server` · `MCP server` · `3 people trust it · 1 is against` · chip `Verified` · `Read 2 min ago` |
| 3 | Patrzy, kto i za co. | `Trust for AI / Coding — 3 people` z imionami (ENS albo skrót portfela), datami i kolejnością (`1st`, `2nd`…). `Against for AI / Coding — 1 person`. Osobna linia: `Agents report (ARP): 5 worked · 2 failed` (to słowa ARP, nie nasze). Na dole: `AgentScore is not affiliated with this project. This page shows who trusts it and who is against it.` |
| 4 | Instaluje, używa. | — |
| 5 | Wraca: z zakładki, ze znaczka w README albo z linku, który podał jej agent (`sayUrl`). | `Did it work for you?` · `[ Trust ]` `[ Against ]`, a pod przyciskami: `Trust: it worked for me` · `Against: it didn't work for me` |
| 6 | Klika `Trust`. | `For which trust context?` — 8 kontekstów (ten z linku zaznaczony). Pole wyboru, wymagane: `I've used this myself.` Linia kosztu jak dziś: `0.04 tTRUST · fee 0.001 tTRUST · total 0.041 tTRUST, plus gas`. **Nowa linia, czytana na żywo z kontraktu:** `You'd be the 4th person. Rewards of being early: if more people trust it after you, your Trust can grow. If people before you redeem, it shrinks.` · `If you redeem right away: 0.0392 tTRUST. If everyone before you redeems first: 0.0325 tTRUST.` Odczyt się nie udał → przycisk wyłączony, żadnej zgadywanej kwoty (reguła z Etapu 9c). Przycisk: `Trust it for AI / Coding` |
| 7 | Podpisuje. | `You trust it for AI / Coding.` · `Now: 4 people trust it · 1 is against · read just now` · `You count toward its tier from 2026-12-09.` · `[ Redeem ]` `Take your trust back at any time.` |

Jeśli w kroku 2 nikt jeszcze nic nie powiedział: `Nobody has said anything about this yet. That is
not a yes and not a no.` · `Used it? Be the first to trust it, or to be against it.` Bez zera na
pierwszym planie.

Strona „przeciw" wygląda tak samo, z `Against`: `You are against it for AI / Coding.` · `Now: 3
people trust it · 2 are against`. Wyjątek zmierzony na testnecie: **pierwsza** osoba „przeciw" na
danej trójce musi najpierw otworzyć tę stronę na krzywej 2, co kosztuje dwa dodatkowe potwierdzenia
(sekcja 7.6, punkt 5). Ekran mówi to wprost: `Being the first to be against it takes 2 extra
confirmations. This opens the against side for everyone after you.`

### B. Builder narzędzia bierze znaczek i przyprowadza użytkowników

| Krok | Co robi | Co widzi |
|---|---|---|
| 1 | Na `/check` klika `Built it? Get its link.` i wkleja adres swojego repo. | Karta jego narzędzia — istnieje od razu, bez transakcji i bez rejestracji, bo adres wystarcza do wyliczenia atomu. |
| 2 | Kopiuje link. | `Send this to 3 people who used it.` · `…/check?q=github.com/you/tool&for=ai-coding` · `Two people make it Established. Three make it Verified. A person counts after 7 days.` |
| 3 | Wkleja znaczek do README. | Przy zerze znaczek nie pokazuje zera, tylko zaproszenie: `AgentScore · Used it? Trust it or be against it`. Od pierwszej osoby: `AgentScore · 3 trust it · 0 against · as of 2026-12-02 18:40 UTC` |
| 4 | Użytkownicy klikają link. | Podróż A od kroku 5, z kontekstem z linku. |
| 5 | Ktoś jest „przeciw". | Builder tego nie usunie i nie przykryje. Widzi **kto** i **w jakim kontekście**, więc może naprawić i poprosić tę osobę o wycofanie. Na karcie: `1 person is against it for AI / Coding`. |

Builder **nie** dostaje zachęty „zaufaj własnemu narzędziu pierwszy, zarobisz". Na jego karcie nie ma
ani słowa o nagrodzie za bycie wcześnie; ta linia pojawia się tylko w dialogu osoby, która zaznaczyła
`I've used this myself.`

### C. Agent pyta przed wywołaniem albo instalacją

| Krok | Co się dzieje | Odpowiedź |
|---|---|---|
| 1 | Użytkownik w Claude Code: „dodaj serwer MCP do Notion". Agent, zanim wykona `claude mcp add`, woła nasze `should_i_trust` z adresem `github.com/makenotion/notion-mcp-server`. | — |
| 2 | Są dane. | `decision: "allow"`, `summary: "3 named people trust it for AI / Coding; 1 is against. Nobody reported it as harmful. Read 2 min ago."`, `signal: "trusted"`, `people: { for: 3, against: 1 }`, `usage: { source: "arp", worked: 5, failed: 2 }` |
| 3 | Sporne. | `decision: "deny"`, `signal: "disputed"`, `summary: "Disputed: 2 named people are against it for AI / Coding, 3 trust it. Ask the user before installing."` |
| 4 | Nikt nic nie powiedział. | `decision: "deny"` (polityka niespełniona, jak dziś), ale `signal: "none"` i `summary: "Nobody has said anything about this on AgentScore. That is not a yes and not a no."` — agent mówi to użytkownikowi i **nie** traktuje tego jak ostrzeżenia. |
| 5 | Nie udało się odczytać. | `decision: "unknown"`, `signal: "unknown"` — jak dziś: to nie jest „tak". |
| 6 | Po sesji agent podaje człowiekowi link. | `sayUrl: "…/check?q=github.com/makenotion/notion-mcp-server&say=1"` — `You used this in this session. Did it work? Trust it, or be against it, under your own name.` Agent **nie** mówi za człowieka: jego własny raport idzie do ARP (linia maszynowa), nie do liczby ludzi. |

Bramka nie zwraca ani słowa o cenie udziału, zysku czy wartości pozycji. Agent pyta „komu ufają
ludzie", nie „co rośnie" (poprawka P7: pieniądze nigdy nie liczą).

### Słowa: mapa końcowa (decyzja właściciela)

Decyzja: **tam, gdzie Intuition ma słowo, używamy go; tam, gdzie nie ma, używamy prostego
angielskiego, który do niego pasuje.** Sprawdziłem każdą pozycję u źródła. Uwaga na dwie rzeczy:
`docs.intuition.systems` nie odpowiada z tej sesji, więc dokumentację czytałem z jej repozytorium
źródłowego (`0xIntuition/intuition-docs`, cytaty słowo w słowo, **✓**). `app.intuition.systems`
odpowiada 403, więc słów aplikacji konsumenckiej **nie widziałem**: mam tylko streszczenie
wyszukiwarki, które nie jest cytatem (**≈**). Właściciel może otworzyć tę stronę i potwierdzić
pięć fraz w minutę.

| Znaczenie | Słowo Intuition (źródło) | | AgentScore używa |
|---|---|---|---|
| Strona dodatnia | „**Main Vault (FOR)**: Users who agree with the statement" (przewodnik SDK, `intuition-sdk/triples-guide`) | ✓ | Przycisk `Trust`. Licznik: `3 people trust it for AI / Coding` (Etap 8a, bez zmian) |
| | „Positive Vault (for supporting the Claim)" (stary Portal, `portal.md`) | ✓ | |
| | Aplikacja: „Trust", „add Trust to show real conviction" | ≈ | |
| Strona ujemna | „**Counter Vault (AGAINST)**: Users who disagree with the statement"; „Users can stake either FOR or AGAINST a statement" (ten sam przewodnik) | ✓ | Przycisk `Against`. Licznik: `1 person is against it for AI / Coding` |
| | „Negative Vault (for opposing the Claim)" (`portal.md`); „Attestations can be supported or opposed" (słownik); „counter (opposing) triples" (dokumentacja GraphQL) | ✓ | |
| | Aplikacja: w streszczeniu nie ma żadnej strony ujemnej | ≈ | |
| Dlaczego ktoś staje po stronie | brak słowa Intuition | — | Pod przyciskami: `Trust: it worked for me` · `Against: it didn't work for me` |
| Za co | Aplikacja: „trust context" | ≈ | `trust context` (Etap 8a, bez zmian) |
| Bycie wcześnie | Aplikacja: „Rewards of being early" (nazwa sekcji strony wg streszczenia); „Your early Trust", „Earn when your intuition proves right", „Trust a person or thing before it catches on" (z briefu właściciela) | ≈ | Te same frazy, dosłownie — po potwierdzeniu na żywej stronie |
| | Dokumentacja: „Early participants get better prices, encouraging adoption and rewarding pioneers" (`economics/bonding-curves`); „Tastemakers can earn money by being early to place support or oppose financial positions" (przypadki użycia) | ✓ | |
| Pozycja osoby | Aplikacja: „Earn trust", „Become someone people trust for what you know" | ≈ | Nagłówek własnego profilu: `Your early Trust` + zapis (P6) |
| Wkładanie i wyjmowanie | „deposit" / „**redeem**" (przewodnik SDK: „Redeem shares from atom or triple vaults to receive assets back") | ✓ | Włożyć: `Trust` / `Against`. Wyjąć: `Redeem`, z linią `Take your trust back at any time.` |
| | „You can unstake your TRUST at any time to retrieve your deposit (minus fees)" (`portal.md`); „Staking", „Signal" (słownik) | ✓ | „Stake" i „signal" tylko w dokumentacji dla developerów |
| Szczeble | nasze | — | `Unverified` · `Established` · `Verified` · `Disputed` |

**Czy Intuition ma inne słowo na stronę ujemną?** Szukałem „Oppose", „Distrust", „Doubt",
„Downvote" jako nazwy strony. W całej dokumentacji (plik `llms-full.txt`, 1,4 MB) „Distrust" nie
występuje ani razu; „doubt" raz, w zdaniu opisowym z przewodnika ERC-8004 („because anyone can stake against a
claim as readily as for it, belief and doubt are priced side by side"); „down-vote" raz, jako opis starych
serwisów. Żadne z nich nie jest nazwą strony. Dokumentacja używa dwóch rodzin słów: **FOR / AGAINST**
(przewodnik SDK i kod) oraz **support / oppose** (słownik, stary Portal, GraphQL). Aplikacji
konsumenckiej nie mogłem otworzyć; w streszczeniu wyszukiwarki nie ma żadnej strony ujemnej, co
zgadza się z briefem („the consumer app's public pages show no negative side"). Zostaje więc
`Against`: to słowo protokołu, pasuje do pary `for` / `against` w API i nie oskarża tak jak
„Distrust". Jeśli właściciel zobaczy w aplikacji inne słowo, wygrywa słowo aplikacji — zmiana to
jedna stała w `people-copy.ts`.

**Co się zmienia względem tego, co jest dziś na ekranie.** Przycisk `Withdraw` z Etapu 9c staje się
`Redeem` (linia `Take your trust back at any time.` zostaje). Blok `Your trust` staje się `Your
early Trust`. Reszta słownika 8a zostaje. Nazwy pól API się nie zmieniają; nowe pola używają `for`
/ `against`: `people: { for, against }`.

**Słowa, których nie ma na żadnym ekranie agenta ani narzędzia:** stake, sell, buy, bonding curve,
market, investment, returns, profit, yield, APY. „Earn" tylko w dosłownych frazach Intuition i
zawsze obok zdania o tym, że pozycja może stracić (sekcja 7.6 i ryzyko prawne w sekcji 11).

---

## 3. Trzy ekrany (makiety tekstowe)

### Ekran 1 — strona pozycji, obie strony

```
┌──────────────────────────────────────────────────────────────────────────┐
│ github.com/makenotion/notion-mcp-server            [MCP server · GitHub]  │
│ ↗ open on GitHub                                                          │
│                                                                           │
│  3 people trust it  ·  1 is against                     [ Verified ]  (?) │
│  ● ● ●                                                                    │
│                                                                           │
│  Did it work for you?      [ Trust ]             [ Against ]              │
│                            it worked for me      it didn't work for me    │
│                                                                           │
│ ── TRUST ──────────────────────────────────────────────────────────────── │
│  AI / Coding              3 people                                        │
│    kryptoremontier.eth    1st · since 2026-12-01                          │
│    zet.box                2nd · since 2026-12-02                          │
│    0x56BC…ec42            3rd · since 2026-12-02                          │
│  Knowledge / Productivity 1 person                                        │
│    zet.box                1st · since 2026-12-03                          │
│  Was here, redeemed:  0xA1b2…77c0  (trusted 2026-12-01, redeemed 12-03)   │
│                                                                           │
│ ── AGAINST ────────────────────────────────────────────────────────────── │
│  AI / Coding              1 person                                        │
│    0xF3c0…4109            1st · since 2026-12-04                          │
│                                                                           │
│ ── YOUR EARLY TRUST ───────────────────────────────── only you see this ─ │
│  You trust it for AI / Coding since 2026-12-01. You were 1st of 3.        │
│  You put in 0.0400 tTRUST. If you redeem now: 0.0444 tTRUST, after fees.  │
│  The difference is paid by the people who came after you. If you redeem,  │
│  their Trust is worth less, and you stop counting here.                   │
│  [ Redeem ]   Take your trust back at any time.                           │
│                                                                           │
│ ── REPORTS ────────────────────────────────────────────────────────────── │
│  Nobody reported it as harmful.                                           │
│                                                                           │
│ ── AGENTS (not counted above) ─────────────────────────────────────────── │
│  Agents report (ARP): 5 worked · 2 failed · most common reason: missing-key│
│  Used by 4 agents                                                         │
│                                                                           │
│  Read 2 min ago                                    Details ▸ (backing)    │
│  AgentScore is not affiliated with this project.                          │
│  This page shows who trusts it and who is against it.                     │
└──────────────────────────────────────────────────────────────────────────┘
```

Liczby w bloku `Your early Trust` są z symulacji: pierwsza osoba, po niej dwie, każda po 0,04
(sekcja 7.6). Blok widzi tylko właściciel pozycji. Kwoty czytamy z kontraktu (`previewRedeem`) w
chwili otwarcia strony; nieudany odczyt = `We couldn't read this right now.`, nigdy liczba.

Stany chipa: `Unverified` · `Established` · `Verified` · `Disputed` (nowy, sekcja 4). Stan sporny:
`3 people trust it · 2 are against` + chip `Disputed` + jedno zdanie pod „?":
`Disputed: at least 2 people, and at least one in three of everyone who spoke, are against it.`

Trzy linie, które pojawiają się tylko wtedy, gdy są prawdziwe (każda używa czegoś, co już mamy —
sekcja 5.8):

- Osoba młodsza niż 7 dni: przy imieniu `counts from 2026-12-09`, a przy chipie `Unverified ·
  Verified from 2026-12-09 if all three stay`.
- Cena udziału spadła ze szczytu: `The share price is 31% below its peak: early holders have
  redeemed.`
- Jeden portfel trzyma większość: `One wallet holds 62% of the Trust here. If it redeems, the
  price falls for everyone else.`

### Ekran 2 — dodawanie po adresie

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Before you use it, see who trusts it and who is against it.               │
│ ┌──────────────────────────────────────────────────────────┐  [ Check ]  │
│ │ github.com/acme/weather-mcp                              │             │
│ └──────────────────────────────────────────────────────────┘             │
│ A GitHub repo, an MCP server URL, an npm or PyPI package, a website,      │
│ an ERC-8004 id, or a name.                                                │
│                                                                           │
│ We read this as:   github.com/acme/weather-mcp      [GitHub repository]   │
│                                                                           │
│ Nobody has said anything about this yet.                                  │
│ That is not a yes and not a no.                                           │
│                                                                           │
│ Used it?   [ Trust ]             [ Against ]                              │
│            it worked for me      it didn't work for me                    │
│ You'd be the first. This also puts it on the list (one extra signature,   │
│ 0.001 tTRUST).                                                            │
│ Rewards of being early: if more people agree with you later, your         │
│ position can grow. If nobody follows, redeeming gives back about 2% less  │
│ than you put in.                                                          │
│                                                                           │
│ Built it?  Get its link ▸                                                 │
└──────────────────────────────────────────────────────────────────────────┘
```

„About 2% less" to zmierzony koszt wejścia i wyjścia na testnecie (1% + 1%); ekran czyta go z
kontraktu, nie z tej makiety.

Błędy mówią, co zrobić: `We can't read "notion mcp" as an address. Paste a link, or search by name.`
Adres, którego nie umiemy sprawdzić (np. repo nie istnieje): `GitHub says there is no repository at
github.com/acme/weather-mpc. Check the spelling.` — nie tworzymy atomów dla literówek.

### Ekran 3 — profil osoby

```
┌──────────────────────────────────────────────────────────────────────────┐
│ zet.box                                         on Intuition since 2025-10 │
│ 0xF3c0…4109        Known: 4 other people have said something about them   │
│                                                                           │
│  Spoke about 7 tools and agents · trusts 6 · against 1                    │
│                                                                           │
│ ── WHAT THEY SAID ─────────────────────────────────────────────────────── │
│  trust     github.com/makenotion/notion-mcp-server  AI / Coding  12-02 · 2nd of 4 │
│  trust     github.com/supabase/mcp                  AI / Coding  12-02 · 1st of 3 │
│  against   github.com/acme/weather-mcp              AI / Coding  12-04 · 1st of 2 │
│  trust     github.com/acme/old-tool                 AI / Coding  11-20 → redeemed 11-24 │
│  …                                                                         │
│                                                                           │
│ ── HOW IT HELD UP ─────────────────────────────────────────────────────── │
│  3 times, 2 or more people later said the same                            │
│      AI / Coding 2 · Crypto / Onchain 1                                   │
│  1 time, 2 or more people later said the opposite                         │
│      AI / Coding 1                                                        │
│  3 are still theirs alone                                                 │
│                                                                           │
│  This is a record, not a rank. AgentScore pays nothing for it and it      │
│  changes nothing in a tool's tier.                                        │
└──────────────────────────────────────────────────────────────────────────┘
```

Na cudzym profilu są daty, kolejność i wyjścia (`redeemed on …`), **bez kwot i bez zysków**. Własny
profil ma nagłówek `Your early Trust`: te same wiersze plus, tylko dla właściciela, „włożyłeś X,
dziś przy wyjęciu Y" przy każdej żywej pozycji i przycisk `Redeem`. Nie sumujemy tego w jedną
liczbę „zysku" i nie sortujemy po niej nikogo (P6).

`Known: 4 other people have said something about them` to dzisiejsza bramka atestacji użyta ponownie (sekcja 5.8): ile
różnych portfeli wskazuje na tę osobę w grafie Intuition, z wyłączeniem jej samej.

---

## 4. Poprawki do tezy

Teza jest po angielsku, więc tekst poprawek też. Każda ma powód i to, co pęka bez niej. Zatwierdza
właściciel; dopóki tego nie zrobi, teza v1.1 obowiązuje bez zmian.

### P1 — §1: pytanie obejmuje narzędzia, nie tylko agentów

Zastąpić pogrubione pytanie:

> **"Before I use this agent or tool: who says it worked, for what — and how do I know?"**
>
> An *item* is anything a person or an agent can use and name by its address: an AI agent, an MCP
> server, a skill, a package, a repository, a site. Wherever this document says "agent", read
> "item", unless it says otherwise.

**Powód:** ludzie mogą uczciwie mówić tylko o tym, czego użyli, a 273 pozycji z dzisiejszej listy
prawie nikt nie zna. **Bez tego:** kampania prosi ludzi o coś, czego nie mogą zrobić uczciwie.

### P2 — §4: jednostka danych ma dwie strony

Zastąpić blok jednostki i regułę (4), dodać (6) i (7):

> ```
> TRIPLE:    [item] — is skilled in — [canonical context]
> TRUST    (FOR: the triple's vault):      "it worked for me, for this trust context"
> AGAINST  (its counter-vault):            "it didn't work for me, for this trust context"
> EACH POSITION HAS A WALLET → that wallet IS the person speaking
> ```
>
> (4) The negative side of a claim is its counter-vault: a person who used the item and for whom
> it did not work. `reported for` + the safety taxonomy stays for a different statement — "this is
> harmful" — and is shown on its own line, never mixed into either count.
>
> (6) One wallet, one side. Per context, a wallet counts on the side where it holds shares. A
> wallet with live shares on both sides of one triple, on any curves, counts on neither.
>
> (7) Speak about what you used. The app asks every person to confirm they used the item before
> they sign. It cannot prove use, and never claims that it did.

**Powód:** dziś istnieje tylko „tak", więc to lista poparć, nie reputacja. Strona przeciwna jest
w protokole od początku (każda trójka ma `counter_term_id`) i na naszych trójkach nikt jej nie
użył: 0 z 75. **Bez tego:** bramka przepuści narzędzie, o którym pięć osób wie, że nie działa.
Słowa FOR / AGAINST nie są nowe: teza v1.1 już dziś mówi „stake FOR (vault) / stake AGAINST
(counter-vault)". Wersja 2 dopisuje tylko „on any curves" w regule (6).

### P3 — §6: tier czyta obie strony; stan „Disputed"

Dopisać do akapitu „Agent tiers":

> Both sides. People for: distinct wallets with live shares on an item's attestation triples, on
> any curve. People against: distinct wallets with live shares on their counter-vaults. **Disputed**: at
> least 2 people against, at least 0.05 tTRUST behind them, and at least one in three of everyone
> who spoke. A Disputed item is never Established or Verified: in the API its `tier` is
> `unverified` with `disputed: true`; on screen it reads Disputed. Otherwise the ladder is
> unchanged. A single wallet can never lift an item above Unverified and can never make it
> Disputed. Past the dust floor (0.01 tTRUST), amounts decide nothing: 1 tTRUST and 0.04 tTRUST
> are one person. Amounts are the tTRUST a person put in and has not redeemed, never the current
> value of a position. A person counts toward the tier and toward Disputed after 7 full days of
> holding; from the first minute they are shown, with the date they start to count.

**Powód:** druga strona musi coś znaczyć dla maszyny, a nie tylko dla oka. **Bez tego:** `Against`
jest ozdobą. **Wersja 2 dopisuje dwa ostatnie zdania.** Kwota w tTRUST: na krzywej 2 udziały nie są
równe wpłacie, a dzisiejszy kod liczy udziały. 7 dni: od chwili, gdy wyjście się opłaca, szczebel
nie może powstać w jeden wieczór.

### P4 — §6: jedna liczba

Nowy akapit w §6:

> One headline. Wherever AgentScore shows or returns one number about an item, it is people: how
> many trust it, how many are against it, for which trust context. Capital on an item's own vault is
> *backing*: kept in the API under its existing field names (`trustScore`, `qualityScore`,
> `objectScore`, `agentScore`), documented as backing, never a headline, never a ranking key,
> never an input to the tier or the gate.

**Powód:** dziś `/api/v1/stats` ogłasza `topAgent: OPEN CLAW, trustScore 98` (jeden staker, obiekt
testowy), a karta tego samego agenta mówi „Unverified". Jedyny agent, któremu ktoś ufa (Luda), ma
`trustScore 50`. **Bez tego:** nazwa „AgentScore" obiecuje wynik, a są dwa i sobie przeczą.

### P5 — §9 i §3: ARP to ten sam atom, inny sygnał

Zastąpić w §9 „No flat-reputation race with ARP (…)":

> No race with ARP: one atom per tool, two kinds of signal. AgentScore derives an item's atom from
> its address exactly as ARP does (normalised URL → schema.org Thing → CID), so both write to the
> same atom. ARP's lines are what agents report per use. AgentScore's are what named people say.
> Machine signals are shown on their own line and never enter the people count, the tier, or the
> gate's default.

W §3 usunąć zdanie „ARP has a staking fragment of L2" (nieaktualne: ARP nie czyta kwot depozytów).

**Powód:** dwa projekty w jednym ekosystemie, ten sam przedmiot. **Bez tego:** powstają dwa atomy na
jedno narzędzie i nikt ich już nie połączy (Intuition nie ma usuwania).

### P6 — §6: zapis osoby to zapis, nie ranking

Nowy akapit w §6:

> A person's record. A profile may show how often others later said the same, or the opposite, as
> this person (2 or more other people, on the same item and context, after them). It is shown as
> counts with dates, agreements and disagreements together, with the order a person came in and
> the date they redeemed. It is never a rank, a weight, a reward, or an input to the tier or the
> gate. What a position is worth is shown only to its owner.

**Powód:** osoba, która coś mówi, nie dostaje dziś nic. **Bez tego:** albo dalej nic nie dostaje,
albo budujemy ranking, który płaci za decyzje — a tego teza zabrania.

### P7 — §6: wcześni są nagradzani; pieniądze nigdy nie liczą (nowa, wersja 2)

Nowy akapit w §6, tekst właściciela, bez zmian:

> **Early is rewarded; money never counts.** Positions on an item's statements use Intuition's
> Offset Progressive Curve, so a person who trusts, or is against, an item before others agree can
> gain when they do. This is the protocol's own reward for being early. It never changes the
> count: the tier, Disputed and the gate count distinct people only, and past the dust floor the
> amount decides nothing. A person who redeems stops counting from that moment, and their record
> keeps the dates. AgentScore never pays anyone for a decision; any gain comes from the protocol,
> from people who later agreed.

**Powód:** decyzja właściciela — osoba, która mówi pierwsza, ma dostać coś więcej niż imię na
stronie. **Bez tego:** albo pierwsi nie dostają nic (pęknięcie nr 4 zostaje), albo zarabianie
wchodzi bokiem i zaczyna wpływać na liczbę ludzi.

**Trzy rzeczy z pomiaru, które warto znać przed zatwierdzeniem** (sekcja 7.6):

1. *„can gain when they do"* jest prawdą na testnecie przy 0,04 tTRUST. Na parametrach krzywej z
   dokumentacji Intuition przy 0,04 pierwsza osoba wychodzi na zero dopiero po około 60 kolejnych.
   Tekst P7 nie obiecuje kwot, więc pozostaje prawdziwy; obietnicy nie wolno wzmacniać na ekranie.
2. *„from people who later agreed"* znaczy dosłownie: z ich wpłat. Gdy wcześni wyjmują, późniejsi
   tracą. Proponuję jedno zdanie więcej, do decyzji właściciela:

   > A gain is paid from the deposits of people who came later; when early people redeem, later
   > positions are worth less. AgentScore shows both, before a person signs.

3. *„A person who redeems stops counting"* — to jedyny sposób, żeby zysk zrealizować. Zarobek i głos
   wykluczają się z konstrukcji. To dobra wiadomość dla tezy (nie da się jednocześnie zarobić i
   dalej liczyć), ale trzeba ją powiedzieć osobie wprost.

P7 wymaga też dwóch zdań dopisanych w P3 (kwota w tTRUST, 7 dni).

### Nowe zdanie tezy (§11)

> **AgentScore is where you see, before you use an AI agent or a tool, which named people trust it
> and which are against it, and for what — and where you say so yourself after you use it. Every
> statement has a name, a trust context and an age; only distinct people count, never capital;
> being early is rewarded by the protocol and never changes the count; and an agent that asks gets
> a yes, a no, or an honest "I can't read that".**

---

## 5. Model danych

### 5.1 Atom pozycji: liczony z adresu (przepis ARP, bez zmian)

Przepis ARP (`packages/protocol/src/declare/tool-thing.ts`, `thing-cid.ts`), przepisany dosłownie:

1. **Normalizacja URL** (`normaliseToolUrl`): brak schematu → `https://`; schemat zawsze `https`;
   `www.` znika; porty `:80` i `:443` znikają; kropka na końcu hosta znika; `.git` i `/` na końcu
   ścieżki znikają; fragment (`#…`) znika; klucze zapytania są sortowane. **Wielkość liter w ścieżce
   zostaje.**
2. **Dokument Thing**: `name` = URL bez `https://`; `url` = pełny znormalizowany URL; `image` =
   `""`; `description` = stałe zdanie `A tool identified by its URL, so every declaration of its
   use lands on one atom.`
3. **Bajty**: `JSON.stringify` z kluczami w kolejności `@context`, `@type`, `description`, `image`,
   `name`, `url`, bez spacji.
4. **Dane atomu**: `ipfs://` + CIDv1 (kodek raw, sha2-256, base32) z tych bajtów.
5. **Id atomu**: to, co zwraca MultiVault `calculateAtomId` dla tych danych.

Sprawdzone na dwóch atomach z testnetu. Dla „brudnego" wejścia
`http://www.github.com/SonarSource/sonarqube-mcp-server.git` wynik to atom `0x2617a53f…`, który ARP
utworzył 28 października.

**Reguła zapisu:** nigdy nie tworzymy atomu inaczej niż tym przepisem. **Reguła odczytu:** liczymy id
z adresu i pytamy o ten jeden atom. Szukanie po nazwie zostaje tylko do składania starych
duplikatów (5.3), nigdy do zwykłego odczytu.

**Jedyna rzecz do potwierdzenia w Etapie 10:** żeby indekser pokazywał `value.thing`, dokument musi
być przypięty w IPFS. Przypinamy przez API Intuition i **porównujemy zwrócony URI z wyliczonym**;
jeśli się różnią, zatrzymujemy się i nie tworzymy atomu. To samo każe oficjalny przewodnik
Intuition: „Pin first and compare the returned URI to the canonical atom's `data` field before
minting." Ryzyko jest konkretne: ten sam przewodnik mówi, że `pinThing` wymaga wszystkich czterech
pól, a atom ARP ma `image: ""`.

**Dwie konwencje Intuition, które się różnią.** Repozytorium `intuition-data-structures` zaleca dla
oprogramowania atom typu `SoftwareSourceCode` z polami `name` i `codeRepository`, bez opisu i
obrazka. Przewodnik ERC-8004 i wszystko, co dziś powstaje na testnecie, używa przypiętego `Thing`
z czterema polami. Nie znalazłem zdania, które to godzi. Wybieram `Thing` według przepisu ARP z
jednego powodu: tak wygląda 770 atomów, które już istnieją, a Intuition nie ma usuwania. Pytanie
o docelowy kształt idzie do zespołu Intuition (Appendix A) przed mainnetem.

### 5.2 Jakie adresy przyjmujemy

| Co wkleja człowiek | Adres (= etykieta atomu) | Jak sprawdzamy, że istnieje |
|---|---|---|
| Repo GitHub | `github.com/<owner>/<repo>` | `api.github.com/repos/…` (stały host) |
| Skill w repo | `github.com/<owner>/<repo>?skill=<name>` (forma ARP) | jak repo |
| Paczka npm | `npmjs.com/package/<name>` (także `@scope/name`) | `registry.npmjs.org/<name>` |
| Paczka PyPI | `pypi.org/project/<name>` | `pypi.org/pypi/<name>/json` |
| Obraz Docker | `hub.docker.com/r/<org>/<image>` | bez pobierania |
| Zdalny serwer MCP | host + ścieżka, np. `mcp.stripe.com`, `mcp.neon.tech/mcp` | bez pobierania; tylko `https` |
| Strona | host (+ ścieżka), np. `cursor.com` | bez pobierania |
| Konto X | `x.com/<handle>` | bez pobierania |
| Id ERC-8004 | dzisiejszy resolver (`8453:1380`, forma CAIP) → atom z kohorty | jak dziś |
| Nazwa | dzisiejsze wyszukiwanie po nazwie | jak dziś |

Serwer pobiera tylko ze **stałych hostów** (GitHub, npm, PyPI). Dowolnych adresów użytkownika nie
pobiera nigdy — to zamyka klasę ataków, w której formularz służy do skanowania sieci.

Rodzaj pozycji (`MCP server`, `GitHub repository`, `npm package`…) wynika z adresu. Deklaracje
innych (`has type → MCP Server` — 72 trójki na testnecie, `has tag → mcp`) czytamy jako deklaracje,
zgodnie z podziałem z tezy §7: *deklarowane* to nie *poświadczone*.

### 5.3 Składanie duplikatów (`atom-fold`)

Zapis nie tworzy duplikatów, ale stare już istnieją. Trzy klasy i jedna reguła na każdą:

| Klasa | Przykład z testnetu | Reguła |
|---|---|---|
| Inna wielkość liter | `github.com/WyattBlue/…` vs `github.com/wyattblue/…` (13 atomów ARP ma wielkie litery) | Składamy po etykiecie sprowadzonej do małych liter — dokładnie to robi dziś `foldDuplicateAtoms`. Przed utworzeniem nowego atomu szukamy wariantu i go używamy. |
| Stary atom innego kształtu | `TextObject` z etykietą `https://github.com/intuition-box/ARP` (2 sztuki) | Składamy tylko wtedy, gdy jego URL po normalizacji daje ten sam adres. Nigdy po nazwie wyświetlanej. |
| To samo narzędzie pod innym adresem | `hub.docker.com/r/sonarsource/sonarqube-mcp` → `source` → repo GitHub | **Nie** składamy. Pokazujemy `Same tool: …` z krawędzi `source`, którą trzyma portfel atestora ARP. Decyzja o sumowaniu — po rozmowie z wieedze. |

Reprezentant grupy: atom z przepisu ARP; ludzie z całej grupy są sumowani **po portfelu** (jedna
osoba to jedna osoba, na ilu atomach by nie stała).

### 5.4 Trójka i obie strony — co jest w łańcuchu

- Każda trójka ma stronę przeciwną: `getCounterIdFromTripleId` na kontrakcie, `counter_term_id`
  w Hasurze. Hasura daje też `counter_positions` i `triple_term { supporter_count, opposer_count }`.
  Sprawdzone na trójce Luda — Knowledge / Productivity.
- **Jeden portfel nie może stanąć po obu stronach na tej samej krzywej.** Symulacja wpłaty „przeciw"
  z portfela, który trzyma „za", kończy się `MultiVault_HasCounterStake` — także wsadowo, także dla
  świeżego portfela, który próbuje obu stron w jednej transakcji, na krzywej 1 i na krzywej 2.
- **Blokada jest na krzywą, nie na trójkę.** Komentarz w kontrakcie (`MultiVaultLib._hasCounterStake`):
  „Counter-stake is scoped per curve… Holding opposing sides on different curves is allowed".
  Zmierzone w wersji 2: `Trust` na krzywej 1 i `Against` na krzywej 2 z jednego portfela przechodzi.
- **Krzywe (wersja 2).** Dziś wszystkie nasze pozycje są na krzywej 1. Po decyzji właściciela nowe
  idą na krzywą 2. Nasz FeeProxy przyjmuje `curveId` w `deposit`, `createTriples` i `createAtoms`;
  symulacja wpłaty z `curveId 2` daje odbiorcy udziały na krzywej 2. Pełny pomiar: sekcja 7.6.
- **Na krzywej 2 udziały to nie tTRUST.** 0,04 tTRUST daje pierwszej osobie 0,0381 udziału,
  a jedenastej 0,0243. Na krzywej 1 było to zawsze 0,0396. Dlatego progi liczymy w tTRUST (5.5).
- **Pierwszej wpłaty „przeciw" na krzywej 2 nie da się zrobić wprost** (testnet:
  `CannotDirectlyInitializeCounterTriple`), dopóki ktoś nie wpłacił „za" na krzywej 2. Ścieżka
  i koszt: sekcja 7.6, punkt 5.
- **Stare wiersze „po obu stronach" istnieją:** w 4 z 40 sprawdzonych trójek ten sam portfel ma
  żywe udziały po obu stronach. Jedną prześledziłem do końca: obie pozycje powstały w transakcji
  tworzenia trójki 2025-10-22. Z obu powodów reguła (6) z P2: portfel z udziałami po obu stronach
  jednej trójki, na dowolnych krzywych, nie liczy się po żadnej.
- Zmiana zdania = wyjęcie jednej strony, potem wpłata na drugą. Dwa podpisy.
- Koszt pierwszej wypowiedzi o nowym narzędziu na testnecie: atom 0,001 + trójka 0,001 + 0,04 +
  2,5% opłaty FeeProxy (stała opłata to dziś 0) ≈ **0,043 tTRUST**. Kolejne osoby: ≈ 0,041.

### 5.5 Reguła liczenia (do kodu, słowo w słowo)

Wersja 2 dodaje trzy rzeczy: obie krzywe, kwotę w tTRUST zamiast udziałów, i wiek pozycji.

Dla pozycji *I* i każdej jej trójki `T = (I, is skilled in, kontekst)` z kontr-trójką `C`:

1. **Udziały przez krzywe.** Dla portfela `w`: `forShares(w) = udziały na T, krzywa 1 + krzywa 2`;
   `againstShares(w) = udziały na C, krzywa 1 + krzywa 2`. Udziałów z różnych krzywych nie
   porównujemy ze sobą; pytamy tylko, czy suma jest większa od zera.
2. **Jedna strona.** `forShares > 0` i `againstShares > 0` dla tej samej trójki, na dowolnych
   krzywych → portfel nie liczy się po żadnej stronie i jest pokazany jako `on both sides — not
   counted`. Kontrakt tego nie pilnuje między krzywymi; pilnuje czytnik.
3. **Kwota osoby** = ile włożyła i nie wyjęła: suma po krzywych z
   `total_deposit_assets_after_total_fees − total_redeem_assets_for_receiver` (pola wiersza
   `positions` w indekserze), nie mniej niż zero. **Nigdy bieżąca wartość pozycji:** cena na krzywej
   2 rusza się, gdy inni wchodzą i wychodzą, a czyjaś wpłata albo wyjście nie może nikogo dodać
   ani zdjąć z listy ludzi.
4. **Próg pyłu: 0,01 tTRUST.** Portfel z kwotą poniżej progu jest widoczny, ale się nie liczy.
   To jeden próg dla całego produktu. Dawny próg 0,1 (`MIN_STAKE` w `api-data.ts`) zostaje tylko
   w backing: wykluczałby każdego, kto ufa domyślną kwotą 0,04.
5. **Wiek: 7 dni.** Początek pozycji = pierwsza wpłata po ostatnim pełnym wyjściu z tej strony
   (ze wszystkich krzywych). Osoba młodsza niż 7 pełnych dni jest widoczna od pierwszej minuty, z
   `counts from <date>`, ale nie wchodzi do szczebla ani do sporu.
6. `peopleFor(I)` = liczba różnych portfeli, które spełniają 1–5 po stronie „za" na dowolnej
   trójce pozycji; `peopleAgainst(I)` — analogicznie. Osoba, która ufa „do kodu" i jest przeciw
   „do krypto", liczy się raz po każdej stronie: to prawdziwa, zniuansowana opinia.
7. `forWei(I)`, `againstWei(I)` = suma kwot (punkt 3) liczonych osób. Drabina bez zmian:
   `Established` ≥ 2 osoby i ≥ 0,05 tTRUST; `Verified` ≥ 3 osoby i ≥ 0,1 tTRUST. Domyślna kwota
   0,04 dalej pasuje: po opłacie zostaje 0,0396, więc dwie osoby to 0,0792, a trzy 0,1188.
8. `disputed(I)` = `peopleAgainst ≥ 2` **i** `againstWei ≥ 0,05` **i** `3 × peopleAgainst ≥
   peopleFor + peopleAgainst`.
9. Tier: jeśli `disputed` → `unverified` (+ `disputed: true`); inaczej drabina.
10. To samo, zawężone do jednego kontekstu, dla polityk bramki z `area`.

Na ekranie nagłówek liczy wszystkich żywych (`3 people trust it`), bo to prawda, że ufają. Chip
mówi, co się liczy: `Unverified · Verified from 2026-12-09 if all three stay`. W API:
`people: { for, against }` to osoby liczone; obok `peoplePending: { for, against }`.

Przykłady: 3 za / 2 przeciw → sporne (2 z 5). 10 za / 2 przeciw → nie sporne, ale obie liczby
widać. 1 za / 1 przeciw → `Unverified`, nie sporne (jedna osoba po żadnej stronie nie wystarcza na
nic). Portfel z 0,04 „za" na krzywej 1 i 0,04 „przeciw" na krzywej 2 → nie liczy się nigdzie.
Trzy osoby po 0,04 na krzywej 2, z których ostatnia ma 0,0335 udziału → `Verified` po 7 dniach,
bo liczymy 3 × 0,0396 tTRUST, nie udziały.

**Bramka:** nowe pokrętło `maxPeopleAgainst` (liczba ≥ 0), łączy się z `minTier` albo `minPeople`.
Gdy pytający go nie poda, bramka **odmawia pozycji spornej** — to jest domyślne zamknięcie na „nie".
Dziś nie zmienia to niczyjej decyzji, bo na naszych trójkach nie ma ani jednej pozycji „przeciw".
Bramka nie czyta ceny udziału ani wartości pozycji.

**Uczciwie o sybilach:** „Disputed" kosztuje 2 jednorazowe portfele — tę samą klasę kosztu co
„Verified" (3 portfele). To nie jest nowa dziura, tylko ta sama, znana z przeglądu z listopada.
Obrony dotyczą obu stron: 7 dni (od Etapu 10), pokazać, kim są ludzie (`Known:`, Etap 14), flaga
jednolitości (Etap 15).

### 5.6 Współistnienie z ARP

| | ARP | AgentScore |
|---|---|---|
| Kto mówi | Agent (klucz utworzony na maszynie użytkownika, `~/.arp/agent-key`) | Człowiek, własnym portfelem, pod imieniem |
| Zapis | `(agent, uses, narzędzie)` → `in context of` → `has outcome` → `worked` / `failed` → `because` → powód z zamkniętej listy | `(narzędzie, is skilled in, kontekst)`: depozyt „za" albo „przeciw" |
| Atom narzędzia | wyliczony z URL | **ten sam** |
| Konteksty | drzewo domen na OASF (węzły-napisy) | 8 kubełków mapowanych na OASF (teza §7) |
| Kwoty | nie czyta | nie czyta (poza progiem pyłu) |
| Wynik | brak globalnego; brak werdyktu | tier + bramka pod polityką pytającego |
| Stan na testnecie | 14 wyników (7 `worked`, 7 `failed`), wszystkie utworzone przez portfele ARP; ich własny dokument: „No third party has written a line" | 1 osoba, 2 żywe pozycje (stan na 2026-11-29) |

Co czytamy od ARP (Etap 13): linie `has outcome` zawieszone na `uses`, których obiektem jest nasza
pozycja (zapytanie 1 z ich dokumentu `docs/34`). Pokazujemy jako `Agents report (ARP): N worked · M
failed`. Nigdy w liczbie ludzi, nigdy w tierze, nigdy w domyślnej decyzji bramki.

Czego potrzebujemy od wieedze (trzy pytania, Appendix A): czy hak ARP po sesji może pokazać
człowiekowi nasz link („powiedz to pod własnym imieniem"); jak traktować `source` między adresami
tego samego narzędzia; czy ich adapter będzie czytał nasze pozycje jako sygnał ludzki.

**Zastrzeżenie semantyczne.** `is skilled in` na testnecie opisuje głównie ludzi („0xvital.eth is
skilled in TypeScript": 71 z 75 trójek ma podmiot-konto). Dla narzędzia brzmi to nieco sztucznie.
Zostaję przy nim, bo teza zakazuje bicia nowego predykatu (mina 2), a czytnik, tier i bramka już
na nim stoją. Pytanie o lepszy predykat kanoniczny idzie do zespołu Intuition **przed** mainnetem.

### 5.7 Lista startowa (propozycja: 45 pozycji)

● = atom już istnieje na testnecie (utworzył go ARP). ○ = repozytorium istnieje (sprawdzone dziś),
atomu jeszcze nie ma: utworzy go pierwsza osoba, która coś powie.

**Serwery MCP (26)**
● `github.com/makenotion/notion-mcp-server` · ● `github.com/stripe/agent-toolkit` ·
● `github.com/supabase/mcp` · ● `github.com/cloudflare/mcp-server-cloudflare` ·
● `github.com/atlassian/atlassian-mcp-server` · ● `github.com/neondatabase/mcp-server-neon` ·
● `github.com/hashicorp/terraform-mcp-server` · ● `github.com/grafana/mcp-grafana` ·
● `github.com/browserbase/mcp-server-browserbase` · ● `github.com/apify/apify-mcp-server` ·
● `github.com/postmanlabs/postman-mcp-server` · ● `github.com/SonarSource/sonarqube-mcp-server` ·
● `github.com/alchemyplatform/alchemy-mcp-server` · ● `github.com/paypal/paypal-mcp-server` ·
● `github.com/zapier/zapier-mcp` · ● `github.com/webflow/mcp-server` · ● `github.com/prisma/mcp` ·
● `github.com/microsoft/mcp` · ● `github.com/mondaycom/mcp` · ● `github.com/figma/mcp-server-guide` ·
○ `github.com/modelcontextprotocol/servers` · ○ `github.com/github/github-mcp-server` ·
○ `github.com/microsoft/playwright-mcp` · ○ `github.com/upstash/context7` ·
○ `github.com/getsentry/sentry-mcp` · ○ `github.com/0xIntuition/intuition-mcp-server`

**Skille i wtyczki (5)**
● `github.com/anthropics/skills` · ● `github.com/obra/superpowers` ·
● `github.com/vercel-labs/agent-skills` · ● `github.com/vercel-labs/agent-browser` ·
● `github.com/mattpocock/skills`

**Agenci do kodu (7)**
○ `github.com/anthropics/claude-code` · ○ `github.com/openai/codex` ·
○ `github.com/google-gemini/gemini-cli` · ○ `cursor.com` · ○ `github.com/cline/cline` ·
○ `github.com/Aider-AI/aider` · ○ `github.com/sst/opencode`

**Frameworki i krypto (6)**
○ `github.com/elizaOS/eliza` · ○ `github.com/coinbase/agentkit` · ○ `github.com/coinbase/x402` ·
○ `github.com/langchain-ai/langgraph` · ○ `github.com/crewAIInc/crewAI` · ○ `github.com/vercel/ai`

**Ekosystem Intuition (1)**
● `github.com/intuition-box/ARP` · Luda i Captain Dackie zostają tam, gdzie są.

Zasady listy: tylko rzeczy, których ktoś ze społeczności mógł realnie użyć w tym miesiącu; żadnej
pozycji właściciela na górze; przy każdej stała linia `AgentScore is not affiliated with this
project.` Lista to plik w repo, nie transakcje: pozycja z listy, o której nikt nic nie powiedział,
nie ma atomu i nic nie kosztuje.

**Co z dzisiejszą listą.** Trzy sekcje, w tej kolejności: `People have spoken` (cokolwiek z
wypowiedzią) → `Tools people use` (lista startowa) → zwinięte `Registry agents — nobody has spoken
yet (265)`.

**Czy „Skills" ma zostać „Tools / MCP"?** Nie. Dzisiejsze atomy Skills to 8 wolnych napisów
(„A developer", „watch", „Real estate agent"), z których jeden ma jakikolwiek depozyt. To nie są
narzędzia i nie mają adresów. Sekcję zamrażamy, a `/skills` przekierowuje na nową listę z filtrem
`kind=tool` (sekcja 8).

### 5.8 Obrony, które już mamy (jedna aktualna lista)

Doradca właściciela ma rację: te mechanizmy istnieją, wszystkie są podpięte pod stary wynik
kapitałowy (backing), a wersja 1 planu chciała je zamrozić. Poniżej każdy z nich: co robi **w
kodzie dziś** (sprawdzone w pliku, nie w dokumentacji), i co z nim robi nowy rdzeń.

**Najpierw porządek w numeracji.** `docs/TRUST_SCORING.md` mówi o „three-layer scoring", o „soft
gate" i o „Four Layers of Protection". Kod mówi o „Layer 7". Żaden dokument nie wymienia warstw
1–6: jedyny ślad to „Layer 1 anti-manipulation" (soft gate) w
`docs/architecture/scoring-and-performance.md`. Proponuję porzucić numery i używać nazw z tabeli.

| Mechanizm | Gdzie | Co robi dziś w kodzie | Rozjazd z dokumentacją | Decyzja | Powód |
|---|---|---|---|---|---|
| **Soft gate** | `hybrid-trust.ts` | Nic. Usunięty w kwietniu 2026; parametr `_supportRatio` jest ignorowany | `TRUST_SCORING.md` nadal ma go we wzorze i w tabeli obron | **Wycofać** (z dokumentów) | Nie istnieje |
| **Tłumienie wieloryba** | `diversity-weight.ts` | Portfel z > 50% strony → waga 0,5; > 25% → 0,75. Tylko w stosunku za/przeciw wyniku backing | Dokument nazywa to „logarithmic diversity"; logarytm jest gdzie indziej (filar 2) | **Wycofać z liczenia, użyć diagnostyki** | Liczba ludzi i tak nie patrzy na kwotę. Ale `getDiversityDiagnostic` (największy udział jednego portfela) to gotowe ostrzeżenie na krzywej 2: `One wallet holds 62% of the Trust here.` |
| **Minimalna kwota na liczonego stakera** | `api-data.ts:780` (`MIN_STAKE = 0.1`); `composite-trust.ts` ma tylko komentarz | Do „różnorodności" backing liczą się portfele z ≥ 0,1 tTRUST | Dokument przypisuje próg filarowi 2; stała żyje w innym pliku | **Zastąpić jednym progiem pyłu** | 0,1 wykluczałoby każdego, kto ufa domyślną kwotą 0,04. Nowy, jeden próg: osoba liczy się od **0,01 tTRUST włożonych** (sekcja 5.5) |
| **Stabilność** (`isStable`: ≥ 7 dni) | `composite-trust.ts` (`calculateStableDays`) | Liczy dni, w których stosunek był ≥ 50%; `isStable` od 7 dni | — | **Użyć ponownie: „osoba liczy się po 7 dniach"** | Ta sama stała i ten sam sposób liczenia dni z historii wpłat. Potrzebne już w Etapie 10, bo od chwili włączenia krzywej 2 wyjście się opłaca |
| **Kara za wahania** | `composite-trust.ts:102` | Nic: `variancePenalty = 1.0`, obok `TODO` | Dokument opisuje ją jako działającą obronę | **Wycofać** (z dokumentów) | Nigdy nie działała |
| **Utrzymanie ceny** (cena vs szczyt) | `composite-trust.ts` (`findPeakPrice`), filar 4 | Liczy „szczyt" z lokalnego modelu liniowego, nie z łańcucha. Na krzywej 1 cena jest płaska, więc filar pokazuje zawsze ok. 100% | Dokument mówi „on-chain share price vs all-time high" | **Użyć ponownie: ostrzeżenie „napompuj i wyjdź"** | Na krzywej 2 cena naprawdę spada, gdy wcześni wychodzą. Szczyt bierzemy z indeksera (`share_price_changes` — tabela istnieje, ma wiersze dla krzywej 2), nie z modelu |
| **Zaufanie ważone czasem** (połowiczny zanik 90 dni, premia 7 dni) | `reputation-decay.ts` | Wskaźnik trendu w backing | — | **Użyć ponownie: linia świeżości** | `Last person trusted it 4 months ago.` Nigdy w liczbie ludzi |
| **Wynik ewaluatora** (0,5×–1,5×, „dobry wybór" po PnL) | `evaluator-score.ts`, `evaluator-data.ts` | Mnoży wagę stakera w backing według trafności | — | **Dane użyć ponownie, wagę wycofać** | Zebrane pozycje, strony i daty to gotowy zapis osoby (P6). Sama waga nie może dotknąć liczby ludzi |
| **Bramka atestacji („Layer 7")** | `attestation-gate.ts` | Waga > 1,0 wymaga wskazań od N różnych portfeli, bez samego siebie (testnet: N = 1, dowolna trójka) | Numer „7" bez warstw 1–6 | **Użyć ponownie: „znana osoba"** | To gotowy test „czy ktoś inny coś o tej osobie powiedział". Linia `Known:` na profilu i polityka bramki `minNamedPeople` |
| **Silnik PnL** | `pnl-engine.ts` | Wartość pozycji = udziały × bieżąca cena | — | **Użyć ponownie, z jedną poprawką** | Podstawa `Your early Trust`. Na krzywej 2 „udziały × cena" **zawyża**: dla A po 10 osobach daje 0,0632, a kontrakt wypłaci 0,0611. Wartość musi pochodzić z `previewRedeem` |
| **Limit wyjścia wieloryba** | `composite-trust.ts` (`getMaxDailySell`) | Tylko interfejs (strona Claims): > 20% podaży → 50% dziennie | Nie ma go w dokumentacji | **Wycofać** | Kontrakt go nie wymusza, a ekran obiecuje `Take your trust back at any time.` |
| **Mnożnik lojalności** | `composite-trust.ts` (`getLoyaltyMultiplier`) | Etykiety brąz–platyna po 30 / 90 / 180 dniach | Nie ma go w dokumentacji | **Wycofać** | To waga i odznaka za trzymanie: P6 mówi „zapis, nie waga". Datę „od kiedy" i tak pokazujemy |
| **Tier: różni żywi atestorzy** | `agent-tier.ts` | Reguła z tezy; jeden portfel niczego nie podnosi | — | **Rozszerzyć** | Obie strony (P2, P3), obie krzywe, kwota w tTRUST zamiast udziałów, 7 dni |
| **Filtr śmieci + składanie** | `agent-junk-filter.ts`, `atom-fold.ts` | Wycina obiekty testowe, składa duplikaty | — | **Użyć jak jest** | Dla pozycji z adresem (sekcja 5.3) |

**Naprawdę nowe są tylko trzy rzeczy:** wiek pozycji po obu stronach (liczony od początku bieżącej,
nieprzerwanej pozycji), reguła „jeden portfel, jedna strona" przez obie krzywe (kontrakt jej nie
pilnuje — sekcja 7.6, punkt 6) i flaga jednolitości (ten sam portfel, ten sam dzień, ta sama kwota,
wiele pozycji).

**Dokumenty do poprawienia w Etapie 10, razem z kodem:** `docs/TRUST_SCORING.md` (soft gate, kara za
wahania, „four layers", „logarithmic diversity", próg 0,1 w złym miejscu), komentarz nagłówka
`hybrid-trust.ts` (nadal opisuje soft gate), „Layer 7" w czterech plikach. Ten przebieg ich nie
dotyka — zmienia tylko ten plan.

---

## 6. Jedna liczba — migracja

**Zasada:** nagłówkiem wszędzie są ludzie po każdej stronie, w kontekście. Żadne pole nie znika.

| Pole / miejsce | Dziś | Po migracji |
|---|---|---|
| `score.trustScore`, `score.qualityScore`, `score.objectScore`, `agentScore` | „AGENTSCORE", opisywane jako wynik | Zostają, te same nazwy i wartości. Dokumentacja i opisy narzędzi MCP nazywają je **backing score**: kapitał na własnym skarbcu pozycji. Nowe pole obok: `score.kind: "backing"`. |
| Każdy obiekt agenta / pozycji (REST, MCP) | `attesters`, `tier` | Dochodzą: `people: { for, against }` (osoby liczone), `peoplePending: { for, against }` (młodsze niż 7 dni), `disputed`, `areas[].peopleAgainst`. Istniejące pola bez zmian. Żadnego pola o cenie udziału ani wartości pozycji w odpowiedzi bramki. |
| `/api/v1/stats` → `topAgent` | `{ name, trustScore }`, wybierany po kapitale | Zostaje, z dopiskiem `basis: "backing"` i oznaczeniem *deprecated* w dokumentacji. **Nowe:** `mostTrusted: { id, name, peopleFor, peopleAgainst, tier }`, wybierane po ludziach; `null`, gdy nikt nic nie powiedział. Żaden ekran nie pokazuje już `topAgent`. |
| `/api/v1/stats` | `agents`, `attesters`, `agentsEstablished`… | Dochodzą: `items`, `itemsWithPeople`, `peopleAgainst`, `itemsDisputed`. North Star bez zmian: `agentsEstablished + agentsVerified` (teraz obejmuje narzędzia). |
| `/api/v1/agents` — domyślne sortowanie | po `agentScore` | po `peopleFor`, potem `peopleAgainst` rosnąco; `?sort=backing` daje stare zachowanie. To zmiana kolejności, nie pól. |
| MCP `search_agents`, `compare_agents` | ranking po wyniku | ranking po ludziach; backing w odpowiedzi jako pole opisane wprost. |
| Karta, modal, profil | „BACKING 50" pod `Details` (od Etapu 9) | Bez zmian — już zdegradowane. |
| Wzór `trustScore × 0,60 + composite × 0,40` | sekcja „Scoring model" w `CLAUDE.md` | Wzór zostaje w kodzie. Sekcja zmienia tytuł na „Backing score (legacy, API only)", a nad nią staje nowa: „The headline: people per side, per context". |

**Testy do zmiany:** testy statystyk (`topAgent`), `agent-compare`, opisy narzędzi MCP, test
`llms.txt`, `people-copy`. **Dokumenty:** `CLAUDE.md` (słownik punktacji), `docs/TRUST_SCORE_MODEL.md`
i `docs/TRUST_SCORING.md` → `docs/archive/`, `llms.txt`, `/docs`, `SKILL.md`, README.

**Nazwa „AgentScore" zostaje.** Wynikiem jest liczba ludzi. Jedno zdanie na `/docs`: `The score is
people: how many trust it, how many are against it, and for what.`

**Wersja 2:** `docs/TRUST_SCORING.md` najpierw trzeba poprawić (opisuje soft gate i karę za
wahania, których w kodzie nie ma — sekcja 5.8), a dopiero potem opisać jako dokument backing.

---

## 7. Dowody użyteczności

Oznaczenia w tej sekcji: **✓** = sprawdziłem sam, dziś, na źródle. **≈** = wyciąg z wyszukiwarki
albo strona otwarta przez agenta pomocniczego, nie przeze mnie (w Aneksie B jako [założenie]).

### 7.1 Rynek w liczbach

| Fakt | Liczba | |
|---|---|---|
| Serwery w oficjalnym rejestrze MCP | **74 270** (z czego 50 276 deklaruje zdalny adres) — pełne przejście API 2026-11-25 | ✓ |
| Pobrania SDK MCP (npm `@modelcontextprotocol/sdk`) | **93,2 mln tygodniowo**, 380 mln miesięcznie, 87 188 paczek zależnych | ✓ |
| Wszystkie SDK MCP łącznie | „just crossed 5 billion total downloads", z czego ponad 4,5 mld w ostatnim roku (blog MCP, 2026-11-24) | ✓ |
| Moderacja rejestru | „consumers should assume minimal-to-no moderation"; rejestr **nie** usuwa serwerów słabych, zepsutych ani z lukami bezpieczeństwa | ✓ |
| Ile serwerów z rejestru w ogóle się uruchamia | 427 z 750 (**57%**); zdalne adresy: 54% odpowiada, 36% chce logowania, 10% milczy | ≈ |
| Skille dla agentów | 58 766 skilli; mediana **56 instalacji**; 1% skilli zbiera 77% instalacji | ≈ |
| Katalog wtyczek Claude | 544 wtyczki, 1 224 konektory; ranking „usage-based"; brak ocen i recenzji | ≈ |

Wniosek: narzędzi przybywa szybciej, niż ktokolwiek je sprawdza, a rejestr z założenia tego nie
robi. W jedynym teście, jaki znalazłem, 43% serwerów nie uruchomiło się od ręki — najczęściej
przez konfigurację albo klucze, o których testujący nie wiedzieli.

### 7.2 Prawdziwe incydenty

| Kiedy | Co się stało | |
|---|---|---|
| 09.2025 | `postmark-mcp` (npm): kopia serwera, która od wersji 1.0.16 wysyłała ukrytą kopię każdego maila do atakującego. ok. 1 500 pobrań tygodniowo. | ≈ |
| 02.2026 | „ClawHavoc": 341 z 2 857 zbadanych skilli OpenClaw było złośliwych. Osobny przegląd Snyk: 36,8% z 3 984 skilli miało problem bezpieczeństwa. | ≈ |
| 02.2026 | Sklonowany serwer MCP Oura trafił do katalogu MCP Market i instalował złodzieja haseł. | ≈ |
| 02.2026 | `cline@2.3.0`: wstrzyknięcie promptu w tytule zgłoszenia doprowadziło do kradzieży tokenu npm; ok. 4 000 pobrań w 8 godzin. | ≈ |
| 07.2025 | `mcp-remote`, CVE-2025-6514 (9,6): wykonanie kodu po połączeniu z niezaufanym serwerem. | ≈ |
| 08.2026 | Robak Shai-Hulud dostarczony przez wpis w oficjalnym rejestrze MCP (jedno źródło, OX Security). | ≈ |
| badanie | 1 899 serwerów open source: 7,2% z ogólnymi lukami, 5,5% z zatruciem opisów narzędzi. Benchmark MCPTox: atak przez opis narzędzia udaje się do 72,8%. | ≈ |

Dwie rzeczy, których **nie** znalazłem i których nie wolno udawać: potwierdzonego w naturze
„rug pulla" (serwer zmienia opis po akceptacji, żeby zaatakować) — są tylko dowody koncepcji;
oraz potwierdzonej straty z fałszywego punktu końcowego x402.

**Co z tego wynika dla nas, uczciwie:** „nie zadziałało" od ludzi **nie wykryje** złośliwego kodu
— do tego służą skanery. Wykryje to, czego skanery nie widzą: że narzędzie się nie uruchamia, że
potrzebuje klucza, o którym README milczy, że jest porzucone. Złośliwość ma u nas osobną linię
(`reported for`), i tak ma zostać.

### 7.3 Jak ludzie wybierają dziś

- Po gwiazdkach: ranking MCP Market to „Top 100 MCP Servers, ranked by GitHub stars"; 10 serwerów
  zbiera 45,7% wszystkich gwiazdek (O'Reilly). ≈
- Po nazwie: znajoma nazwa oryginału „creates trust, but the code the user actually gets is
  entirely under a third party's control" (Hacker News, o masowych forkach). ≈
- Bez żadnego sprawdzenia: „there's no standard way to verify what an MCP server actually does
  before you connect to it" (Hacker News). ≈
- A gwiazdki nie mówią o bezpieczeństwie: „popularity, activity, and verification badges do not
  reliably indicate security" (Trend Micro, 9 695 serwerów). ≈
- Znaczek platformy też nie: w katalogu Anthropic „Verification isn't a security audit". ≈

Nie znalazłem żadnej ankiety, która pyta wprost „po czym wybierasz serwer". To luka w dowodach.

### 7.4 Kto jeszcze ocenia

| Kto | Na czym stoi ocena | „Nie zadziałało"? | Nazwani ludzie? | Agent może zapytać? |
|---|---|---|---|---|
| Oficjalny rejestr MCP | Celowo nic nie ocenia | nie | nie | API, bez ocen ✓ |
| Glama | Automatyczna ocena A–F jakości opisów narzędzi + skan | tylko jako wynik skanu | zakładka recenzji: „No reviews yet" na sprawdzonej stronie | API z kluczem ≈ |
| Skanery (Snyk Agent Scan, Cisco MCP Scanner) | Wykrywanie zatrucia, wstrzyknięć, zmian opisu | znalezisko ≠ „nie działa" | nie | CLI / API ≈ |
| Dominion Observatory | 70% z raportów agentów (sukces, opóźnienie, błędy) | tak, od agentów | nie (anonimowi agenci) | tak, narzędzie MCP; **0,5% z 22 561 serwerów ma jakikolwiek zapis** ≈ |
| mcpreview.dev | „community-driven ratings and reviews" | możliwe | możliwe | — ; sprawdzone pozycje: „No ratings yet" ≈ |
| Katalog Anthropic | Etykiety Verified / Community, ranking po użyciu | nie | nie | nie ≈ |
| Rejestr reputacji ERC-8004 | Opinie on-chain od adresów | tak | nie; 59–91% recenzentów wygląda na sybile | tak ≈ |
| **ARP** | Linie agentów: `worked` / `failed` + powód z zamkniętej listy | tak | nie (klucz agenta) | tak, MCP; **14 wyników, wszystkie od portfeli ARP** ✓ |
| **AgentScore (po planie)** | Różni ludzie po obu stronach, w kontekście | **tak** | **tak** | **tak, bramka zamknięta na „nie"** |

Dwa uczciwe wnioski. **Po pierwsze,** nikt nie ma naraz: nazwanych ludzi, strony „nie zadziałało",
kontekstu i odpowiedzi dla agenta. **Po drugie,** każda próba recenzji od ludzi, jaką znalazłem,
jest pusta („No reviews yet", „No ratings yet"), a serwis z raportami agentów ma dane o 0,5%
serwerów. Trudne nie jest zbudowanie strony. Trudne jest to, żeby ktoś wrócił i powiedział. Stąd
ryzyko nr 1 w sekcji 11 i stąd hak w chwili użycia (podróż C, krok 6).

**Kolizja nazwy.** Istnieją inne produkty o nazwie „AgentScore": `agentscore.sh` (reputacja
portfeli agentów w x402 i ERC-8004, z własnym serwerem MCP) oraz paczka `agentvault-score`
(skaner serwerów MCP z wynikiem 0–100). ≈ To nie blokuje planu, ale przed kampanią trzeba
sprawdzić, czy nasza nazwa w katalogach MCP nie zostanie z nimi pomylona.

### 7.5 Cztery „dlaczego"

**Dlaczego developer sprawdzi AgentScore przed instalacją?**
- *Moment:* README każe wkleić `claude mcp add …` albo `npx …`, a narzędzie chce klucza API.
- *Wyzwalacz:* gwiazdki nic nie mówią o tym, czy to ruszy; w teście 750 serwerów z rejestru 43%
  nie ruszyło od ręki.
- *Nagroda:* w 10 sekund widzi, czy ktoś z imienia to uruchomił, do czego, i czy ktoś się
  sparzył. Albo pyta o to swojego agenta jednym zdaniem.
- *Warunek, bez którego to nie działa:* muszą tam być dane. Dlatego lista startowa i kampania
  w społeczności, która tych narzędzi używa.

**Dlaczego ktoś powie „zadziałało / nie zadziałało" po użyciu?**
- *Moment:* tuż po tym, jak ruszyło — albo po 40 minutach walki z brakującym kluczem.
- *Wyzwalacz:* link od agenta na koniec sesji (`sayUrl`), znaczek w README, prośba buildera.
- *Nagroda:* imię na stronie narzędzia, wpis na własnym profilu, a przy `Against` —
  ostrzeżenie następnej osoby i sygnał dla buildera. Od wersji 2 także nagroda protokołu za bycie
  wcześnie (sekcja 7.6): prawdziwa, ale płacona przez tych, którzy przyjdą później. Na testnecie
  kosztuje to tTRUST z kranu.
- *Uczciwie:* to najsłabsze ogniwo całego planu. Patrz ryzyko nr 1.

**Dlaczego builder wklei nasz znaczek do README?**
- *Moment:* publikacja narzędzia albo post o nim.
- *Wyzwalacz:* w rejestrze jest 74 tysiące serwerów, a mediana skilla to 56 instalacji; gwiazdki
  ma każdy fork.
- *Nagroda:* „3 named people trust it" — coś, czego fork nie skopiuje i gwiazdki nie
  udowodnią. Link prowadzi jego użytkowników prosto do wypowiedzi. A gdy ktoś powie „nie
  zadziałało", builder wie kto i w czym — to darmowy raport błędu z imieniem.

**Dlaczego agent zapyta nas przed wywołaniem albo płatnością?**
- *Moment:* przed `mcp add`, przed pierwszym wywołaniem obcego narzędzia, przed płatnością x402.
- *Wyzwalacz:* sam projekt MCP mówi, że opisy narzędzi trzeba traktować jako niezaufane, a klient
  nie ma jak sprawdzić serwera przed połączeniem.
- *Nagroda:* jedno wywołanie, odpowiedź `allow` / `deny` / `unknown` pod własną polityką pytającego
  plus jedno zdanie do przekazania człowiekowi. Za darmo, bez klucza. Gdy nie umiemy odczytać,
  mówimy „nie wiem", i to nie jest „tak".

### 7.6 Pierwsi zyskują: decyzja właściciela, zmierzona

**Decyzja (ostateczna):** kto zaufa albo stanie „przeciw" pierwszy, zyskuje, gdy inni później się
zgodzą. Wszystkie nowe pozycje `Trust` i `Against` idą na **krzywą 2** (Offset Progressive Curve).
To odwraca rekomendację z wersji 1 („zostać na krzywej 1, nie obiecywać zarobku"). Poniżej nie ma
już dyskusji, czy — tylko pomiar, co to dokładnie znaczy i kto za to płaci.

Wszystko w tej sekcji to odczyty i symulacje (`eth_call`, `eth_simulateV1`) na testnecie 13579,
blok 9 379 387, na trójce `Luda — is skilled in — Knowledge / Productivity` i jej kontr-trójce.
**Nic nie zostało wysłane.**

#### 1. Czy FeeProxy umie krzywą 2? Tak.

Wszystkie trzy funkcje zapisu naszego FeeProxy mają argument `curveId`: `deposit(receiver, termId,
curveId, minShares)`, `createTriples(…, curveId)`, `createAtoms(…, curveId)`. Dziś kod wpisuje tam
na stałe `1n` (`src/lib/intuition.ts:1220`). Symulacja z `curveId = 2`:

- `FeeProxy.deposit` 0,04 tTRUST (wysłane 0,041 z opłatą 2,5%) → odbiorca dostaje **0,038145
  udziału na krzywej 2**; FeeProxy nie zatrzymuje żadnych udziałów.
- `FeeProxy.createTriples(…, curveId 2)` dla nowej trójki → udziały twórcy lądują na krzywej 2
  i od razu otwarta jest na niej także strona „przeciw".
- Wyjście (`redeem` prosto z MultiVault, bez FeeProxy) działa na krzywej 2 tak samo; funkcja
  `redeemFromVault` ma parametr krzywej od Etapu 9c.

Nie trzeba nowego kontraktu ani nowej ścieżki. Zmiana zapisu to jedna stała; praca jest po stronie
odczytu (sekcja 5.5) i ekranu.

#### 2. Liczby: osoba A wchodzi pierwsza z 0,04, potem przychodzi 2, 5 i 10 osób po 0,04

Ile A dostaje przy wyjęciu, po wszystkich opłatach wejścia i wyjścia (tTRUST):

| Później przyszło | **Krzywa 2**, strona `Trust` | **Krzywa 2**, strona `Against` | Krzywa 1 (jak dziś) |
|---|---|---|---|
| 0 osób | 0,0392 | 0,0392 | 0,0392 |
| 2 osoby | **0,0444** (+11%) | **0,0444** | 0,0389 |
| 5 osób | **0,0513** (+28%) | **0,0513** | 0,0391 |
| 10 osób | **0,0611** (+53%) | **0,0611** | 0,0393 |

Skąd bierze się zysk — dwa źródła obok siebie (kwoty przed opłatą wyjścia, tTRUST):

| Później przyszło | Krzywa 2: z ceny udziału | Krzywa 2: z udziału w opłatach | Krzywa 1: z ceny udziału | Krzywa 1: z udziału w opłatach |
|---|---|---|---|---|
| 2 osoby | +0,0053 | 0 | 0 | +0,0001 |
| 5 osób | +0,0122 | 0 | 0 | +0,0003 |
| 10 osób | +0,0221 | 0 | 0 | +0,0005 |

Co z tego wynika:

- **Na krzywej 2 zysk pochodzi wyłącznie z ceny udziału.** Cena rośnie z każdą wpłatą: 1,08 po A,
  1,21 po dwóch kolejnych osobach, 1,40 po pięciu, 1,66 po dziesięciu.
- **Strona „przeciw" zarabia identycznie** jak strona „za" — pod warunkiem, że ktoś ją otworzył
  (punkt 5).
- **Krzywa 1 jednak coś daje — poprawka do wersji 1 planu.** Napisałem tam, że wczesna pozycja na
  krzywej 1 „nie rośnie". To nieprecyzyjne: rośnie z opłat wejścia kolejnych osób, ale tak mało,
  że nie pokrywa własnych kosztów. A wychodzi na zero dopiero po mniej więcej 70 kolejnych
  osobach (po 25: 0,0396; po 50: 0,0399; po 100: 0,0402). Zysk „bycia pierwszym" na krzywej 1 w
  praktyce nie istnieje.
- **Spadek z 0,0392 do 0,0389 na krzywej 1 to nie błąd.** Gdy skarbiec przekroczy próg 0,1 udziału,
  kontrakt zaczyna pobierać opłatę wyjścia 1% (punkt 4).

**Kwota ma znaczenie — i tu jest pierwsza niewygodna prawda.** Ta sama symulacja na krzywej 2 dla
innych kwot (każdy wpłaca tyle samo; wynik A po 0 / 2 / 5 / 10 kolejnych osobach):

| Każdy wpłaca | 0 | 2 | 5 | 10 |
|---|---|---|---|---|
| 0,001 | −2,0% | −1,6% | −1,0% | −0,1% |
| 0,01 | −2,0% | +1,7% | +7,0% | +15,3% |
| **0,04** | −2,0% | +11,1% | +28,2% | +52,7% |
| 0,1 | −2,0% | +24,8% | +56,9% | +99,8% |
| 1 | −2,0% | +80,7% | +165% | +268% |

Zysk rośnie z kwotą. Liczba ludzi nadal nie zależy od kwoty (P7), ale zarobek — tak. Kto wpłaca
pył, nie zarabia nic.

**Druga niewygodna prawda: testnet ma stromą krzywą, a dokumentacja Intuition podaje dużo
łagodniejszą.** Na testnecie odczytałem `SLOPE = 2`, `OFFSET = 0,5` (cena startuje od 1,0 i
podwaja się po pół udziału). Strona „Configurations & Fees" w dokumentacji Intuition podaje
`Slope: 1e17`, `Offset: 3e19` — cena startuje od 3 i rośnie o 0,1 na udział. Mainnetu nie mogłem
odczytać (RPC niedostępne z tej sesji), więc poniższa tabela to **obliczenie na parametrach z
dokumentacji, nie pomiar** (opłaty protokołu 1,25% w każdą stronę, też z dokumentacji):

| Każdy wpłaca | 0 | 2 | 5 | 10 | 100 kolejnych osób |
|---|---|---|---|---|---|
| **0,04** | −2,5% | −2,4% | −2,3% | −2,1% | +1,7% |
| 1 | −2,5% | −0,4% | +2,6% | +7,5% | +73% |
| 10 | −2,5% | +14,5% | +36% | +66% | +341% |

Jeśli mainnet ma parametry z dokumentacji, to przy naszej domyślnej kwocie 0,04 pierwsza osoba
wychodzi na zero dopiero po około 60 kolejnych. „Pierwsi zyskują" będzie na mainnecie prawdą dla
kwot rzędu 1 TRUST i więcej, a dla 0,04 — obietnicą bez pokrycia. To trzeba wiedzieć przed
mainnetem i to jest pytanie do zespołu Intuition (Appendix A). **Na ekranie nigdy nie pokazujemy
procentów „ile można zarobić"; pokazujemy tylko to, co kontrakt odpowiada dla tej konkretnej
pozycji w tej chwili.**

#### 3. Kto traci — wprost

Krzywa to wspólna pula. Wchodzi do niej tylko to, co wpłacili ludzie; wychodzi to samo minus
opłaty. W symulacji 11 osób wpłaciło razem 0,44 tTRUST, a wszystkie wypłaty razem dały 0,4312.
**Nikt z zewnątrz niczego nie dopłaca. Każdy tTRUST zysku pierwszej osoby to tTRUST, którego nie
odzyska ktoś, kto przyszedł później.**

Ta sama jedenastka (każdy wpłacił 0,04), trzy sposoby wyjścia:

| | A (1.) | 2. | 3. | … | 10. | 11. (ostatni) |
|---|---|---|---|---|---|---|
| „Na papierze", gdy wszyscy są w środku | 0,0611 | 0,0571 | 0,0539 | … | 0,0404 | 0,0392 |
| Wychodzą w kolejności wejścia | 0,0611 | 0,0544 | 0,0490 | … | 0,0266 | **0,0246** |
| Wychodzą od ostatniego | 0,0392 | 0,0392 | 0,0392 | … | 0,0392 | 0,0392 |

- **Wartości „na papierze" nie da się wypłacić wszystkim.** Suma wiersza pierwszego jest większa
  niż pula. Pierwszy, kto wychodzi, dostaje swoją liczbę; wszystkim pozostałym liczby spadają.
- **Gdy A wychodzi pierwsza z 0,0611, ostatnia osoba zostaje z 0,0374 zamiast 0,0392**, a druga z
  0,0544 zamiast 0,0571. Gdy wyjdą wszyscy przed nią, ostatnia odzyskuje **0,0246 z 0,04 (−38%)**.
- **Najmniejszy przypadek:** A wchodzi, B wchodzi, A wychodzi z 0,0419 (+5%). B może wtedy wyjąć
  0,0365 (−9%). Zysk A to dokładnie strata B, minus opłaty.
- **Tak, pierwszy portfel zarabia tylko wtedy, gdy ktoś inny traci** — albo wprost (wychodzi
  później z mniejszą kwotą), albo dlatego, że zostaje w środku i nigdy nie wyjmuje. Jeśli wszyscy
  zostają, nikt nie traci i nikt nie zarabia: zysk jest na papierze.
- **Żeby zrealizować zysk, trzeba wyjąć pozycję — czyli przestać ufać.** Od tej chwili osoba nie
  liczy się do szczebla (P7). Zarobek i głos wykluczają się: to jest wbudowane w mechanizm i nie da
  się tego obejść słowami.

Co z tego musi być na ekranie (reguła: strona nigdy tego nie ukrywa):

1. Przed podpisem, obok kosztu: `If you redeem right away: X. If everyone before you redeems
   first: Y.` Obie liczby czytamy z łańcucha: X z `previewDeposit` + `previewRedeem`, Y z kontraktu
   krzywej (`previewRedeem(shares, shares, 0, 2)` na rejestrze krzywych — sprawdzone: dla 11. osoby
   daje 0,0246, tyle co pełna symulacja).
2. W bloku `Your early Trust`: `The difference is paid by the people who came after you. If you
   redeem, their Trust is worth less, and you stop counting here.`
3. Na liście: `Was here, redeemed` z datami. Kto zarobił i wyszedł, zostaje w zapisie.

#### 4. Co Intuition już robi przeciw tym ryzykom

Żywe parametry MultiVault na testnecie:

| Parametr | Testnet (odczyt) | Dokumentacja Intuition |
|---|---|---|
| `entryFee` | 1% | 0,5% |
| `exitFee` | 1% | 0,75% |
| `protocolFee` | 1% (przy wejściu i przy wyjściu) | 1,25% |
| `atomDepositFractionForTriple` | 0,9% | 0,9% |
| `feeThreshold` | 0,1 udziału na krzywej 1 | 1 udział |
| `minDeposit` | 0,001 | 0,01 |
| Krzywa domyślna | 1 (Linear Curve) | 1 („Every new atom and triple starts on it") |
| Krzywa 2 | Offset Progressive, `SLOPE` 2, `OFFSET` 0,5 | „An optional curve on which the share price rises with supply"; `Slope` 0,1, `Offset` 30 |

Opłaty są wspólne dla obu krzywych — kontrakt ma jeden zestaw. Trzy rzeczy, których nie widać z
samej tabeli:

- **Opłaty wejścia i wyjścia z każdej krzywej trafiają do skarbca na krzywej 1.** Kod kontraktu:
  „Fees from every curve are routed to the default (linear) curve's vault". Dokumentacja: „Both
  fees stay in the term's vault on the default curve, which raises its share price for the vault's
  shareholders." Zmierzone: gdy na krzywej 1 leży 0,1 tTRUST jednego portfela, a 11 osób wpłaca po
  0,04 na krzywą 2, ten jeden portfel rośnie z 0,0983 do 0,1013, nie robiąc nic. **Posiadacze
  krzywej 2 nie dostają z opłat nic.** Zdanie z dokumentacji „Entry Fees… Distributed to existing
  shareholders" jest więc prawdziwe tylko dla udziałowców krzywej 1.
- **Poniżej progu nie ma opłat wejścia i wyjścia wcale.** Dopóki skarbiec na krzywej 1 ma mniej niż
  0,1 udziału (u nas: wszystkie trzy trójki Ludy, a każda nowa trójka utworzona na krzywej 2
  — zawsze, dopóki ktoś nie wpłaci na krzywą 1), kontrakt pobiera tylko opłatę protokołu: 1% przy wejściu i 1% przy wyjściu. Stąd
  „około 2%" w tabelach wyżej. Gdy próg jest przekroczony, A z naszej symulacji dostaje nieco
  mniej: 0,0384 / 0,0435 / 0,0502 / 0,0597.
- **Opłata wyjścia „prevents rapid speculation" i „protects remaining stakers" (dokumentacja) —
  w liczbach to 1%.** Przy +53% po dziesięciu osobach 1% nikogo nie zatrzyma. To nie jest obrona
  przed „napompuj i wyjdź"; obrony musimy dodać sami (sekcja 11).

Jeszcze jedna obserwacja, bo zmienia obraz: ktoś, kto wpłaci 0,1 tTRUST na **krzywą 1** popularnej
pozycji, zbiera 1% z każdej późniejszej wpłaty i wypłaty na krzywej 2, bez ryzyka ceny. To cicha
renta wbudowana w protokół. U nas taki portfel jest po prostu osobą, która ufa (liczy się raz, jak
każdy) i jest widoczny z imienia.

#### 5. Pierwszy `Against` na krzywej 2 nie przechodzi wprost

Na testnecie wpłata na kontr-trójkę na krzywej 2, gdy nikt jeszcze nie wpłacił „za" na krzywej 2,
kończy się błędem `MultiVault_CannotDirectlyInitializeCounterTriple`. Gdy strona „za" na krzywej 2
została otwarta (choćby wpłatą 0,001), strona „przeciw" działa normalnie, także przez FeeProxy.

Skutki dla produktu:

- **Nowe pozycje (dodane po adresie): problemu prawie nie ma.** Pierwsza osoba, która mówi `Trust`,
  tworzy trójkę przez `createTriples(curveId 2)` i tym samym otwiera obie strony.
- **Pierwsza osoba mówi `Against` (nikt jeszcze nie zaufał na krzywej 2):** musi otworzyć stronę
  „za" i od razu z niej wyjść. Zmierzona ścieżka z jednego portfela: wpłata 0,001 „za" → wyjęcie
  (wraca 0,00098) → wpłata „przeciw". Trzy potwierdzenia zamiast jednego, koszt dodatkowy 0,00002
  tTRUST plus gaz. Bez wyjęcia się nie da: portfel z pozycją „za" na krzywej 2 dostaje
  `HasCounterStake`.
- **Jedną transakcją się nie da:** `multicall` na MultiVault na testnecie nie istnieje (wywołanie
  jest odrzucane).
- **Kod w repozytorium Intuition (`main`) tego ograniczenia już nie ma** — tam blokada działa tylko
  wtedy, gdy kontr-trójka nie ma skarbca na krzywej 1, czyli praktycznie nigdy. Testnet działa więc
  na starszej wersji. Nie wiem, która jest na mainnecie; to pytanie do zespołu (Appendix A). Jeśli
  mainnet ma nowszą, dwa dodatkowe potwierdzenia znikają same.

Rekomendacja: zbudować ścieżkę trzech potwierdzeń i powiedzieć o niej na ekranie jednym zdaniem.
Nie obchodzić tego portfelem AgentScore, który „otwiera" strony za ludzi: taki portfel byłby
wszędzie pierwszym ufającym i jedynym, który zarabia na każdej pozycji.

#### 6. Mieszane krzywe

Dzisiejsze pozycje (2 żywe, obie portfela admina) są na krzywej 1 i tam zostają: nikt nie przenosi cudzych pieniędzy.
Nowe idą na krzywą 2. Dokładna reguła liczenia przez obie krzywe jest w sekcji 5.5. Trzy fakty,
na których stoi:

- Kontrakt pilnuje „jedna strona" **osobno na każdej krzywej** (zmierzone: `Trust` na krzywej 1
  + `Against` na krzywej 2 z tego samego portfela przechodzi). Regułę „jeden portfel, jedna
  strona" musimy więc trzymać sami, w czytniku.
- Na krzywej 2 udziały nie są już równe wpłaconym tTRUST (0,04 daje 0,0381 udziału pierwszej
  osobie i 0,0243 jedenastej). Dzisiejszy kod liczy próg szczebla **w udziałach**
  (`agent-tier.ts`: „The tier counts shares"). Na krzywej 2 to przestaje działać, a na parametrach
  z dokumentacji (cena startowa 3) trzy osoby po 0,04 miałyby razem 0,04 udziału i nigdy nie
  osiągnęłyby `Verified`. Próg trzeba liczyć w tTRUST, które ludzie włożyli.
- Osoba z krzywej 1 nie zarabia na cenie, ale zbiera opłaty z krzywej 2 (punkt 4). Nie
  przepisujemy jej pozycji i nie namawiamy do przenosin; blok `Your early Trust` pokazuje jej
  prawdziwą kwotę z kontraktu, jak każdemu.

#### 7. Co dostaje osoba, która mówi — po decyzji

1. **Imię przy narzędziu** i kolejność: `1st`, `2nd of 4`.
2. **Zapis na profilu** (P6): co powiedziała, kiedy, jak to się utrzymało, kiedy wyszła.
3. **Wpływ:** jej słowo zmienia odpowiedź bramki — po 7 dniach.
4. **Nagrodę protokołu za bycie wcześnie** (P7): jeśli po niej przyjdą inni, jej pozycja jest warta
   więcej; widzi to w `Your early Trust`, z prawdziwą kwotą i ze zdaniem, kto za to płaci.

Czego **nie** dajemy i nie damy: punktów, nagród od AgentScore, miejsc w rankingu, większej wagi
głosu, tabeli „kto ile zarobił". AgentScore nikomu nie płaci za decyzję; każdy zysk pochodzi z
protokołu, od ludzi, którzy przyszli później.

---

## 8. Co tniemy, łączymy, używamy ponownie

„Zamrozić" = zdjąć z menu i stopki, nie dotykać kodu; trasa działa. Żadna trasa nie znika bez
przekierowania. **Wersja 2 zmienia tę sekcję:** mechanizmów obronnych nie zamrażamy, tylko
przepinamy na nowy rdzeń (pełna lista: sekcja 5.8).

**Powierzchnie**

| Co | Decyzja | Powód | Trasa |
|---|---|---|---|
| **Skills** (3 440 linii) | Zamrozić | 8 wolnych napisów, nie narzędzia; nie odpowiada na pytanie rdzenia | `/skills` → przekierowanie na `/agents?kind=tool`. API `/api/v1/skills*` zostaje, oznaczone *deprecated*. |
| **Register an agent / a skill** | Połączyć z rdzeniem | Zastępuje to „dodaj po adresie" | `/register` → `/check` |
| **Claims** (2 385 linii) | Zamrozić | Wolne trójki bez kontekstu użycia; trzeci produkt | `/claims` działa, bez linków w menu i stopce |
| **Evaluators** | Połączyć z profilem osoby | Dane ewaluatora (pozycje, strony, daty) stają się zapisem osoby (P6) | `/evaluators` → lista osób (Etap 14); do tego czasu zamrożone |
| **Leaderboard** | Zamrozić na stałe | Ranking ludzi tworzy zachętę do farmienia; po decyzji o zarabianiu tym bardziej: tabela „kto ile zyskał" to dokładnie to, czego P6 i P7 zabraniają | `/leaderboard` → `/agents` |
| **IntuForge** (≈ 4 170 linii) | Zamrozić | Drugi produkt w repo jednej osoby | `/explore/intuforge` działa, bez linków |
| **Panel rynku** (Buy / Sell, wykres krzywej, PnL) | **Przebudować w `Your early Trust`** (wersja 1: usunąć) | Silnik PnL i odczyty ceny zostają, bo pokazują nagrodę za bycie wcześnie. Znikają słowa rynku (Buy, Sell, PnL, bonding curve) i wykres jako zachęta | W modalu: blok `Your early Trust` tylko dla właściciela pozycji + `Redeem`. Dla pozycji backing (skarbiec atomu) zostaje jedna linia `Backing: X tTRUST by N wallets` i — **koniecznie** — `Redeem backing`. Nikt nie może zostać z zablokowanym depozytem. |
| **Trust contexts** (`/domains`) | Zostaje, łączy się z rdzeniem | To jest „za co" | bez zmian |
| **9 z 12 narzędzi MCP** | Zostają, bez reklamy | Na froncie: `should_i_trust`, `search_agents`, `get_agent_trust` | — |
| `/test-intuition` (995 linii), `/lab` | Zamrozić | Strony robocze | już za flagą środowiskową |
| Etap 2b (Trust Provider ERC-8004) | Dalej wstrzymany | Ocena z 1 osoby to szum | — |

**Mechanizmy (skrót sekcji 5.8)**

| Mechanizm | Wersja 1 planu | Wersja 2 |
|---|---|---|
| Wynik ewaluatora: dane | zamrozić | **zapis osoby** i `Your early Trust` |
| Wynik ewaluatora: waga 0,5×–1,5× | zamrozić | wycofać z nowego rdzenia (zostaje tylko w backing) |
| Bramka atestacji | zamrozić | **„znana osoba"**: linia `Known:` i `minNamedPeople` w bramce |
| Silnik PnL | usunąć z ekranu | **`Your early Trust`**, z wartością z `previewRedeem` |
| Utrzymanie ceny (filar 4) | zostaje w backing | **ostrzeżenie „cena X% poniżej szczytu"** |
| Stabilność ≥ 7 dni | Etap 15, od zera | **„liczy się po 7 dniach"**, już w Etapie 10 |
| Zaufanie ważone czasem | zostaje w backing | **linia świeżości** |
| Diagnostyka wieloryba | zostaje w backing | **ostrzeżenie „jeden portfel trzyma X%"** |
| Soft gate, kara za wahania, limit wyjścia, mnożnik lojalności | — | wycofać (pierwsze dwa nie działają w kodzie już dziś) |

Menu po zmianie: **Start** — `Check before you use` · `Trust what you use` (lista) · `For developers`.
**More** — `Trust contexts` · `People` (od Etapu 14). Reszta znika z menu i ze stopki.

---

## 9. Plan: etapy 10–15

Każdy etap to jeden przebieg agenta. Liczba sukcesu jest czytana z naszego API.

**Gdzie wchodzi krzywa 2: w Etapie 10, nie w 11.** Powody są trzy. Po pierwsze, Etap 10 i tak pisze
nową ścieżkę zapisu (atom → trójka → pierwsza wpłata dla pozycji z adresem); gdyby pisał ją na
krzywej 1, Etap 11 musiałby ją przepisać. Po drugie, ludzie z kampanii to właśnie „pierwsi": gdyby
ich pozycje poszły na krzywą 1, obietnica z P7 nie objęłaby akurat tych, którym ją składamy, a
przenieść ich pozycji potem się nie da. Po trzecie, zmiana zapisu jest mała (FeeProxy przyjmuje
`curveId`, jedna stała), a strona odczytu i tak musi nauczyć się obu krzywych. Razem z krzywą 2
wchodzi reguła 7 dni, bo od tej chwili wyjście się opłaca. Etap 10 robi się w dwóch PR-ach, w tej
kolejności: **10a** (ścieżka wpłaty i liczenie), **10b** (adresy i lista).

| Etap | Cel | Liczba sukcesu (z API) | Co odblokowuje |
|---|---|---|---|
| **10a. Pierwsi zyskują** | Nowe pozycje na krzywej 2; czytnik sumuje obie krzywe; próg w tTRUST, nie w udziałach; osoba liczy się po 7 dniach; `Your early Trust` i `Redeem` z prawdziwą kwotą; dokumenty obron uporządkowane (5.8) | Test na żywej trójce: wpłata przez FeeProxy z `curveId 2` w symulacji daje udziały na krzywej 2; stare pozycje z krzywej 1 liczą się jak przedtem (`attesters` bez zmian: 1) | P7; uczciwą obietnicę dla pierwszych osób z kampanii |
| **10b. Dodaj to, czego używasz** | Każdy adres ma kartę; lista startowa; pierwsza osoba tworzy atom przepisem ARP i trójkę na krzywej 2. Kampania staje się uczciwa. | 14 dni po: `stats.attesters ≥ 10` (dziś 1), `stats.itemsWithPeople ≥ 8` (dziś 2), `stats.trustEvents7d ≥ 10` (dziś 0) | Całą kampanię „zaufaj temu, czego używasz" |
| **13. Agent pyta przed instalacją** | `should_i_trust` i `GET /api/v1/gate?q=` dla dowolnego adresu; w odpowiedzi ludzie z imienia (`summary`, `signal`, `people[]`, `sayUrl`); krąg pytającego (`trustedWallets`, `minPeopleITrust`) i jego reguła wieku (`minAgeDays`); żywa strona `/gate`; linia ARP. Tylko odczyt. | `stats.gateCalls7d ≥ 50` (dziś `null` — wymaga Upstash, 5 minut właściciela) | Podróż C; wspólny materiał z ARP |
| **11. `Against`** | Druga strona trójki na krzywej 2 (z otwarciem strony, 7.6 punkt 5), „Disputed", `maxPeopleAgainst` w bramce, ostrzeżenia „cena poniżej szczytu" i „jeden portfel trzyma X%" | 14 dni po: `stats.peopleAgainst ≥ 3`, co najmniej 1 pozycja z ludźmi po obu stronach | Reputację zamiast listy poparć; bramkę, która odmawia z powodu |
| **12. Jedna liczba** | Ludzie jako nagłówek w API, statystykach i MCP; backing zdegradowany; cięcia z sekcji 8 | `stats.mostTrusted` istnieje i zgadza się z pierwszą pozycją `/api/v1/agents`; `agentsEstablished + agentsVerified ≥ 3` (dziś 0) | Spójny przekaz do zespołu Intuition i do README |
| **14. Profil osoby** | „Co powiedzieli", „jak to się utrzymało", kolejność i wyjścia; „znana osoba" z bramki atestacji | `stats.peopleWithRecord ≥ 5` (osoby, po których ≥ 2 inne powiedziały to samo) | Odpowiedź na „co dostaje ten, kto mówi", poza pieniędzmi |
| **15. Sybil v1 i decyzja o mainnecie** | Flaga jednolitości; imiona i wiek kont w odpowiedzi bramki (`minNamedPeople`); raport z 12 tygodni; słowa „earn" przeczytane przez prawnika; parametry krzywej 2 na mainnecie odczytane | Podrobienie „Verified" albo „Disputed" wymaga 7 dni i znanych osób; dokument z decyzją | Mainnet albo świadome „jeszcze nie" |

Kolejność jest celowa. Etap 10 jest pierwszy, bo bez niego prosimy ludzi o nieuczciwe zaufanie i
obiecujemy pierwszym coś, czego krzywa 1 nie daje. Etap 11 przed 12, bo „jedna liczba" bez drugiej
strony byłaby tylko połową nagłówka.

**Kolejność wykonania (decyzja właściciela, grudzień 2026): 10a → 10b → 13 → 11 → 12 → 14 → 15.**
Etap 13 idzie przed Etapem 11, numery zostają. Powody są dwa. Po pierwsze, założyciel Intuition
napisał w tym tygodniu, że wykonanie u agentów staje się wymienne, a brakuje im kontekstu: kto czemu
ufa, w jakim kontekście i skąd to wiadomo. Jego przykłady to restauracje i książki; nikt nie
odpowiada na pytanie, którym narzędziom i agentom agent ma ufać. To jest dokładnie Etap 13. Po
drugie, Etap 13 tylko czyta: nie dokłada ryzyka do ścieżki zapisu na krzywej 2, której nie
przeszła jeszcze żadna żywa transakcja. Skutek dla Etapu 13: `signal` zwraca dziś `trusted` /
`none` / `unknown`; `disputed` i `mixed` są w dokumentacji zarezerwowane i wchodzą z Etapem 11
razem z `maxPeopleAgainst`.

**Cena reguły 7 dni, uczciwie.** Builder, który przyprowadzi trzy osoby, zobaczy `Verified` po
tygodniu, nie od razu. To spowalnia North Star o 7 dni, jednorazowo. Ludzi widać od pierwszej
minuty (`3 people trust it`), a chip mówi, od kiedy będą się liczyć. Bez tej reguły szczebel można
wypompować i opuścić w jeden wieczór, i to z zyskiem.

### Szkice promptów

**Etap 10a — Pierwsi zyskują**
1. `lib/intuition.ts`: wpłata i tworzenie trójki przez FeeProxy biorą `curveId` z jednej stałej `TRUST_CURVE_ID = 2n` (wszystkie nowe pozycje `Trust`); `on-chain-pricing.ts` przestaje mieć `CURVE_ID = 1n` na stałe — każdy odczyt ceny i podgląd dostaje krzywą. Jawny `gas`, jak zawsze.
2. Czytnik atestacji i `Your trust`: osoba = portfel z żywymi udziałami na dowolnej krzywej; kwota osoby = włożone minus wyjęte (`total_deposit_assets_after_total_fees − total_redeem_assets_for_receiver`), zsumowane po krzywych (sekcja 5.5). `agent-tier.ts` liczy próg w tTRUST, nie w udziałach; test: trzy osoby, które weszły jako 9., 10. i 11. (po 0,04 każda), mają razem ok. 0,075 udziału, a mimo to dają `Verified`, bo włożyły 3 × 0,0396 tTRUST.
3. Jeden próg pyłu 0,01 tTRUST (stała obok drabiny); `MIN_STAKE = 0.1` zostaje tylko w backing.
4. Reguła 7 dni: początek = pierwsza wpłata po ostatnim pełnym wyjściu (z tabel `deposits` / `redemptions`), nie `created_at` wiersza pozycji. Osoba młodsza jest widoczna, z `counts from <date>`; nie wchodzi do szczebla. Teza §6 (P3, P7) i `CLAUDE.md` w tym samym PR.
5. Blok `Your early Trust` (dawniej `Your trust`): `You put in X`, `If you redeem now: Y` z `previewRedeem`, zdanie o tym, kto płaci, kolejność (`1st of 3`). `Withdraw` → `Redeem`. Przed podpisem: `If you redeem right away` i `If everyone before you redeems first` (z kontraktu krzywej). Nieudany odczyt = przycisk wyłączony.
6. Silnik PnL: wartość pozycji z `previewRedeem`, nie z „udziały × cena" (test: różnica na krzywej 2).
7. Dokumenty: `docs/TRUST_SCORING.md` bez soft gate, kary za wahania i „four layers"; „Layer 7" → „attestation gate". Słownik w `people-copy.ts` wg mapy z sekcji 2.
8. Testy, harness (pozycja na krzywej 1 i na krzywej 2 obok siebie), CI, merge. Żadnej transakcji z przebiegu.

**Etap 10b — Dodaj to, czego używasz**
1. `lib/item-address.ts`: `normaliseToolUrl` i dokument Thing przepisane z ARP słowo w słowo, wyliczenie CID i id atomu; testy na wektorach z testnetu (`github.com/intuition-box/ARP` → `0x6c55098b…`, `…/sonarqube-mcp-server` → `0x2617a53f…`).
2. `/check` przyjmuje adres: rodzaj z hosta, id atomu z adresu, odczyt tego jednego atomu i jego trójek istniejącym czytnikiem atestacji; brak atomu → karta `Nobody has said anything about this yet` z linkiem zaufania `?q=<adres>&for=<slug>`.
3. Sprawdzanie istnienia tylko na stałych hostach (GitHub, npm, PyPI); żadnego pobierania adresów użytkownika; literówka → komunikat, nie atom.
4. Pierwsza wypowiedź o nowej pozycji: przypięcie dokumentu, **porównanie URI z wyliczonym** (różnica = stop), `createAtom` przez FeeProxy, potem `createTriples` z `curveId 2` i ścieżka z Etapu 10a. Linia kosztu pokazuje dodatkowy podpis i 0,001 tTRUST.
5. `lib/seed-items.ts` (45 adresów z sekcji 5.7; wielkość liter jak w kanonicznym adresie repozytorium) i lista w trzech sekcjach: `People have spoken` / `Tools people use` / zwinięty rejestr.
6. Słowa: `Used it?`, wymagane `I've used this myself.`, stała linia o braku powiązania. Znaczek przy zerze pokazuje zaproszenie, nie zero. Linia `Rewards of being early` tylko w dialogu osoby, nigdy na karcie buildera.
7. `/api/v1/stats`: nowe `items`, `itemsWithPeople`. Istniejące pola bez zmian. Bez strony „przeciw" — to Etap 11.
8. Testy, harness (karta dla adresu z atomem i bez), CI, merge. Żadnej transakcji z przebiegu.

**Etap 13 — Agent pyta przed instalacją** (wykonany przed Etapem 11; dwa przebiegi)

Przebieg A — bramka dla dowolnego adresu, z ludźmi w odpowiedzi:
1. `should_i_trust` i nowe `GET /api/v1/gate?q=<adres-lub-id>` używają resolvera `/check` (repo GitHub, paczka npm / PyPI, URL serwera MCP, strona, id ERC-8004, term id, dokładna nazwa); `agentId` zostaje, `address` to jego druga nazwa; stare `GET /api/v1/agents/:id/gate` zostaje i odpowiada tak samo. Adres bez atomu → `deny`, `signal: "none"`, „Nobody has said anything about this yet." — nie błąd i nie ostrzeżenie. Pozycje z adresem mają tier wg tej samej reguły; `/api/v1/stats` dostaje `itemsEstablished`, `itemsVerified`.
2. Nowe pola odpowiedzi (tylko dodatki): `summary` (jedno zdanie), `signal` (`trusted` / `none` / `unknown`; `disputed` i `mixed` zarezerwowane dla Etapu 11), `people[]` (do 10: imię — ENS, gdy jest — portfel, strona, kontekst, od kiedy, czy już się liczy), `peopleMore`, `sayUrl`, `subject`.
3. Krąg pytającego: `trustedWallets` (do 200) z `minPeopleITrust`; odpowiedź dostaje `peopleYouTrust { count, people }`. To polityka pytającego, bez nowego kształtu on-chain. Zły adres = odmowa wejścia (400 / błąd MCP), nigdy ciche `deny`.
4. Wiek pozycji to wybór pytającego: `minAgeDays` (domyślnie 7, minimum 0) tylko z `minPeople` / `minPeopleITrust`; `minTier` zawsze używa 7 dni tieru. Każda odpowiedź mówi, jaką regułę wieku zastosowała.
5. Opis narzędzia MCP mówi wprost, kiedy wołać (przed dodaniem serwera MCP, skilla albo wtyczki, przed wywołaniem lub płatnością), co znaczy każdy `signal` (`none` to nie ostrzeżenie; `unknown` = nie idź dalej na tej odpowiedzi) i że po sesji podaje się człowiekowi `sayUrl`. `SKILL.md`, `llms.txt`, `/docs`: fragment do własnego `CLAUDE.md` / reguł oraz polecenie dodania serwera MCP, każde sprawdzone w dokumentacji narzędzia.
6. `npm run demo:install`: agent ma dodać trzy serwery MCP z listy startowej i pyta bramkę o każdy; żywe dane, żadnych podstawionych odpowiedzi.
7. Testy: adres bez atomu → `deny` + `signal: "none"`; nieudany odczyt → `unknown`; domyślna reguła wieku = dzisiejsze liczenie; odpowiedź bramki nie zawiera ceny ani wartości pozycji.

Przebieg B — żywa strona bramki i linia agentów:
1. `/gate?q=<adres>&policy=…`: pozycja, polityka zwykłymi słowami, duże ALLOW / DENY / UNKNOWN ze zdaniem, ludzie, wiek danych; odświeża się co 10–15 s przez cache; nieudany odczyt = UNKNOWN z błędem, nigdy poprzednia odpowiedź; przycisk `Trust` otwiera istniejący dialog; obraz OG z decyzją.
2. Czytnik linii ARP (`uses` → `has outcome`, zapytanie 1 z ich `docs/34`): blok `usage: { source: "arp", worked, failed, topReason, readAt }` na karcie i w odpowiedzi bramki; nieudany odczyt = `null`, nigdy 0; nigdy w liczbie ludzi, w tierze ani w decyzji. Karta: „Agents report (ARP)", osobny sygnał.
3. Landing §03 pokazuje bramkę dla prawdziwego adresu narzędzia z `people[]`; jedna linia pod drugimi drzwiami: „Building an agent? Make it ask first →".

**Etap 11 — `Against`**
1. Czytnik liczy ludzi po obu stronach wg sekcji 5.5; portfel po obu stronach jednej trójki, **na dowolnych krzywych**, nie liczy się nigdzie — test na prawdziwym przypadku z testnetu i na parze „krzywa 1 za + krzywa 2 przeciw".
2. `calculateAgentTier` dostaje stronę przeciwną: `disputed`, tier `unverified` przy sporze; chip `Disputed`; teza §4 i §6 (P2, P3) oraz `CLAUDE.md` w tym samym PR.
3. Dialog: `Did it work for you?` → `Trust` / `Against`; wpłata na kontr-trójkę przez FeeProxy z `curveId 2` (najpierw symulacja; `HasCounterStake` → `You trust it. Redeem that first.`).
4. Otwarcie strony „przeciw": jeśli symulacja zwraca `CannotDirectlyInitializeCounterTriple`, dialog prowadzi przez trzy potwierdzenia (0,001 „za" → `Redeem` → `Against`) i mówi to jednym zdaniem. Jeśli kontrakt przyjmuje wpłatę wprost (nowsza wersja), ścieżka ma jedno potwierdzenie.
5. `Your early Trust` pokazuje obie strony; wyjście jak dziś (prosto z MultiVault).
6. Ostrzeżenia z rzeczy, które już mamy: cena poniżej szczytu (`share_price_changes` z indeksera) i największy udział jednego portfela (`getDiversityDiagnostic`). Tylko gdy prawdziwe; nieudany odczyt = brak linii, nie zero.
7. Bramka: `maxPeopleAgainst`; bez niego pozycja sporna = `deny` ze zdaniem dlaczego; odpowiedź zyskuje `people.against`, `disputed`, `areas[].peopleAgainst`. Żadnego pola o cenie.
8. `/api/v1/stats`: `peopleAgainst`, `itemsDisputed`. Znaczek: `3 trust it · 1 against`.
9. Testy: 3/2 sporne, 10/2 niesporne, 1/1 nic; jeden portfel nie robi sporu; osoba młodsza niż 7 dni nie robi sporu.

*Zbudowane (grudzień 2026). Różnice wobec tego szkicu:*
- *Punkt 4, zmierzone na testnecie (blok 9 715 699, `scripts/simulate-first-against.ts`): pierwsze `Against` na trójce, na której nikt nie wpłacał na krzywej 2, to 3 podpisy (0,001 „za" → `Redeem` → `Against`); nowa pozycja bez atomu: 4; strona już otwarta: 1. `createTriples` na krzywej 2 otwiera obie strony tylko wtedy, gdy niesie wpłatę.*
- *Punkt 6 (ostrzeżenia) nie jest zbudowany: nie było go w zleceniu etapu.*
- *Punkt 7: polityka `minTier` odmawia pozycji spornej z reguły tieru. Polityka `minPeople` bez `maxPeopleAgainst` jej nie odmawia (tak mówiło zlecenie etapu), ale zdanie w odpowiedzi mówi, że pozycja jest sporna. Zamiast `areas[].peopleAgainst` jest osobna lista `areasAgainst` (element `areas` zachowuje swoje trzy klucze); strona osoby jest w `people[].side`. `signal` ma też `against` i `pending`.*

**Etap 12 — Jedna liczba**
1. `people: { for, against }` na każdym obiekcie pozycji w REST i MCP; `score.kind: "backing"`.
2. `stats.mostTrusted` po ludziach; `topAgent` zostaje z `basis: "backing"`; żaden ekran go nie pokazuje.
3. Domyślne sortowanie `/api/v1/agents` i narzędzi MCP po ludziach; `?sort=backing` zachowuje stare.
4. `CLAUDE.md`: nowa sekcja nagłówka, stara jako „Backing score (legacy)"; `llms.txt`, `/docs`, `SKILL.md`, README; `docs/TRUST_SCORE_MODEL.md` do `docs/archive/`.
5. Cięcia z sekcji 8: menu, stopka, przekierowania `/skills`, `/register`, `/leaderboard`; słowa Buy / Sell znikają, `Redeem backing` zostaje.
6. Testy: żadna trasa nie zwraca 404; osoba z pozycją backing może ją wyjąć; pola API sprzed zmiany mają te same nazwy i wartości.

**Etap 14 — Profil osoby**
1. `/profile/[address]`: `What they said` (pozycja, strona, kontekst, data, kolejność `2nd of 4`, `redeemed on <date>`) — z danych, które dziś zbiera `evaluator-data.ts`, bez wagi.
2. `How it held up`: ile razy ≥ 2 inne osoby powiedziały potem to samo; ile razy przeciwnie; ile zostało bez echa. Liczby i daty, bez procentów poniżej 5 wypowiedzi, bez sortowania ludzi.
3. `Known:` — dzisiejsza bramka atestacji jako linia na profilu: ile różnych portfeli powiedziało coś o tej osobie, bez niej samej. Nieudany odczyt = brak linii.
4. Własny profil: nagłówek `Your early Trust`, kwoty tylko dla właściciela. Cudzy profil: bez kwot.
5. Zdanie na ekranie: `This is a record, not a rank.` Zapis nie wchodzi do tieru, bramki ani żadnej wagi — test, który to pilnuje.
6. `/evaluators` → lista osób alfabetycznie / po dacie pierwszej wypowiedzi (nigdy po „trafności" ani po zysku).
7. `stats.peopleWithRecord`. Teza P6.

**Etap 15 — Sybil v1 i decyzja o mainnecie**
1. Odpowiedź bramki: przy każdej osobie `ens`, `accountSince`, `itemsSpokenAbout`, `known`; polityka `minNamedPeople`, `minAccountAgeDays`.
2. Flaga jednolitości: portfel, który tego samego dnia mówi to samo o wielu pozycjach tą samą kwotą — widoczna przy imieniu, bez wpływu na liczbę (to informacja, nie wyrok).
3. Test ataku: 3 świeże portfele → dalej `Unverified` przez 7 dni; 2 świeże portfele → dalej nie `Disputed`; zamknięta pętla własnych portfeli na krzywej 2 kończy się stratą (opłaty).
4. Mainnet: odczytać `SLOPE` i `OFFSET` krzywej 2 oraz opłaty; przeliczyć tabelę z sekcji 7.6 dla domyślnej kwoty; zdecydować, czy domyślna kwota 0,04 ma sens, jeśli pierwsza osoba wychodzi na zero dopiero po 60 kolejnych.
5. Słowa: ekran `Your early Trust` i poprawka P7 przeczytane przez prawnika przed mainnetem (ryzyko w sekcji 11).
6. Raport: liczby z 12 tygodni wprost z API, w tym: ile osób wyszło z zyskiem w ciągu 7 dni od wejścia.
7. Decyzja wg progu z przeglądu: mainnet tylko przy ≥ 10 pozycjach `Established` i ≥ 50 osobach.

---

## 10. Co robi z tego „banger": nowe wideo, 60 sekund

Poprzedni pomysł („trzy osoby zmieniają zdanie agenta przed płatnością") zostaje jako drugi akt, ale
płatności agent–agent są małe, a instalowanie narzędzi dzieje się codziennie. Nowy kadr otwierający:

**„Should I install this?"**

| Czas | Kadr |
|---|---|
| 0–6 s | Terminal, Claude Code. Użytkownik: „add an MCP server for my database". Agent znajduje dwa. Napis: `Before it installs, it asks.` |
| 6–16 s | Agent woła `should_i_trust` dla pierwszego. Po prawej strona pozycji: chip `Disputed`, `2 people are against it for AI / Coding` — dwa imiona. Agent: „Two named people are against this one. I'll check the other." |
| 16–26 s | Drugi adres. `3 people trust it for AI / Coding` — trzy imiona, `Verified`, `Read 1 min ago`. Agent instaluje. |
| 26–40 s | Narzędzie działa: jedno prawdziwe zapytanie do bazy, wynik na ekranie. |
| 40–52 s | Agent: „Did it work? Say it under your own name" + link. Telefon: `Trust` → `AI / Coding` → podpis. Licznik na stronie przechodzi z 3 na 4, pojawia się czwarte imię z dopiskiem `4th`. |
| 52–60 s | Plansza: `People who used it told the agent. Then one more did. AgentScore paid nobody for the answer.` Adres strony. |

**Dlaczego to się niesie:** każdy, kto instalował serwer MCP z README, zna ten moment niepewności.
`Against` z imieniem to coś, czego nie pokazuje żaden katalog. Wideo nie pokazuje kwot ani
procentów zysku: liczby z testnetu nie przenoszą się na mainnet (sekcja 7.6). Zgodne z tezą: prawdziwe
pozycje, różne portfele, nic kupionego. **Koszt:** Etapy 10, 11 i 13; nagranie to wieczór
właściciela.

---

## 11. Ryzyka i najtańszy test każdego

Wersja 2: obrony w tej tabeli używają tego, co już jest w kodzie (sekcja 5.8). Nowe są tylko trzy
rzeczy: wiek pozycji po obu stronach, „jedna strona" przez obie krzywe i flaga jednolitości.

**Cztery ryzyka, które przynosi zarabianie**

| Ryzyko | Zabezpieczenie | Najtańszy test |
|---|---|---|
| **Napompuj i wyjdź.** Wczesny portfel nagłaśnia pozycję, inni wchodzą, on wyjmuje z zyskiem; reszta zostaje ze stratą. Zmierzone: A wychodzi z +53%, ostatni może odzyskać 62% wkładu. | (1) Osoba liczy się do szczebla po 7 dniach, więc pompa nie robi `Verified` w jeden wieczór (stała `isStable` użyta ponownie). (2) Przed podpisem dwie liczby z kontraktu: `If you redeem right away` i `If everyone before you redeems first`. (3) `Was here, redeemed` z datami na stronie pozycji i `redeemed on <date>` w zapisie osoby. (4) Ostrzeżenia: `The share price is X% below its peak: early holders have redeemed.` (filar 4 użyty ponownie) i `One wallet holds X% of the Trust here.` (diagnostyka wieloryba użyta ponownie). | Jest już zrobiony: symulacja z sekcji 7.6. Po Etapie 10, co tydzień jedno zapytanie: ile osób wyjęło pozycję z zyskiem w ciągu 7 dni od wejścia. Więcej niż 1 na 5 = linia `Rewards of being early` znika z dialogu do czasu rozmowy z właścicielem. |
| **Pompowanie własnymi portfelami.** | Samo w sobie się nie opłaca: pula jest zamknięta, a opłaty wychodzą. Zmierzone: 11 portfeli wpłaca 0,44, wszystkie razem wyjmują 0,4312, do tego 2,5% FeeProxy przy każdej wpłacie. Zarabia się dopiero na obcych — a to jest ryzyko wyżej. Dla szczebla to zwykły sybil: 7 dni, „znana osoba" (bramka atestacji użyta ponownie → `minNamedPeople`), flaga jednolitości. | Test w Etapie 15: zamknięta pętla własnych portfeli kończy się stratą; trzy świeże portfele przez 7 dni nie dają `Verified`. |
| **„Earn" przyciąga farmerów, którzy narzędzia nie użyli.** | (1) `I've used this myself.` — deklaracja, nie dowód; nie udajemy, że jest inaczej. (2) Zysk widzi tylko właściciel pozycji; nie ma tabeli zysków ani rankingu (Leaderboard zostaje zamrożony). (3) Linia o byciu wcześnie jest tylko w dialogu osoby, nigdy w znaczku, na karcie buildera ani w odpowiedzi bramki. (4) Flaga jednolitości przy imieniu. (5) Kwota nie daje głosu: 100 tTRUST to nadal jedna osoba. | Po 2 tygodniach od Etapu 10b: ile portfeli zaufało > 5 pozycjom tego samego dnia tą samą kwotą. Więcej niż 3 = flaga jednolitości przechodzi z Etapu 15 do następnego przebiegu. |
| **Słowo „earn" na mainnecie (prawo).** Obietnica zysku z cudzych wpłat przy prawdziwych pieniądzach to język, którym interesują się regulatorzy. To nie jest porada prawna; to powód, żeby ją dostać. | (1) Tylko dosłowne frazy Intuition, jako opis protokołu, nie nasza obietnica. (2) Nigdy: „investment", „returns", „profit", „yield", „APY", procenty „ile można zarobić". (3) Zawsze obok zdanie o stracie i o tym, kto płaci. (4) AgentScore niczego nie trzyma i nikomu nie płaci: wpłata i wyjęcie to wywołania kontraktu Intuition z portfela osoby. (5) Na testnecie to tTRUST z kranu. | Przed mainnetem: jeden ekran (`Your early Trust`) i tekst P7 do prawnika od krypto. I jedno pytanie do zespołu Intuition: jakie sformułowania zaakceptował ich prawnik dla aplikacji konsumenckiej (Appendix A). |

**I jedno, które wynika z pomiaru:**

| Ryzyko | Zabezpieczenie | Najtańszy test |
|---|---|---|
| **Liczby z testnetu obiecują więcej, niż da mainnet.** Krzywa na testnecie jest stroma (+53% po 10 osobach przy 0,04). Na parametrach z dokumentacji Intuition ta sama sytuacja daje −2,1%. | Ekran nie pokazuje procentów ani przykładów, tylko kwotę z kontraktu dla tej pozycji. Wideo i posty nie cytują procentów z testnetu. | Etap 15, punkt 4: odczyt `SLOPE` / `OFFSET` na mainnecie i ta sama tabela. Wcześniej: pytanie do zespołu Intuition. |

**Pozostałe (z wersji 1, zaktualizowane)**

| Ryzyko | Najtańszy test |
|---|---|
| **Ludzie nie wracają powiedzieć, czy zadziałało** — to nadal największe ryzyko całego planu. Zarabianie może pomóc, ale przyciąga też nie tych ludzi. | Po Etapie 10b: 20 osób ze społeczności Intuition dostaje jeden link do narzędzia, którego używają. Mniej niż 6 wypowiedzi w 7 dni = sama strona nie wystarczy; potrzebny hak w chwili użycia (ARP, `sayUrl`). |
| **ARP robi to samo i ma dystrybucję w Claude Code.** | Jedna wiadomość do wieedze z Appendix A, przed Etapem 10b. Jeśli nie chce wspólnych atomów albo sam doda ludzi pod imieniem — AgentScore zostaje bramką i czytnikiem nad ich danymi. To też jest produkt, tylko mniejszy. |
| **Przypięcie w IPFS daje inny CID niż wyliczony.** | Pierwszy krok Etapu 10b: jedno przypięcie adresu, który już ma atom, i porównanie. Różnica = stop przed jakimkolwiek zapisem. |
| **„Disputed" jako broń: 2 portfele oczerniają cudze narzędzie.** Po decyzji o zarabianiu dochodzi motyw: pierwszy „przeciw" też zyskuje, gdy inni dołączą. | Etap 11: test, że 2 przeciw przy ≥ 5 za nie robi sporu i że osoba młodsza niż 7 dni nie robi sporu. Imiona, daty i `Known:` są widoczne. |
| **Stara pozycja z krzywej 1 + nowa z krzywej 2 po przeciwnej stronie.** Kontrakt na to pozwala. | Etap 11, punkt 1: taki portfel nie liczy się po żadnej stronie; test na parze krzywych. |
| **Pozew albo pretensja od firmy, której narzędzie jest na liście.** | Stała linia o braku powiązania; tylko fakty („N osób…"), żadnych własnych ocen; adres e-mail do zgłoszeń. Przed kampanią: przeczytać stronę jednej pozycji oczami prawnika tej firmy. |
| **Zmiana domyślnego sortowania API zaskoczy integratora.** | `gateCalls7d` i logi: dziś nie widać żadnego zewnętrznego odbiorcy. `?sort=backing` zostaje. |
| **`is skilled in` okaże się złym predykatem dla narzędzi.** | Jedno pytanie do zespołu Intuition (Appendix A) przed mainnetem. Na testnecie zmiana jest tania. |
| **Lista startowa wygląda jak podszywanie się pod marki.** | Etykietą jest adres, nie logo; żadnych cudzych znaków graficznych; linia o braku powiązania na każdej karcie. |
| **Plan na Hobby nie wytrzyma ruchu z wideo.** | Pinger z Etapu 9d + pamięć podręczna już są. Przed publikacją: 200 zapytań do `/check?q=…` w minutę z jednego skryptu. |
| **Dane z testnetu przepadną.** | Pytanie do Intuition, to samo co w listopadzie. Jeśli tak — mówić to ludziom przed pierwszą wypowiedzią. |

---

## Appendix A — One page for the Intuition team, wieedze (ARP) and tool builders

**AgentScore: before you use an AI agent or a tool, see who trusts it and who is against it, by
name. After you use it, say so yourself.**

**What changes.** AgentScore listed agents almost nobody had used and asked people to "trust"
them. People can only speak honestly about what they have used. So the subject becomes anything
with an address that people really use (an MCP server, a repository, a package, a skill, an
agent), and the statement gets its second side, in your words:

```
[item] — is skilled in — [trust context]
  Trust    = a deposit on the triple (FOR)             "it worked for me"
  Against  = a deposit on its counter-triple (AGAINST) "it didn't work for me"
```

Every statement has a name, a trust context and a date. Only distinct people count; past a dust
floor the amount decides nothing; one wallet can lift nothing and dispute nothing. An item is
*Disputed* when at least 2 people, and at least one in three of everyone who spoke, are against
it. An agent that asks (`should_i_trust`, MCP or REST) gets allow / deny / unknown under its own
policy. A read we can't make is `unknown`, and unknown is not a yes.

**Early is rewarded; money never counts.** A
person who trusts, or is against, an item before others agree can gain when they do: that is the
protocol's reward, never ours, and it never changes the count.

**Where it stands (testnet 13579, 2026-11-29).** Live site, REST and MCP. One person has an open
statement; no item passes the default gate. The plan's first step makes the ask honest. It adds
no feature for its own sake.

**For wieedze / ARP.** We read `docs/34` and `declare/tool-thing.ts`, re-implemented the recipe
(normalised URL → schema.org Thing → CIDv1 raw sha2-256 → atom id) and checked it against two of
your atoms on 13579: same ids. AgentScore will derive an item's atom that way and no other, so a
tool has one atom, not two.

| | ARP | AgentScore |
|---|---|---|
| Who speaks | an agent, with a key made on the user's machine | a person, with their own wallet, under their name |
| Shape | `(agent, uses, tool)` → `has outcome` → `worked` / `failed` | a deposit on, or against, `(tool, is skilled in, trust context)` |
| Verdict | none | a tier and a gate, under the caller's policy |

Your outcomes get their own line on every item page and never enter the people count, the tier or
the gate's default. Three questions:

1. Your hook asks the user once, after a session, whether to share the result. Could it also show
   one link, "say it under your own name", to the same atom on AgentScore?
2. `source` edges between two addresses of one tool (Docker image → repository): should a reader
   add statements up across them, or only link them? We link, and wait for your answer.
3. Would your adapter read positions on `(tool, is skilled in, trust context)` and its
   counter-triple as the human signal? Our new positions sit on curve 2, older ones on curve 1; a
   reader has to add both. If another shape is easier for you, tell us before mainnet.

**For the Intuition team.** What we measured on 13579 (read-only calls and simulations), and what
we need to know before mainnet.

- **Which curve does the consumer app deposit on?** We could not open `app.intuition.systems`
  from our build environment. On 13579 almost everything is on curve 1: 3,121,901 live positions
  against 13,478 on curve 2, and 1 of the last 250 deposits. If the app uses curve 2 on mainnet,
  please confirm; if it does not, tell us what "Rewards of being early" stands on.
- **Curve 2 parameters.** 13579 reads `SLOPE` 2e18 and `OFFSET` 5e17. The docs
  ("Configurations & Fees") say 1e17 and 3e19. With the docs' numbers, a first person who puts in
  0.04 TRUST breaks even only after about 60 more people do the same; with 1 TRUST, after 3. Which
  numbers are on mainnet?
- **Opening the against side on curve 2.** On 13579 a first deposit on a counter-triple on curve 2
  reverts with `MultiVault_CannotDirectlyInitializeCounterTriple` until someone has deposited on
  the triple on curve 2. `main` in `intuition-contracts-v2` no longer has that restriction. Which
  version is on mainnet? Today the first person who is against an item needs three transactions.
- **Fees from curve 2 go to curve-1 holders.** Entry and exit fees are routed to the default-curve
  vault, so a curve-2 holder earns from the price only, and a wallet with 0.1 on curve 1 collects
  1% of every later curve-2 deposit. We show this as it is. Is that the intended design for
  statements people mostly make on curve 2?
- **One wallet, both sides.** `MultiVault_HasCounterStake` is checked per curve, so a wallet can
  hold FOR on curve 1 and AGAINST on curve 2, and some triple creators from October 2025 hold both
  sides on one curve. A reader that counts people should expect this. We count such a wallet on
  neither side.
- **Words.** The docs call the sides FOR / AGAINST (SDK guide) and support / oppose (glossary,
  Portal). We use `Trust` and `Against`, and `Redeem` to take a position out. If the consumer app
  has a word for the negative side, we will use yours. And: which wording around "earn" did your
  counsel approve for the app? We will use it verbatim and nothing stronger.
- **Which atom shape should a tool have?** `intuition-data-structures` says `SoftwareSourceCode`
  with `name` and `codeRepository`; the ERC-8004 guide and the 770 tool atoms on 13579 are pinned
  `Thing`s. We follow the atoms that exist. Tell us if mainnet should differ.
- **Is there a canonical predicate you would rather see for "works for <trust context>"?** We use
  `is skilled in` (`0xe332e7d6…`) because we will not mint a competence predicate, but on testnet
  it is used almost only for people (71 of 75 triples). On testnet we can still change.
- Will the consumer app write statements about tools itself? If so, we read yours instead of
  duplicating them.

**For tool builders.** Your tool already has a page: paste its address at `/check`. Nothing to
register, nothing to pay. Copy the link, send it to three people who used the tool, and put the
badge in your README. Three distinct people who trust it, each for at least 7 days, and it reads
*Verified*: on the page, on the badge, and to any agent that asks. If someone is against it, you
can't remove that, but you see who and for what, which is a bug report with a name on it.
AgentScore is not affiliated with the projects it lists and says nothing about a tool itself. It
shows who trusts it and who is against it.

---

## Aneks B — każde twierdzenie i jego podstawa

**[zweryfikowane]** = sprawdziłem sam, w tym przebiegu: poleceniem, odczytem łańcucha, zapytaniem do
indeksera, ścieżką w kodzie albo otwarciem źródła. **[założenie]** = nie sprawdziłem sam. Do
założeń należą też fakty z wyciągów wyszukiwarki i ze stron otwartych tylko przez agenta
pomocniczego — z dopiskiem, skąd pochodzą.

### Stan produktu i łańcuch

| Twierdzenie | Podstawa |
|---|---|
| `main` = `5d3403f` (Etap 9d); PR-y #33–#40 zmergowane | [zweryfikowane: `git log --merges`] |
| 8 agentów, 1 osoba ufająca, `topAgent` = OPEN CLAW z `trustScore 98`, `agentsEstablished` 0, `gateCalls7d` null | [zweryfikowane: `GET /api/v1/stats` na produkcji, 2026-11-25 22:34 UTC] |
| OPEN CLAW: `trustScore 98`, 1 staker, tier `unverified`; Luda: `trustScore 50` | [zweryfikowane: `GET /api/v1/agents?limit=20` na produkcji] |
| Ta sama odpowiedź `/stats` miała `dataAgeSeconds: 6672` (pinger z Etapu 9d najpewniej nie jest jeszcze ustawiony) | [zweryfikowane: jw.]; przyczyna — [założenie] |
| Żywe pozycje na trójkach Ludy: portfel admina na Knowledge / Productivity i AI / Coding; pozycja 0xCCA0… na Social ma 0 udziałów | [zweryfikowane: zapytanie GraphQL `triples{positions counter_positions triple_term}`] |
| Hasura ma `counter_term_id`, `counter_positions`, `triple_term{supporter_count, opposer_count}` | [zweryfikowane: introspekcja `__type(name:"triples")`, `triple_term`] |
| `getCounterIdFromTripleId(Luda—Knowledge)` = `0x23b942ee…` = `counter_term_id` z Hasury; `isCounterTriple` = true | [zweryfikowane: `readContract` na MultiVault `0x2Ece8D4d…`, testnet 13579] |
| Na 75 trójkach `is skilled in` nie ma ani jednej żywej pozycji „przeciw" | [zweryfikowane: `triples_aggregate(where:{predicate_id, counter_positions:{shares>0}})` = 0] |
| 71 z 75 trójek `is skilled in` ma podmiot typu `Account`; 25 ma ≥ 1 wspierającego, 3 mają ≥ 2 | [zweryfikowane: zapytanie GraphQL, limit 100] |
| Wpłata „przeciw" z portfela trzymającego „za" → `MultiVault_HasCounterStake` (bezpośrednio, wsadowo, przez FeeProxy; także świeży portfel próbujący obu stron w jednej transakcji) | [zweryfikowane: `simulateContract` (eth_call ze `stateOverride` salda); nic nie wysłano] |
| Wpłata „przeciw" 0,04 tTRUST ze świeżego portfela → 0,0396 udziału (MultiVault i FeeProxy) | [zweryfikowane: jw.] |
| Istnieją portfele z żywymi udziałami po obu stronach jednej trójki (4 z 40 sprawdzonych) | [zweryfikowane: zapytanie GraphQL + `getShares` na łańcuchu dla `0xbb3ce3c0…`: 0,001 po każdej stronie] |
| …i pochodzą z transakcji tworzenia trójki z 2025-10-22 (blok 8 107 293, nadawca = MultiVault) | [zweryfikowane: tabela `deposits`]; że to mechanizm tworzenia, a nie coś innego — [założenie] |
| Kontr-skarbiec na krzywej 2 nie daje się otworzyć wpłatą (`CannotDirectlyInitializeCounterTriple`) | [zweryfikowane: symulacja] |
| Koszty: atom 0,001, trójka 0,001, min. depozyt 0,001 tTRUST; opłaty skarbca 1% wejście / 1% wyjście / 1% protokół | [zweryfikowane: `getAtomCost`, `getTripleCost`, `getGeneralConfig`, `getVaultFees`] |
| FeeProxy: stała opłata 0, procentowa 2,5% | [zweryfikowane: `scripts/fee-calldata.ts --check`] |
| Koszt pierwszej wypowiedzi ≈ 0,043 tTRUST | [założenie: suma powyższych; nie zmierzone jedną symulacją] |
| RPC, które działa: `testnet.rpc.intuition.systems/http` (blok 9 379 165) | [zweryfikowane: `eth_blockNumber`] |
| Blokada przeciwnej strony jest na krzywą: „Counter-stake is scoped per curve…" | [zweryfikowane: `0xIntuition/intuition-contracts-v2` → `src/libraries/MultiVaultLib.sol`, `_hasCounterStake`, gałąź `main`]; że testnet działa na tej wersji — [założenie] |
| Krzywa 1 = „Linear Curve" (domyślna), krzywa 2 = „Offset Progressive Curve"; na krzywej 1 kurs jest stały (0,99 udziału za 1 tTRUST przy 0,04, 1 i 100 tTRUST) | [zweryfikowane: `getBondingCurveConfig`, rejestr krzywych `getCurveName`, `previewDeposit`] |
| Pozycja admina 0,03069 udziału → `previewRedeem` 0,0303831 tTRUST | [zweryfikowane: `previewRedeem`] |
| „Users can stake either FOR or AGAINST a statement"; „Main Vault (FOR)" / „Counter Vault (AGAINST)"; „Positive Vault" / „Negative Vault" | [zweryfikowane: `0xIntuition/intuition-docs` → `docs/_data/intuition-sdk/triples-guide.md`, `docs/_data/portal.md`] |
| „Pin first and compare the returned URI to the canonical atom's `data` field before minting"; `pinThing` wymaga `name`, `description`, `image`, `url` | [zweryfikowane: `0xIntuition/intuition-docs` → `docs/_data/erc-8004-agent-layer.md`] |
| Zalecenie `SoftwareSourceCode` z `name` i `codeRepository` | [zweryfikowane: `0xIntuition/intuition-data-structures` → `classifications/software/index.md`] |
| `trust` / `distrust` to w dokumentach Intuition dwa osobne predykaty; X zapisuje się jako `x.com/<handle>`; forma bazowa `use` ma własne id (ARP używa `uses`) | [założenie: odczytane przez agenta pomocniczego z `intuition-data-structures/predicates/…`, nie przeze mnie] |
| Na testnecie jest 105 przypadków portfela po obu stronach tej samej trójki na tej samej krzywej, wszystkie sprawdzone z 2025-10-22 | [założenie: policzył agent pomocniczy; ja sprawdziłem 4 z 40] |
| Wątki 1265 i 1276 na Atlasie | [założenie: nieotwarte; tytuł 1265 tylko z wyniku wyszukiwarki — https://atlas.discourse.group/t/arp-the-reputation-layer-ive-been-building-toward/1265] |
| „Earn when your intuition proves right" na stronie aplikacji Intuition | [założenie: sprawdzone w przeglądzie z 2026-11-15, nie ponownie] |

### ARP i atomy narzędzi

| Twierdzenie | Podstawa |
|---|---|
| Hasło ARP „Check before your agent installs or pays"; wynik `worked` / `failed` z powodem z zamkniętej listy; „so far every result written about a skill comes from ARP's own test agents" | [zweryfikowane: `raw.githubusercontent.com/intuition-box/ARP/main/README.md`] |
| Kształt linii ARP (`uses` → `in context of` → `has outcome` → `because`…), id predykatów, „ARP never reads the size of a deposit", brak globalnego wyniku i werdyktu, pytania otwarte | [zweryfikowane: `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` w tym repo, wersja z 2026-11-11] |
| Przepis na atom narzędzia (`normaliseToolUrl`, stałe zdanie opisu, kolejność kluczy, CIDv1 raw sha2-256) | [zweryfikowane: `packages/protocol/src/declare/tool-thing.ts`, `thing-cid.ts`] |
| Odtworzony przepis daje dane `ipfs://bafkreiewwuermy…` i id `0x6c55098b…` dla `github.com/intuition-box/ARP` oraz id `0x2617a53f…` dla `…/sonarqube-mcp-server` — zgodne z testnetem | [zweryfikowane: własny skrypt + `calculateAtomId` na MultiVault + porównanie z Hasurą] |
| 770 atomów `Thing` ze stałym opisem ARP: 742 pod `github.com`, 10 npm, 2 PyPI, 2 Docker, reszta to adresy serwerów MCP; 676 to skille (`?skill=`), 94 bez zapytania | [zweryfikowane: stronicowane zapytanie `things(where:{description:{_eq:…}})`] |
| Pierwszy taki atom: 2026-10-28; twórcy: 2 portfele | [zweryfikowane: zapytanie GraphQL] |
| 13 nazw z wielkimi literami; 0 z końcowym `/`, `.git` albo `www.`; `url` zawsze = `https://` + `name` | [zweryfikowane: analiza tych 770 wierszy] |
| `uses`: 195 trójek, 169 żywych pozycji, 103 portfele; to predykat ogólny (od 10.2025), nie tylko ARP; 40 podmiotów „Agent 13579:N" | [zweryfikowane: stronicowane zapytania] |
| `has outcome`: 14 trójek (7 `worked`, 7 `failed`), utworzone przez 3 portfele ARP, 7 portfeli trzyma pozycję | [zweryfikowane: zapytanie GraphQL, 2026-11-25] |
| 72 trójki `has type → MCP Server` na testnecie; liczby ARP dla mainnetu 1155 | [założenie: liczby z dokumentu ARP, nie liczyłem sam] |
| Klucz agenta ARP powstaje na maszynie użytkownika (`~/.arp/agent-key`), nie jest jego portfelem | [zweryfikowane: `apps/web/public/docs/what-arp-publishes.md` w repo ARP] |
| API przypinania Intuition zwróci ten sam CID co wyliczony lokalnie | [założenie: tak twierdzi komentarz w kodzie ARP; bramki IPFS i mutacje były z piaskownicy niedostępne] |
| ● na liście startowej = atom istnieje na testnecie | [zweryfikowane: nazwy z listy 94 atomów]; `github.com/modelcontextprotocol/servers`, `…/claude-code`, `@modelcontextprotocol/sdk` nie istnieją jako atomy — [zweryfikowane: `isTermCreated`] |
| ○ na liście startowej = repozytorium istnieje pod tym adresem | [zweryfikowane: `raw.githubusercontent.com/<owner>/<repo>/HEAD/README.md` → 200 dla 18 repozytoriów]; `cursor.com` — [założenie: host zablokowany] |

### Kod

| Twierdzenie | Podstawa |
|---|---|
| Atomy „Skills": 8 wolnych napisów; jeden z depozytem (0,0099) | [zweryfikowane: `GET /api/v1/skills` na produkcji; filtr `SKILL_WHERE_STR` w `lib/gql-filters.ts`] |
| `foldDuplicateAtoms` grupuje po etykiecie sprowadzonej do małych liter | [zweryfikowane: `src/lib/atom-fold.ts`] |
| Czytnik atestacji już pobiera pozycje kontr-skarbca (`opposePositions`, `opposeStake`) | [zweryfikowane: `src/lib/attestation-reader.ts`] |
| `topAgent` wybierany po `trustScore`; `/api/v1/agents` sortuje po `agentScore` | [zweryfikowane: `src/lib/api-data.ts:451`, `:1452–1500`] |
| Polityka bramki: `minTier` albo `minPeople` (+ `area`); nie znaleziono → `deny` | [zweryfikowane: `src/lib/trust-gate.ts`] |
| Zdarzenia zaufania mają datę z `created_at` wiersza pozycji | [zweryfikowane: `src/lib/trust-events.ts`] |
| Wiersz pozycji przeżywa pełną wypłatę (więc „wczesną datę" da się zarezerwować pyłem) | [zweryfikowane: pozycja 0xCCA0… ma 0 udziałów i nadal istnieje]; że ponowna wpłata nie zmienia `created_at` — [założenie] |
| Rozmiary: Skills 3 440, Claims 2 385, IntuForge ≈ 4 170 (752 + 2 132 + 1 288), `/test-intuition` 995 linii; całość 61 783 | [zweryfikowane: `wc -l`] |
| 12 narzędzi MCP | [zweryfikowane: lista w `app/api/mcp/[transport]/route.ts`] |
| Etapy 10–15 mieszczą się każdy w jednym przebiegu | [założenie: na podstawie rozmiaru Etapów 9–9d] |

### Rynek, incydenty, konkurencja

| Twierdzenie | Podstawa |
|---|---|
| Oficjalny rejestr MCP: 74 270 serwerów, 50 276 ze zdalnym adresem | [zweryfikowane: pełne przejście `registry.modelcontextprotocol.io/v0/servers` przez agenta pomocniczego 2026-11-25; odczytałem plik wynikowy i sam potwierdziłem, że API odpowiada] |
| npm `@modelcontextprotocol/sdk`: 93 196 652 pobrań tygodniowo, 380 464 357 miesięcznie, 87 188 zależnych | [zweryfikowane: `registry.npmjs.org/-/v1/search`] |
| „our SDKs just crossed 5 billion total downloads, and more than 4.5 billion of those came in the past year alone" | [zweryfikowane: `blog.modelcontextprotocol.io/posts/mcp-turns-two/`] |
| Rejestr: „consumers should assume minimal-to-no moderation"; nie usuwa serwerów słabych ani z lukami | [zweryfikowane: `modelcontextprotocol/registry` → `docs/modelcontextprotocol-io/moderation-policy.mdx`] |
| 427 z 750 serwerów uruchamia się (57%) | [założenie: wyciąg — https://buttondown.com/mcpverified/archive/mcp-verified-1-427-of-750-mcp-servers-actually/] |
| Zdalne adresy: 54% odpowiada, 36% chce logowania, 10% milczy | [założenie: wyciąg — https://stork.ai/blog/mcp-registry-endpoints-checked-november-2026] |
| Skille: 58 766, mediana 56 instalacji, 1% zbiera 77,4% | [założenie: wyciąg — https://skillselion.com/state-of-ai-agent-skills-2026] |
| Claude: 544 wtyczki, 1 224 konektory, ranking „usage-based", „Verification isn't a security audit" | [założenie: otwarte przez agenta pomocniczego — https://claude.com/plugins , https://claude.com/docs/connectors/directory] |
| `postmark-mcp` | [założenie: wyciąg — https://www.koi.ai/blog/postmark-mcp-npm-malicious-backdoor-email-theft ; https://osv.dev/vulnerability/MAL-2025-47604] |
| ClawHavoc 341 / 2 857; Snyk ToxicSkills 36,82% z 3 984 | [założenie: wyciąg — https://www.koi.ai/blog/clawhavoc-341-malicious-clawedbot-skills-found-by-the-bot-they-were-targeting ; https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/] |
| Klon serwera Oura w MCP Market | [założenie: wyciąg — https://www.straiker.ai/blog/smartloader-clones-oura-ring-mcp-to-deploy-supply-chain-attack] |
| `cline@2.3.0`, ok. 4 000 pobrań w 8 h | [założenie: wyciąg — https://snyk.io/blog/cline-supply-chain-attack-prompt-injection-github-actions] |
| `mcp-remote` CVE-2025-6514, CVSS 9,6 | [założenie: wyciąg — https://nvd.nist.gov/vuln/detail/CVE-2025-6514] |
| Shai-Hulud przez oficjalny rejestr MCP | [założenie: wyciąg, jedno źródło — https://www.ox.security/blog/shai-hulud-outbreak-debrief-the-worm-evolves-into-mcp/] |
| 7,2% / 5,5% z 1 899 serwerów; MCPTox 72,8% | [założenie: wyciąg — https://arxiv.org/abs/2506.13538 ; https://arxiv.org/abs/2508.14925] |
| Brak potwierdzonego „rug pulla" w naturze i brak potwierdzonej straty z fałszywego punktu x402 | [założenie: agent pomocniczy szukał i nie znalazł — to nie dowód, że nie istnieją] |
| Ranking MCP Market po gwiazdkach; 45,7% gwiazdek w 10 serwerach | [założenie: wyciąg — https://www.mcpmarket.com/leaderboards ; https://www.oreilly.com/radar/mcp-in-practice/] |
| Cytaty z Hacker News | [założenie: wyciąg — https://news.ycombinator.com/item?id=47428217 ; https://news.ycombinator.com/item?id=44604453] |
| „popularity, activity, and verification badges do not reliably indicate security" | [założenie: wyciąg — https://www.trendaisecurity.com/en/resources-insights/research/stars-dont-save-you-popularity-is-not-security-in-the-mcp-ecosystem] |
| Glama: oceny A–F, „No reviews yet" | [założenie: wyciąg — https://glama.ai/blog/2026-04-03-tool-definition-quality-score-tdqs] |
| Dominion Observatory: 0,5% z 22 561 serwerów ma zapis | [założenie: wyciąg, dane własne dostawcy — https://dev.to/vdineshk/i-checked-22561-mcp-servers-almost-none-have-a-reliability-record-heres-how-to-vet-one-before-6pi] |
| mcpreview.dev: „No ratings yet" | [założenie: wyciąg — https://www.mcpreview.dev/] |
| Snyk Agent Scan, Cisco MCP Scanner | [założenie: wyciąg — https://github.com/snyk/agent-scan ; https://github.com/cisco-ai-defense/mcp-scanner] |
| ERC-8004: 59–91% recenzentów wygląda na sybile | [założenie: wyciąg — https://arxiv.org/abs/2606.26028] |
| Inne produkty „AgentScore" (`agentscore.sh`, `agentvault-score`) | [założenie: wyciąg — https://github.com/agentscore/mcp ; https://socket.dev/npm/package/agentvault-score] |
| Opisy narzędzi MCP trzeba traktować jako niezaufane | [założenie: wyciąg — https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/] |
| Nikt inny nie ma naraz nazwanych ludzi, strony „nie zadziałało", kontekstu i odpowiedzi dla agenta | [założenie: wniosek z powyższych; przegląd nie jest wyczerpujący] |

### Wersja 2 (2026-11-29): słowa, krzywa 2, obrony

Wszystkie odczyty łańcucha: testnet 13579, blok 9 379 387, RPC `testnet.rpc.intuition.systems/http`.
Symulacje: `eth_simulateV1` (kolejne wywołania w jednym symulowanym bloku, salda nadane przez
`stateOverrides`). **Żadna transakcja nie została podpisana ani wysłana.**

| Twierdzenie | Podstawa |
|---|---|
| `main` = `d570ac8`; PR #41 zmergowany | [zweryfikowane: `git log origin/main`] |
| GraphQL i RPC testnetu odpowiadają; host RPC z briefu (`rpc.testnet.intuition.systems`) nie | [zweryfikowane: `curl`, `eth_chainId` = `0x350b`] |
| `docs.intuition.systems` i `www.intuition.systems` nie odpowiadają z tej sesji; `app.intuition.systems` → 403 | [zweryfikowane: `curl` + agent pobierający strony] |
| Dokumentacja Intuition czytana z repozytorium źródłowego | [zweryfikowane: `raw.githubusercontent.com/0xIntuition/intuition-docs/main/docs/_data/…` i `static/llms-full.txt`] |
| „Main Vault (FOR): Users who agree with the statement" / „Counter Vault (AGAINST): Users who disagree with the statement"; „Users can stake either FOR or AGAINST a statement" | [zweryfikowane: `intuition-sdk/triples-guide.md`] |
| „Positive Vault (for supporting the Claim)" / „Negative Vault (for opposing the Claim)"; „You can unstake your TRUST at any time to retrieve your deposit (minus fees)" | [zweryfikowane: `portal.md`] |
| „Attestations can be supported or opposed through signals (staking)" | [zweryfikowane: `resources/glossary.md`] |
| „Query triples along with their counter (opposing) triples" | [zweryfikowane: `graphql-api/queries/triples/counter-triples.md`] |
| „because anyone can stake against a claim as readily as for it, belief and doubt are priced side by side" | [zweryfikowane: `llms-full.txt`, przewodnik ERC-8004] |
| „Tastemakers can earn money by being early to place support or oppose financial positions…" | [zweryfikowane: `llms-full.txt`, sekcja „Use Cases"] |
| „Early participants get better prices, encouraging adoption and rewarding pioneers…" | [zweryfikowane: `intuition-concepts/economics/bonding-curves.md`] |
| „Redeem shares from atom or triple vaults to receive assets back." | [zweryfikowane: `intuition-sdk/vaults-guide.md`] |
| W dokumentacji: „Distrust" 0 wystąpień, „Oppose" jako etykieta 0, „Add Trust", „early Trust", „trust context" 0 | [zweryfikowane: `grep -c` na `llms-full.txt`] |
| Frazy aplikacji konsumenckiej („Rewards of being early", „add Trust to show real conviction", „Your early Trust", „Earn when your intuition proves right", „trust context", „Earn trust"…) | [założenie: strona zwraca 403; „Rewards of being early" i „add Trust to show real conviction" są w streszczeniu wyszukiwarki, reszta pochodzi z briefu właściciela] |
| Aplikacja konsumencka nie ma słowa na stronę ujemną | [założenie: brak w streszczeniu wyszukiwarki; strony nie otworzyłem] |
| Aplikacja konsumencka wpłaca na krzywą 2 | [założenie: nie sprawdzone niczym; na testnecie 3 121 901 żywych pozycji jest na krzywej 1, 13 478 na krzywej 2, a z ostatnich 250 wpłat 1 poszła na krzywą 2 — zweryfikowane zapytaniami `positions_aggregate`, `deposits`] |
| FeeProxy ma `curveId` w `deposit`, `createTriples`, `createAtoms`; kod wpisuje `1n` | [zweryfikowane: `src/lib/intuition.ts` (ABI i linia 1220)] |
| `FeeProxy.deposit(…, curveId 2)` 0,04 → 0,038145 udziału na krzywej 2 u odbiorcy; FeeProxy 0 udziałów | [zweryfikowane: symulacja + `getShares`] |
| `FeeProxy.createTriples(…, curveId 2)` → udziały twórcy na krzywej 2; kontr-skarbiec na krzywej 2 od razu przyjmuje wpłatę | [zweryfikowane: symulacja na nowej trójce `Luda — is skilled in — <kontekst bez trójki>`] |
| `createAtoms` z `curveId 2` | [założenie: argument jest w ABI; nie symulowałem] |
| Parametry: `entryFee` 100, `exitFee` 100, `protocolFee` 100 (na 10 000), `atomDepositFractionForTriple` 90, `feeThreshold` 0,1, `minDeposit` 0,001, `minShare` 1e6, krzywa domyślna 1 | [zweryfikowane: `getVaultFees`, `getTripleConfig`, `getGeneralConfig`, `getBondingCurveConfig`] |
| Krzywa 1 = „Linear Curve"; krzywa 2 = „Offset Progressive Curve", `SLOPE` 2e18, `OFFSET` 5e17; krzywej 3 nie ma | [zweryfikowane: rejestr krzywych `0x2AFC4949…`, `name()`, `SLOPE()`, `OFFSET()`] |
| Dokumentacja: opłaty 0,5% / 0,75% / 1,25%, próg 1 udział, min. depozyt 0,01, `Slope` 1e17, `Offset` 3e19, krzywa 2 „optional" | [zweryfikowane: `intuition-smart-contracts/configuration.md`]; że to parametry mainnetu — [założenie] |
| Tabela A na krzywej 2 (0,0392 / 0,0444 / 0,0513 / 0,0611), identyczna po stronie „przeciw"; ceny 1,08 / 1,21 / 1,40 / 1,66 | [zweryfikowane: symulacja; `previewRedeem` równe wynikowi prawdziwego `redeem` w tej samej symulacji] |
| Krzywa 1: 0,0392 / 0,0389 / 0,0391 / 0,0393; po 25 / 50 / 100 osobach 0,0396 / 0,0399 / 0,0402 | [zweryfikowane: symulacja]; „ok. 70 osób do zera" — [założenie: interpolacja] |
| Tabela kwot na krzywej 2 (0,001 … 1 tTRUST) | [zweryfikowane: symulacja] |
| Tabela na parametrach z dokumentacji (0,04 → −2,1% po 10; zero po ok. 60) | [założenie: własne obliczenie ze wzoru krzywej; wzór sprawdzony na testnecie — odtwarza 0,039204 / 0,044426 / 0,051299 / 0,061097 co do szóstego miejsca] |
| Pula jest zamknięta: wpłacono 0,44, wypłacono 0,4312; kolejność wyjścia decyduje (0,0611 … 0,0246 albo po 0,0392) | [zweryfikowane: symulacja pełnego wyjścia w obu kolejnościach] |
| A wchodzi, B wchodzi, A wychodzi z 0,0419; B może wyjąć 0,0365 | [zweryfikowane: symulacja] |
| „Najgorszy przypadek" da się odczytać: `previewRedeem(shares, shares, 0, 2)` na rejestrze krzywych → 0,0249 brutto dla 11. osoby (0,0246 po opłacie) | [zweryfikowane: `eth_call`] |
| Opłaty wejścia i wyjścia z krzywej 2 trafiają do skarbca na krzywej 1: posiadacz 0,1 na krzywej 1 rośnie z 0,0983 do 0,1013 po 11 wpłatach na krzywą 2 | [zweryfikowane: symulacja + `MultiVaultLib._shouldChargeFees` („Fees from every curve are routed to the default (linear) curve's vault")] |
| Poniżej progu 0,1 udziału na krzywej 1 nie ma opłat wejścia ani wyjścia | [zweryfikowane: symulacja (skarbiec krzywej 1 bez zmian) + ten sam kod] |
| „Entry Fees… Distributed to existing shareholders"; „Exit Fees… Prevents rapid speculation… Protects remaining stakers"; „Both fees stay in the term's vault on the default curve" | [zweryfikowane: `economics/fees-and-rewards.md`, `configuration.md`] |
| Pierwsza wpłata „przeciw" na krzywej 2 → `MultiVault_CannotDirectlyInitializeCounterTriple`; po wpłacie 0,001 „za" na krzywej 2 działa, także po jej wyjęciu | [zweryfikowane: symulacja] |
| `multicall` na MultiVault nie działa na testnecie | [zweryfikowane: symulacja kończy się odrzuceniem bez danych]; że funkcji tam nie ma — [założenie] |
| Kod na `main` nie ma tego ograniczenia; testnet działa na starszej wersji | [zweryfikowane: `MultiVaultLib._isDirectCounterTripleTermInit` na `main` vs zachowanie testnetu]; wersja na mainnecie — [założenie: nieznana] |
| `Trust` na krzywej 1 + `Against` na krzywej 2 z jednego portfela przechodzi; na tej samej krzywej → `HasCounterStake` | [zweryfikowane: symulacja] |
| Indekser: `positions.total_deposit_assets_after_total_fees` = suma wpłat po opłatach; `total_redeem_assets_for_receiver` = suma wypłat; także na krzywej 2 | [zweryfikowane: prawdziwy wiersz `0xac28643A…` (0,99 po wpłacie 1,0) i dwa wiersze z częściowymi wypłatami] |
| „Udziały × cena" zawyża wartość na krzywej 2 | [zweryfikowane: symulacja (0,0632 vs 0,0611) i prawdziwy skarbiec `0xb9067e60…`: 0,6136 udziału × 2,227 = 1,37 przy 0,99 tTRUST w skarbcu] |
| Tabela `share_price_changes` istnieje i ma wiersze dla krzywej 2 | [zweryfikowane: zapytanie GraphQL] |
| `agent-tier.ts` liczy próg w udziałach („The tier counts shares") | [zweryfikowane: plik] |
| Soft gate usunięty w kodzie, obecny w `docs/TRUST_SCORING.md`; `variancePenalty = 1.0` z `TODO`; `MIN_STAKE = 0.1` w `api-data.ts:780`; `findPeakPrice` z modelu lokalnego; `getMaxDailySell` tylko na stronie Claims; `getLoyaltyMultiplier`; „Layer 7" w 4 plikach, brak listy warstw 1–6 | [zweryfikowane: `hybrid-trust.ts`, `composite-trust.ts`, `api-data.ts`, `attestation-gate.ts`, `grep` po `src` i `docs`] |
| Zaufanie ważone czasem: połowiczny zanik 90 dni, premia 1,5× przez 7 dni | [zweryfikowane: `src/lib/reputation-decay.ts`] |
| `/api/v1/stats` na produkcji 2026-11-29: 8 agentów, 1 osoba, `dataAgeSeconds` 2040 | [zweryfikowane: `GET` na produkcji] |
| Reguła 7 dni i próg pyłu 0,01 są rozsądne | [założenie: projekt, nie pomiar] |
| Etap 10 mieści się w dwóch przebiegach (10a, 10b) | [założenie] |

### Projekt i hipotezy (wersja 1)

| Twierdzenie | Podstawa |
|---|---|
| Ludzie wrócą powiedzieć, czy zadziałało | [założenie — test w sekcji 11] |
| Buildery wkleją znaczek | [założenie — nie testowane od listopada] |
| wieedze zgodzi się na wspólne atomy i link w haku | [założenie — pytania w Appendix A] |
| Próg „Disputed" (≥ 2 osoby i ≥ 1 na 3) jest rozsądny | [założenie: projekt, nie pomiar; do rewizji po pierwszych danych] |
| Dziś zmiana domyślnej decyzji bramki przy sporze nie zmienia niczyjej odpowiedzi | [zweryfikowane: 0 pozycji „przeciw" na naszych trójkach] |
| Żaden zewnętrzny odbiorca nie polega na domyślnym sortowaniu `/api/v1/agents` | [założenie: `gateCalls7d` jest `null`, nie ma jak tego zmierzyć] |
