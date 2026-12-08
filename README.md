# Öğün Asistanı

Öğününü yazarak anlat ya da fotoğrafını çek. Asistan belirsiz kalan şeyleri sorar
("3 domates görüyorum, doğru mu?", "Yumurta tereyağıyla mı pişti?") ve öğünün
kalorisini ve makrolarını (protein, karbonhidrat, yağ) hesaplar. Paket ürünleri adıyla ya da
barkoduyla bulabilirsin. Öğünler telefonda kaydedilir; günlük hedef, alt/üst limit ve
öğün planı profiline göre hesaplanır.

Uygulama tamamen tarayıcıda çalışır, sunucu gerekmez. `docs/` klasörü GitHub Pages ile yayınlanır.

## Asistan seçenekleri (Profil → Asistan)
- **OpenRouter · ücretsiz modeller:** https://openrouter.ai/settings/keys adresinden anahtar alıp ayarlara gir. Anahtar yalnızca o cihazda saklanır.
- **Claude / ChatGPT hesabım:** Uygulama metni hazırlar; Claude ya da ChatGPT'de analiz edip sonucu uygulamaya yapıştırırsın.

## Veriler
- Ürün bilgileri: Open Food Facts (açık veritabanı).
- Öğünler ve ayarlar telefonun tarayıcısında saklanır. Tarayıcı verilerini silersen bunlar da silinir.

## Bilgisayarda denemek
`start.bat` dosyasına çift tıkla, http://localhost:5000 adresini aç.
