# Güvenlik Politikası / Security Policy

## Desteklenen sürüm / Supported versions

Yalnızca [https://foxudoku.web.app](https://foxudoku.web.app) adresinde yayında olan güncel sürüm
desteklenir. Eski sürümler veya kopyalar için güvenlik desteği verilmez.
Only the current version live at https://foxudoku.web.app is supported.

## Açık bildirimi / Reporting a vulnerability

**Güvenlik açığını herkese açık issue olarak paylaşma.** Lütfen özel kanaldan yaz:
**Please do not open a public issue for a security vulnerability.** Contact us privately:

- E-posta / E-mail: **cagandev@icloud.com** (konu / subject: `FOXUDOKU security`)

Bildirime eklemen iyi olur / Helpful details:

- Etkilenen adres veya ekran (ör. `foxudoku.web.app`, giriş, düello, ortak çözüm)
- Adım adım tekrarlama, beklenen ve gerçek davranış
- Ekran görüntüsü / video ve etkisi (neler yapılabilir?)
- Kullandığın tarayıcı ve cihaz

## Kapsam / Scope

- `foxudoku.web.app` ve `foxudoku.firebaseapp.com`
- Hesap ve veri izolasyonu: bir kullanıcının başka bir kullanıcının verisine erişmesi
- Firestore kuralları, yönetici yetkisi, oturum/açma akışı
- Service worker, önbellek veya alan adı geçişiyle oluşan karışmalar

## Kapsam dışı / Out of scope

- Oyun içi skor, istatistik veya seri manipülasyonu; tarayıcı geliştirici araçlarıyla yerel veri değiştirme
- İçerik, çeviri veya tasarım önerileri
- Firebase, Google girişi veya barındırma altyapısından kaynaklanan ve Google'a ait sorunlar
  (bunlar https://bughunters.google.com adresine bildirilmelidir)

## Yanıt / Response

Bildirimlere mümkün olan en kısa sürede dönüş yapılır. Açığı herkese açık paylaşmadan önce
düzeltilmesi için makul süre tanımanı rica ederiz.
We aim to respond as soon as possible. Please allow reasonable time for a fix before public disclosure.

## Telif ve kullanım / Copyright

Bu depo açık kaynak değildir. Güvenlik araştırması kapsamında olsa bile oyunun kodu, tasarımı
veya içeriği kopyalanamaz, değiştirilemez ve dağıtılamaz; yalnızca oyunu oynamak ve siteye
bağlantı vermek serbesttir. Ayrıntılar: [`../LICENSE`](../LICENSE) ve [`../NOTICE.md`](../NOTICE.md).
This repository is not open source. Security research does not grant any right to copy, modify
or distribute the code, design or content.
