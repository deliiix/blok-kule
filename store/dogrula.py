#!/usr/bin/env python3
"""Mağaza metinlerinin karakter sınırlarını ve görsellerin ölçülerini denetler. Çalıştır: python3 store/dogrula.py (Pillow gerekir)"""
import sys
from pathlib import Path
from PIL import Image
K = Path(__file__).parent
hata = 0
def bak(ok, ad, bilgi):
    global hata
    hata += not ok
    print('TAMAM' if ok else 'HATA ', ad, bilgi)
for dil in ('tr', 'en', 'de', 'es', 'fr', 'ar'):
    for ad, sinir in (('ad', 30), ('kisa', 80), ('uzun', 4000)):
        x = (K / 'metinler' / dil / f'{ad}.txt').read_text('utf-8').strip()
        n = len(x.encode('utf-16-le')) // 2
        bak(0 < n <= sinir and 'jen' + 'ga' not in x.lower(), f'{dil}/{ad}', f'{n}/{sinir}')
    f = sorted((K / 'ekran-goruntuleri' / dil).glob('*.jpg'))
    olcu = {Image.open(p).size for p in f}
    bak(4 <= len(f) <= 8 and olcu == {(1080, 1920)} and all(p.stat().st_size <= 8 * 2**20 for p in f), f'{dil}/ekran', f'{len(f)} görsel {olcu}')
i, t = K / 'gorseller/ikon-512.png', K / 'gorseller/tanitim-1024x500.png'
im = Image.open(i); bak(im.size == (512, 512) and im.mode == 'RGBA' and i.stat().st_size <= 2**20, 'ikon', f'{im.size} {im.mode} {i.stat().st_size // 1024} KB')
im = Image.open(t); bak(im.size == (1024, 500) and im.mode == 'RGB', 'tanıtım', f'{im.size} {im.mode} {t.stat().st_size // 1024} KB')
sys.exit(hata > 0)
