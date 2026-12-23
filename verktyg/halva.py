"""Halvstora bilder till den lägsta nivån, så att en telefon hämtar mindre. Kör om när en bild i public/tillgangar har ändrats eller kommit till.
  python verktyg/halva.py   ->  public/tillgangar/halv/<samma namn>
Bara det som src/varld/texturer.ts (textur) hämtar: himlarna och spelets porträtt används som de är."""
import os
from PIL import Image
T = os.path.join(os.path.dirname(__file__), '../public/tillgangar'); fore = efter = 0
for mapp in ('jul', 'mark', 'texturer', 'vaxter'):
    for rot, _, filer in os.walk(f'{T}/{mapp}'):
        for f in filer:
            if not f.endswith(('.jpg', '.webp')): continue
            inn = os.path.join(rot, f); ut = f'{T}/halv/{os.path.relpath(inn, T)}'; b = Image.open(inn); b.load()
            # Kanalerna var för sig: annars svärtas färgen där alfa är noll, och den syns i bladens kanter
            liten = Image.merge(b.mode, [k.resize((b.width // 2, b.height // 2), Image.LANCZOS) for k in b.split()]); os.makedirs(os.path.dirname(ut), exist_ok=True)
            if f.endswith('.jpg'): liten.save(ut, quality=88, subsampling=0 if '_n' in f or 'nor' in f else 2, optimize=True, progressive=True)
            else: liten.save(ut, quality=88, alpha_quality=100, method=6, exact=True)
            fore += os.path.getsize(inn); efter += os.path.getsize(ut); print(os.path.relpath(inn, T), liten.size, os.path.getsize(inn) // 1024, '->', os.path.getsize(ut) // 1024, 'kB')
print('summa', fore // 1024, '->', efter // 1024, 'kB')
