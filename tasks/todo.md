# Ev bilgisayarında (Windows) çalışır hale getirme

## Bulgular
- Proje tek bir HTML dosyası; dış kaynak, kurulum ya da ağ isteği yok. Windows'ta dosyaya çift tıklamak yeterli.
- `dogrulama/` testleri yalnızca Node.js istiyor; CRLF satır sonlarıyla ve boşluklu/Türkçe karakterli klasör yolunda da 288/288 geçiyor.
- **Hata:** ekran genişliği yaklaşık 1900 CSS pikselin altındayken sağ panel kendi sütununa sığmıyor. Bu durum Windows'ta %125/%150 ölçeklemeli 1920'lik ekranlarda ve 1366×768'de oluyor. Sayfa yatay kayıyor; kopya kâğıdı ve sayaç kesiliyor.
  - Kök neden: `.check input` `flex:1; min-width:0` olsa da varsayılan genişliğini (~240px) koruyor. Bu yüzden `.counter` paneli en az 437px istiyor, sütun ise 330–353px.
- **İkincil:** Windows'taki gibi yer kaplayan kaydırma çubuğu (15–17px) varken sapma tablosu (`.devs`, en az 318px) 330–340px'lik sütuna sığmıyor. Sağ sütundaki hamleler ("Stand", "Double") kesiliyor.

## Plan
- [x] Depoyu incele, testleri çalıştır (Linux + CRLF/Windows yolu taklidi)
- [x] Oyunu `file://` üzerinden aç: konsol hatası ve ağ isteği yok
- [x] Taşmayı farklı çözünürlüklerde ölç, kök nedeni bul
- [x] `.check input`'a `width:0` ekle (esnek kutu yine tüm boşluğu dolduruyor; yalnızca varsayılan en küçük genişlik kalkıyor)
- [x] Sapma tablosundaki boşlukları daralt (`.devs` gap 12→8, `.dev` gap 6→4, `.dev .a` min-width 46→42)
- [x] Gerçek kaydırma çubuklarıyla 390–2560px arasında yeniden ölç ve ekran görüntüsüyle kontrol et
- [x] Testleri yeniden çalıştır
- [x] Dalı gönder, taslak PR aç

## Gözden geçirme
- Değişiklik: `wong-halves-blackjack.html` içinde 4 CSS satırı. JS ve oyun motoru değişmedi.
- Sayfa genişliği taşması (gerçek, Windows tarzı 15px kaydırma çubuğuyla ölçüldü):

  | Görünüm genişliği | Önce | Sonra |
  |---|---|---|
  | 2560, 1920 | sorun yok | sorun yok |
  | 1600 (%120) / 1536 (1920 %125) | +57 / +72 px yatay kayma | yok |
  | 1440 / 1366 / 1280 (1920 %150) | +85 px | yok |
  | 1180 / 1024 / 921 | +95 px | yok |
  | 390 (telefon) | +86 px | yok |

- Kopya kâğıdında yatay kayma ve hamlelerin kesilmesi: 390–2560px arasında, her iki kaydırma çubuğu türünde de yok.
- 1920'de görünüm öncekiyle neredeyse aynı (sapma tablosunun aralıkları birkaç piksel daraldı).
- `node dogrulama/motor-testi.js`: 288/288 geçti. 1366×768'de 5 el oynandı; konsol hatası yok.
- Ölçüm Inter yazı tipiyle yapıldı. Windows'taki Segoe UI daha dar olduğu için orada pay daha da büyük.
