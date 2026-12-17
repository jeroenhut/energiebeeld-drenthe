# Energieprofielen Drenthe

Bouwstenen voor het Energiebeeld Drenthe: afname, teruglevering en pieken per buurt, netcapaciteit, ruimtelijke ontwikkelingen, energie-opgaven en de stand van het proces.

**Prototype van de Drentse Energieaanpak.** Niet samen met de netbeheerders gemaakt en niet door hen gecontroleerd. Bronnen, peildata en voorwaarden staan op de pagina *Over de data*.

## Hosting

Statische site zonder build: `index.html` plus de map `data/`. GitHub Pages serveert de hoofdmap van de branch `main`.

## Bijwerken

- `scripts/bouw_*.py` maken de bestanden in `data/` uit de ruwe brondata (die staat niet in deze repository).
- `scripts/patch/` bevat de patchscripts waarmee onderdelen aan `index.html` zijn toegevoegd.
- Verhoog `VER` in `index.html` na een databijwerking, zodat browsers de nieuwe bestanden laden.

Zie ook `LEESMIJ.txt`.
